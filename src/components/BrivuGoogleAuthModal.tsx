import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  LogOut,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Mail,
  User as UserIcon,
  Lock,
  Sparkles,
  Eye,
  EyeOff,
  KeyRound,
  Smartphone,
  Building2,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { ActiveScreen, BrivuUser, BrivuActiveSessionInfo } from '../types';
import { BrivuAuthService } from '../services/brivuAuthService';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { PlayBillingService } from '../services/playBillingService';

interface BrivuGoogleAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserChange: (user: BrivuUser | null) => void;
  onNavigate?: (screen: ActiveScreen) => void;
  initialNotice?: string | null;
  openSignInDirectly?: boolean;
}

type AuthTabMode = 'login' | 'signup' | 'worker';

export const BrivuGoogleAuthModal: React.FC<BrivuGoogleAuthModalProps> = ({
  isOpen,
  onClose,
  onUserChange,
  onNavigate,
  initialNotice = null,
  openSignInDirectly = false,
}) => {
  const [user, setUser] = useState<BrivuUser | null>(() => BrivuAuthService.getCurrentUser());
  const [authTab, setAuthTab] = useState<AuthTabMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const [error, setError] = useState<string | null>(initialNotice);
  const [needsPasswordSetupEmail, setNeedsPasswordSetupEmail] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showWebFallbackButton, setShowWebFallbackButton] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [trialStatus, setTrialStatus] = useState(() => StorageService.getTrialStatus());
  const [isRestoringPlay, setIsRestoringPlay] = useState(false);
  const [showExpiredSignIn, setShowExpiredSignIn] = useState(false);

  // Signed-in backup password & multi-device sessions state
  const [isSettingBackupPassword, setIsSettingBackupPassword] = useState(false);
  const [backupPassword, setBackupPassword] = useState('');
  const [showBackupPassword, setShowBackupPassword] = useState(false);
  const [isSavingBackupPassword, setIsSavingBackupPassword] = useState(false);
  const [activeSessions, setActiveSessions] = useState<BrivuActiveSessionInfo[]>([]);
  const [showDevicesPanel, setShowDevicesPanel] = useState(false);
  const [isLoadingDevices, setIsLoadingDevices] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

  // Worker & Admin Workspace Login state
  const [workerAuthMethod, setWorkerAuthMethod] = useState<'password' | 'pin'>('password');
  const [workerPin, setWorkerPin] = useState('');
  const [workerWorkspaces, setWorkerWorkspaces] = useState<Array<{ businessEmail: string; workerName: string; role: string }>>([]);
  const [selectedBusinessEmail, setSelectedBusinessEmail] = useState('');
  const [switchingWorkspaceEmail, setSwitchingWorkspaceEmail] = useState<string | null>(null);

  // Forgot Password / Brevo Reset Code state
  const [forgotPasswordMode, setForgotPasswordMode] = useState<'none' | 'request' | 'verify'>('none');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [isResetLoading, setIsResetLoading] = useState(false);

  const webButtonRef = useRef<HTMLDivElement | null>(null);
  const isBusy = isEmailLoading || isGoogleLoading || isSyncing || isSavingBackupPassword || isRestoringPlay || isResetLoading;

  useEffect(() => {
    if (isOpen) {
      const currentUser = BrivuAuthService.getCurrentUser();
      setUser(currentUser);
      const latestTrial = StorageService.getTrialStatus();
      setTrialStatus(latestTrial);
      setError(initialNotice || null);
      setStatusMessage(null);
      setNeedsPasswordSetupEmail(null);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setBackupPassword('');
      setIsSettingBackupPassword(false);
      setShowDevicesPanel(false);
      setActiveSessions([]);
      setImgError(false);
      setShowExpiredSignIn(Boolean(openSignInDirectly));
      setWorkerPin('');
      setWorkerWorkspaces([]);
      setSelectedBusinessEmail('');
      setForgotPasswordMode('none');
      setResetCode('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowWebFallbackButton(!Capacitor.isNativePlatform());

      if (currentUser && !currentUser.isWorkerSession) {
        setIsLoadingDevices(true);
        BrivuAuthService.getActiveSessions()
          .then((res) => {
            if (res.success) {
              setActiveSessions(res.sessions);
            }
          })
          .finally(() => setIsLoadingDevices(false));
      }

      if (latestTrial.isExpired && !latestTrial.subscribed && PlayBillingService.isAndroid()) {
        PlayBillingService.syncActiveSubscriptionSilently(true)
          .then((restored) => {
            if (restored) {
              setTrialStatus(StorageService.getTrialStatus());
              setStatusMessage('Active Google Play Basic subscription verified!');
            }
          })
          .catch(() => {});
      }
    }
  }, [isOpen, initialNotice, openSignInDirectly]);

  useEffect(() => {
    setImgError(false);
  }, [user?.profilePictureUrl]);

  useEffect(() => {
    const handleAuthChanged = (e: any) => {
      const updatedUser = e?.detail ?? BrivuAuthService.getCurrentUser();
      setUser(updatedUser || null);
    };
    const handleSubscriptionOrRefresh = () => {
      setTrialStatus(StorageService.getTrialStatus());
    };
    window.addEventListener('brivu_auth_changed', handleAuthChanged);
    window.addEventListener('brivu_subscription_changed', handleSubscriptionOrRefresh);
    window.addEventListener('brivu_data_refreshed', handleSubscriptionOrRefresh);
    window.addEventListener('storage', handleSubscriptionOrRefresh);
    return () => {
      window.removeEventListener('brivu_auth_changed', handleAuthChanged);
      window.removeEventListener('brivu_subscription_changed', handleSubscriptionOrRefresh);
      window.removeEventListener('brivu_data_refreshed', handleSubscriptionOrRefresh);
      window.removeEventListener('storage', handleSubscriptionOrRefresh);
    };
  }, []);

  useEffect(() => {
    if (!isOpen || user || !showWebFallbackButton || Capacitor.isNativePlatform() || !webButtonRef.current) {
      return;
    }
    let active = true;
    BrivuAuthService.renderWebGoogleButton(webButtonRef.current, (res) => {
      if (!active) return;
      setIsGoogleLoading(false);
      if (res.success && res.user) {
        setUser(res.user);
        setStatusMessage(res.message || 'Signed in with Google.');
        onUserChange(res.user);
      } else if (!res.cancelled && res.message) {
        setError(res.message);
      }
    }).then((renderRes) => {
      if (!active) return;
      if (!renderRes.rendered && renderRes.error) {
        setShowWebFallbackButton(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, user, showWebFallbackButton, showExpiredSignIn, onUserChange]);

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    if (authTab === 'signup') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (confirmPassword !== password) {
        setError('Passwords do not match.');
        return;
      }
    }

    setIsEmailLoading(true);
    setError(null);
    setStatusMessage(null);
    setNeedsPasswordSetupEmail(null);

    try {
      const res =
        authTab === 'signup'
          ? await BrivuAuthService.registerWithEmailPassword(cleanEmail, password, fullName.trim() || undefined)
          : await BrivuAuthService.loginWithEmailPassword(
              cleanEmail,
              password,
              selectedBusinessEmail || undefined
            );

      if (res.success && res.user) {
        setUser(res.user);
        onUserChange(res.user);
        setStatusMessage(res.message || 'Signed in successfully!');
        onClose();
      } else if (res.multipleWorkspaces && Array.isArray(res.workspaces) && res.workspaces.length > 0) {
        setWorkerWorkspaces(res.workspaces);
        if (!selectedBusinessEmail) {
          setSelectedBusinessEmail(res.workspaces[0].businessEmail);
        }
        setError(res.message || 'Select which business workspace you belong to.');
      } else if (res.needsPasswordSetup) {
        setNeedsPasswordSetupEmail(cleanEmail);
        setError(res.message || 'This email was created with Google Login and has no password yet.');
      } else if (res.alreadyExists) {
        setError(res.message || 'An account with this email already exists.');
        setAuthTab('login');
      } else {
        setError(res.message || (authTab === 'signup' ? 'Could not create account.' : 'Invalid email or password.'));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to complete authentication.');
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleContinueWithGoogle = async () => {
    if (isBusy) return;
    setIsGoogleLoading(true);
    setError(null);
    setStatusMessage(null);
    setNeedsPasswordSetupEmail(null);
    try {
      const res = await BrivuAuthService.signInWithGoogle();
      if (res.success && res.user) {
        setUser(res.user);
        onUserChange(res.user);
        setStatusMessage(res.message || 'Signed in with Google successfully!');
        onClose();
      } else if (res.cancelled) {
        setStatusMessage(null);
      } else if (res.needsWebButtonFallback) {
        setShowWebFallbackButton(true);
        setError(res.message || 'Use the Google Sign-In button below to select your account.');
      } else {
        setError(res.message || 'Could not complete Google Sign-In.');
      }
    } catch (err: any) {
      setError(err?.message || 'Error starting Google Sign-In');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleWorkerLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Please enter your assigned staff email address.');
      return;
    }

    if (workerAuthMethod === 'password' && !password) {
      setError('Please enter your staff password.');
      return;
    }
    if (workerAuthMethod === 'pin' && !workerPin.trim()) {
      setError('Please enter your staff quick PIN.');
      return;
    }

    setIsEmailLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await BrivuAuthService.loginWorker({
        email: cleanEmail,
        password: workerAuthMethod === 'password' ? password : undefined,
        pin: workerAuthMethod === 'pin' ? workerPin.trim() : undefined,
        businessEmail: selectedBusinessEmail || undefined,
      });

      if (res.success && res.user) {
        setUser(res.user);
        onUserChange(res.user);
        setStatusMessage(res.message || 'Signed in to Worker Mode!');
        onClose();
      } else if (res.multipleWorkspaces && Array.isArray(res.workspaces) && res.workspaces.length > 0) {
        setWorkerWorkspaces(res.workspaces);
        setSelectedBusinessEmail(res.workspaces[0].businessEmail);
        setError('Multiple businesses match this staff email. Choose your workplace below and sign in again.');
      } else {
        setError(res.message || 'Invalid worker credentials or suspended account.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in to Worker Mode.');
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Please enter your account email address.');
      return;
    }
    setIsResetLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await CloudflareService.requestPasswordReset(cleanEmail);
      if (res.success) {
        setForgotPasswordMode('verify');
        setStatusMessage(res.message || `A 6-digit password reset code was sent to ${cleanEmail}.`);
      } else {
        setError(res.message || 'Could not send reset code.');
      }
    } finally {
      setIsResetLoading(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = resetCode.trim();
    if (!cleanCode || cleanCode.length < 4) {
      setError('Please enter the 6-digit reset code from your email.');
      return;
    }
    if (resetNewPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsResetLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await CloudflareService.confirmPasswordReset(cleanEmail, cleanCode, resetNewPassword);
      if (res.success) {
        setForgotPasswordMode('none');
        setResetCode('');
        setResetNewPassword('');
        setResetConfirmPassword('');
        setPassword('');
        setAuthTab('login');
        setStatusMessage(res.message || 'Password updated! Sign in with your new password.');
      } else {
        setError(res.message || 'Invalid or expired reset code.');
      }
    } finally {
      setIsResetLoading(false);
    }
  };

  const handleSaveBackupPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isBusy) return;
    if (backupPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setIsSavingBackupPassword(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await BrivuAuthService.setAccountPassword(backupPassword);
      if (res.success) {
        if (res.user) {
          setUser(res.user);
          onUserChange(res.user);
        }
        setBackupPassword('');
        setIsSettingBackupPassword(false);
        setStatusMessage(res.message);
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not save backup password.');
    } finally {
      setIsSavingBackupPassword(false);
    }
  };

  const handleManualSync = async () => {
    if (!user || isBusy) return;
    setIsSyncing(true);
    setError(null);
    setStatusMessage(
      user.isAssignedAdmin
        ? `Syncing business files & records for ${user.businessOwnerEmail || user.email}...`
        : user.isWorkerSession
        ? 'Refreshing Worker Mode orders, menu, rooms & permissions...'
        : 'Syncing user profile, email & data online...'
    );
    try {
      if (user.isWorkerSession && !user.isAssignedAdmin) {
        await BrivuAuthService.hydrateWorkerWorkspace();
        setStatusMessage('Worker workspace synced with latest live orders.');
        return;
      }
      const res = await BrivuAuthService.syncUserData();
      if (res.success) {
        const refreshed = BrivuAuthService.getCurrentUser();
        setUser(refreshed);
        onUserChange(refreshed);
        setStatusMessage(res.message);
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      setError(err?.message || 'Sync error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSwitchWorkspace = async (targetBusinessEmail: string) => {
    if (!user || isBusy || switchingWorkspaceEmail) return;
    setSwitchingWorkspaceEmail(targetBusinessEmail);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await BrivuAuthService.switchWorkspace(targetBusinessEmail);
      if (res.success && res.user) {
        setUser(res.user);
        onUserChange(res.user);
        setStatusMessage(res.message || `Switched to ${targetBusinessEmail}`);
      } else {
        setError(res.message || 'Unable to switch workspace.');
      }
    } finally {
      setSwitchingWorkspaceEmail(null);
    }
  };

  const handleSignOut = async () => {
    setIsGoogleLoading(true);
    try {
      await BrivuAuthService.signOut();
      setUser(null);
      onUserChange(null);
      onClose();
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleRevokeDevice = async (sessionId: string) => {
    if (isBusy || revokingSessionId) return;
    setRevokingSessionId(sessionId);
    setError(null);
    try {
      const res = await BrivuAuthService.revokeDeviceSession(sessionId);
      if (res.success) {
        setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
        setStatusMessage('Device signed out.');
      } else if (res.message) {
        setError(res.message);
      }
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleSignOutOtherDevices = async () => {
    if (isBusy || revokingSessionId) return;
    setRevokingSessionId('others');
    setError(null);
    try {
      const res = await BrivuAuthService.signOutOtherDevices();
      if (res.success) {
        setActiveSessions((prev) => prev.filter((s) => s.isCurrent));
        setStatusMessage(
          res.revokedCount > 0
            ? `Signed out ${res.revokedCount} other device${res.revokedCount === 1 ? '' : 's'}.`
            : 'Only this device is currently signed in.'
        );
      } else {
        setError('Could not sign out other devices right now.');
      }
    } finally {
      setRevokingSessionId(null);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[999999] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 999999,
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] flex flex-col my-auto bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center border border-white/10">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-tight">Briivu Account</h3>
              <p className="text-[11px] text-slate-300 font-medium">
                {user
                  ? user.isAssignedAdmin
                    ? `Admin Access · ${user.businessOwnerEmail || user.email}`
                    : user.isWorkerSession
                    ? 'Worker Mode Session'
                    : 'Account & Cloud Backup'
                  : authTab === 'signup'
                  ? 'Create account or link Google email'
                  : authTab === 'worker'
                  ? 'Staff & Admin Device Sign-In'
                  : 'Sign in with Email or Google'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 -mr-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 space-y-2 text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div className="flex-1 break-words leading-relaxed">{error}</div>
              </div>
              {needsPasswordSetupEmail && (
                <button
                  type="button"
                  onClick={() => {
                    setEmail(needsPasswordSetupEmail);
                    setAuthTab('signup');
                    setError(null);
                    setNeedsPasswordSetupEmail(null);
                    setStatusMessage(
                      `Enter a new password for ${needsPasswordSetupEmail} to unlock Email & Password login with all your existing Google data.`
                    );
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition cursor-pointer"
                >
                  Set Password for {needsPasswordSetupEmail}
                </button>
              )}
            </div>
          )}

          {statusMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <div className="flex-1 leading-relaxed">{statusMessage}</div>
            </div>
          )}

          {user ? (
            <div className="space-y-4">
              {/* Signed In User Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center gap-3.5">
                {user.profilePictureUrl && !imgError ? (
                  <img
                    src={user.profilePictureUrl}
                    alt={user.name || user.email}
                    onError={() => setImgError(true)}
                    className="w-12 h-12 rounded-2xl object-contain border border-slate-200 dark:border-slate-600 shadow-sm shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-lg shadow-sm shrink-0">
                    {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {user.name || user.email.split('@')[0] || 'Briivu User'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{user.email}</span>
                  </div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                    {user.isAssignedAdmin
                      ? `Admin (${user.adminRole?.name || 'Admin'}) · Managing ${user.businessOwnerEmail || user.email}`
                      : user.isWorkerSession
                      ? `Worker Mode · ${user.workerRole || 'Staff'}${user.branchName ? ` · ${user.branchName}` : ''}`
                      : user.hasPassword && user.hasGoogleLinked
                      ? 'Google & Password access linked'
                      : user.provider === 'email' || user.hasPassword
                      ? 'Email & Password active'
                      : 'Google account active'}
                  </div>
                </div>
              </div>

              {!user.isWorkerSession && !user.isAssignedAdmin && trialStatus.isExpired && !trialStatus.subscribed && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-2.5">
                  <div className="text-xs font-black text-amber-950 dark:text-amber-100">
                    7-Day Free Trial Ended — Cloud Backup Paused
                  </div>
                  <p className="text-[11px] text-amber-900/90 dark:text-amber-200/80 leading-relaxed">
                    Your account is signed in and ready to subscribe. Activate a Basic plan to resume automatic cloud backup and live QR page hosting.
                  </p>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('upgrade');
                      }}
                      className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md transition active:scale-[0.98] cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Subscribe to Basic Plan</span>
                    </button>
                  )}
                </div>
              )}

              {Array.isArray(user.availableAdminWorkspaces) && user.availableAdminWorkspaces.length > 1 && (
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
                    <Building2 className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                    <span>Switch Business Workspace</span>
                  </div>
                  <div className="space-y-1.5">
                    {user.availableAdminWorkspaces.map((ws) => {
                      const activeOwner = String(user.businessOwnerEmail || user.email || '').trim().toLowerCase();
                      const isCurrent = activeOwner === String(ws.businessEmail || '').trim().toLowerCase();
                      return (
                        <button
                          key={ws.businessEmail}
                          type="button"
                          disabled={isCurrent || switchingWorkspaceEmail !== null}
                          onClick={() => handleSwitchWorkspace(ws.businessEmail)}
                          className={`w-full px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                            isCurrent
                              ? 'bg-white dark:bg-slate-900 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300 font-extrabold'
                              : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400 font-bold'
                          }`}
                        >
                          <span className="truncate">
                            {ws.businessEmail} · {ws.adminRoleName || 'Admin'}
                          </span>
                          <span className="text-[10px] shrink-0">
                            {switchingWorkspaceEmail === ws.businessEmail
                              ? 'Switching...'
                              : isCurrent
                              ? 'Active'
                              : 'Switch'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional Backup Password Manager (Owner only) */}
              {!user.isWorkerSession && (isSettingBackupPassword ? (
                <form
                  onSubmit={handleSaveBackupPassword}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                      {user.hasPassword ? 'Update Backup Password' : 'Add Backup Password'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingBackupPassword(false);
                        setBackupPassword('');
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Sign in using {user.email} and this password anytime—all your data remains linked under this email.
                  </p>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showBackupPassword ? 'text' : 'password'}
                      value={backupPassword}
                      onChange={(e) => setBackupPassword(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      minLength={6}
                      maxLength={128}
                      required
                      className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowBackupPassword(!showBackupPassword)}
                      aria-label={showBackupPassword ? 'Hide password' : 'Show password'}
                      className="w-10 h-10 absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showBackupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={isSavingBackupPassword}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white font-bold text-xs transition disabled:opacity-60 cursor-pointer"
                  >
                    {isSavingBackupPassword ? 'Saving Password...' : 'Save Password'}
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStatusMessage(null);
                    setIsSettingBackupPassword(true);
                  }}
                  disabled={isBusy}
                  className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{user.hasPassword ? 'Change Backup Password' : 'Add Backup Password for Email Login'}</span>
                </button>
              ))}

              {/* Active Devices & Multi-Device Session Management (Owner only) */}
              {!user.isWorkerSession && (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDevicesPanel((prev) => !prev)}
                  className="w-full min-h-[46px] px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      Active Devices {activeSessions.length > 0 ? `(${activeSessions.length})` : ''}
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {showDevicesPanel ? 'Hide' : isLoadingDevices ? 'Loading...' : 'Manage'}
                  </span>
                </button>

                {showDevicesPanel && (
                  <div className="px-4 pb-3.5 pt-1 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Stay signed in securely across your devices. Inactive sessions automatically expire after 7 days.
                    </p>
                    {activeSessions.length === 0 ? (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 py-1">
                        {isLoadingDevices ? 'Checking active devices...' : 'Current session active.'}
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-40 overflow-y-auto pr-0.5">
                        {activeSessions.map((sess) => (
                          <div
                            key={sess.id}
                            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                {sess.deviceLabel}
                                {sess.isCurrent ? ' · This device' : ''}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Last active {sess.lastSeenAt ? new Date(sess.lastSeenAt).toLocaleDateString() : 'recently'}
                              </div>
                            </div>
                            {!sess.isCurrent && (
                              <button
                                type="button"
                                disabled={revokingSessionId !== null}
                                onClick={() => handleRevokeDevice(sess.id)}
                                aria-label={`Sign out ${sess.deviceLabel}`}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer disabled:opacity-50"
                              >
                                <LogOut className="w-3 h-3" />
                                <span>{revokingSessionId === sess.id ? '...' : 'Sign out'}</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {activeSessions.filter((s) => !s.isCurrent).length > 0 && (
                      <button
                        type="button"
                        disabled={revokingSessionId !== null}
                        onClick={handleSignOutOtherDevices}
                        className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                      >
                        {revokingSessionId === 'others' ? 'Signing out others...' : 'Sign Out All Other Devices'}
                      </button>
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Actions */}
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={isBusy}
                  className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-indigo-500/20 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>
                    {isSyncing
                      ? 'Syncing online...'
                      : user.isAssignedAdmin
                      ? 'Sync Business Files & Data'
                      : user.isWorkerSession
                      ? 'Refresh Workspace Orders & Rooms'
                      : 'Sync Profile & Data Online'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={isBusy}
                  className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50 font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : trialStatus.isExpired && !trialStatus.subscribed && !showExpiredSignIn ? (
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-rose-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-rose-500/30">
                      <Lock className="w-6 h-6" />
                    </div>
                    <h4 className="text-sm font-black text-rose-950 dark:text-rose-100">
                      7-Day Free Trial Ended
                    </h4>
                    <p className="text-xs text-rose-800/90 dark:text-rose-200/80 leading-relaxed font-medium">
                      Your 7-day free trial has ended. Sign in or create a Briivu account to subscribe to a Basic plan and resume automatic cloud backup &amp; live QR page hosting. Your local data remains completely safe on your device!
                    </p>
                  </div>

                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('upgrade');
                      }}
                      className="w-full min-h-[48px] py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white font-black text-xs flex items-center justify-center gap-2 shadow-xl shadow-orange-500/20 transition active:scale-[0.98] cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>View Subscription Plans</span>
                    </button>
                  )}

                  {PlayBillingService.isAndroid() && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setIsRestoringPlay(true);
                        setError(null);
                        setStatusMessage(null);
                        try {
                          const res = await PlayBillingService.restorePurchases();
                          setTrialStatus(StorageService.getTrialStatus());
                          if (res.restored) {
                            setStatusMessage(res.message);
                          } else {
                            setError(res.message);
                          }
                        } finally {
                          setIsRestoringPlay(false);
                        }
                      }}
                      className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 ${isRestoringPlay ? 'animate-spin' : ''}`} />
                      <span>{isRestoringPlay ? 'Checking Google Play...' : 'Already Subscribed? Restore Purchase'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setError(null);
                      setStatusMessage(null);
                      setShowExpiredSignIn(true);
                    }}
                    className="w-full min-h-[42px] py-2.5 px-4 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
                  >
                    <span>Sign In / Create Account to Subscribe</span>
                  </button>
                </div>
          ) : (
              <div className="space-y-4">
                {trialStatus.isExpired && !trialStatus.subscribed && showExpiredSignIn && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setStatusMessage(null);
                      setShowExpiredSignIn(false);
                    }}
                    className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                  >
                    &larr; Back
                  </button>
                )}
                {/* Segmented Login / Create Account / Staff Login Tabs */}
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-3 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'login'}
                    onClick={() => {
                      setAuthTab('login');
                      setForgotPasswordMode('none');
                      setError(null);
                      setNeedsPasswordSetupEmail(null);
                    }}
                    className={`min-h-[44px] rounded-xl text-xs font-black transition cursor-pointer ${
                      authTab === 'login'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'signup'}
                    onClick={() => {
                      setAuthTab('signup');
                      setForgotPasswordMode('none');
                      setError(null);
                      setNeedsPasswordSetupEmail(null);
                    }}
                    className={`min-h-[44px] rounded-xl text-xs font-black transition cursor-pointer ${
                      authTab === 'signup'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === 'worker'}
                    onClick={() => {
                      setAuthTab('worker');
                      setForgotPasswordMode('none');
                      setError(null);
                      setNeedsPasswordSetupEmail(null);
                    }}
                    className={`min-h-[44px] rounded-xl text-xs font-black transition cursor-pointer ${
                      authTab === 'worker'
                        ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Staff Login
                  </button>
                </div>

                {authTab === 'worker' ? (
                  <form onSubmit={handleWorkerLoginSubmit} className="space-y-3">
                    <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
                      Staff or email-assigned Admins can sign in with their work email and Password or Quick PIN.
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Staff Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setWorkerWorkspaces([]);
                            setSelectedBusinessEmail('');
                          }}
                          placeholder="waiter@business.com"
                          required
                          autoComplete="email"
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setWorkerAuthMethod('password')}
                        className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          workerAuthMethod === 'password'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Password
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkerAuthMethod('pin')}
                        className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          workerAuthMethod === 'pin'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Quick PIN
                      </button>
                    </div>

                    {workerAuthMethod === 'password' ? (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Staff Password
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your staff password"
                            required
                            maxLength={128}
                            className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="w-10 h-10 absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Staff Quick PIN
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            inputMode="numeric"
                            value={workerPin}
                            onChange={(e) => setWorkerPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                            placeholder="Enter 4-8 digit PIN"
                            required
                            className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono tracking-widest text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide PIN' : 'Show PIN'}
                            className="w-10 h-10 absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}

                    {workerWorkspaces.length > 1 && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Select Business Workspace
                        </label>
                        <select
                          value={selectedBusinessEmail}
                          onChange={(e) => setSelectedBusinessEmail(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                        >
                          {workerWorkspaces.map((ws) => (
                            <option key={ws.businessEmail} value={ws.businessEmail}>
                              {ws.workerName} ({ws.role}) · {ws.businessEmail}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-black text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-emerald-900/20 disabled:opacity-60 cursor-pointer"
                    >
                      {isEmailLoading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Signing in to Worker Mode...</span>
                        </>
                      ) : (
                        <span>Sign In to Worker Mode</span>
                      )}
                    </button>
                  </form>
                ) : (
                  <>
                {authTab === 'login' && forgotPasswordMode !== 'none' ? (
                  <form
                    onSubmit={forgotPasswordMode === 'request' ? handleRequestPasswordReset : handleConfirmPasswordReset}
                    className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {forgotPasswordMode === 'request' ? 'Reset Account Password' : 'Enter 6-Digit Email Code'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotPasswordMode('none');
                          setError(null);
                          setStatusMessage(null);
                        }}
                        className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Back to Login
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {forgotPasswordMode === 'request'
                        ? 'Enter your Briivu email address and we will email you a 6-digit password reset code.'
                        : `Enter the 6-digit code sent to ${email.trim().toLowerCase()} and choose your new password.`}
                    </p>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    {forgotPasswordMode === 'verify' && (
                      <>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                            6-Digit Reset Code
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={resetCode}
                            onChange={(e) => setResetCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                            placeholder="123456"
                            required
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono tracking-widest text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                            New Password
                          </label>
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={resetNewPassword}
                            onChange={(e) => setResetNewPassword(e.target.value)}
                            placeholder="At least 6 characters"
                            minLength={6}
                            maxLength={128}
                            required
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                            Confirm New Password
                          </label>
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={resetConfirmPassword}
                            onChange={(e) => setResetConfirmPassword(e.target.value)}
                            placeholder="Re-enter new password"
                            minLength={6}
                            maxLength={128}
                            required
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                      </>
                    )}
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
                    >
                      {isResetLoading
                        ? 'Sending...'
                        : forgotPasswordMode === 'request'
                        ? 'Send 6-Digit Reset Code'
                        : 'Update Password'}
                    </button>
                  </form>
                ) : (
                /* Email & Password Form */
                <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
                  {authTab === 'signup' && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Full Name / Business Name (optional)
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Jane Doe"
                          maxLength={120}
                          autoComplete="name"
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (workerWorkspaces.length > 0) {
                            setWorkerWorkspaces([]);
                            setSelectedBusinessEmail('');
                          }
                        }}
                        placeholder="you@example.com"
                        required
                        autoComplete="email"
                        className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {authTab === 'login' && workerWorkspaces.length > 1 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Select Business Workspace
                      </label>
                      <select
                        value={selectedBusinessEmail}
                        onChange={(e) => setSelectedBusinessEmail(e.target.value)}
                        required
                        className="w-full min-h-[46px] px-3 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="">Choose business...</option>
                        {workerWorkspaces.map((w) => (
                          <option key={w.businessEmail} value={w.businessEmail}>
                            {w.businessEmail} ({w.workerName} · {w.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Password
                      </label>
                      {authTab === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setForgotPasswordMode('request');
                            setError(null);
                            setStatusMessage(null);
                          }}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={authTab === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                        required
                        minLength={authTab === 'signup' ? 6 : 1}
                        maxLength={128}
                        autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                        className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="w-10 h-10 absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {authTab === 'signup' && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your password"
                          required
                          minLength={6}
                          maxLength={128}
                          autoComplete="new-password"
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  )}

                  {authTab === 'signup' && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed px-0.5">
                      Already used Google Login before? Creating an account with that same Google email keeps all your existing receipts, inventory &amp; QR data linked together.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] shadow-md shadow-indigo-500/20 disabled:opacity-60 cursor-pointer"
                  >
                    {isEmailLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{authTab === 'signup' ? 'Creating Account...' : 'Signing in...'}</span>
                      </>
                    ) : (
                      <span>{authTab === 'signup' ? 'Create Account' : 'Sign In with Email'}</span>
                    )}
                  </button>
                </form>
                )}

                {/* Hairline Divider */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                  <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    or
                  </span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                </div>

                {/* Continue with Google Button */}
                <button
                  type="button"
                  onClick={handleContinueWithGoogle}
                  disabled={isBusy}
                  className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white border-2 border-slate-200 dark:border-slate-700 font-black text-sm flex items-center justify-center gap-3 transition active:scale-[0.98] shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {isGoogleLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                      <span>Connecting Google...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>

                {!Capacitor.isNativePlatform() && showWebFallbackButton && (
                  <div className="pt-1 flex flex-col items-center">
                    <div ref={webButtonRef} className="min-h-[44px] flex items-center justify-center" />
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400 dark:text-slate-500 font-medium pt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>One unified account &amp; backup per email address</span>
                </div>
                  </>
                )}
              </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

