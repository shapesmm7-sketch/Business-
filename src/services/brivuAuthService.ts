import { Capacitor, registerPlugin } from '@capacitor/core';
import { BrivuAuthSession, BrivuUser, BrivuActiveSessionInfo } from '../types';
import { StorageService, isAdminLifetimeEmail } from './storage';
import { CloudflareService } from './cloudflareService';
import { PlayBillingService } from './playBillingService';
import { normalizeSubscriptionTier } from '../utils/planEntitlements';

const DEFAULT_SESSION_INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000;

interface NativeGoogleSignInResult {
  success: boolean;
  cancelled?: boolean;
  idToken?: string;
  email?: string;
  displayName?: string;
  givenName?: string;
  familyName?: string;
  profilePictureUrl?: string;
  error?: string;
  errorCode?: string;
}

interface BrivuAuthPluginInterface {
  signInWithGoogle(options: { serverClientId?: string }): Promise<NativeGoogleSignInResult>;
  signOut(): Promise<{ success: boolean }>;
}

const BrivuAuthPlugin = registerPlugin<BrivuAuthPluginInterface>('BrivuAuthPlugin');

const WEB_CLIENT_ID_CACHE_KEY = 'brivu_google_web_client_id';
let cachedWebClientId = '';
let gsiScriptPromise: Promise<void> | null = null;
let lastSessionCheckAt = 0;
let lastUserActivityAt = Date.now();
let sessionValidationInFlight: Promise<{
  valid: boolean;
  expired?: boolean;
  user: BrivuUser | null;
}> | null = null;

function readCachedWebClientId(): string {
  if (cachedWebClientId) return cachedWebClientId;
  if (typeof localStorage === 'undefined') return '';
  try {
    const val = (localStorage.getItem(WEB_CLIENT_ID_CACHE_KEY) || '').trim();
    if (val) cachedWebClientId = val;
    return val;
  } catch {
    return '';
  }
}

function writeCachedWebClientId(value: string): void {
  const clean = (value || '').trim();
  if (!clean) return;
  cachedWebClientId = clean;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(WEB_CLIENT_ID_CACHE_KEY, clean);
    } catch {}
  }
}

function loadGoogleIdentityServicesScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Sign-In requires a browser environment.'));
  }
  if ((window as any).google?.accounts?.id) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }
  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-brivu-gsi="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        gsiScriptPromise = null;
        reject(new Error('Failed to load Google Sign-In script.'));
      }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.brivuGsi = 'true';
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Unable to load Google Identity Services. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });
  return gsiScriptPromise;
}

export interface BrivuSignInResult {
  success: boolean;
  cancelled?: boolean;
  needsWebButtonFallback?: boolean;
  needsPasswordSetup?: boolean;
  alreadyExists?: boolean;
  linkedExistingGoogleAccount?: boolean;
  multipleWorkspaces?: boolean;
  workspaces?: Array<{ businessEmail: string; workerName: string; role: string }>;
  user?: BrivuUser;
  message?: string;
}

export const BrivuAuthService = {
  async hasAuthAccess(candidateEmail?: string | null): Promise<boolean> {
    if (isAdminLifetimeEmail(candidateEmail) || StorageService.isCurrentUserAdmin()) {
      return true;
    }
    let trial = StorageService.getTrialStatus();
    if (!trial.isExpired || trial.subscribed) {
      return true;
    }
    const synced = await PlayBillingService.syncActiveSubscriptionSilently(true);
    if (synced) {
      trial = StorageService.getTrialStatus();
      return !trial.isExpired || trial.subscribed;
    }
    return false;
  },

  getCurrentUser(): BrivuUser | null {
    return StorageService.getAuthUser();
  },

  getSession(): BrivuAuthSession | null {
    return StorageService.getAuthSession();
  },

  isAuthenticated(): boolean {
    const user = StorageService.getAuthUser();
    const session = StorageService.getAuthSession();
    if (!user || !user.email) return false;
    if (session?.expiresAt && Date.now() > session.expiresAt) return false;
    return true;
  },

  async getGoogleWebClientId(): Promise<string> {
    const warm = readCachedWebClientId();
    const envClientId =
      typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID
        ? String(import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID).trim()
        : '';
    const defaultClientId = '97897075021-g672moeae0a7i2834ipcjpot5u7fur8e.apps.googleusercontent.com';
    const immediateClientId = warm || envClientId || defaultClientId;

    if (!warm && immediateClientId) {
      writeCachedWebClientId(immediateClientId);
    }

    // Refresh in background so Worker updates propagate without delaying sign-in taps
    CloudflareService.getAuthConfig()
      .then((cfg) => {
        if (cfg.googleWebClientId && cfg.googleWebClientId.trim()) {
          writeCachedWebClientId(cfg.googleWebClientId);
        }
      })
      .catch(() => {});

    return immediateClientId;
  },

  /**
   * Native Android Credential Manager Sign-In (primary) or Web Google Identity Services ID Token Sign-In.
   * Never uses WorkOS, Firebase Auth, external browsers, or Custom Tabs.
   */
  async signInWithGoogle(): Promise<BrivuSignInResult> {
    const webClientId = await this.getGoogleWebClientId();

    if (Capacitor.isNativePlatform()) {
      let nativeRes: NativeGoogleSignInResult;
      try {
        StorageService.markSystemActionActive(120000);
        nativeRes = await BrivuAuthPlugin.signInWithGoogle({
          serverClientId: webClientId || undefined,
        });
      } catch (err: any) {
        return {
          success: false,
          message: err?.message || 'Native Google sign-in could not be completed.',
        };
      } finally {
        StorageService.consumeSystemActionActive();
      }

      if (nativeRes?.cancelled) {
        return {
          success: false,
          cancelled: true,
        };
      }

      if (!nativeRes?.success || !nativeRes.idToken) {
        return {
          success: false,
          message: nativeRes?.error || 'Could not obtain Google account credential on this device.',
        };
      }

      return await this.completeGoogleIdTokenSignIn(nativeRes.idToken);
    }

    // Web platform: Google Identity Services (returns verifiable OpenID ID token directly)
    if (!webClientId) {
      return {
        success: false,
        message:
          'Google Web Client ID (GOOGLE_WEB_CLIENT_ID) is not configured yet on the Brivu server.',
      };
    }

    try {
      await loadGoogleIdentityServicesScript();
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Could not load Google Sign-In on this browser.',
      };
    }

    const gsi = (window as any).google?.accounts?.id;
    if (!gsi) {
      return {
        success: false,
        message: 'Google Identity Services is unavailable in this browser.',
      };
    }

    return await new Promise<BrivuSignInResult>((resolve) => {
      let settled = false;
      const finish = (result: BrivuSignInResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      const timeout = setTimeout(() => {
        finish({
          success: false,
          needsWebButtonFallback: true,
          message: 'Use the Google Sign-In button below to choose your account.',
        });
      }, 15000);

      gsi.initialize({
        client_id: webClientId,
        callback: async (response: { credential?: string }) => {
          clearTimeout(timeout);
          if (!response?.credential) {
            finish({ success: false, message: 'No Google credential was returned.' });
            return;
          }
          const verified = await this.completeGoogleIdTokenSignIn(response.credential);
          finish(verified);
        },
        auto_select: false,
        cancel_on_tap_outside: true,
        context: 'signin',
        itp_support: true,
      });

      try {
        gsi.prompt((notification: any) => {
          if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
            clearTimeout(timeout);
            finish({
              success: false,
              needsWebButtonFallback: true,
              message: 'Select your Google account using the Sign in with Google button.',
            });
          } else if (notification?.isDismissedMoment?.()) {
            const reason = notification.getDismissedReason?.();
            if (reason !== 'credential_returned') {
              clearTimeout(timeout);
              finish({ success: false, cancelled: true });
            }
          }
        });
      } catch {
        clearTimeout(timeout);
        finish({
          success: false,
          needsWebButtonFallback: true,
          message: 'Select your Google account using the Sign in with Google button.',
        });
      }
    });
  },

  /**
   * Renders Google's official Web button when browser One Tap prompt is skipped/suppressed.
   */
  async renderWebGoogleButton(
    container: HTMLElement,
    onResult: (result: BrivuSignInResult) => void
  ): Promise<{ rendered: boolean; error?: string }> {
    if (Capacitor.isNativePlatform()) {
      return { rendered: false };
    }
    const webClientId = await this.getGoogleWebClientId();
    if (!webClientId) {
      return {
        rendered: false,
        error: 'Google Web Client ID (GOOGLE_WEB_CLIENT_ID) is not configured yet.',
      };
    }

    try {
      await loadGoogleIdentityServicesScript();
      const gsi = (window as any).google?.accounts?.id;
      if (!gsi) {
        return { rendered: false, error: 'Google Sign-In script unavailable.' };
      }

      container.innerHTML = '';
      gsi.initialize({
        client_id: webClientId,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) {
            onResult({ success: false, message: 'No Google credential was returned.' });
            return;
          }
          const res = await this.completeGoogleIdTokenSignIn(response.credential);
          onResult(res);
        },
        auto_select: false,
        context: 'signin',
      });

      gsi.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        width: Math.min(container.clientWidth || 320, 360),
      });
      return { rendered: true };
    } catch (err: any) {
      return {
        rendered: false,
        error: err?.message || 'Unable to render Google Sign-In button.',
      };
    }
  },

  /**
   * Sends Google ID token to Brivu backend for cryptographic verification,
   * establishes Brivu session & workspace, pulls cloud backup, and syncs profile.
   */
  async completeGoogleIdTokenSignIn(idToken: string): Promise<BrivuSignInResult> {
    const authRes = await CloudflareService.authenticateWithGoogleIdToken(idToken);
    if (!authRes.success || !authRes.user || !authRes.sessionToken) {
      return {
        success: false,
        message: authRes.message || 'Could not verify your Google account.',
      };
    }

    if (authRes.user.isAssignedAdmin && (authRes.ownerSubscription || authRes.ownerTrialInfo)) {
      StorageService.applyOwnerSubscriptionForWorker(authRes.ownerSubscription, authRes.ownerTrialInfo);
    }

    const session: BrivuAuthSession = {
      sessionToken: authRes.sessionToken,
      sessionId: authRes.sessionId,
      expiresAt: authRes.expiresAt || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
      userEmail: authRes.user.email,
    };

    const user = await this.saveAndSyncUser(authRes.user, session, {
      ownerSubscription: authRes.ownerSubscription,
      ownerTrialInfo: authRes.ownerTrialInfo,
      businessProfile: authRes.businessProfile,
    });
    const hasAccess =
      Boolean(authRes.user.isAssignedAdmin) ||
      isAdminLifetimeEmail(authRes.user.email) ||
      Boolean(authRes.user.trialInfo?.isSubscribed) ||
      (await this.hasAuthAccess(authRes.user.email));
    return {
      success: true,
      user,
      message: authRes.user.isAssignedAdmin
        ? `Signed in as Admin (${authRes.user.adminRole?.name || 'Admin'})`
        : !hasAccess
        ? `Signed in as ${user.email}. Subscribe to a Basic plan to resume cloud backup & QR hosting.`
        : `Signed in as ${user.name || user.email}`,
    };
  },

  /**
   * Create a new email/password account OR add password login to an existing Google account under the same email.
   */
  async registerWithEmailPassword(
    email: string,
    password: string,
    name?: string
  ): Promise<BrivuSignInResult> {
    const res = await CloudflareService.registerWithEmailPassword(email, password, name);
    if (!res.success || !res.user || !res.sessionToken) {
      return {
        success: false,
        alreadyExists: res.alreadyExists,
        message: res.message || 'Could not create account.',
      };
    }

    if (res.user.isAssignedAdmin && (res.ownerSubscription || res.ownerTrialInfo)) {
      StorageService.applyOwnerSubscriptionForWorker(res.ownerSubscription, res.ownerTrialInfo);
    }

    const session: BrivuAuthSession = {
      sessionToken: res.sessionToken,
      sessionId: res.sessionId,
      expiresAt: res.expiresAt || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
      userEmail: res.user.email,
    };

    const user = await this.saveAndSyncUser(res.user, session, {
      ownerSubscription: res.ownerSubscription,
      ownerTrialInfo: res.ownerTrialInfo,
      businessProfile: res.businessProfile,
    });
    const hasAccess =
      Boolean(res.user.isAssignedAdmin) ||
      isAdminLifetimeEmail(res.user.email) ||
      Boolean(res.user.trialInfo?.isSubscribed) ||
      (await this.hasAuthAccess(res.user.email));
    return {
      success: true,
      user,
      linkedExistingGoogleAccount: res.linkedExistingGoogleAccount,
      message: !hasAccess
        ? `Signed in as ${user.email}. Subscribe to a Basic plan to resume cloud backup & QR hosting.`
        : res.message ||
          (res.linkedExistingGoogleAccount
            ? `Password linked to ${user.email}. All your Google data is ready!`
            : `Signed in as ${user.name || user.email}`),
    };
  },

  /**
   * Sign in with email and password (shares identical workspace & cloud data with Google login for the same email).
   */
  async loginWithEmailPassword(
    email: string,
    password: string,
    businessEmail?: string
  ): Promise<BrivuSignInResult> {
    const res = await CloudflareService.loginWithEmailPassword(email, password, businessEmail);
    if (!res.success || !res.user || !res.sessionToken) {
      return {
        success: false,
        needsPasswordSetup: res.needsPasswordSetup,
        multipleWorkspaces: res.multipleWorkspaces,
        workspaces: res.workspaces,
        message: res.message || 'Invalid email or password.',
      };
    }

    const session: BrivuAuthSession = {
      sessionToken: res.sessionToken,
      sessionId: res.sessionId,
      expiresAt: res.expiresAt || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
      userEmail: res.user.email,
    };

    if (res.user.isWorkerSession && !res.user.isAssignedAdmin) {
      const workerUser: BrivuUser = {
        ...res.user,
        isWorkerSession: true,
        syncedToCloudflare: true,
      };
      StorageService.saveAuthUser(workerUser);
      StorageService.saveAuthSession(session);
      if (res.worker && res.worker.id) {
        StorageService.saveWorkers([res.worker]);
      }
      StorageService.applyOwnerSubscriptionForWorker(res.ownerSubscription, res.ownerTrialInfo);
      lastSessionCheckAt = Date.now();

      if (res.businessProfile) {
        const currentProf = StorageService.getProfile();
        StorageService.saveProfile({
          ...currentProf,
          businessType: res.businessProfile.business_type || currentProf.businessType,
          name: res.businessProfile.business_name || currentProf.name || 'Briivu Business',
          phone: res.businessProfile.phone || currentProf.phone || '',
          address: res.businessProfile.address || currentProf.address || '',
          currency: res.businessProfile.currency || currentProf.currency || 'UGX',
          logo: res.businessProfile.logo_url || currentProf.logo,
        });
      }

      await this.hydrateWorkerWorkspace().catch(() => {});

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: StorageService.getAuthUser() || workerUser }));
        window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      }

      return {
        success: true,
        user: workerUser,
        message: res.message || `Signed in as ${workerUser.name} (${workerUser.workerRole || 'Worker'})`,
      };
    }

    if (res.user.isAssignedAdmin && (res.ownerSubscription || res.ownerTrialInfo)) {
      StorageService.applyOwnerSubscriptionForWorker(res.ownerSubscription, res.ownerTrialInfo);
    }

    const user = await this.saveAndSyncUser(res.user, session, {
      ownerSubscription: res.ownerSubscription,
      ownerTrialInfo: res.ownerTrialInfo,
      businessProfile: res.businessProfile,
    });
    const hasAccess =
      Boolean(res.user.isAssignedAdmin) ||
      isAdminLifetimeEmail(res.user.email) ||
      Boolean(res.user.trialInfo?.isSubscribed) ||
      (await this.hasAuthAccess(res.user.email));
    return {
      success: true,
      user,
      message: res.user.isAssignedAdmin
        ? `Signed in as Admin (${res.user.adminRole?.name || 'Admin'})`
        : !hasAccess
        ? `Signed in as ${user.email}. Subscribe to a Basic plan to resume cloud backup & QR hosting.`
        : `Signed in as ${user.name || user.email}`,
    };
  },

  /**
   * Allows an already signed-in user to add or change a backup password for their account email.
   */
  async setAccountPassword(password: string): Promise<{ success: boolean; user?: BrivuUser; message: string }> {
    const session = StorageService.getAuthSession();
    const currentUser = StorageService.getAuthUser();
    if (!session?.sessionToken || !currentUser) {
      return { success: false, message: 'Please sign in first to save a backup password.' };
    }

    const res = await CloudflareService.setAccountPassword(password, session.sessionToken);
    if (res.success) {
      const updatedUser: BrivuUser = {
        ...currentUser,
        ...res.user,
        hasPassword: true,
      };
      StorageService.saveAuthUser(updatedUser);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: updatedUser }));
      }
      return {
        success: true,
        user: updatedUser,
        message: res.message || 'Backup password saved!',
      };
    }
    return {
      success: false,
      message: res.message || 'Could not save backup password.',
    };
  },

  /**
   * Worker Sign-In: authenticates staff member on their own device using email + password or PIN
   * and loads scoped Worker Mode workspace without exposing owner backup/settings.
   */
  async loginWorker(params: {
    email: string;
    password?: string;
    pin?: string;
    businessEmail?: string;
  }): Promise<BrivuSignInResult> {
    const cleanEmail = String(params.email || '').toLowerCase().trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, message: 'Please enter a valid worker email address.' };
    }
    if (!params.password && !params.pin) {
      return { success: false, message: 'Enter your worker password or access PIN.' };
    }

    const res = await CloudflareService.workerLogin({
      email: cleanEmail,
      password: params.password,
      pin: params.pin,
      businessEmail: params.businessEmail,
    });

    if (!res.success || !res.user || !res.sessionToken) {
      return {
        success: false,
        multipleWorkspaces: res.multipleWorkspaces,
        workspaces: res.workspaces,
        message: res.message || 'Unable to verify worker credentials.',
      };
    }

    const session: BrivuAuthSession = {
      sessionToken: res.sessionToken,
      sessionId: res.sessionId,
      expiresAt: res.expiresAt || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
      userEmail: res.user.email,
    };

    const workerUser: BrivuUser = {
      ...res.user,
      isWorkerSession: true,
      syncedToCloudflare: true,
    };

    const storageOwner = (workerUser.businessOwnerEmail || workerUser.email || '').toLowerCase().trim();
    if (workerUser.isAssignedAdmin && storageOwner) {
      StorageService.switchUserSession(storageOwner);
    }

    StorageService.saveAuthUser(workerUser);
    StorageService.saveAuthSession(session);
    if (res.worker && res.worker.id) {
      StorageService.saveWorkers([res.worker]);
    }
    StorageService.applyOwnerSubscriptionForWorker(res.ownerSubscription, res.ownerTrialInfo);
    lastSessionCheckAt = Date.now();

    if (res.businessProfile) {
      const currentProf = StorageService.getProfile();
      StorageService.saveProfile({
        ...currentProf,
        businessType: res.businessProfile.business_type || currentProf.businessType,
        name: res.businessProfile.business_name || currentProf.name || 'Briivu Business',
        phone: res.businessProfile.phone || currentProf.phone || '',
        address: res.businessProfile.address || currentProf.address || '',
        currency: res.businessProfile.currency || currentProf.currency || 'UGX',
        logo: res.businessProfile.logo_url || currentProf.logo,
      });
    }

    if (workerUser.isAssignedAdmin && storageOwner) {
      await Promise.allSettled([
        CloudflareService.pullFromCloudflare(storageOwner),
        this.hydrateWorkerWorkspace(),
      ]);
    } else {
      await this.hydrateWorkerWorkspace().catch(() => {});
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: StorageService.getAuthUser() || workerUser }));
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }

    return {
      success: true,
      user: StorageService.getAuthUser() || workerUser,
      message: res.message || `Signed in as ${workerUser.name} (${workerUser.workerRole || 'Staff'})`,
    };
  },

  async hydrateWorkerWorkspace(): Promise<void> {
    const [workersRes, branchesRes, deptsRes, menuRes, roomsRes, ordersRes, liveRes, facRes, facUsageRes] = await Promise.all([
      CloudflareService.fetchWorkers().catch(() => ({ success: false as const })),
      CloudflareService.fetchBranches().catch(() => ({ success: false as const })),
      CloudflareService.fetchDepartments().catch(() => ({ success: false as const })),
      CloudflareService.fetchMenu().catch(() => ({ success: false as const })),
      CloudflareService.fetchRooms().catch(() => ({ success: false as const })),
      CloudflareService.fetchOrdersFromD1().catch(() => ({ success: false as const })),
      CloudflareService.fetchLiveOrdersDelta().catch(() => ({ success: false as const })),
      CloudflareService.fetchFacilitiesFromD1().catch(() => ({ success: false as const })),
      CloudflareService.fetchFacilityUsagesFromD1().catch(() => ({ success: false as const })),
    ]);

    const hasKeys = (obj: any): boolean =>
      Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);

    if (workersRes.success && Array.isArray(workersRes.workers)) {
      StorageService.saveWorkers(workersRes.workers);
      const currentAuth = StorageService.getAuthUser();
      if (currentAuth?.isWorkerSession && currentAuth.workerId) {
        const selfWorker = workersRes.workers.find((w) => w.id === currentAuth.workerId);
        if (selfWorker) {
          StorageService.saveAuthUser({
            ...currentAuth,
            workerRole: selfWorker.role || currentAuth.workerRole,
            branchId: selfWorker.branchId,
            branchName: selfWorker.branchName,
            departmentIds: selfWorker.departmentIds || [],
            defaultAttendantId: selfWorker.defaultAttendantId,
            defaultAttendantName: selfWorker.defaultAttendantName,
            workerPermissions: hasKeys(selfWorker.orderPermissions)
              ? selfWorker.orderPermissions
              : currentAuth.workerPermissions,
            guestPermissions: hasKeys(selfWorker.guestPermissions)
              ? selfWorker.guestPermissions
              : currentAuth.guestPermissions,
            allowedPages: hasKeys(selfWorker.allowedPages)
              ? selfWorker.allowedPages
              : currentAuth.allowedPages,
            qrPermissions: hasKeys(selfWorker.qrPermissions)
              ? selfWorker.qrPermissions
              : currentAuth.qrPermissions,
          });
        }
      }
    }
    if (branchesRes.success && Array.isArray(branchesRes.branches)) {
      StorageService.saveBranches(branchesRes.branches);
    }
    const activeBranchId = StorageService.getActiveBranchId();
    const isSecondaryBranch = Boolean(activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all');
    if (deptsRes.success && Array.isArray(deptsRes.departments) && !isSecondaryBranch) {
      StorageService.saveDepartments(deptsRes.departments);
    }
    const deletedCatSet = new Set(
      StorageService.getDeletedMenuCategoryIds().map((x) => String(x || '').trim().toLowerCase())
    );
    const deletedMenuItemSet = new Set(
      StorageService.getDeletedMenuItemIds().map((x) => String(x || '').trim().toLowerCase())
    );
    const deletedRoomSet = new Set(
      StorageService.getDeletedRoomIds().map((x) => String(x || '').trim().toLowerCase())
    );
    const deletedOrderSet = new Set(
      StorageService.getDeletedOrderIds().map((x) => String(x || '').trim().toLowerCase())
    );
    const deletedFacSet = new Set(
      StorageService.getDeletedFacilityIds().map((x) => String(x || '').trim().toLowerCase())
    );
    const deletedFacUsageSet = new Set(
      StorageService.getDeletedFacilityUsageIds().map((x) => String(x || '').trim().toLowerCase())
    );

    if (menuRes.success) {
      if (Array.isArray(menuRes.categories) && menuRes.categories.length > 0 && !isSecondaryBranch) {
        StorageService.saveMenuCategories(
          menuRes.categories.filter((c: any) => c && c.id && !deletedCatSet.has(String(c.id).trim().toLowerCase()))
        );
      }
      if (Array.isArray(menuRes.items)) {
        StorageService.saveMenuItems(
          menuRes.items.filter(
            (m: any) =>
              m &&
              m.id &&
              !deletedMenuItemSet.has(String(m.id).trim().toLowerCase()) &&
              (!isSecondaryBranch || m.branchId === activeBranchId)
          )
        );
      }
    }
    if (roomsRes.success && Array.isArray(roomsRes.rooms)) {
      const branchRooms = roomsRes.rooms.filter(
        (r: any) =>
          r &&
          r.id &&
          !deletedRoomSet.has(String(r.id).trim().toLowerCase()) &&
          (!isSecondaryBranch || r.branchId === activeBranchId)
      );
      if (!isSecondaryBranch || branchRooms.length > 0) {
        StorageService.saveBusinessRooms(branchRooms);
      }
    }
    if (ordersRes.success && Array.isArray(ordersRes.orders)) {
      StorageService.saveOrders(
        ordersRes.orders.filter(
          (o: any) =>
            o &&
            o.id &&
            !deletedOrderSet.has(String(o.id).trim().toLowerCase()) &&
            (!isSecondaryBranch || o.branchId === activeBranchId)
        )
      );
    }
    if (liveRes.success && Array.isArray(liveRes.notifications) && !isSecondaryBranch) {
      StorageService.saveOrderNotifications(
        liveRes.notifications.filter((n: any) => !n?.orderId || !deletedOrderSet.has(String(n.orderId).trim().toLowerCase()))
      );
    }
    if (facRes.success && Array.isArray(facRes.facilities)) {
      const branchFacs = facRes.facilities.filter(
        (f: any) =>
          f &&
          f.id &&
          !deletedFacSet.has(String(f.id).trim().toLowerCase()) &&
          (!isSecondaryBranch || f.branchId === activeBranchId)
      );
      if (!isSecondaryBranch || branchFacs.length > 0) {
        StorageService.saveHotelFacilities(branchFacs);
      }
    }
    if (facUsageRes.success && Array.isArray(facUsageRes.usages)) {
      const branchUsages = facUsageRes.usages.filter(
        (u: any) =>
          u &&
          u.id &&
          !deletedFacUsageSet.has(String(u.id).trim().toLowerCase()) &&
          (!isSecondaryBranch || u.branchId === activeBranchId)
      );
      if (!isSecondaryBranch || branchUsages.length > 0) {
        StorageService.saveFacilityUsages(branchUsages);
      }
    }

    const ctx = StorageService.getActiveActorContext();
    const ap = ctx.allowedPages;
    const needsExtraPagesData = Boolean(
      ap.stock || ap.sales || ap.services || ap.qrHosting || ap.receipts || ap.customers || ap.expense || ap.debts || ap.report || ap.shoppingList || ap.sectorWorkspace || ap.workers
    );
    if (needsExtraPagesData) {
      const pagesRes = await CloudflareService.fetchWorkerPagesData().catch(() => ({ success: false as const }));
      if (pagesRes.success && pagesRes.pagesData) {
        StorageService.applyWorkerPagesData(pagesRes.pagesData);
      }
    }

    if (typeof window !== 'undefined') {
      const latestAuth = StorageService.getAuthUser();
      if (latestAuth) {
        window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: latestAuth }));
      }
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
  },

  async saveAndSyncUser(
    user: BrivuUser,
    session?: BrivuAuthSession,
    meta?: { ownerSubscription?: any; ownerTrialInfo?: any; businessProfile?: any }
  ): Promise<BrivuUser> {
    const cleanEmail = (user.email || '').toLowerCase().trim();
    const isAssignedAdmin = Boolean(user.isAssignedAdmin && user.businessOwnerEmail);
    const storageOwnerEmail = isAssignedAdmin
      ? String(user.businessOwnerEmail || '').toLowerCase().trim()
      : cleanEmail;

    const cleanUser: BrivuUser = {
      ...user,
      email: cleanEmail,
      id: user.id || cleanEmail,
      provider: user.provider || 'google',
      ...(storageOwnerEmail && isAssignedAdmin ? { businessOwnerEmail: storageOwnerEmail } : {}),
    };

    if (storageOwnerEmail) {
      StorageService.switchUserSession(storageOwnerEmail);
    }

    StorageService.saveAuthUser(cleanUser);
    if (session) {
      StorageService.saveAuthSession(session);
      lastSessionCheckAt = Date.now();
    }

    if (!isAssignedAdmin && cleanUser.trialInfo?.trialStartedAt) {
      StorageService.syncServerInstallDate(cleanUser.trialInfo.trialStartedAt);
    }

    const lockedBranchId =
      (cleanUser.isBranchAccount || session?.adminMemberId?.startsWith('branch:')) &&
      cleanUser.branchId &&
      cleanUser.branchId !== 'all' &&
      cleanUser.branchId !== 'main'
        ? String(cleanUser.branchId).trim()
        : '';
    if (lockedBranchId) {
      StorageService.setActiveBranchId(lockedBranchId);
    }

    if (isAssignedAdmin && (meta?.ownerSubscription || meta?.ownerTrialInfo)) {
      StorageService.applyOwnerSubscriptionForWorker(meta?.ownerSubscription, meta?.ownerTrialInfo);
    } else if (
      !isAssignedAdmin &&
      (cleanUser.subscriptionStatus === 'active' || cleanUser.trialInfo?.isSubscribed)
    ) {
      const tier = normalizeSubscriptionTier(
        cleanUser.subscriptionTier || cleanUser.trialInfo?.subscriptionTier
      );
      const rawExp =
        cleanUser.subscriptionExpiresAt || cleanUser.trialInfo?.subscriptionExpiresAt;
      const expMs = rawExp ? Date.parse(rawExp) : NaN;
      const hasValidExp = Number.isFinite(expMs) && expMs > Date.now();
      if (hasValidExp || cleanUser.trialInfo?.isSubscribed || cleanUser.subscriptionStatus === 'active') {
        const planName =
          tier === 'enterprise'
            ? 'Briivu Enterprise'
            : tier === 'growth'
            ? 'Briivu Growth'
            : 'Briivu Basic';
        const existingSub = StorageService.getSubscription();
        StorageService.saveSubscription({
          tierId: tier,
          planId: existingSub?.planId || '1-month',
          planName,
          status: 'active',
          price: existingSub?.price ?? 0,
          formattedPrice: existingSub?.formattedPrice || '',
          startDate:
            existingSub?.startDate ||
            cleanUser.trialInfo?.trialStartedAt ||
            new Date().toISOString(),
          expiresAt: hasValidExp
            ? rawExp!
            : new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString(),
          isGooglePlay: existingSub?.isGooglePlay,
        });
      }
    }

    if (meta?.businessProfile) {
      const currentProf = StorageService.getProfile();
      StorageService.saveProfile({
        ...currentProf,
        businessType: meta.businessProfile.business_type || currentProf.businessType,
        name: lockedBranchId
          ? currentProf.name || cleanUser.branchName || meta.businessProfile.business_name || ''
          : meta.businessProfile.business_name || currentProf.name || cleanUser.name || '',
        phone: meta.businessProfile.phone || currentProf.phone || '',
        address: meta.businessProfile.address || currentProf.address || '',
        currency: meta.businessProfile.currency || currentProf.currency || 'UGX',
        email: storageOwnerEmail || currentProf.email || cleanEmail,
        logo: meta.businessProfile.logo_url || currentProf.logo,
      });
    } else if (storageOwnerEmail) {
      const profile = StorageService.getProfile();
      if (!profile.email || profile.email !== storageOwnerEmail) {
        StorageService.saveProfile({
          ...profile,
          email: storageOwnerEmail,
          name: profile.name || cleanUser.name || storageOwnerEmail.split('@')[0],
        });
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: cleanUser }));
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
      window.dispatchEvent(new CustomEvent('brivu_data_restored'));
    }

    // Run cloud hydration on login
    if (storageOwnerEmail) {
      const hydrateOwnerBackupAndLiveTables = async () => {
        try {
          const pullRes = await CloudflareService.pullFromCloudflare(storageOwnerEmail);
          if (StorageService.getAuthSession()?.sessionToken) {
            const [menuRes, roomsRes, branchRes, deptRes, facRes, facUsageRes, workersRes, ordersRes] = await Promise.all([
              CloudflareService.fetchMenu().catch(() => ({ success: false as const })),
              CloudflareService.fetchRooms().catch(() => ({ success: false as const })),
              CloudflareService.fetchBranches().catch(() => ({ success: false as const })),
              CloudflareService.fetchDepartments().catch(() => ({ success: false as const })),
              CloudflareService.fetchFacilitiesFromD1().catch(() => ({ success: false as const })),
              CloudflareService.fetchFacilityUsagesFromD1().catch(() => ({ success: false as const })),
              isAssignedAdmin ? CloudflareService.fetchWorkers().catch(() => ({ success: false as const })) : Promise.resolve({ success: false as const }),
              isAssignedAdmin ? CloudflareService.fetchOrdersFromD1().catch(() => ({ success: false as const })) : Promise.resolve({ success: false as const }),
            ]);
            const deletedCatSet = new Set(
              StorageService.getDeletedMenuCategoryIds().map((x) => String(x || '').trim().toLowerCase())
            );
            const deletedItemSet = new Set(
              StorageService.getDeletedMenuItemIds().map((x) => String(x || '').trim().toLowerCase())
            );
            const deletedRoomSet = new Set(
              StorageService.getDeletedRoomIds().map((x) => String(x || '').trim().toLowerCase())
            );
            const deletedFacSet = new Set(
              StorageService.getDeletedFacilityIds().map((x) => String(x || '').trim().toLowerCase())
            );
            const deletedFacUsageSet = new Set(
              StorageService.getDeletedFacilityUsageIds().map((x) => String(x || '').trim().toLowerCase())
            );

            const activeBr = StorageService.getActiveBranchId();
            const isSecBr = Boolean(activeBr && activeBr !== 'main' && activeBr !== 'all');
            if (menuRes.success) {
              if (Array.isArray(menuRes.categories) && menuRes.categories.length > 0 && !isSecBr) {
                StorageService.saveMenuCategories(
                  menuRes.categories.filter((c: any) => c && c.id && !deletedCatSet.has(String(c.id).trim().toLowerCase()))
                );
              }
              if (Array.isArray(menuRes.items) && menuRes.items.length > 0) {
                const branchMenuItems = menuRes.items.filter(
                  (m: any) =>
                    m &&
                    m.id &&
                    !deletedItemSet.has(String(m.id).trim().toLowerCase()) &&
                    (!isSecBr || m.branchId === activeBr)
                );
                if (!isSecBr || branchMenuItems.length > 0) {
                  StorageService.saveMenuItems(branchMenuItems);
                }
              }
            }
            if (roomsRes.success && Array.isArray(roomsRes.rooms) && roomsRes.rooms.length > 0) {
              const branchRooms = roomsRes.rooms.filter(
                (r: any) =>
                  r &&
                  r.id &&
                  !deletedRoomSet.has(String(r.id).trim().toLowerCase()) &&
                  (!isSecBr || r.branchId === activeBr)
              );
              if (!isSecBr || branchRooms.length > 0) {
                StorageService.saveBusinessRooms(branchRooms);
              }
            }
            if (branchRes.success && Array.isArray(branchRes.branches) && branchRes.branches.length > 0) {
              StorageService.saveBranches(branchRes.branches);
            }
            if (deptRes.success && Array.isArray(deptRes.departments) && deptRes.departments.length > 0 && !isSecBr) {
              StorageService.saveDepartments(deptRes.departments);
            }
            if (workersRes.success && Array.isArray((workersRes as any).workers)) {
              StorageService.saveWorkers((workersRes as any).workers);
            }
            if (ordersRes.success && Array.isArray((ordersRes as any).orders)) {
              const delOrderSet = new Set(StorageService.getDeletedOrderIds().map((x) => String(x || '').trim().toLowerCase()));
              const branchOrders = (ordersRes as any).orders.filter(
                (o: any) =>
                  o &&
                  o.id &&
                  !delOrderSet.has(String(o.id).trim().toLowerCase()) &&
                  (!isSecBr || o.branchId === activeBr)
              );
              if (!isSecBr || branchOrders.length > 0) {
                StorageService.saveOrders(branchOrders);
              }
            }
            if (facRes.success && Array.isArray(facRes.facilities)) {
              const facMap = new Map(
                StorageService.getHotelFacilities()
                  .filter((f) => f && f.id && !deletedFacSet.has(String(f.id).trim().toLowerCase()))
                  .map((f) => [f.id, f])
              );
              for (const f of facRes.facilities) {
                if (!f || !f.id || deletedFacSet.has(String(f.id).trim().toLowerCase())) continue;
                if (isSecBr && f.branchId !== activeBr) continue;
                const prev = facMap.get(f.id);
                const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : -1;
                const incTs = f?.updatedAt ? new Date(f.updatedAt).getTime() : 0;
                if (!prev || incTs >= prevTs) facMap.set(f.id, f);
              }
              if (!isSecBr || facMap.size > 0) {
                StorageService.saveHotelFacilities(Array.from(facMap.values()));
              }
            }
            if (facUsageRes.success && Array.isArray(facUsageRes.usages)) {
              const uMap = new Map(
                StorageService.getFacilityUsages()
                  .filter((u) => u && u.id && !deletedFacUsageSet.has(String(u.id).trim().toLowerCase()))
                  .map((u) => [u.id, u])
              );
              for (const u of facUsageRes.usages) {
                if (!u || !u.id || deletedFacUsageSet.has(String(u.id).trim().toLowerCase())) continue;
                if (isSecBr && u.branchId !== activeBr) continue;
                const prev = uMap.get(u.id);
                const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : -1;
                const incTs = u?.updatedAt ? new Date(u.updatedAt).getTime() : 0;
                if (!prev || incTs >= prevTs) uMap.set(u.id, u);
              }
              if (!isSecBr || uMap.size > 0) {
                StorageService.saveFacilityUsages(Array.from(uMap.values()));
              }
            }
          }
          if ((pullRes.success || StorageService.getMenuItems().length > 0) && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
            window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
            window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
            window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
            window.dispatchEvent(new CustomEvent('brivu_receipts_changed'));
            window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
            window.dispatchEvent(new CustomEvent('brivu_data_refreshed_menu'));
            window.dispatchEvent(new CustomEvent('brivu_data_restored'));
          }
        } catch (pullErr) {
          console.warn('Background cloud restore note on login:', pullErr);
        }
      };

      if (isAssignedAdmin) {
        await hydrateOwnerBackupAndLiveTables();
      } else {
        setTimeout(() => {
          void (async () => {
            const playCheck = await PlayBillingService.verifyAndSyncSubscriptionSilently(true).catch(() => ({
              active: StorageService.isSubscribed(),
              verifiedFromPlay: false,
            }));
            const syncSubRes = await CloudflareService.syncSubscriptionStatusToCloud({
              playVerifiedNoPurchase: playCheck.verifiedFromPlay && !playCheck.active,
            }).catch(() => null);

            const latestTrial = StorageService.getTrialStatus();
            const confirmedSubscribed = Boolean(
              playCheck.active ||
                latestTrial.subscribed ||
                syncSubRes?.isSubscribed ||
                syncSubRes?.trialInfo?.isSubscribed
            );

            const isGraceOver = Boolean(
              !confirmedSubscribed &&
                syncSubRes?.success === true &&
                syncSubRes?.gracePeriodExpired === true
            );

            if (isGraceOver) {
              await StorageService.purgeAllCloudData().catch(() => {});
              return;
            }

            if (
              !latestTrial.isExpired ||
              confirmedSubscribed ||
              cleanUser.subscriptionStatus === 'active' ||
              cleanUser.trialInfo?.isSubscribed
            ) {
              await hydrateOwnerBackupAndLiveTables();
              try {
                const syncRes = await CloudflareService.syncUserProfile(cleanUser, StorageService.getProfile());
                if (syncRes.success) {
                  const finalUser: BrivuUser = {
                    ...cleanUser,
                    syncedToCloudflare: true,
                    cloudflareStoredAt: new Date().toISOString(),
                  };
                  StorageService.saveAuthUser(finalUser);
                  CloudflareService.syncAllToCloudflare().catch(() => {});
                }
              } catch {}
            }
          })();
        }, 50);
      }
    }

    return cleanUser;
  },

  recordUserActivity(): void {
    lastUserActivityAt = Date.now();
  },

  /**
   * Checks Brivu session validity & sliding inactivity renewal without disrupting offline usage
   * or accidentally logging out sessions that are still valid on the server.
   */
  async validateSession(forceRemote = false): Promise<{
    valid: boolean;
    expired?: boolean;
    user: BrivuUser | null;
  }> {
    if (sessionValidationInFlight && !forceRemote) {
      return sessionValidationInFlight;
    }

    const runCheck = async (): Promise<{
      valid: boolean;
      expired?: boolean;
      user: BrivuUser | null;
    }> => {
      const user = StorageService.getAuthUser();
      const session = StorageService.getAuthSession();

      if (!session || !session.sessionToken) {
        return { valid: Boolean(user?.email), user };
      }

      const now = Date.now();
      const isLocallyPastExpiry = Boolean(session.expiresAt && now > session.expiresAt);
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

      if (isOffline) {
        if (isLocallyPastExpiry) {
          await this.signOut({ skipRemote: true, reason: 'expired' });
          return { valid: false, expired: true, user: null };
        }
        return { valid: Boolean(user?.email), user };
      }

      if (!forceRemote && !isLocallyPastExpiry && now - lastSessionCheckAt < 5 * 60 * 1000) {
        return { valid: Boolean(user?.email), user };
      }

      lastSessionCheckAt = now;
      const remote = await CloudflareService.validateBrivuSession(session.sessionToken);

      if (remote.valid && remote.user) {
        const mergedUser: BrivuUser = {
          ...user,
          ...remote.user,
          syncedToCloudflare: true,
        };
        StorageService.saveAuthUser(mergedUser);
        StorageService.saveAuthSession({
          ...session,
          sessionId: remote.sessionId || session.sessionId,
          expiresAt: remote.expiresAt || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
          userEmail: mergedUser.email,
        });
        if (mergedUser.isWorkerSession || mergedUser.isAssignedAdmin) {
          if (remote.worker && remote.worker.id) {
            StorageService.saveWorkers([remote.worker]);
          }
          if (remote.ownerSubscription || remote.ownerTrialInfo) {
            StorageService.applyOwnerSubscriptionForWorker(remote.ownerSubscription, remote.ownerTrialInfo);
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: mergedUser }));
            window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
            window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
          }
        }
        return { valid: true, user: mergedUser };
      }

      if (remote.expired) {
        await this.signOut({ skipRemote: true, reason: 'expired' });
        return { valid: false, expired: true, user: null };
      }

      // Offline / transient server issue -> keep local session intact unless already locally expired
      if (isLocallyPastExpiry) {
        await this.signOut({ skipRemote: true, reason: 'expired' });
        return { valid: false, expired: true, user: null };
      }
      return { valid: Boolean(user?.email), user };
    };

    const promise = runCheck().finally(() => {
      if (sessionValidationInFlight === promise) {
        sessionValidationInFlight = null;
      }
    });
    sessionValidationInFlight = promise;
    return promise;
  },

  startSessionMonitor(): () => void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return () => {};
    }

    const markActivity = () => {
      lastUserActivityAt = Date.now();
    };

    const handleRemoteExpired = () => {
      void this.validateSession(true).catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastUserActivityAt = Date.now();
        void this.validateSession(false).catch(() => {});
      }
    };

    const intervalId = window.setInterval(() => {
      const session = StorageService.getAuthSession();
      if (!session?.sessionToken) return;
      const now = Date.now();
      const recentlyActive = now - lastUserActivityAt < 12 * 60 * 1000;
      const approachingLocalExpiry = Boolean(session.expiresAt && session.expiresAt - now < 24 * 60 * 60 * 1000);
      if (document.visibilityState === 'visible' && (recentlyActive || approachingLocalExpiry)) {
        void this.validateSession(false).catch(() => {});
      }
    }, 10 * 60 * 1000);

    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('brivu_session_expired_remote', handleRemoteExpired);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('pointerdown', markActivity);
      window.removeEventListener('keydown', markActivity);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('brivu_session_expired_remote', handleRemoteExpired);
    };
  },

  async switchWorkspace(businessEmail: string): Promise<BrivuSignInResult> {
    const res = await CloudflareService.switchAdminWorkspace(businessEmail);
    if (!res.success || !res.user || !res.sessionToken) {
      return {
        success: false,
        message: res.message || 'Unable to switch workspace.',
      };
    }

    const session: BrivuAuthSession = {
      sessionToken: res.sessionToken,
      sessionId: res.sessionId,
      expiresAt: res.expiresAt || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
      userEmail: res.user.email,
    };

    const user = await this.saveAndSyncUser(res.user, session, {
      ownerSubscription: res.ownerSubscription,
      ownerTrialInfo: res.ownerTrialInfo,
      businessProfile: res.businessProfile,
    });
    return {
      success: true,
      user,
      message: res.message || `Switched workspace to ${businessEmail}`,
    };
  },

  async syncUserData(): Promise<{ success: boolean; message: string }> {
    const user = this.getCurrentUser();
    if (!user) {
      return { success: false, message: 'No signed-in user to sync' };
    }
    if (user.isWorkerSession && !user.isAssignedAdmin) {
      await this.hydrateWorkerWorkspace();
      return {
        success: true,
        message: 'Worker workspace & orders refreshed from server!',
      };
    }
    if (user.isAssignedAdmin && user.businessOwnerEmail) {
      const pullRes = await CloudflareService.pullFromCloudflare(user.businessOwnerEmail);
      const dataRes = StorageService.canAdminAdd() || StorageService.canAdminEdit() || StorageService.canAdminDelete()
        ? await CloudflareService.syncAllToCloudflare(undefined, { immediate: true })
        : { success: true, message: 'Refreshed owner workspace records.' };
      if (pullRes.success || dataRes.success) {
        return {
          success: true,
          message: 'Admin workspace synced with business account!',
        };
      }
      return {
        success: false,
        message: dataRes.message || pullRes.message || 'Cloud sync encountered an issue',
      };
    }
    if (!(await this.hasAuthAccess())) {
      return {
        success: false,
        message: 'Your 7-day free trial has ended. Subscribe to Basic to resume automatic cloud sync!',
      };
    }
    const profileRes = await CloudflareService.syncUserProfile(user, StorageService.getProfile());
    const dataRes = await CloudflareService.syncAllToCloudflare();

    if (profileRes.success || dataRes.success) {
      const updated = {
        ...user,
        syncedToCloudflare: true,
        cloudflareStoredAt: new Date().toISOString(),
      };
      StorageService.saveAuthUser(updated);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: updated }));
      }
      return {
        success: true,
        message: 'Profile & all app data securely synced online!',
      };
    }

    return {
      success: false,
      message: profileRes.message || dataRes.message || 'Cloud sync encountered an issue',
    };
  },

  async getActiveSessions(): Promise<{
    success: boolean;
    sessions: BrivuActiveSessionInfo[];
    message?: string;
  }> {
    const session = StorageService.getAuthSession();
    if (!session?.sessionToken) {
      return { success: false, sessions: [], message: 'Sign in to view active devices.' };
    }
    return CloudflareService.listActiveSessions(session.sessionToken);
  },

  async revokeDeviceSession(sessionId: string): Promise<{ success: boolean; message?: string }> {
    const session = StorageService.getAuthSession();
    if (!session?.sessionToken) {
      return { success: false, message: 'No active session.' };
    }
    const res = await CloudflareService.revokeSessionById(session.sessionToken, sessionId);
    if (res.success && res.isCurrent) {
      await this.signOut({ skipRemote: true, reason: 'manual' });
    }
    return { success: res.success, message: res.message };
  },

  async signOutOtherDevices(): Promise<{ success: boolean; revokedCount: number }> {
    const session = StorageService.getAuthSession();
    if (!session?.sessionToken) {
      return { success: false, revokedCount: 0 };
    }
    const res = await CloudflareService.logoutBrivuSession(session.sessionToken, { allOtherDevices: true });
    return { success: res.ok, revokedCount: res.revokedCount || 0 };
  },

  async signOut(options?: { skipRemote?: boolean; reason?: 'manual' | 'expired' }): Promise<void> {
    const session = StorageService.getAuthSession();
    const sessionToken = session?.sessionToken;
    lastSessionCheckAt = 0;

    // Flush any pending cloud sync BEFORE wiping session credentials so newly saved More Features / stock / receipts are saved to cloud
    if (!options?.skipRemote && options?.reason !== 'expired' && sessionToken && CloudflareService.shouldAutoSyncData()) {
      await Promise.race([
        CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => null),
        new Promise<void>((resolve) => setTimeout(resolve, 3500)),
      ]);
    }

    // Clear local session and update UI immediately so sign-out feels instant
    StorageService.clearAuthUser();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: null }));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
      if (options?.reason === 'expired') {
        window.dispatchEvent(
          new CustomEvent('brivu_auth_expired', {
            detail: { message: 'Your Briivu session expired after inactivity. Please sign in again.' },
          })
        );
      }
    }

    // Immediately invalidate server session (awaited with keepalive so reloads never drop it)
    if (!options?.skipRemote && sessionToken) {
      await CloudflareService.logoutBrivuSession(sessionToken).catch(() => {});
    }

    if (Capacitor.isNativePlatform()) {
      void BrivuAuthPlugin.signOut().catch(() => {});
    } else if (typeof window !== 'undefined' && (window as any).google?.accounts?.id) {
      try {
        (window as any).google.accounts.id.disableAutoSelect();
      } catch {}
    }
  },
};
