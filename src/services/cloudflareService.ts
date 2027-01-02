import {
  AppBackupData,
  BusinessBranch,
  BusinessDepartment,
  BusinessOrder,
  BusinessRoom,
  BusinessWorker,
  CloudflareConfig,
  CloudflareFileRecord,
  CloudflareSyncResponse,
  FacilityUsageRecord,
  HotelFacility,
  MenuCategory,
  MenuItem,
  OrderDepartmentTask,
  OrderNotificationItem,
  OrderPaymentEntry,
  OrderRefundEntry,
  PublicCustomerMenuItem,
  PublicCustomerOrderStatusView,
  PublicCustomerRoom,
  PublicCustomerService,
  Receipt,
  BrivuUser,
  BrivuAuthConfig,
  BrivuActiveSessionInfo,
  WorkerAllowedPages,
  BusinessAdminMember,
} from '../types';
import { Capacitor } from '@capacitor/core';
import { StorageService } from './storage';
import { optimizeImageForR2 } from '../utils/imageCompressor';
import { normalizeSubscriptionTier } from '../utils/planEntitlements';
import { resolveCloudMediaUrl } from '../utils/mediaUrl';

const DEFAULT_SESSION_INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000;

function emitSessionExpiredIfUnauthorized(status: number, parsedData: any): void {
  if (
    status === 401 &&
    parsedData?.expired === true &&
    typeof window !== 'undefined' &&
    StorageService.getAuthSession()?.sessionToken
  ) {
    window.dispatchEvent(
      new CustomEvent('brivu_session_expired_remote', {
        detail: { message: parsedData?.error || 'Your Briivu session expired. Please sign in again.' },
      })
    );
  }
}

export interface StorageQuotaInfo {
  usedBytes: number;
  limitBytes: number;
  usedMB: number;
  limitMB: number;
  limitLabel?: string;
  tierId?: string;
  percent: number;
  isExceeded: boolean;
  isUnlimited?: boolean;
  warning?: string | null;
}

export const ALLOWED_CLOUDFLARE_R2_FOLDERS = new Set([
  'photos',
  'menu',
  'events',
  'signatures',
  'avatars',
  'manual_uploads',
]);

export function isAllowedCloudflareR2Upload(
  folder?: string,
  mimeType = '',
  filename = '',
  _allowExpandedFiles = false
): boolean {
  const lowerFolder = String(folder || '').toLowerCase().trim();
  if (!lowerFolder || !ALLOWED_CLOUDFLARE_R2_FOLDERS.has(lowerFolder)) {
    return false;
  }

  const lowerMime = String(mimeType || '').toLowerCase().trim();
  const lowerName = String(filename || '').toLowerCase().trim();
  const isPdf = lowerMime === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage =
    lowerMime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(lowerName);

  if (
    isPdf ||
    lowerName.endsWith('.json') ||
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.txt') ||
    lowerMime.startsWith('text/')
  ) {
    return false;
  }

  return isImage;
}

export const DEFAULT_CLOUDFLARE_CONFIG: CloudflareConfig = {
  workerUrl: 'https://briivu.com',
  apiKey: '',
  autoSaveFiles: true,
  autoSyncData: true,
  lastStatus: 'connected',
  filesFolder: 'photos',
};

function normalizeUrl(url: string): string {
  if (
    !url ||
    url.includes('localhost') ||
    url.includes('127.0.0.1') ||
    url.includes('brivu.shapesmm.com') ||
    url.includes('brivu.shapesmm7.workers.dev')
  ) {
    return 'https://briivu.com';
  }
  let trimmed = url.trim();
  if (
    !trimmed ||
    trimmed.includes('localhost') ||
    trimmed.includes('127.0.0.1') ||
    trimmed.includes('brivu.shapesmm.com') ||
    trimmed.includes('brivu.shapesmm7.workers.dev')
  ) {
    return 'https://briivu.com';
  }
  // Strip trailing slash
  if (trimmed.endsWith('/')) {
    trimmed = trimmed.slice(0, -1);
  }
  // Ensure http/https
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    trimmed = `https://${trimmed}`;
  }
  return trimmed;
}

function isWorkerHostOrigin(origin: string): boolean {
  return Boolean(
    origin &&
      (origin.includes('workers.dev') ||
        origin.includes('briivu.com') ||
        origin.includes('brivu.shapesmm.com'))
  );
}

function parseWorkerResponse(rawText: string): { ok: boolean; data?: any; isStarter?: boolean; error?: string } {
  if (!rawText) {
    return { ok: false, error: 'Empty response from worker' };
  }
  try {
    const data = JSON.parse(rawText);
    return { ok: true, data };
  } catch {
    const isStarter =
      rawText.toLowerCase().includes('hello from brivu') ||
      rawText.toLowerCase().includes('hello world');
    return {
      ok: false,
      isStarter,
      error: isStarter
        ? 'Worker is running the starter template ("Hello from Briivu!"). The Briivu backend code has not been deployed yet.'
        : `Worker returned non-JSON text: ${rawText.slice(0, 120)}`,
    };
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = reader.result as string;
      resolve(res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function stripInlineInventoryPhoto(val: any): string | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  const trimmed = val.trim();
  if (trimmed.startsWith('data:')) return undefined;
  return resolveCloudMediaUrl(trimmed);
}

function normalizeProductPhotosForPull(items: any[] = []): any[] {
  return items.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const rawImg = item.image || item.photoUrl || item.photo || item.imageBackupData;
    const resolvedImg = resolveCloudMediaUrl(rawImg);
    const resolvedVariants = Array.isArray(item.variants)
      ? item.variants.map((v: any) => {
          if (!v || typeof v !== 'object') return v;
          const resolvedVImg = resolveCloudMediaUrl(v.image || v.photoUrl || v.photo);
          return {
            ...v,
            ...(resolvedVImg ? { image: resolvedVImg } : {}),
          };
        })
      : item.variants;
    return {
      ...item,
      ...(resolvedImg ? { image: resolvedImg } : {}),
      ...(resolvedVariants !== undefined ? { variants: resolvedVariants } : {}),
    };
  });
}

function normalizePeoplePhotosForPull(items: any[] = []): any[] {
  return items.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const rawPic = item.profilePic || item.photoUrl || item.profilePicBackupData;
    const resolvedPic = resolveCloudMediaUrl(rawPic);
    return {
      ...item,
      ...(resolvedPic ? { profilePic: resolvedPic } : {}),
    };
  });
}

function stripProductPhotosForCloudSync(items: any[] = []): any[] {
  return items.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const { imageBackupData, photo, photoUrl, ...rest } = item as any;
    const cleanImg = stripInlineInventoryPhoto(rest.image || photoUrl || photo);
    const cleanVariants = Array.isArray(rest.variants)
      ? rest.variants.map((v: any) => {
          if (!v || typeof v !== 'object') return v;
          const cleanVImg = stripInlineInventoryPhoto(v.image);
          return {
            ...v,
            ...(cleanVImg ? { image: cleanVImg } : { image: undefined }),
          };
        })
      : rest.variants;
    return {
      ...rest,
      ...(cleanImg ? { image: cleanImg } : { image: undefined }),
      ...(cleanVariants !== undefined ? { variants: cleanVariants } : {}),
    };
  });
}

function stripPeoplePhotosForCloudSync(items: any[] = []): any[] {
  return items.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const { profilePicBackupData, photoUrl, ...rest } = item as any;
    const cleanPic = stripInlineInventoryPhoto(rest.profilePic || photoUrl);
    return {
      ...rest,
      ...(cleanPic ? { profilePic: cleanPic } : { profilePic: undefined }),
    };
  });
}

function sanitizeBackupForD1Sync(data: AppBackupData): AppBackupData {
  if (!data || typeof data !== 'object') return data;
  const entitlements = StorageService.getEntitlements();
  const trialStatus = StorageService.getTrialStatus();
  const syncAllBusinessRecords = entitlements.autoCloudSync;
  const syncInventoryDetails = syncAllBusinessRecords || entitlements.autoInventoryCloudSync;
  const canSyncSchoolAndCore = syncInventoryDetails || !trialStatus.isExpired;
  const cleanProfile = data.profile
    ? (() => {
        const { logoBackupData, signatureBackupData, signature, ...rest } = data.profile as any;
        return rest;
      })()
    : data.profile;
  return {
    version: data.version || 1,
    exportedAt: data.exportedAt || new Date().toISOString(),
    brivuUserId: (data as any).brivuUserId,
    profile: cleanProfile,
    settings: data.settings,
    // Growth & Enterprise unlock full cloud sync for receipts/invoices;
    // Basic, Growth & Enterprise (and active 7-day trial) sync inventory/school records to Cloud.
    receipts: syncAllBusinessRecords ? (data.receipts || []) : [],
    deletedReceiptIds: Array.isArray((data as any).deletedReceiptIds) ? (data as any).deletedReceiptIds : [],
    inventoryProducts: syncInventoryDetails ? stripProductPhotosForCloudSync(data.inventoryProducts || []) : [],
    deletedProductIds: Array.isArray((data as any).deletedProductIds) ? (data as any).deletedProductIds : [],
    inventorySales: syncInventoryDetails ? (data.inventorySales || []) : [],
    inventoryExpenses: syncInventoryDetails ? (data.inventoryExpenses || []) : [],
    inventoryDebts: syncInventoryDetails ? (data.inventoryDebts || []) : [],
    suppliers: syncInventoryDetails ? (data.suppliers || []) : [],
    supplierPayments: syncInventoryDetails ? ((data as any).supplierPayments || []) : [],
    stockPurchases: syncInventoryDetails ? (data.stockPurchases || []) : [],
    stockMovements: syncInventoryDetails ? (data.stockMovements || []) : [],
    shoppingListItems: syncInventoryDetails ? (data.shoppingListItems || []) : [],
    shoppingCategories: syncInventoryDetails ? (data.shoppingCategories || []) : [],
    shoppingFolders: syncInventoryDetails ? ((data as any).shoppingFolders || []) : [],
    productCategories: syncInventoryDetails ? (data.productCategories || []) : [],
    customers: syncInventoryDetails ? stripPeoplePhotosForCloudSync(data.customers || []) : [],
    customerPayments: syncInventoryDetails ? ((data as any).customerPayments || []) : [],
    priceOverrides: syncInventoryDetails ? ((data as any).priceOverrides || []) : [],
    agents: syncInventoryDetails ? stripPeoplePhotosForCloudSync(data.agents || []) : [],
    agentLedger: syncInventoryDetails ? ((data as any).agentLedger || []) : [],
    workers: syncInventoryDetails ? stripPeoplePhotosForCloudSync(data.workers || []) : [],
    staffAttendance: syncInventoryDetails ? (data.staffAttendance || []) : [],
    staffLosses: syncInventoryDetails ? (data.staffLosses || []) : [],
    staffSales: syncInventoryDetails ? (data.staffSales || []) : [],
    staffIncidents: syncInventoryDetails ? (data.staffIncidents || []) : [],
    staffDuties: syncInventoryDetails ? ((data as any).staffDuties || []) : [],
    staffSalaryPayments: syncInventoryDetails ? ((data as any).staffSalaryPayments || []) : [],
    ...(canSyncSchoolAndCore
      ? {
          schoolTerms: (data as any).schoolTerms || [],
          schoolTermArchives: (data as any).schoolTermArchives || [],
          sectorRecords: (data as any).sectorRecords || [],
          deletedSectorRecordIds: Array.isArray((data as any).deletedSectorRecordIds)
            ? (data as any).deletedSectorRecordIds
            : [],
        }
      : {}),
    guestVisits: syncInventoryDetails ? (data.guestVisits || []) : [],
    guestRoomAssignments: syncInventoryDetails ? (data.guestRoomAssignments || []) : [],
    guestAmenities: syncInventoryDetails ? (data.guestAmenities || []) : [],
    guestAmenityCatalog: syncInventoryDetails ? (data.guestAmenityCatalog || []) : [],
    guestRequests: syncInventoryDetails ? (data.guestRequests || []) : [],
    orders: syncInventoryDetails ? (data.orders || []) : [],
    deletedOrderIds: Array.isArray((data as any).deletedOrderIds) ? (data as any).deletedOrderIds : [],
    branches: syncInventoryDetails ? (data.branches || []) : [],
    departments: syncInventoryDetails ? (data.departments || []) : [],
    menuCategories: syncInventoryDetails ? (data.menuCategories || []) : [],
    deletedMenuCategoryIds: Array.isArray((data as any).deletedMenuCategoryIds) ? (data as any).deletedMenuCategoryIds : [],
    menuItems: syncInventoryDetails ? (data.menuItems || []) : [],
    deletedMenuItemIds: Array.isArray((data as any).deletedMenuItemIds) ? (data as any).deletedMenuItemIds : [],
    businessRooms: syncInventoryDetails ? (data.businessRooms || []) : [],
    hotelFacilities: syncInventoryDetails ? (data.hotelFacilities || []) : [],
    deletedFacilityIds: Array.isArray((data as any).deletedFacilityIds) ? (data as any).deletedFacilityIds : [],
    facilityUsages: syncInventoryDetails ? (data.facilityUsages || []) : [],
    deletedFacilityUsageIds: Array.isArray((data as any).deletedFacilityUsageIds) ? (data as any).deletedFacilityUsageIds : [],
    businessStores: syncInventoryDetails ? ((data as any).businessStores || []) : [],
    stockTransfers: syncInventoryDetails ? ((data as any).stockTransfers || []) : [],
    returnedItems: syncInventoryDetails ? ((data as any).returnedItems || []) : [],
    cashRegisterSessions: syncInventoryDetails ? ((data as any).cashRegisterSessions || []) : [],
    posDrafts: syncInventoryDetails ? ((data as any).posDrafts || []) : [],
    salesLeads: syncInventoryDetails ? ((data as any).salesLeads || []) : [],
    moneyTransactions: syncInventoryDetails ? ((data as any).moneyTransactions || []) : [],
    financialYears: syncInventoryDetails ? ((data as any).financialYears || []) : [],
    activityLogs: syncInventoryDetails ? ((data as any).activityLogs || []).slice(0, 500) : [],

    adminMembers: Array.isArray((data as any).adminMembers)
      ? (data as any).adminMembers.map((m: any) => {
          if (!m || typeof m !== 'object') return m;
          const { pin: _p, password: _pw, pinHash: _ph, passwordHash: _pwh, ...restMember } = m;
          return restMember;
        })
      : [],
    // Keep QR Code hosted pages, websites, socials, events, and QR gallery/menu photos synced as-is
    qrHostedPages: (data.qrHostedPages || []).map((page) => ({
      ...page,
      coverImage: page.coverImage,
      logo: page.logo,
      photos: (page.photos || []).filter((photo) => Boolean(photo && photo.url)),
      menuImages: (page.menuImages || []).filter((photo) => Boolean(photo && photo.url)),
      menuItems: (page.menuItems || []).filter((item: any) => item && !String(item.id || '').startsWith('prod-')),
      websitesQrItems: page.websitesQrItems || [],
      socialsQrItems: page.socialsQrItems || [],
      eventsQrItems: page.eventsQrItems || [],
      roomsQrItems: (page.roomsQrItems || []).map((room) => ({
        ...room,
        photos: (room.photos || []).filter((p) => Boolean(p)),
      })),
    })),
    eventsQrItems: (data.eventsQrItems || []).map((evt) => ({
      ...evt,
      photos: (evt.photos || []).filter((p) => Boolean(p)),
    })),
    deletedEventIds: Array.isArray((data as any).deletedEventIds) ? (data as any).deletedEventIds : [],
    roomsQrItems: (data.roomsQrItems || []).map((room) => ({
      ...room,
      photos: (room.photos || []).filter((p) => Boolean(p)),
    })),
    deletedRoomIds: Array.isArray((data as any).deletedRoomIds) ? (data as any).deletedRoomIds : [],
    websitesQrItems: data.websitesQrItems || [],
    deletedWebsiteIds: Array.isArray((data as any).deletedWebsiteIds) ? (data as any).deletedWebsiteIds : [],
    socialsQrItems: data.socialsQrItems || [],
  };
}

let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let syncPendingResolvers: Array<(res: CloudflareSyncResponse) => void> = [];
let syncInFlightPromise: Promise<CloudflareSyncResponse> | null = null;
let syncCooldownUntil = 0;
let consecutiveSyncFailures = 0;
const pullInFlightMap = new Map<string, Promise<{ success: boolean; message: string; count?: number; data?: AppBackupData }>>();

interface PendingQrSave {
  page: any;
  emailOverride?: string;
  timer: ReturnType<typeof setTimeout> | null;
  resolvers: Array<(res: { success: boolean; message: string }) => void>;
}
const pendingQrSaves = new Map<string, PendingQrSave>();

function getQrSaveQueueKey(page: any, userEmail: string): string {
  const rawType = String(page?.pageType || '').toLowerCase();
  const rawId = String(page?.id || '').toLowerCase();
  if (rawType.includes('website') || rawId.includes('website')) return `${userEmail}::websites`;
  if (rawType.includes('social') || rawId.includes('social')) return `${userEmail}::socials`;
  if (rawType === 'event' || (rawId.startsWith('event-') && !rawId.startsWith('events-hub') && !rawId.startsWith('event-hub'))) {
    return `${userEmail}::event::${rawId}`;
  }
  if (rawType.includes('event') || rawId.includes('event')) return `${userEmail}::events`;
  if (rawType === 'room' || (rawId.startsWith('room-') && !rawId.startsWith('rooms-hub') && !rawId.startsWith('room-hub'))) {
    return `${userEmail}::room::${rawId}`;
  }
  if (rawType.includes('room') || rawId.includes('room')) return `${userEmail}::rooms`;
  return `${userEmail}::business`;
}

function isWorkerOverloadResponse(status: number, rawText: string): boolean {
  const lower = (rawText || '').toLowerCase();
  return (
    status === 429 ||
    status === 503 ||
    status === 529 ||
    lower.includes('cpu time limit') ||
    lower.includes('exceeded') ||
    lower.includes('worker threw exception')
  );
}

export function isQrGalleryPhotoRecord(record: Pick<CloudflareFileRecord, 'key' | 'filename' | 'mimeType' | 'folder'>): boolean {
  const k = String(record?.key || '').toLowerCase();
  const f = String(record?.filename || k.split('/').pop() || '').toLowerCase();
  const folder = String(record?.folder || '').toLowerCase();
  const mime = String(record?.mimeType || '').toLowerCase();

  if (!k) return false;
  if (mime && !mime.startsWith('image/')) {
    if (!/\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(f)) return false;
  }
  if (f.endsWith('.pdf') || f.endsWith('.json') || f.endsWith('.csv') || f.endsWith('.txt')) return false;

  const inPhotosFolder = folder === 'photos' || k.includes('/photos/');
  const isQrNamed =
    f.includes('qr_photo') ||
    f.includes('qr_business') ||
    /^(\d+_)?qr_\d+\.(jpg|jpeg|png|webp)$/i.test(f) ||
    /^(\d+_)?qr_photo/i.test(f);

  if (!inPhotosFolder && !isQrNamed) return false;

  if (
    f.includes('logo') ||
    f.includes('signature') ||
    f.includes('product_') ||
    f.includes('customer_') ||
    f.includes('agent_') ||
    f.includes('staff_') ||
    f.includes('event_photo') ||
    f.includes('qr_item') ||
    f.includes('qr_cover')
  ) {
    return false;
  }
  return true;
}

export const CloudflareService = {
  getConfig(): CloudflareConfig {
    const config = StorageService.getCloudflareConfig();
    if (!config.workerUrl || config.workerUrl.trim() === '') {
      config.workerUrl = DEFAULT_CLOUDFLARE_CONFIG.workerUrl;
    }
    const lowerFolder = String(config.filesFolder || '').toLowerCase().trim();
    if (!lowerFolder || !ALLOWED_CLOUDFLARE_R2_FOLDERS.has(lowerFolder)) {
      config.filesFolder = 'photos';
    }
    return config;
  },

  saveConfig(partial: Partial<CloudflareConfig>): CloudflareConfig {
    const current = this.getConfig();
    const rawFolder = partial.filesFolder !== undefined ? partial.filesFolder : current.filesFolder;
    const normalizedFolder =
      rawFolder && ALLOWED_CLOUDFLARE_R2_FOLDERS.has(rawFolder.toLowerCase().trim())
        ? rawFolder.toLowerCase().trim()
        : 'photos';
    const updated: CloudflareConfig = {
      ...current,
      ...partial,
      filesFolder: normalizedFolder,
      workerUrl: partial.workerUrl !== undefined ? normalizeUrl(partial.workerUrl) : current.workerUrl,
    };
    return StorageService.saveCloudflareConfig(updated);
  },

  isConfigured(): boolean {
    const config = this.getConfig();
    return Boolean(config.workerUrl && config.workerUrl.trim().length > 0);
  },

  getUserEmail(): string {
    const authEmail = StorageService.getAuthenticatedEmail();
    if (authEmail && authEmail.includes('@')) return authEmail.toLowerCase().trim();
    const config = this.getConfig();
    if (config.apiKey && config.apiKey.includes('@')) return config.apiKey.toLowerCase().trim();
    return '';
  },

  getStorageOwnerEmail(): string {
    const authUser = StorageService.getAuthUser();
    if (
      (authUser?.isWorkerSession || authUser?.isAssignedAdmin) &&
      authUser.businessOwnerEmail &&
      authUser.businessOwnerEmail.includes('@')
    ) {
      return authUser.businessOwnerEmail.toLowerCase().trim();
    }
    return this.getUserEmail();
  },

  shouldAutoSaveFiles(): boolean {
    const userEmail = this.getStorageOwnerEmail();
    if (!userEmail) return false;
    const config = this.getConfig();
    if (!config.workerUrl || config.workerUrl.trim().length === 0) return false;
    if (StorageService.getEntitlements().autoCloudSync) return true;
    return Boolean(config.autoSaveFiles !== false);
  },

  shouldAutoSyncData(): boolean {
    const userEmail = this.getStorageOwnerEmail();
    if (!userEmail) return false;
    const config = this.getConfig();
    if (!config.workerUrl || config.workerUrl.trim().length === 0) return false;
    const entitlements = StorageService.getEntitlements();
    if (entitlements.autoCloudSync || entitlements.autoInventoryCloudSync) return true;
    return Boolean(config.autoSyncData !== false);
  },

  getAuthHeaders(apiKey?: string): Record<string, string> {
    const config = this.getConfig();
    const key = apiKey !== undefined ? apiKey : config.apiKey;
    const headers: Record<string, string> = {};
    const session = StorageService.getAuthSession();
    if (session?.sessionToken) {
      headers['X-Brivu-Session'] = session.sessionToken;
      headers['Authorization'] = `Bearer ${session.sessionToken}`;
    }
    if (key && key.trim() !== '') {
      const trimmedKey = key.trim();
      headers['X-Sync-Key'] = trimmedKey;
      if (!headers['Authorization'] && !trimmedKey.includes('@')) {
        headers['Authorization'] = `Bearer ${trimmedKey}`;
      }
    }
    const cleanEmail = this.getStorageOwnerEmail();
    if (cleanEmail) {
      headers['X-User-Email'] = cleanEmail;
      headers['X-User-Id'] = cleanEmail;
    }
    return headers;
  },

  /**
   * Tests connection to the Cloudflare Worker, verifying D1 and R2 availability
   */
  async testConnection(
    urlOverride?: string,
    apiKeyOverride?: string
  ): Promise<{
    success: boolean;
    d1Bound: boolean;
    r2Bound: boolean;
    isStarterTemplate?: boolean;
    message: string;
    statusDetails?: any;
  }> {
    const config = this.getConfig();
    const targetUrl = normalizeUrl(urlOverride || config.workerUrl);

    if (!targetUrl) {
      return {
        success: false,
        d1Bound: false,
        r2Bound: false,
        message: 'No Cloudflare Worker URL provided',
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      // Simple GET request without custom headers prevents cross-origin preflight issues on native Android
      const res = await fetch(`${targetUrl}/api/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const rawText = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(rawText);

      if (parsed.isStarter) {
        const starterMsg =
          'Worker URL reached! It is currently running Cloudflare\'s starter template ("' +
          rawText.trim() +
          '"). The Briivu backend code has not been deployed to this worker yet.';
        this.saveConfig({
          lastStatus: 'error',
          lastErrorMessage: starterMsg,
        });
        return {
          success: false,
          isStarterTemplate: true,
          d1Bound: false,
          r2Bound: false,
          message: starterMsg,
        };
      }

      if (!res.ok) {
        let errorMsg = `Worker responded with HTTP ${res.status}`;
        if (parsed.ok && parsed.data?.error) {
          errorMsg = parsed.data.error;
        } else if (rawText) {
          errorMsg = rawText;
        }

        this.saveConfig({
          lastStatus: 'error',
          lastErrorMessage: errorMsg,
        });

        return {
          success: false,
          d1Bound: false,
          r2Bound: false,
          message: errorMsg,
        };
      }

      if (!parsed.ok) {
        const errorMsg = parsed.error || `Worker returned non-JSON response: ${rawText.slice(0, 100)}`;
        this.saveConfig({
          lastStatus: 'error',
          lastErrorMessage: errorMsg,
        });
        return {
          success: false,
          d1Bound: false,
          r2Bound: false,
          message: errorMsg,
        };
      }

      const data = parsed.data;
      const d1Bound = Boolean(data.d1Bound || data.storage?.d1 === 'connected');
      const r2Bound = Boolean(data.r2Bound || data.storage?.r2 === 'connected');

      let summaryNote = 'Worker connected successfully!';
      if (!d1Bound && !r2Bound) {
        summaryNote = 'Worker connected, but neither D1 nor R2 bindings are attached yet.';
      } else if (!d1Bound) {
        summaryNote = 'Worker connected with R2 file storage active (D1 database not bound yet).';
      } else if (!r2Bound) {
        summaryNote = 'Worker connected with D1 database active (R2 storage not bound yet).';
      } else {
        summaryNote = 'Worker, D1 database, and R2 storage are all fully operational!';
      }

      this.saveConfig({
        lastStatus: 'connected',
        lastErrorMessage: undefined,
      });

      return {
        success: true,
        d1Bound,
        r2Bound,
        message: summaryNote,
        statusDetails: data,
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const readable = errMsg.includes('abort') ? 'Connection timed out (10s)' : errMsg;

      this.saveConfig({
        lastStatus: 'error',
        lastErrorMessage: readable,
      });

      return {
        success: false,
        d1Bound: false,
        r2Bound: false,
        message: `Could not reach Cloudflare Worker: ${readable}`,
      };
    }
  },

  /**
   * Uploads a file (PDF, image, backup JSON) to Cloudflare R2 via the worker
   */
  async uploadFile(options: {
    data: Blob | ArrayBuffer | string;
    filename: string;
    mimeType?: string;
    folder?: string;
    force?: boolean;
    customKey?: string;
    slotId?: string;
    ownerKey?: string;
    skipOptimization?: boolean;
    timeoutMs?: number;
  }): Promise<{
    success: boolean;
    requiresSubscription?: boolean;
    storageLimitExceeded?: boolean;
    url?: string;
    key?: string;
    filename?: string;
    size?: number;
    message: string;
  }> {
    const trial = StorageService.getTrialStatus();
    const lowerFolderArg = String(options.folder || '').toLowerCase().trim();
    const lowerFilenameArg = String(options.filename || '').toLowerCase().trim();
    const isSharedProfileAsset =
      !lowerFilenameArg.includes('qr_logo') &&
      (lowerFolderArg === 'signatures' ||
        lowerFilenameArg === 'logo.webp' ||
        lowerFilenameArg.startsWith('logo_') ||
        lowerFilenameArg.includes('signature'));

    if (trial.isExpired && !trial.subscribed && !isSharedProfileAsset) {
      return {
        success: false,
        requiresSubscription: true,
        message: trial.isGracePeriodExpired
          ? 'Your grace period has expired without a subscription. Subscribe to Basic to upload QR photos to cloud.'
          : 'Your 7-day free trial has ended. Subscribe to Basic to upload QR photos to cloud.',
      };
    }

    const isManualOrDiagnostic = Boolean(
      options.force ||
      options.folder === 'manual_uploads'
    );
    if (!isManualOrDiagnostic && !this.shouldAutoSaveFiles()) {
      return {
        success: false,
        message: 'Cloudflare auto-save files is disabled (trial expired, or toggled off)',
      };
    }

    const userEmail = this.getStorageOwnerEmail();
    const fallbackOwnerKey = (options.ownerKey || '').trim();
    if (!userEmail) {
      return {
        success: false,
        message: 'Please sign in first before uploading QR code or menu photos to cloud.',
      };
    }

    const config = this.getConfig();
    if (!this.isConfigured()) {
      return {
        success: false,
        message: 'Cloudflare Worker is not configured. Go to Settings to set it up.',
      };
    }

    let { filename, mimeType = 'application/octet-stream', folder = config.filesFolder || 'photos' } = options;
    let { data } = options;

    if (!isAllowedCloudflareR2Upload(folder, mimeType, filename)) {
      return {
        success: false,
        message:
          'Cloudflare R2 only stores photos. Receipts, invoices, quotations, reports, and generated QR PNG/PDF files are created on demand locally.',
      };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        message: 'Device is offline. File saved locally.',
      };
    }

    const isImage =
      mimeType.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(filename) ||
      (typeof data === 'string' && data.startsWith('data:image/'));

    if (isImage && !options.skipOptimization) {
      try {
        const optimized = await optimizeImageForR2(data, folder, filename);
        data = optimized.data;
        mimeType = optimized.mimeType;
        filename = optimized.filename;
      } catch (optErr) {
        console.warn('Image optimization for R2 note:', optErr);
      }
    }

    try {
      const headers = this.getAuthHeaders();
      const cleanBaseUrl = normalizeUrl(config.workerUrl);
      const targetUrl = `${cleanBaseUrl}/api/files/upload`;

      let response: Response;

      let payloadBase64 = '';
      if (typeof data === 'string') {
        payloadBase64 = data;
      } else if (data instanceof ArrayBuffer) {
        payloadBase64 = arrayBufferToBase64(data);
      } else if (data instanceof Blob) {
        payloadBase64 = await blobToBase64(data);
      } else {
        return {
          success: false,
          message: 'Unsupported data format for Cloudflare upload',
        };
      }

      const timeoutMs = Number.isFinite(options.timeoutMs) && (options.timeoutMs || 0) >= 5000 ? Number(options.timeoutMs) : 45000;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        response = await fetch(targetUrl, {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            ...(userEmail ? { 'X-User-Email': userEmail, 'X-User-Id': userEmail } : {}),
          },
          body: JSON.stringify({
            filename,
            data: payloadBase64,
            mimeType,
            folder,
            userEmail,
            ...(options.customKey ? { customKey: options.customKey } : {}),
            ...(options.slotId ? { slotId: options.slotId } : {}),
            ...(fallbackOwnerKey ? { ownerKey: fallbackOwnerKey } : {}),
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const rawText = await response.text().catch(() => response.statusText || '');
      const parsed = parseWorkerResponse(rawText);

      if (!response.ok) {
        emitSessionExpiredIfUnauthorized(response.status, parsed.data);
        let errorMsg = `HTTP ${response.status} upload failed`;
        const isStorageExceeded = Boolean(parsed.data?.storageLimitExceeded);
        const requiresSub = Boolean(parsed.data?.requiresSubscription || response.status === 402);
        if (parsed.ok && parsed.data?.error) {
          errorMsg = parsed.data.error;
        } else if (parsed.error) {
          errorMsg = parsed.error;
        } else if (rawText) {
          errorMsg = rawText;
        }
        return {
          success: false,
          requiresSubscription: requiresSub,
          storageLimitExceeded: isStorageExceeded,
          message: errorMsg,
        };
      }

      if (!parsed.ok) {
        return {
          success: false,
          message: parsed.error || 'Invalid response from Cloudflare Worker',
        };
      }

      const result = parsed.data || {};
      if (result.url) StorageService.unmarkQrAssetDeleted(result.url);
      if (result.key) StorageService.unmarkQrAssetDeleted(result.key);
      return {
        success: true,
        url: result.url,
        key: result.key,
        filename: result.filename || filename,
        size: result.size,
        message: result.message || `File ${filename} saved to Cloud`,
      };
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : '';
      const errMsg = err instanceof Error ? err.message : String(err);
      const isAbort = errName === 'AbortError' || /abort|timeout/i.test(errMsg);
      const readable = isAbort
        ? 'Upload timed out. Check your internet connection and try again.'
        : errMsg === 'Failed to fetch'
        ? 'Cloud service unreachable or blocked. Ensure connection is active.'
        : errMsg;
      console.warn('Cloud file upload note:', readable);
      return {
        success: false,
        message: `Cloud upload note: ${readable}`,
      };
    }
  },

  /**
   * Syncs all application data (profile, settings, receipts, inventory, staff) to Cloudflare D1.
   * Uses trailing debouncing + single-flight coalescing + overload backoff so rapid saves never exhaust Worker CPU limits.
   */
  async syncAllToCloudflare(
    customBackup?: AppBackupData,
    options?: { immediate?: boolean }
  ): Promise<CloudflareSyncResponse> {
    const authUser = StorageService.getAuthUser();
    if (authUser?.isWorkerSession && !authUser?.isAssignedAdmin) {
      if (!StorageService.getAuthSession()?.sessionToken) {
        return { success: false, message: 'Worker session not authenticated.' };
      }
      const runWorkerSync = async (): Promise<CloudflareSyncResponse> => {
        const ctx = StorageService.getActiveActorContext();
        const rawPayload = StorageService.buildWorkerPagesSyncPayload(ctx.allowedPages);
        if (Array.isArray(rawPayload.inventoryProducts)) {
          rawPayload.inventoryProducts = stripProductPhotosForCloudSync(rawPayload.inventoryProducts);
        }
        if (Array.isArray(rawPayload.customers)) {
          rawPayload.customers = stripPeoplePhotosForCloudSync(rawPayload.customers);
        }
        if (Array.isArray(rawPayload.agents)) {
          rawPayload.agents = stripPeoplePhotosForCloudSync(rawPayload.agents);
        }
        if (Array.isArray(rawPayload.workers)) {
          rawPayload.workers = stripPeoplePhotosForCloudSync(rawPayload.workers);
        }
        const res = await this.saveWorkerPagesDataToD1(rawPayload);
        return {
          success: res.success,
          message: res.message || (res.success ? 'Workspace records synced to cloud.' : 'Worker sync failed.'),
        };
      };

      if (options?.immediate) {
        if (syncDebounceTimer) {
          clearTimeout(syncDebounceTimer);
          syncDebounceTimer = null;
        }
        const res = await runWorkerSync();
        if (syncPendingResolvers.length > 0) {
          const resolvers = syncPendingResolvers.splice(0);
          resolvers.forEach((r) => r(res));
        }
        return res;
      }

      return new Promise<CloudflareSyncResponse>((resolve) => {
        syncPendingResolvers.push(resolve);
        if (syncDebounceTimer) {
          clearTimeout(syncDebounceTimer);
        }
        syncDebounceTimer = setTimeout(async () => {
          syncDebounceTimer = null;
          const resolvers = syncPendingResolvers.splice(0);
          const res = await runWorkerSync();
          resolvers.forEach((r) => r(res));
        }, 1200);
      });
    }

    const trial = StorageService.getTrialStatus();
    if (trial.isExpired && !trial.subscribed) {
      return {
        success: false,
        message: 'Your 7-day free trial has ended. Subscribe to Basic to use cloud sync.',
      };
    }

    const isImmediate = Boolean(options?.immediate || customBackup);
    if (!isImmediate && !this.shouldAutoSyncData()) {
      return {
        success: false,
        message: 'Cloud auto-sync is disabled in settings.',
      };
    }

    if (authUser?.isAssignedAdmin && !StorageService.canAdminAdd() && !StorageService.canAdminEdit() && !StorageService.canAdminDelete()) {
      return {
        success: false,
        message: 'Your admin role is view-only and cannot modify cloud workspace data.',
      };
    }

    const userEmail = this.getStorageOwnerEmail();
    if (!userEmail) {
      return {
        success: false,
        message: 'Visitor is not logged in: Server sync skipped',
      };
    }

    if (!this.isConfigured()) {
      return {
        success: false,
        message: 'Cloud service is not configured. Check your settings.',
      };
    }
    if (!isImmediate && Date.now() < syncCooldownUntil) {
      return {
        success: false,
        message: 'Cloud sync paused briefly during rate-limit cooldown',
      };
    }

    if (isImmediate) {
      await this.flushPendingQrSaves().catch(() => {});
      if (syncDebounceTimer) {
        clearTimeout(syncDebounceTimer);
        syncDebounceTimer = null;
      }
      const res = await this._executeSyncAllToCloudflare(customBackup);
      if (syncPendingResolvers.length > 0) {
        const resolvers = syncPendingResolvers.splice(0);
        resolvers.forEach((r) => r(res));
      }
      return res;
    }

    return new Promise<CloudflareSyncResponse>((resolve) => {
      syncPendingResolvers.push(resolve);
      if (syncDebounceTimer) {
        clearTimeout(syncDebounceTimer);
      }
      syncDebounceTimer = setTimeout(async () => {
        syncDebounceTimer = null;
        const resolvers = syncPendingResolvers.splice(0);
        const res = await this._executeSyncAllToCloudflare();
        resolvers.forEach((r) => r(res));
      }, 2500);
    });
  },

  async _executeSyncAllToCloudflare(customBackup?: AppBackupData): Promise<CloudflareSyncResponse> {
    if (syncInFlightPromise && !customBackup) {
      return syncInFlightPromise;
    }

    const run = async (): Promise<CloudflareSyncResponse> => {
      const activeBranchId = StorageService.getActiveBranchId();
      if (activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all') {
        return { success: false, message: 'Cloud backup sync is paused while viewing a secondary branch.' };
      }
      const userEmail = this.getStorageOwnerEmail();
      const config = this.getConfig();
      if (!userEmail || !this.isConfigured()) {
        return { success: false, message: 'Cloudflare sync skipped' };
      }

      try {
        if (!customBackup && this.getAuthHeaders()?.['X-Brivu-Session']) {
          const localProducts = StorageService.getInventoryProducts();
          const updates: Array<{ productId: string; image?: string; variantImages?: Record<string, string> }> = [];
          let uploadedCount = 0;
          const MAX_BACKFILL_PER_SYNC = 6;
          for (const prod of localProducts) {
            if (uploadedCount >= MAX_BACKFILL_PER_SYNC) break;
            let mainUrl: string | undefined;
            const variantImages: Record<string, string> = {};
            if (prod.image && prod.image.startsWith('data:image/')) {
              const up = await this.uploadFile({
                data: prod.image,
                filename: `prod_${prod.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}.webp`,
                mimeType: 'image/webp',
                folder: 'photos',
              }).catch(() => ({ success: false as const, url: undefined }));
              if (up.success && up.url) {
                mainUrl = resolveCloudMediaUrl(up.url) || up.url;
                uploadedCount += 1;
              }
            }
            if (Array.isArray(prod.variants)) {
              for (const v of prod.variants) {
                if (uploadedCount >= MAX_BACKFILL_PER_SYNC) break;
                if (v.image && v.image.startsWith('data:image/')) {
                  const up = await this.uploadFile({
                    data: v.image,
                    filename: `prodv_${v.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}.webp`,
                    mimeType: 'image/webp',
                    folder: 'photos',
                  }).catch(() => ({ success: false as const, url: undefined }));
                  if (up.success && up.url) {
                    variantImages[v.id] = resolveCloudMediaUrl(up.url) || up.url;
                    uploadedCount += 1;
                  }
                }
              }
            }
            if (mainUrl || Object.keys(variantImages).length > 0) {
              updates.push({
                productId: prod.id,
                ...(mainUrl ? { image: mainUrl } : {}),
                ...(Object.keys(variantImages).length > 0 ? { variantImages } : {}),
              });
            }
          }
          if (updates.length > 0) {
            StorageService.replaceProductImageUrls(updates);
          }
        }
        const rawBackup = customBackup || StorageService.exportBackup();
        const backupData = sanitizeBackupForD1Sync(rawBackup);
        const headers = this.getAuthHeaders();
        const query = `?email=${encodeURIComponent(userEmail)}&user_id=${encodeURIComponent(userEmail)}`;
        const targetUrl = `${normalizeUrl(config.workerUrl)}/api/sync/push${query}`;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        let response: Response;
        try {
          response = await fetch(targetUrl, {
            method: 'POST',
            headers: {
              ...headers,
              'Content-Type': 'application/json',
              'X-User-Email': userEmail,
              'X-User-Id': userEmail,
            },
            signal: controller.signal,
            body: JSON.stringify({ backupData, userEmail, user_id: userEmail, user: StorageService.getAuthUser() }),
          });
        } finally {
          clearTimeout(timeoutId);
        }

        const rawText = await response.text().catch(() => response.statusText || '');
        const parsed = parseWorkerResponse(rawText);

        if (!response.ok) {
          emitSessionExpiredIfUnauthorized(response.status, parsed.data);
          if (isWorkerOverloadResponse(response.status, rawText)) {
            consecutiveSyncFailures += 1;
            const backoffMs = Math.min(300000, 30000 * Math.pow(2, consecutiveSyncFailures - 1));
            syncCooldownUntil = Date.now() + backoffMs;
          }
          let errorMsg = `Sync failed with HTTP ${response.status}`;
          if (parsed.ok && parsed.data?.error) {
            errorMsg = parsed.data.error;
          } else if (parsed.error) {
            errorMsg = parsed.error;
          } else if (rawText) {
            errorMsg = rawText;
          }
          return {
            success: false,
            message: errorMsg,
            error: errorMsg,
          };
        }

        consecutiveSyncFailures = 0;
        syncCooldownUntil = 0;

        if (!parsed.ok) {
          return {
            success: false,
            message: parsed.error || 'Failed to parse sync response',
            error: parsed.error,
          };
        }

        const result = parsed.data || {};
        const now = new Date().toISOString();

        if (result.subdomain) {
          StorageService.setAuthoritativeSubdomain(
            String(result.subdomain),
            Array.isArray(result.previousSubdomains) ? result.previousSubdomains : undefined
          );
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
          }
        }

        this.saveConfig({
          lastSyncAt: now,
          lastStatus: 'connected',
          lastErrorMessage: undefined,
        });

        return {
          success: true,
          message: result.message || 'QR code & business info saved to Cloud',
          timestamp: result.timestamp || now,
          receiptsSaved: 0,
        };
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.warn('Cloud sync note:', errMsg);
        return {
          success: false,
          message: `Cloud sync note: ${errMsg}`,
          error: errMsg,
        };
      }
    };

    if (!customBackup) {
      syncInFlightPromise = run().finally(() => {
        syncInFlightPromise = null;
      });
      return syncInFlightPromise;
    }

    return run();
  },

  /**
   * Receipts & invoices sync metadata to Cloudflare D1 (PDFs are generated locally on demand and never saved to R2).
   */
  async saveReceipt(receipt: Receipt): Promise<{ success: boolean; message: string }> {
    const res = await this.saveSingleReceipt(receipt);
    const authUser = StorageService.getAuthUser();
    if ((!authUser?.isWorkerSession || authUser?.isAssignedAdmin) && this.shouldAutoSyncData()) {
      this.syncAllToCloudflare().catch(() => {});
    }
    return res;
  },

  /**
   * Deletes receipt permanently from Cloudflare D1 + updates backup & tombstones.
   */
  async deleteReceipt(id: string): Promise<{ success: boolean; message?: string }> {
    const config = this.getConfig();
    const ownerEmail = this.getStorageOwnerEmail();
    if (!this.isConfigured() || !ownerEmail) {
      return { success: true };
    }
    const authUser = StorageService.getAuthUser();
    if ((!authUser?.isWorkerSession || authUser?.isAssignedAdmin) && this.shouldAutoSyncData()) {
      this.syncAllToCloudflare().catch(() => {});
    }
    try {
      const res = await fetch(`${normalizeUrl(config.workerUrl)}/api/receipts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, message: parsed.data?.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteProductInD1(id: string): Promise<{ success: boolean; message?: string }> {
    const config = this.getConfig();
    const ownerEmail = this.getStorageOwnerEmail();
    if (!this.isConfigured() || !ownerEmail || !StorageService.getAuthSession()?.sessionToken) {
      return { success: false, message: 'Unauthenticated' };
    }
    try {
      const res = await fetch(`${normalizeUrl(config.workerUrl)}/api/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, message: parsed.data?.message };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  /**
   * Pulls data from Cloudflare D1 and restores it into local storage
   */
  async pullFromCloudflare(emailOverride?: string): Promise<{
    success: boolean;
    message: string;
    count?: number;
    data?: AppBackupData;
  }> {
    const authUser = StorageService.getAuthUser();
    if (authUser?.isWorkerSession && !authUser?.isAssignedAdmin) {
      return {
        success: true,
        message: 'Worker Mode syncs live workspace orders, menu, rooms, and departments.',
      };
    }

    const activeBranchId = StorageService.getActiveBranchId();
    if (activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all') {
      return {
        success: false,
        message: 'Main branch cloud restore skipped while active branch is isolated.',
      };
    }

    const config = this.getConfig();
    if (!this.isConfigured()) {
      return {
        success: false,
        message: 'Cloudflare Worker is not configured',
      };
    }

    const email = (emailOverride || this.getStorageOwnerEmail() || '').toLowerCase().trim();
    if (!email) {
      return {
        success: false,
        message: 'User email is required to pull cloud backup',
      };
    }

    const existingPull = pullInFlightMap.get(email);
    if (existingPull) {
      return existingPull;
    }

    const runPull = (async () => {
    try {
      const headers = this.getAuthHeaders();
      headers['X-User-Email'] = email;
      headers['X-User-Id'] = email;
      const query = `?email=${encodeURIComponent(email)}&user_id=${encodeURIComponent(email)}&_t=${Date.now()}`;
      const targetUrl = `${normalizeUrl(config.workerUrl)}/api/sync/pull${query}`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);
      let response: Response;
      try {
        response = await fetch(targetUrl, {
          method: 'GET',
          headers,
          cache: 'no-store',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const rawText = await response.text().catch(() => response.statusText || '');
      const parsed = parseWorkerResponse(rawText);

      if (!response.ok) {
        emitSessionExpiredIfUnauthorized(response.status, parsed.data);
        let errorMsg = `Pull failed with HTTP ${response.status}`;
        if (parsed.ok && parsed.data?.error) {
          errorMsg = parsed.data.error;
        } else if (parsed.error) {
          errorMsg = parsed.error;
        } else if (rawText) {
          errorMsg = rawText;
        }
        return {
          success: false,
          message: errorMsg,
        };
      }

      if (!parsed.ok) {
        return {
          success: false,
          message: parsed.error || 'Failed to parse Cloudflare D1 data',
        };
      }

      const result = parsed.data || {};
      const rawBackupData: AppBackupData | undefined =
        result?.backupData || result?.data?.backupData || (result?.receipts ? result : undefined);

      if (!rawBackupData) {
        return {
          success: false,
          message: 'No backup records found on Cloud for this account',
        };
      }

      // Non-destructive QR-only merge: restore QR pages, websites, socials, events, and safe business info
      // without touching local receipts, invoices, quotations, or inventory records.
      const safeIncomingProfile = rawBackupData.profile
        ? (() => {
            const { signature, signatureBackupData, ...rest } = rawBackupData.profile as any;
            return rest;
          })()
        : undefined;

      const trialStatus = StorageService.getTrialStatus();
      const authUserForPull = StorageService.getAuthUser();
      const authIndicatesActiveSub = Boolean(
        authUserForPull?.subscriptionStatus === 'active' ||
          authUserForPull?.trialInfo?.isSubscribed ||
          result?.trialInfo?.isSubscribed ||
          result?.isSubscribed
      );
      const authInActiveTrial = Boolean(
        authUserForPull?.trialInfo?.isFreeTrial ||
          result?.trialInfo?.isFreeTrial ||
          !trialStatus.isExpired
      );
      const blockExpiredQrRestore =
        trialStatus.isGracePeriodExpired && !trialStatus.subscribed && !authIndicatesActiveSub;
      const entitlements = StorageService.getEntitlements();
      const syncAllBusinessRecords =
        entitlements.autoCloudSync || authIndicatesActiveSub || Boolean(authUserForPull?.isAssignedAdmin);
      const syncInventoryDetails =
        syncAllBusinessRecords || entitlements.autoInventoryCloudSync || authInActiveTrial;
      const canSyncSchoolAndCore = syncInventoryDetails || authInActiveTrial;

      const qrOnlyBackup: AppBackupData = {
        version: rawBackupData.version || 1,
        exportedAt: rawBackupData.exportedAt || new Date().toISOString(),
        profile: safeIncomingProfile,
        settings: syncAllBusinessRecords ? rawBackupData.settings : (undefined as any),
        receipts: syncAllBusinessRecords ? rawBackupData.receipts : (undefined as any),
        deletedReceiptIds: Array.isArray((rawBackupData as any).deletedReceiptIds) ? (rawBackupData as any).deletedReceiptIds : undefined,
        inventoryProducts: syncInventoryDetails ? normalizeProductPhotosForPull(rawBackupData.inventoryProducts || []) : (undefined as any),
        deletedProductIds: Array.isArray((rawBackupData as any).deletedProductIds) ? (rawBackupData as any).deletedProductIds : undefined,
        inventorySales: syncInventoryDetails ? rawBackupData.inventorySales : (undefined as any),
        inventoryExpenses: syncInventoryDetails ? rawBackupData.inventoryExpenses : (undefined as any),
        inventoryDebts: syncInventoryDetails ? rawBackupData.inventoryDebts : (undefined as any),
        suppliers: syncInventoryDetails ? rawBackupData.suppliers : undefined,
        supplierPayments: syncInventoryDetails ? (rawBackupData as any).supplierPayments : undefined,
        stockPurchases: syncInventoryDetails ? rawBackupData.stockPurchases : undefined,
        stockMovements: syncInventoryDetails ? rawBackupData.stockMovements : undefined,
        shoppingListItems: syncInventoryDetails ? rawBackupData.shoppingListItems : (undefined as any),
        shoppingCategories: syncInventoryDetails ? rawBackupData.shoppingCategories : undefined,
        shoppingFolders: syncInventoryDetails ? (rawBackupData as any).shoppingFolders : undefined,
        productCategories: syncInventoryDetails ? rawBackupData.productCategories : undefined,
        customers: syncInventoryDetails ? normalizePeoplePhotosForPull(rawBackupData.customers || []) : undefined,
        customerPayments: syncInventoryDetails ? (rawBackupData as any).customerPayments : undefined,
        priceOverrides: syncInventoryDetails ? (rawBackupData as any).priceOverrides : undefined,
        agents: syncInventoryDetails ? normalizePeoplePhotosForPull(rawBackupData.agents || []) : undefined,
        agentLedger: syncInventoryDetails ? (rawBackupData as any).agentLedger : undefined,
        workers: syncInventoryDetails ? normalizePeoplePhotosForPull(rawBackupData.workers || []) : undefined,
        staffAttendance: syncInventoryDetails ? rawBackupData.staffAttendance : undefined,
        staffLosses: syncInventoryDetails ? rawBackupData.staffLosses : undefined,
        staffSales: syncInventoryDetails ? rawBackupData.staffSales : undefined,
        staffIncidents: syncInventoryDetails ? rawBackupData.staffIncidents : undefined,
        staffDuties: syncInventoryDetails ? (rawBackupData as any).staffDuties : undefined,
        staffSalaryPayments: syncInventoryDetails ? (rawBackupData as any).staffSalaryPayments : undefined,
        schoolTerms: canSyncSchoolAndCore ? (rawBackupData as any).schoolTerms : undefined,
        schoolTermArchives: canSyncSchoolAndCore ? (rawBackupData as any).schoolTermArchives : undefined,
        sectorRecords: canSyncSchoolAndCore ? (rawBackupData as any).sectorRecords : undefined,
        deletedSectorRecordIds: canSyncSchoolAndCore && Array.isArray((rawBackupData as any).deletedSectorRecordIds)
          ? (rawBackupData as any).deletedSectorRecordIds
          : undefined,
        guestVisits: syncInventoryDetails ? rawBackupData.guestVisits : undefined,
        guestRoomAssignments: syncInventoryDetails ? rawBackupData.guestRoomAssignments : undefined,
        guestAmenities: syncInventoryDetails ? rawBackupData.guestAmenities : undefined,
        guestAmenityCatalog: syncInventoryDetails ? rawBackupData.guestAmenityCatalog : undefined,
        guestRequests: syncInventoryDetails ? rawBackupData.guestRequests : undefined,
        orders: syncInventoryDetails ? rawBackupData.orders : undefined,
        deletedOrderIds: Array.isArray(rawBackupData.deletedOrderIds) ? rawBackupData.deletedOrderIds : undefined,
        branches: syncInventoryDetails || !blockExpiredQrRestore ? rawBackupData.branches : undefined,
        departments: syncInventoryDetails || !blockExpiredQrRestore ? rawBackupData.departments : undefined,
        menuCategories: syncInventoryDetails || !blockExpiredQrRestore ? rawBackupData.menuCategories : undefined,
        deletedMenuCategoryIds: Array.isArray((rawBackupData as any).deletedMenuCategoryIds) ? (rawBackupData as any).deletedMenuCategoryIds : undefined,
        menuItems: syncInventoryDetails || !blockExpiredQrRestore ? rawBackupData.menuItems : undefined,
        deletedMenuItemIds: Array.isArray((rawBackupData as any).deletedMenuItemIds) ? (rawBackupData as any).deletedMenuItemIds : undefined,
        businessRooms: syncInventoryDetails || !blockExpiredQrRestore ? rawBackupData.businessRooms : undefined,
        hotelFacilities: syncInventoryDetails ? rawBackupData.hotelFacilities : undefined,
        deletedFacilityIds: Array.isArray((rawBackupData as any).deletedFacilityIds) ? (rawBackupData as any).deletedFacilityIds : undefined,
        facilityUsages: syncInventoryDetails ? rawBackupData.facilityUsages : undefined,
        deletedFacilityUsageIds: Array.isArray((rawBackupData as any).deletedFacilityUsageIds) ? (rawBackupData as any).deletedFacilityUsageIds : undefined,
        businessStores: syncInventoryDetails ? (rawBackupData as any).businessStores : undefined,
        stockTransfers: syncInventoryDetails ? (rawBackupData as any).stockTransfers : undefined,
        returnedItems: syncInventoryDetails ? (rawBackupData as any).returnedItems : undefined,
        cashRegisterSessions: syncInventoryDetails ? (rawBackupData as any).cashRegisterSessions : undefined,
        posDrafts: syncInventoryDetails ? (rawBackupData as any).posDrafts : undefined,
        salesLeads: syncInventoryDetails ? (rawBackupData as any).salesLeads : undefined,
        moneyTransactions: syncInventoryDetails ? (rawBackupData as any).moneyTransactions : undefined,
        financialYears: syncInventoryDetails ? (rawBackupData as any).financialYears : undefined,
        activityLogs: syncInventoryDetails ? (rawBackupData as any).activityLogs : undefined,
        adminRoles: Array.isArray((rawBackupData as any).adminRoles) ? (rawBackupData as any).adminRoles : undefined,
        adminMembers: Array.isArray((rawBackupData as any).adminMembers) ? (rawBackupData as any).adminMembers : undefined,
        qrHostedPages: blockExpiredQrRestore ? undefined : rawBackupData.qrHostedPages,
        websitesQrItems: blockExpiredQrRestore ? undefined : rawBackupData.websitesQrItems,
        deletedWebsiteIds: blockExpiredQrRestore ? undefined : (rawBackupData as any).deletedWebsiteIds,
        socialsQrItems: blockExpiredQrRestore ? undefined : rawBackupData.socialsQrItems,
        eventsQrItems: blockExpiredQrRestore ? undefined : rawBackupData.eventsQrItems,
        deletedEventIds: blockExpiredQrRestore ? undefined : (rawBackupData as any).deletedEventIds,
        roomsQrItems: blockExpiredQrRestore ? undefined : rawBackupData.roomsQrItems,
        deletedRoomIds: blockExpiredQrRestore ? undefined : (rawBackupData as any).deletedRoomIds,
        ...(Array.isArray((rawBackupData as any).files) && !blockExpiredQrRestore ? { files: (rawBackupData as any).files } : {}),
      };

      const importResult = StorageService.importBackup(qrOnlyBackup, false);
      if (importResult.success) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
          window.dispatchEvent(new CustomEvent('brivu_sector_records_changed'));
          window.dispatchEvent(new CustomEvent('brivu_school_terms_changed'));
          window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
          window.dispatchEvent(new CustomEvent('brivu_receipts_changed'));
        }
        // Recover QR gallery photos from Cloud storage only when no business QR page exists in the cloud backup
        const incomingBizPages = Array.isArray(qrOnlyBackup.qrHostedPages)
          ? qrOnlyBackup.qrHostedPages.filter(
              (p: any) =>
                p &&
                !String(p.id || '').startsWith('event-') &&
                !String(p.id || '').startsWith('events-hub') &&
                !String(p.id || '').startsWith('room-') &&
                !String(p.id || '').startsWith('rooms-hub') &&
                !String(p.id || '').startsWith('websites-hub') &&
                !String(p.id || '').startsWith('socials-hub')
            )
          : [];
        if (!blockExpiredQrRestore && incomingBizPages.length === 0) {
          this.recoverQrPhotosFromCloud(email, false).catch(() => {});
        }

        this.saveConfig({
          lastSyncAt: new Date().toISOString(),
          lastStatus: 'connected',
        });
        const qrCount = Array.isArray(qrOnlyBackup.qrHostedPages) ? qrOnlyBackup.qrHostedPages.length : 0;
        return {
          success: true,
          message: `Successfully restored QR code & business hosting info (${qrCount} page${qrCount === 1 ? '' : 's'}) from Cloud!`,
          count: qrCount,
          data: qrOnlyBackup,
        };
      } else {
        return {
          success: false,
          message: `Restore error: ${importResult.message}`,
        };
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        message: `Failed to restore from Cloud: ${errMsg}`,
      };
    }
    })();

    pullInFlightMap.set(email, runPull);
    try {
      return await runPull;
    } finally {
      pullInFlightMap.delete(email);
    }
  },

  /**
   * Saves receipt metadata strictly to Cloudflare D1 (never to R2).
   */
  async saveSingleReceipt(receipt: Receipt): Promise<{ success: boolean; message: string }> {
    const config = this.getConfig();
    const ownerEmail = this.getStorageOwnerEmail();
    if (!this.isConfigured() || !ownerEmail || !receipt?.id) {
      return {
        success: true,
        message: 'Saved locally on device storage.',
      };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        success: true,
        message: 'Saved locally (offline).',
      };
    }
    try {
      const { businessSnapshot, ...restReceipt } = receipt as any;
      const safeSnapshot = businessSnapshot
        ? (() => {
            const { logo, signature, ...restSnap } = businessSnapshot;
            return {
              ...restSnap,
              ...(typeof logo === 'string' && !logo.startsWith('data:') ? { logo } : {}),
            };
          })()
        : undefined;
      const cleanPayload = {
        ...restReceipt,
        ...(safeSnapshot ? { businessSnapshot: safeSnapshot } : {}),
        userEmail: ownerEmail,
      };
      const res = await fetch(`${normalizeUrl(config.workerUrl)}/api/receipts`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cleanPayload),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return {
          success: false,
          message: parsed.data?.error || `HTTP ${res.status}`,
        };
      }
      return {
        success: true,
        message: parsed.data?.message || 'Receipt synced to D1.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Saved locally on device storage.',
      };
    }
  },

  /**
   * Lists files saved in Cloudflare R2
   */
  async listFiles(prefix?: string, emailOverride?: string): Promise<CloudflareFileRecord[]> {
    const config = this.getConfig();
    if (!this.isConfigured()) return [];

    try {
      const headers = this.getAuthHeaders();
      const email = (emailOverride || this.getStorageOwnerEmail() || '').toLowerCase().trim();
      if (email) {
        headers['X-User-Email'] = email;
        headers['X-User-Id'] = email;
      }
      const params = new URLSearchParams();
      if (prefix) params.set('prefix', prefix);
      if (email) params.set('email', email);
      const queryParam = params.toString() ? `?${params.toString()}` : '';
      const targetUrl = `${normalizeUrl(config.workerUrl)}/api/files${queryParam}`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      let res: Response;
      try {
        res = await fetch(targetUrl, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (!res.ok) return [];
      const rawText = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(rawText);
      if (!parsed.ok) return [];
      return parsed.data?.files || [];
    } catch (err) {
      console.warn('Failed to list files from Cloudflare:', err);
      return [];
    }
  },

  /**
   * Recovers QR business gallery photos, cover banner, and logo from Cloudflare R2 (/api/files)
   * if they were cleared from D1 backups / qr_pages during an outage.
   */
  async recoverQrPhotosFromCloud(
    emailOverride?: string,
    forceMergeMissing = false
  ): Promise<{ recoveredCount: number; updated: boolean }> {
    const activeBranchId = StorageService.getActiveBranchId();
    if (activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all') {
      return { recoveredCount: 0, updated: false };
    }
    const email = (emailOverride || this.getStorageOwnerEmail() || '').toLowerCase().trim();
    if (!email || !this.isConfigured()) {
      return { recoveredCount: 0, updated: false };
    }

    try {
      const allFiles = await this.listFiles(undefined, email);
      if (!Array.isArray(allFiles) || allFiles.length === 0) {
        return { recoveredCount: 0, updated: false };
      }

      const sorted = [...allFiles].sort((a, b) => {
        const ta = new Date(a?.uploadedAt || 0).getTime() || 0;
        const tb = new Date(b?.uploadedAt || 0).getTime() || 0;
        return tb - ta;
      });

      let recoveredCoverUrl: string | undefined;
      let recoveredLogoUrl: string | undefined;
      const r2GalleryPhotos: Array<{ id: string; url: string; title: string; description: string }> = [];
      const r2MenuImages: Array<{
        id: string;
        url: string;
        title: string;
        badge?: string;
        version?: number;
        category?: string;
        pageCount?: number;
        pageUrls?: string[];
        _slotBase?: string;
      }> = [];
      const r2MenuSubPages = new Map<string, Array<{ idx: number; url: string }>>();
      const seenUrls = new Set<string>();
      const seenMenuUrls = new Set<string>();

      for (const file of sorted) {
        if (!file?.url) continue;
        const fname = String(file.filename || file.key || '').toLowerCase();
        const keyLower = String(file.key || '').toLowerCase();

        if (!recoveredLogoUrl && (fname.includes('qr_logo') || (forceMergeMissing && (fname === 'logo.webp' || keyLower.endsWith('/logo.webp'))))) {
          recoveredLogoUrl = file.url;
          continue;
        }
        if (!recoveredCoverUrl && fname.includes('qr_cover')) {
          recoveredCoverUrl = file.url;
          continue;
        }
        if ((keyLower.includes('/menu/') || keyLower.startsWith('menu-public/')) && !seenMenuUrls.has(file.url)) {
          const publicMenuUrl = String(file.url)
            .replace(/^https?:\/\/brivu\.shapesmm7\.workers\.dev(?=\/|$)/i, 'https://briivu.com')
            .replace(/^https?:\/\/brivu\.shapesmm\.com(?=\/|$)/i, 'https://briivu.com');
          if (!seenMenuUrls.has(publicMenuUrl)) {
            seenMenuUrls.add(file.url);
            seenMenuUrls.add(publicMenuUrl);
            StorageService.unmarkQrAssetDeleted(publicMenuUrl);

            const leafName = (keyLower.split('/').pop() || fname).split('?')[0];
            const subPageMatch = leafName.match(/^(.+?)_p(\d+)\.(webp|png|jpe?g|gif)$/i);
            if (subPageMatch) {
              const parentSlot = subPageMatch[1];
              const pageIdx = Number(subPageMatch[2]);
              const list = r2MenuSubPages.get(parentSlot) || [];
              list.push({ idx: pageIdx, url: publicMenuUrl });
              r2MenuSubPages.set(parentSlot, list);
              continue;
            }

            const slotBase = leafName.replace(/\.(webp|png|jpe?g|gif)$/i, '');
            const isMain = fname.includes('menu_main') || r2MenuImages.length === 0;
            const upTs = file.uploadedAt ? new Date(file.uploadedAt).getTime() || Date.now() : Date.now();
            r2MenuImages.push({
              id: `menu-img-r2-${r2MenuImages.length}-${String(file.key || '').slice(-10).replace(/[^a-zA-Z0-9]/g, '')}`,
              url: publicMenuUrl,
              title: isMain ? 'Menu Photo' : `Menu Page ${r2MenuImages.length + 1}`,
              badge: isMain ? 'active' : undefined,
              version: upTs,
              _slotBase: slotBase,
            });
          }
          continue;
        }
        if (r2GalleryPhotos.length < Math.max(30, StorageService.getEntitlements().maxWebsitePhotos || 0) && isQrGalleryPhotoRecord(file) && !seenUrls.has(file.url)) {
          seenUrls.add(file.url);
          r2GalleryPhotos.push({
            id: `photo-r2-${r2GalleryPhotos.length}-${String(file.key || '').slice(-10).replace(/[^a-zA-Z0-9]/g, '')}`,
            url: file.url,
            title: 'Business Photo',
            description: '',
          });
        }
      }

      // Attach any recovered individual sub-pages back onto their parent stitched menu entry
      const finalizedR2MenuImages = r2MenuImages.map(({ _slotBase, ...rest }) => {
        const subPages = _slotBase ? r2MenuSubPages.get(_slotBase) : undefined;
        if (subPages && subPages.length >= 2) {
          const orderedUrls = [...subPages].sort((a, b) => a.idx - b.idx).map((s) => s.url);
          return {
            ...rest,
            category: `${orderedUrls.length}-in-1 Page`,
            pageCount: orderedUrls.length,
            pageUrls: orderedUrls,
          };
        }
        return rest;
      });

      if (r2GalleryPhotos.length === 0 && finalizedR2MenuImages.length === 0 && !recoveredCoverUrl && !recoveredLogoUrl) {
        return { recoveredCount: 0, updated: false };
      }

      const pages = StorageService.getHostedQRPages();
      if (!Array.isArray(pages) || pages.length === 0) {
        return { recoveredCount: 0, updated: false };
      }

      const entitlements = StorageService.getEntitlements();
      const websitePhotoCap = entitlements.canUseWebsite ? entitlements.maxWebsitePhotos : 10;
      const menuPhotoCap = entitlements.maxMenuImages;

      let totalRecovered = 0;
      let didUpdate = false;

      const updatedPages = pages.map((page, index) => {
        if (index !== 0) return page;
        const existingPhotos = Array.isArray(page.photos) ? page.photos.filter((p) => Boolean(p && p.url)) : [];
        let nextPhotos = existingPhotos;

        if (existingPhotos.length === 0 && r2GalleryPhotos.length > 0) {
          nextPhotos = r2GalleryPhotos.slice(0, websitePhotoCap);
          totalRecovered = nextPhotos.length;
          didUpdate = true;
        } else if (forceMergeMissing && r2GalleryPhotos.length > 0) {
          const existingUrlSet = new Set(existingPhotos.map((p) => p.url));
          const missing = r2GalleryPhotos.filter((p) => !existingUrlSet.has(p.url));
          if (missing.length > 0) {
            nextPhotos = [...existingPhotos, ...missing].slice(0, websitePhotoCap);
            totalRecovered = Math.max(0, nextPhotos.length - existingPhotos.length);
            didUpdate = nextPhotos.length > existingPhotos.length;
          }
        }

        const existingMenuImgs = Array.isArray(page.menuImages) ? page.menuImages.filter((m) => Boolean(m && m.url)) : [];
        let nextMenuImages = existingMenuImgs;
        if (existingMenuImgs.length === 0 && finalizedR2MenuImages.length > 0) {
          nextMenuImages = finalizedR2MenuImages.slice(0, menuPhotoCap);
          totalRecovered += nextMenuImages.length;
          didUpdate = true;
        }

        const nextCover = page.coverImage || recoveredCoverUrl;
        const nextLogo = page.logo || recoveredLogoUrl;
        if ((!page.coverImage && nextCover) || (!page.logo && nextLogo)) {
          didUpdate = true;
        }

        return {
          ...page,
          photos: nextPhotos,
          menuImages: nextMenuImages,
          coverImage: nextCover,
          logo: nextLogo,
          updatedAt: didUpdate ? new Date().toISOString() : page.updatedAt,
        };
      });

      if (didUpdate) {
        try {
          StorageService.saveHostedQRPagesLocalOnly(updatedPages);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
          }
          // Preserve any existing text/menu/social fields in D1 qr_pages so photo recovery never clobbers business info
          await this.saveSingleQrPage({ ...updatedPages[0], preserveExistingIfEmpty: true }, email).catch(() => {});
        } catch (_) {}
      }

      return { recoveredCount: totalRecovered, updated: didUpdate };
    } catch (err) {
      console.warn('recoverQrPhotosFromCloud note:', err);
      return { recoveredCount: 0, updated: false };
    }
  },

  /**
   * Deletes a file from Cloudflare R2 and D1 files table
   */
  async deleteFile(keyOrUrl: string): Promise<boolean> {
    if (!keyOrUrl || typeof keyOrUrl !== 'string') return false;
    const config = this.getConfig();
    if (!this.isConfigured()) return false;

    try {
      let cleanKey = keyOrUrl.trim();
      if (cleanKey.includes('/api/files/')) {
        cleanKey = cleanKey.split('/api/files/')[1].split('?')[0].split('#')[0];
      }
      cleanKey = decodeURIComponent(cleanKey);

      const headers = this.getAuthHeaders();
      const userEmail = this.getStorageOwnerEmail();
      if (userEmail) {
        headers['X-User-Email'] = userEmail;
        headers['X-User-Id'] = userEmail;
      }
      const targetUrl = `${normalizeUrl(config.workerUrl)}/api/files/${encodeURIComponent(cleanKey)}`;

      const res = await fetch(targetUrl, {
        method: 'DELETE',
        headers,
      });

      return res.ok;
    } catch (err) {
      console.warn('Failed to delete file from Cloudflare:', err);
      return false;
    }
  },

  /**
   * Fetches the user's tier-based storage quota and current usage (200 MB / 1 GB / 30 GB / Unlimited)
   */
  async getStorageQuota(): Promise<StorageQuotaInfo> {
    const isAdmin = StorageService.isCurrentUserAdmin();
    const entitlements = StorageService.getEntitlements();
    const config = this.getConfig();
    const defaultQuota: StorageQuotaInfo = {
      usedBytes: 0,
      limitBytes: isAdmin ? 0 : entitlements.storageLimitBytes,
      usedMB: 0,
      limitMB: isAdmin ? 0 : entitlements.storageLimitMB,
      limitLabel: entitlements.storageLabel,
      tierId: entitlements.tier,
      percent: 0,
      isExceeded: false,
      isUnlimited: isAdmin,
      warning: null,
    };
    if (!this.isConfigured()) return defaultQuota;

    try {
      const headers = this.getAuthHeaders();
      const email = this.getStorageOwnerEmail();
      const params = new URLSearchParams();
      if (email) params.set('email', email);
      const queryParam = params.toString() ? `?${params.toString()}` : '';
      const targetUrl = `${config.workerUrl}/api/storage/quota${queryParam}`;

      const res = await fetch(targetUrl, {
        method: 'GET',
        headers,
      });

      if (!res.ok) return defaultQuota;
      const rawText = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(rawText);
      if (!parsed.ok || !parsed.data) return defaultQuota;

      const data = parsed.data;
      const unlimited = Boolean(data.isUnlimited) || isAdmin;
      const limitMB = unlimited ? 0 : Number(data.limitMB) || entitlements.storageLimitMB;
      const fallbackLimitLabel = limitMB >= 1024 ? `${Math.round(limitMB / 1024)} GB` : `${limitMB} MB`;
      return {
        usedBytes: Number(data.usedBytes) || 0,
        limitBytes: unlimited ? 0 : Number(data.limitBytes) || entitlements.storageLimitBytes,
        usedMB: typeof data.usedMB === 'number' ? data.usedMB : parseFloat(data.usedMB) || 0,
        limitMB,
        limitLabel: unlimited ? 'Unlimited' : (data.limitLabel || fallbackLimitLabel),
        tierId: data.subscriptionTier || entitlements.tier,
        percent: unlimited ? 0 : Number(data.percent) || 0,
        isExceeded: unlimited ? false : Boolean(data.isExceeded),
        isUnlimited: unlimited,
        warning: unlimited ? null : data.warning || null,
      };
    } catch (err) {
      console.warn('Failed to fetch storage quota:', err);
      return defaultQuota;
    }
  },

  /**
   * Fetches a specific hosted QR page directly from Cloudflare, scoped by pageId and optional owner email.
   * Uses a fast AbortController timeout and simple GET headers to prevent CORS preflight stalls or multi-minute hangs.
   */
  async getHostedQrPage(pageId: string, emailOverride?: string, timeoutMs = 6000): Promise<any | null> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const effectiveWorkerUrl = isWorkerHostOrigin(currentOrigin)
      ? currentOrigin
      : (config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    if (!effectiveWorkerUrl) return null;

    const user = StorageService.getAuthUser();
    const profile = StorageService.getProfile();
    const brivuId = StorageService.getBrivuUserId();
    const userEmail = (
      emailOverride ||
      user?.email ||
      profile?.email ||
      (brivuId && brivuId.includes('@') ? brivuId : '') ||
      ''
    ).toLowerCase().trim();

    const separator = userEmail ? '&' : '?';
    const emailParam = userEmail ? `?email=${encodeURIComponent(userEmail)}&user_id=${encodeURIComponent(userEmail)}` : '';
    const baseTargetUrl = `${normalizeUrl(effectiveWorkerUrl)}/api/qr/${encodeURIComponent(pageId)}${emailParam}${separator}_t=`;

    const attemptFetch = async (attemptTimeoutMs: number): Promise<any | null> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), attemptTimeoutMs);
      try {
        const res = await fetch(`${baseTargetUrl}${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const raw = await res.text().catch(() => '');
        const parsed = parseWorkerResponse(raw);
        if (parsed.ok && parsed.data?.page) {
          return parsed.data.page;
        }
        return null;
      } catch (err) {
        console.warn('Failed to fetch hosted QR page from Cloudflare:', err);
        return null;
      } finally {
        clearTimeout(timeoutId);
      }
    };

    const first = await attemptFetch(timeoutMs);
    if (first) return first;
    await new Promise((r) => setTimeout(r, 250));
    return await attemptFetch(Math.max(timeoutMs, 5000));
  },

  /**
   * Fetches user's complete cloud backup directly from Cloudflare without importing into local state
   */
  async fetchUserBackupData(email: string, timeoutMs = 4500): Promise<AppBackupData | null> {
    const cleanEmail = (email || '').toLowerCase().trim();
    if (!cleanEmail) return null;

    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const effectiveWorkerUrl = isWorkerHostOrigin(currentOrigin)
      ? currentOrigin
      : (config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers = this.getAuthHeaders();
      headers['X-User-Email'] = cleanEmail;
      headers['X-User-Id'] = cleanEmail;
      const query = `?email=${encodeURIComponent(cleanEmail)}&user_id=${encodeURIComponent(cleanEmail)}&_t=${Date.now()}`;
      const targetUrl = `${normalizeUrl(effectiveWorkerUrl)}/api/sync/pull${query}`;

      const res = await fetch(targetUrl, {
        method: 'GET',
        headers,
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!res.ok) return null;
      const rawText = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(rawText);
      if (!parsed.ok) return null;

      const result = parsed.data || {};
      const backupData: AppBackupData | undefined =
        result?.backupData || result?.data?.backupData || (result?.receipts ? result : undefined);
      return backupData || null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  },

  async flushPendingQrSaves(): Promise<void> {
    const keys = Array.from(pendingQrSaves.keys());
    if (keys.length === 0) return;
    await Promise.all(
      keys.map(async (k) => {
        const entry = pendingQrSaves.get(k);
        if (!entry) return;
        if (entry.timer) {
          clearTimeout(entry.timer);
          entry.timer = null;
        }
        pendingQrSaves.delete(k);
        const res = await this._executeSaveSingleQrPage(entry.page, entry.emailOverride);
        entry.resolvers.forEach((r) => r(res));
      })
    );
  },

  /**
   * Saves or updates a hosted QR page directly in Cloudflare D1 and R2, indexed by owner email.
   * Debounces rapid keystrokes (unless immediate=true) so later state is never overwritten by slower earlier requests.
   */
  async saveSingleQrPage(
    page: any,
    emailOverride?: string,
    options?: { immediate?: boolean }
  ): Promise<{ success: boolean; message: string; requiresSubscription?: boolean }> {
    const trial = StorageService.getTrialStatus();
    if (trial.isExpired && !trial.subscribed) {
      return {
        success: false,
        requiresSubscription: true,
        message: 'Your 7-day free trial has ended. Subscribe to Basic to sync QR pages to the cloud.',
      };
    }

    const config = this.getConfig();
    if (!this.isConfigured()) {
      return { success: false, message: 'Cloudflare Worker is not configured' };
    }

    const ownerEmail = this.getStorageOwnerEmail();
    const userEmail = (
      ownerEmail && ownerEmail.includes('@')
        ? ownerEmail
        : (emailOverride || page?.userEmail || page?.email || '')
    ).toLowerCase().trim();

    if (!userEmail || !userEmail.includes('@')) {
      return { success: false, message: 'Visitor is not logged in: Single QR page save skipped' };
    }

    const queueKey = getQrSaveQueueKey(page, userEmail);

    if (options?.immediate) {
      const existing = pendingQrSaves.get(queueKey);
      if (existing) {
        if (existing.timer) clearTimeout(existing.timer);
        pendingQrSaves.delete(queueKey);
        const res = await this._executeSaveSingleQrPage(page, userEmail);
        existing.resolvers.forEach((r) => r(res));
        return res;
      }
      return this._executeSaveSingleQrPage(page, userEmail);
    }

    return new Promise<{ success: boolean; message: string }>((resolve) => {
      const existing = pendingQrSaves.get(queueKey);
      if (existing) {
        if (existing.timer) clearTimeout(existing.timer);
        existing.page = page;
        existing.emailOverride = userEmail;
        existing.resolvers.push(resolve);
        existing.timer = setTimeout(async () => {
          pendingQrSaves.delete(queueKey);
          const res = await this._executeSaveSingleQrPage(existing.page, existing.emailOverride);
          existing.resolvers.forEach((r) => r(res));
        }, 450);
        return;
      }

      const entry: PendingQrSave = {
        page,
        emailOverride: userEmail,
        resolvers: [resolve],
        timer: null,
      };
      entry.timer = setTimeout(async () => {
        pendingQrSaves.delete(queueKey);
        const res = await this._executeSaveSingleQrPage(entry.page, entry.emailOverride);
        entry.resolvers.forEach((r) => r(res));
      }, 450);
      pendingQrSaves.set(queueKey, entry);
    });
  },

  async _executeSaveSingleQrPage(page: any, emailOverride?: string): Promise<{ success: boolean; message: string }> {
    const config = this.getConfig();
    if (!this.isConfigured()) {
      return { success: false, message: 'Cloudflare Worker is not configured' };
    }

    try {
      const ownerEmail = this.getStorageOwnerEmail();
      const userEmail = (
        ownerEmail && ownerEmail.includes('@')
          ? ownerEmail
          : (emailOverride || page?.userEmail || page?.email || '')
      ).toLowerCase().trim();

      if (!userEmail || !userEmail.includes('@')) {
        return { success: false, message: 'Visitor is not logged in: Single QR page save skipped' };
      }

      const headers = this.getAuthHeaders();
      headers['X-User-Email'] = userEmail;
      headers['X-User-Id'] = userEmail;

      const query = userEmail ? `?email=${encodeURIComponent(userEmail)}&user_id=${encodeURIComponent(userEmail)}` : '';
      const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
      const effectiveWorkerUrl = isWorkerHostOrigin(currentOrigin)
        ? currentOrigin
        : (config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);
      const targetUrl = `${normalizeUrl(effectiveWorkerUrl)}/api/qr${query}`;

      const cleanPage = {
        ...page,
        userEmail: userEmail || page.userEmail || page.email,
        email: page.email || userEmail,
        coverImage: page.coverImage,
        logo: page.logo,
        photos: (page.photos || []).filter((photo: any) => Boolean(photo && photo.url)),
        menuImages: (page.menuImages || []).filter((photo: any) => Boolean(photo && photo.url)),
        menuItems: (page.menuItems || []).filter((item: any) => item && !String(item.id || '').startsWith('prod-')),
        websitesQrItems: page.websitesQrItems || [],
        socialsQrItems: page.socialsQrItems || [],
        eventsQrItems: page.eventsQrItems || [],
        roomsQrItems: page.roomsQrItems || [],
        ...(page?.preserveExistingIfEmpty ? { preserveExistingIfEmpty: true } : {}),
      };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      let response: Response;
      try {
        response = await fetch(targetUrl, {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
          body: JSON.stringify(cleanPage),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const rawText = await response.text().catch(() => '');
      const parsed = parseWorkerResponse(rawText);

      if (!response.ok) {
        return {
          success: false,
          message: parsed.data?.error || `HTTP ${response.status} saving QR page to Cloudflare`,
        };
      }

      return {
        success: true,
        message: parsed.data?.message || `QR Page ${page.title || page.id} saved to Cloudflare`,
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        message: `Cloudflare QR save error: ${errMsg}`,
      };
    }
  },

  /**
   * Deletes a hosted QR page from Cloudflare D1
   */
  async deleteHostedQrPage(pageId: string): Promise<boolean> {
    const config = this.getConfig();
    if (!this.isConfigured()) return false;
    try {
      const headers = this.getAuthHeaders();
      const cleanBaseUrl = normalizeUrl(config.workerUrl);
      const targetUrl = `${cleanBaseUrl}/api/qr/${encodeURIComponent(pageId)}`;
      const res = await fetch(targetUrl, {
        method: 'DELETE',
        headers,
      });
      await this.syncAllToCloudflare().catch(() => {});
      return res.ok;
    } catch (err) {
      console.warn('Failed to delete hosted QR page from Cloudflare:', err);
      await this.syncAllToCloudflare().catch(() => {});
      return false;
    }
  },

  /**
   * Synchronizes trial start date and active subscription status to Cloudflare D1.
   * If the user's 14-day grace period has ended without subscription, the server deletes their cloud QR data
   * and signals the app to wipe all local QR code info & photos too.
   */
  async syncSubscriptionStatusToCloud(options?: {
    playVerifiedNoPurchase?: boolean;
  }): Promise<{
    success: boolean;
    isSubscribed?: boolean;
    gracePeriodExpired?: boolean;
    purged?: boolean;
    message?: string;
    trialInfo?: any;
  }> {
    const userEmail = this.getUserEmail();
    if (!userEmail || !this.isConfigured()) {
      return { success: false };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { success: false };
    }

    const config = this.getConfig();
    const cleanUrl = normalizeUrl(config.workerUrl);
    const sub = StorageService.getSubscription();
    const installDate = StorageService.getInstallDate();
    const subExpMs = sub?.expiresAt ? Date.parse(sub.expiresAt) : NaN;
    const isRealSubExpiry =
      Number.isFinite(subExpMs) && subExpMs < Date.UTC(2050, 0, 1);

    try {
      const headers = this.getAuthHeaders();
      headers['Content-Type'] = 'application/json';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/subscription/sync`, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            userEmail,
            installDate,
            subscriptionStatus: sub?.status || 'none',
            subscriptionExpiresAt: isRealSubExpiry ? sub?.expiresAt : null,
            tierId: sub?.tierId || (sub ? normalizeSubscriptionTier(sub.planName) : null),
            planId: sub?.planId || null,
            playVerifiedNoPurchase: Boolean(options?.playVerifiedNoPurchase),
          }),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const rawText = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(rawText);
      if (!res.ok || !parsed.ok || !parsed.data) {
        return {
          success: false,
          isSubscribed: Boolean(parsed.data?.trialInfo?.isSubscribed || parsed.data?.isSubscribed),
          trialInfo: parsed.data?.trialInfo,
          message: parsed.data?.error || parsed.error,
        };
      }

      const data = parsed.data;
      if (data.trialInfo?.trialStartedAt) {
        StorageService.syncServerInstallDate(data.trialInfo.trialStartedAt);
      }

      const serverIsSubscribed = Boolean(data.isSubscribed || data.trialInfo?.isSubscribed);
      if (serverIsSubscribed) {
        const serverTier = normalizeSubscriptionTier(data.trialInfo?.subscriptionTier);
        const serverPlanName =
          serverTier === 'enterprise'
            ? 'Briivu Enterprise'
            : serverTier === 'growth'
            ? 'Briivu Growth'
            : 'Briivu Basic';

        // Restore or update active subscription status locally (prevents wipe after reinstall, new device, or cleared cache)
        const existingLocalSub = StorageService.getSubscription();
        const serverExpIso = String(data.trialInfo?.subscriptionExpiresAt || '').trim();
        const serverExpMs = serverExpIso ? Date.parse(serverExpIso) : NaN;
        const serverHasRealExpiry =
          Number.isFinite(serverExpMs) && serverExpMs < Date.UTC(2050, 0, 1);
        const localExpMs = existingLocalSub?.expiresAt ? Date.parse(existingLocalSub.expiresAt) : NaN;
        const localHasRealExpiry =
          existingLocalSub?.status === 'active' &&
          Number.isFinite(localExpMs) &&
          localExpMs > Date.now() &&
          localExpMs < Date.UTC(2050, 0, 1);

        const shouldRefreshLocal =
          !StorageService.isSubscribed() ||
          (!localHasRealExpiry && existingLocalSub?.tierId !== serverTier) ||
          (serverHasRealExpiry && existingLocalSub?.expiresAt !== serverExpIso);

        if (shouldRefreshLocal) {
          const fallbackExp = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();
          const isAndroidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
          StorageService.saveSubscription({
            tierId: serverTier,
            planId: existingLocalSub?.planId || '1-month',
            planName: serverPlanName,
            status: 'active',
            price: existingLocalSub?.price ?? 0,
            formattedPrice: existingLocalSub?.formattedPrice || '',
            startDate: existingLocalSub?.startDate || data.trialInfo?.trialStartedAt || new Date().toISOString(),
            expiresAt: (serverHasRealExpiry ? serverExpIso : '') || (localHasRealExpiry ? existingLocalSub!.expiresAt : '') || fallbackExp,
            isGooglePlay: isAndroidNative,
          });
        }
        if (serverTier === 'growth' || serverTier === 'enterprise') {
          this.syncAllToCloudflare().catch(() => {});
        }
        return {
          success: true,
          isSubscribed: true,
          gracePeriodExpired: false,
          purged: false,
          message: data.message,
          trialInfo: data.trialInfo,
        };
      }

      if (data.gracePeriodExpired && data.purged && !StorageService.isSubscribed()) {
        StorageService.clearLocalQrData();
        try {
          localStorage.setItem('quickreceipt_cloud_wiped_v1', 'true');
        } catch {}
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('brivu_grace_expired_purged', { detail: data })
          );
        }
      }

      return {
        success: true,
        isSubscribed: false,
        gracePeriodExpired: Boolean(data.gracePeriodExpired),
        purged: Boolean(data.purged),
        message: data.message,
        trialInfo: data.trialInfo,
      };
    } catch {
      return { success: false };
    }
  },

  /**
   * Sync user profile, data, and email to Cloudflare
   */
  async syncUserProfile(user: BrivuUser, businessProfile?: any): Promise<CloudflareSyncResponse> {
    const config = this.getConfig();
    const cleanUrl = normalizeUrl(config.workerUrl);
    try {
      const headers = this.getAuthHeaders();
      headers['Content-Type'] = 'application/json';

      const rawProf = businessProfile || StorageService.getProfile();
      const { signature: _sig, ...safeBusinessProfile } = rawProf as any;

      const payload = {
        user: {
          ...user,
          syncedToCloudflare: true,
          cloudflareStoredAt: new Date().toISOString(),
        },
        businessProfile: safeBusinessProfile,
        appData: {
          lastSync: new Date().toISOString(),
        },
      };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/user/profile`, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify(payload),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await res.text();
      const parsed = parseWorkerResponse(text);

      if (res.ok && parsed.ok) {
        const returnedSubdomain =
          parsed.data?.subdomain || parsed.data?.user?.businessProfile?.subdomain;
        if (returnedSubdomain) {
          StorageService.setAuthoritativeSubdomain(
            String(returnedSubdomain),
            Array.isArray(parsed.data?.previousSubdomains) ? parsed.data.previousSubdomains : undefined
          );
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
          }
        }
        return {
          success: true,
          message: 'User profile, email & data stored in Cloudflare',
          timestamp: new Date().toISOString(),
          data: parsed.data,
        };
      } else {
        return {
          success: false,
          message: parsed.error || `HTTP ${res.status} storing user profile in Cloudflare`,
        };
      }
    } catch (err: any) {
      return {
        success: false,
        message: `Cloudflare user profile sync error: ${err?.message || err}`,
      };
    }
  },

  /**
   * Fetch Brivu independent Google Sign-In configuration from Cloudflare Worker
   */
  async getAuthConfig(): Promise<BrivuAuthConfig> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);
    const envWebClientId =
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID
        ? String(import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID).trim()
        : '') || '97897075021-g672moeae0a7i2834ipcjpot5u7fur8e.apps.googleusercontent.com';

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(`${cleanUrl}/api/auth/config`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          const webClientId = String(data.googleWebClientId || envWebClientId || '').trim();
          return {
            configured: Boolean(webClientId),
            googleWebClientId: webClientId,
            androidClientId: data.androidClientId || '97897075021-nm7g3g62r1hluqo2gc19k95fa32083k7.apps.googleusercontent.com',
            authProvider: data.authProvider || 'brivu-google',
            workerUrl: cleanUrl,
            message: data.message,
          };
        }
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err) {
      console.warn('Failed to fetch Brivu auth config from Cloudflare:', err);
    }

    return {
      configured: Boolean(envWebClientId),
      googleWebClientId: envWebClientId,
      androidClientId: '97897075021-nm7g3g62r1hluqo2gc19k95fa32083k7.apps.googleusercontent.com',
      authProvider: 'brivu-google',
      workerUrl: cleanUrl,
      message: envWebClientId ? undefined : 'Could not reach Briivu server to load Google Web Client ID.',
    };
  },

  /**
   * Verify Google ID token cryptographically on the Cloudflare Worker and issue a Brivu session
   */
  async authenticateWithGoogleIdToken(idToken: string): Promise<{
    success: boolean;
    user?: BrivuUser;
    ownerSubscription?: any;
    ownerTrialInfo?: any;
    businessProfile?: any;
    sessionToken?: string;
    sessionId?: string;
    expiresAt?: number;
    message?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/auth/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ idToken }),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await res.text();
      const parsed = parseWorkerResponse(text);

      if (res.ok && parsed.ok && parsed.data?.user && parsed.data?.sessionToken) {
        return {
          success: true,
          user: parsed.data.user as BrivuUser,
          ownerSubscription: parsed.data.ownerSubscription,
          ownerTrialInfo: parsed.data.ownerTrialInfo,
          businessProfile: parsed.data.businessProfile,
          sessionToken: String(parsed.data.sessionToken),
          sessionId: parsed.data.sessionId ? String(parsed.data.sessionId) : undefined,
          expiresAt: Number(parsed.data.expiresAt) || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
          message: parsed.data.message || 'Signed in to Briivu successfully.',
        };
      }

      return {
        success: false,
        message: parsed.data?.error || parsed.error || `Sign-in verification failed (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.name === 'AbortError'
          ? 'Sign-in verification timed out. Check your internet connection and try again.'
          : err?.message || 'Unable to verify Google sign-in with Briivu server.',
      };
    }
  },

  /**
   * Create a new email/password account OR add a password to an existing Google-created account (unified by email)
   */
  async registerWithEmailPassword(
    email: string,
    password: string,
    name?: string
  ): Promise<{
    success: boolean;
    user?: BrivuUser;
    ownerSubscription?: any;
    ownerTrialInfo?: any;
    businessProfile?: any;
    sessionToken?: string;
    sessionId?: string;
    expiresAt?: number;
    linkedExistingGoogleAccount?: boolean;
    alreadyExists?: boolean;
    message?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ email, password, name }),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await res.text();
      const parsed = parseWorkerResponse(text);

      if (res.ok && parsed.ok && parsed.data?.user && parsed.data?.sessionToken) {
        return {
          success: true,
          user: parsed.data.user as BrivuUser,
          ownerSubscription: parsed.data.ownerSubscription,
          ownerTrialInfo: parsed.data.ownerTrialInfo,
          businessProfile: parsed.data.businessProfile,
          sessionToken: String(parsed.data.sessionToken),
          sessionId: parsed.data.sessionId ? String(parsed.data.sessionId) : undefined,
          expiresAt: Number(parsed.data.expiresAt) || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
          linkedExistingGoogleAccount: Boolean(parsed.data.linkedExistingGoogleAccount),
          message: parsed.data.message || 'Account created and signed into Briivu.',
        };
      }

      return {
        success: false,
        alreadyExists: Boolean(parsed.data?.alreadyExists || res.status === 409),
        message: parsed.data?.error || parsed.error || `Could not create account (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message:
          err?.name === 'AbortError'
            ? 'Account request timed out. Check your internet connection and try again.'
            : err?.message || 'Unable to reach Briivu server.',
      };
    }
  },

  /**
   * Sign in using email and password
   */
  async loginWithEmailPassword(
    email: string,
    password: string,
    businessEmail?: string
  ): Promise<{
    success: boolean;
    user?: BrivuUser;
    worker?: any;
    businessProfile?: any;
    ownerSubscription?: any;
    ownerTrialInfo?: any;
    sessionToken?: string;
    sessionId?: string;
    expiresAt?: number;
    needsPasswordSetup?: boolean;
    multipleWorkspaces?: boolean;
    workspaces?: Array<{ businessEmail: string; workerName: string; role: string }>;
    message?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            email,
            password,
            ...(businessEmail ? { businessEmail } : {}),
          }),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await res.text();
      const parsed = parseWorkerResponse(text);

      if (res.ok && parsed.ok && parsed.data?.user && parsed.data?.sessionToken) {
        return {
          success: true,
          user: parsed.data.user as BrivuUser,
          worker: parsed.data.worker,
          businessProfile: parsed.data.businessProfile,
          ownerSubscription: parsed.data.ownerSubscription,
          ownerTrialInfo: parsed.data.ownerTrialInfo,
          sessionToken: String(parsed.data.sessionToken),
          sessionId: parsed.data.sessionId ? String(parsed.data.sessionId) : undefined,
          expiresAt: Number(parsed.data.expiresAt) || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
          message: parsed.data.message || 'Signed into Briivu.',
        };
      }

      return {
        success: false,
        needsPasswordSetup: Boolean(parsed.data?.needsPasswordSetup),
        multipleWorkspaces: Boolean(parsed.data?.multipleWorkspaces),
        workspaces: Array.isArray(parsed.data?.workspaces) ? parsed.data.workspaces : undefined,
        message: parsed.data?.error || parsed.error || `Sign-in failed (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message:
          err?.name === 'AbortError'
            ? 'Login timed out. Check your internet connection and try again.'
            : err?.message || 'Unable to sign in with Briivu server.',
      };
    }
  },

  /**
   * Allow an already signed-in user (e.g. Google login) to set or update a backup password
   */
  async setAccountPassword(
    password: string,
    sessionToken: string
  ): Promise<{
    success: boolean;
    user?: BrivuUser;
    message?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/auth/set-password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Brivu-Session': sessionToken,
            Authorization: `Bearer ${sessionToken}`,
          },
          signal: controller.signal,
          body: JSON.stringify({ password }),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await res.text();
      const parsed = parseWorkerResponse(text);

      if (res.ok && parsed.ok) {
        return {
          success: true,
          user: parsed.data?.user as BrivuUser | undefined,
          message: parsed.data?.message || 'Backup password saved.',
        };
      }

      emitSessionExpiredIfUnauthorized(res.status, parsed.data);
      return {
        success: false,
        message: parsed.data?.error || parsed.error || `Could not save password (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return {
        success: false,
        message:
          err?.name === 'AbortError'
            ? 'Request timed out. Check your internet connection and try again.'
            : err?.message || 'Unable to save password.',
      };
    }
  },

  /**
   * Validate and refresh an active Brivu session on Cloudflare Worker
   */
  async validateBrivuSession(sessionToken: string): Promise<{
    valid: boolean;
    expired?: boolean;
    offline?: boolean;
    user?: BrivuUser;
    worker?: BusinessWorker;
    ownerSubscription?: any;
    ownerTrialInfo?: any;
    sessionId?: string;
    expiresAt?: number;
    message?: string;
  }> {
    if (!sessionToken) {
      return { valid: false, expired: false, message: 'No active session token.' };
    }

    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/auth/session`, {
          method: 'GET',
          headers: {
            'X-Brivu-Session': sessionToken,
            Authorization: `Bearer ${sessionToken}`,
          },
          cache: 'no-store',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await res.text();
      const parsed = parseWorkerResponse(text);

      if (res.ok && parsed.ok && parsed.data?.authenticated && parsed.data?.user) {
        return {
          valid: true,
          user: parsed.data.user as BrivuUser,
          worker: parsed.data.worker as BusinessWorker | undefined,
          ownerSubscription: parsed.data.ownerSubscription,
          ownerTrialInfo: parsed.data.ownerTrialInfo,
          sessionId: parsed.data.sessionId ? String(parsed.data.sessionId) : undefined,
          expiresAt: Number(parsed.data.expiresAt),
        };
      }

      if (res.status === 401) {
        return {
          valid: false,
          expired: true,
          message: parsed.data?.error || 'Your Briivu session has expired. Please sign in again.',
        };
      }

      return {
        valid: false,
        offline: true,
        message: parsed.data?.error || parsed.error || `Session check deferred (HTTP ${res.status})`,
      };
    } catch (err: any) {
      return {
        valid: false,
        offline: true,
        message: err?.message || 'Network unavailable for session check.',
      };
    }
  },

  /**
   * Revoke an active Brivu session on Cloudflare Worker (token sent strictly via headers, never body)
   */
  async logoutBrivuSession(
    sessionToken?: string,
    options?: { allOtherDevices?: boolean; allDevices?: boolean }
  ): Promise<{ ok: boolean; revokedCount?: number }> {
    if (!sessionToken) return { ok: false };
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      let res: Response;
      try {
        const bodyPayload =
          options?.allOtherDevices || options?.allDevices
            ? JSON.stringify({
                allOtherDevices: Boolean(options.allOtherDevices),
                allDevices: Boolean(options.allDevices),
              })
            : '{}';
        res = await fetch(`${cleanUrl}/api/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Brivu-Session': sessionToken,
            Authorization: `Bearer ${sessionToken}`,
          },
          keepalive: true,
          signal: controller.signal,
          body: bodyPayload,
        });
      } finally {
        clearTimeout(timeoutId);
      }
      const text = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(text);
      return {
        ok: res.ok && parsed.ok,
        revokedCount: Number(parsed.data?.revokedCount || 0),
      };
    } catch {
      return { ok: false };
    }
  },

  /**
   * List active devices/sessions for the currently signed-in account
   */
  async listActiveSessions(sessionToken: string): Promise<{
    success: boolean;
    sessions: BrivuActiveSessionInfo[];
    message?: string;
  }> {
    if (!sessionToken) return { success: false, sessions: [], message: 'No active session.' };
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/auth/sessions`, {
          method: 'GET',
          headers: {
            'X-Brivu-Session': sessionToken,
            Authorization: `Bearer ${sessionToken}`,
          },
          cache: 'no-store',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
      const text = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(text);
      if (res.ok && parsed.ok && Array.isArray(parsed.data?.sessions)) {
        return {
          success: true,
          sessions: parsed.data.sessions as BrivuActiveSessionInfo[],
        };
      }
      emitSessionExpiredIfUnauthorized(res.status, parsed.data);
      return {
        success: false,
        sessions: [],
        message: parsed.data?.error || parsed.error || 'Unable to load active devices.',
      };
    } catch (err: any) {
      return {
        success: false,
        sessions: [],
        message: err?.message || 'Unable to reach Briivu server.',
      };
    }
  },

  /**
   * Revoke a specific device session by ID
   */
  async revokeSessionById(
    sessionToken: string,
    sessionId: string
  ): Promise<{ success: boolean; isCurrent?: boolean; message?: string }> {
    if (!sessionToken || !sessionId) {
      return { success: false, message: 'Session details required.' };
    }
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl =
      isWorkerHostOrigin(currentOrigin)
        ? normalizeUrl(currentOrigin)
        : normalizeUrl(config.workerUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
          method: 'DELETE',
          headers: {
            'X-Brivu-Session': sessionToken,
            Authorization: `Bearer ${sessionToken}`,
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
      const text = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(text);
      if (res.ok && parsed.ok) {
        return {
          success: true,
          isCurrent: Boolean(parsed.data?.isCurrent),
        };
      }
      emitSessionExpiredIfUnauthorized(res.status, parsed.data);
      return {
        success: false,
        message: parsed.data?.error || parsed.error || 'Could not remove device session.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Network unavailable.',
      };
    }
  },

  /**
   * Fetch all stored user profiles and emails from Cloudflare
   */
  async getStoredUserProfiles(): Promise<{ success: boolean; users?: BrivuUser[]; emails?: string[] }> {
    const config = this.getConfig();
    const cleanUrl = normalizeUrl(config.workerUrl);
    try {
      const headers = this.getAuthHeaders();
      const res = await fetch(`${cleanUrl}/api/users/all`, { headers });
      if (res.ok) {
        const data = await res.json();
        return {
          success: true,
          users: data.users || [],
          emails: data.emails || [],
        };
      }
      return { success: false };
    } catch (err) {
      console.warn('Error fetching users from Cloudflare:', err);
      return { success: false };
    }
  },

  getHospitalityBaseUrl(): string {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const baseUrl = isWorkerHostOrigin(currentOrigin)
      ? currentOrigin
      : config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl;
    return normalizeUrl(baseUrl);
  },

  async workerLogin(params: {
    email: string;
    password?: string;
    pin?: string;
    businessEmail?: string;
  }): Promise<{
    success: boolean;
    multipleWorkspaces?: boolean;
    workspaces?: Array<{ businessEmail: string; workerName: string; role: string }>;
    user?: BrivuUser;
    worker?: BusinessWorker;
    ownerSubscription?: any;
    ownerTrialInfo?: any;
    sessionToken?: string;
    sessionId?: string;
    expiresAt?: number;
    businessProfile?: any;
    message?: string;
  }> {
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/worker/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const text = await res.text().catch(() => '');
      const parsed = parseWorkerResponse(text);
      const data = parsed.data || {};
      if (!res.ok || !data?.ok) {
        return {
          success: false,
          multipleWorkspaces: Boolean(data?.multipleWorkspaces),
          workspaces: Array.isArray(data?.workspaces) ? data.workspaces : undefined,
          message: data?.error || parsed.error || `HTTP ${res.status}`,
        };
      }
      return {
        success: true,
        user: data.user as BrivuUser,
        worker: data.worker as BusinessWorker,
        ownerSubscription: data.ownerSubscription,
        ownerTrialInfo: data.ownerTrialInfo,
        sessionToken: data.sessionToken,
        sessionId: data.sessionId,
        expiresAt: Number(data.expiresAt),
        businessProfile: data.businessProfile,
        message: data.message,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Unable to connect to Briivu server.',
      };
    }
  },

  async fetchWorkers(): Promise<{ success: boolean; workers?: BusinessWorker[]; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/workers`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, workers: parsed.data.workers || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveWorkerToD1(
    worker: Partial<BusinessWorker> & { name: string },
    credentials?: { password?: string; pin?: string }
  ): Promise<{ success: boolean; worker?: BusinessWorker; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/workers`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker,
          ...(credentials?.password ? { password: credentials.password } : {}),
          ...(credentials?.pin ? { pin: credentials.pin } : {}),
        }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, worker: parsed.data.worker as BusinessWorker };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async toggleWorkerActiveInD1(
    workerId: string,
    isActive: boolean
  ): Promise<{ success: boolean; isActive?: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/workers/${encodeURIComponent(workerId)}/toggle-active`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, isActive: Boolean(parsed.data.isActive) };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteWorkerInD1(workerId: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/workers/${encodeURIComponent(workerId)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveAdminMemberToD1(
    member: Partial<BusinessAdminMember> & { name: string; email: string },
    credentials?: { password?: string; pin?: string }
  ): Promise<{ success: boolean; member?: BusinessAdminMember; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/management/admins`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member,
          ...(credentials?.password ? { password: credentials.password } : {}),
          ...(credentials?.pin ? { pin: credentials.pin } : {}),
        }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, member: parsed.data.member as BusinessAdminMember };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteAdminMemberFromD1(memberId: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/management/admins/${encodeURIComponent(memberId)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async switchAdminWorkspace(businessEmail: string): Promise<{
    success: boolean;
    user?: BrivuUser;
    ownerSubscription?: any;
    ownerTrialInfo?: any;
    businessProfile?: any;
    sessionToken?: string;
    sessionId?: string;
    expiresAt?: number;
    message?: string;
  }> {
    if (!StorageService.getAuthSession()?.sessionToken) {
      return { success: false, message: 'Sign in first to switch business workspaces.' };
    }
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/auth/switch-workspace`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessEmail }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok || !parsed.data?.user || !parsed.data?.sessionToken) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return {
        success: true,
        user: parsed.data.user as BrivuUser,
        ownerSubscription: parsed.data.ownerSubscription,
        ownerTrialInfo: parsed.data.ownerTrialInfo,
        businessProfile: parsed.data.businessProfile,
        sessionToken: String(parsed.data.sessionToken),
        sessionId: parsed.data.sessionId ? String(parsed.data.sessionId) : undefined,
        expiresAt: Number(parsed.data.expiresAt) || Date.now() + DEFAULT_SESSION_INACTIVITY_MS,
        message: parsed.data.message,
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchBranches(): Promise<{ success: boolean; branches?: BusinessBranch[]; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/branches`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, branches: parsed.data.branches || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveBranchToD1(
    branch: BusinessBranch,
    options?: { password?: string }
  ): Promise<{ success: boolean; branch?: BusinessBranch; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const payload: Record<string, any> = { branch };
      if (options?.password && options.password.trim()) {
        payload.password = options.password.trim();
      }
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/branches`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, branch: parsed.data.branch };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteBranchInD1(branchId: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/branches/${encodeURIComponent(branchId)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      return res.ok && parsed.data?.ok ? { success: true } : { success: false, message: parsed.data?.error };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchDepartments(): Promise<{ success: boolean; departments?: BusinessDepartment[]; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/departments`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, departments: parsed.data.departments || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveDepartmentToD1(department: BusinessDepartment): Promise<{ success: boolean; department?: BusinessDepartment; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/departments`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ department }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, department: parsed.data.department };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteDepartmentInD1(departmentId: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/departments/${encodeURIComponent(departmentId)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      return res.ok && parsed.data?.ok ? { success: true } : { success: false, message: parsed.data?.error };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchMenu(): Promise<{ success: boolean; categories?: MenuCategory[]; items?: MenuItem[]; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/menu`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, categories: parsed.data.categories || [], items: parsed.data.items || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveMenuCategoryToD1(category: MenuCategory): Promise<{ success: boolean; category?: MenuCategory; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/menu/categories`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ category }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, category: parsed.data.category };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteMenuCategoryInD1(id: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/menu/categories/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      return res.ok && parsed.data?.ok ? { success: true } : { success: false, message: parsed.data?.error };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveMenuItemToD1(item: MenuItem): Promise<{ success: boolean; item?: MenuItem; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/menu/items`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ item }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, item: parsed.data.item };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteMenuItemInD1(id: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/menu/items/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      return res.ok && parsed.data?.ok ? { success: true } : { success: false, message: parsed.data?.error };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchWorkerPagesData(): Promise<{
    success: boolean;
    allowedPages?: WorkerAllowedPages;
    pagesData?: Record<string, any>;
    message?: string;
  }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/worker/pages-data`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return {
        success: true,
        allowedPages: parsed.data.allowedPages,
        pagesData: parsed.data.pagesData || {},
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveWorkerPagesDataToD1(pagesData: Record<string, any>): Promise<{
    success: boolean;
    updatedAt?: string;
    message?: string;
  }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/worker/pages-data`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ pagesData }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, updatedAt: parsed.data.updatedAt };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchRooms(): Promise<{ success: boolean; rooms?: BusinessRoom[]; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/rooms`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, rooms: parsed.data.rooms || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveRoomToD1(room: BusinessRoom): Promise<{ success: boolean; room?: BusinessRoom; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/rooms`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ room }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      return { success: true, room: parsed.data.room };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteRoomInD1(id: string, relatedIds?: string[]): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const uniqueRelated = Array.from(
        new Set((relatedIds || []).map((x) => String(x || '').trim()).filter((x) => x && x !== id))
      );
      const qs = uniqueRelated.length > 0 ? `?relatedIds=${encodeURIComponent(uniqueRelated.join(','))}` : '';
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/rooms/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      return res.ok && parsed.data?.ok ? { success: true } : { success: false, message: parsed.data?.error };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchFacilitiesFromD1(): Promise<{ success: boolean; facilities?: HotelFacility[]; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/facilities`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, facilities: parsed.data.facilities || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveFacilityToD1(facility: HotelFacility): Promise<{ success: boolean; facility?: HotelFacility; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/facilities`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, facility: parsed.data.facility };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteFacilityInD1(id: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/facilities/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchFacilityUsagesFromD1(facilityId?: string): Promise<{ success: boolean; usages?: FacilityUsageRecord[]; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const qs = facilityId ? `?facilityId=${encodeURIComponent(facilityId)}` : '';
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/facility-usages${qs}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, usages: parsed.data.usages || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async saveFacilityUsageToD1(usage: FacilityUsageRecord): Promise<{ success: boolean; usage?: FacilityUsageRecord; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/facility-usages`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ usage }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, usage: parsed.data.usage };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteFacilityUsageInD1(id: string): Promise<{ success: boolean; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/facility-usages/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchOrdersFromD1(filters?: { status?: string; orderType?: string; branchId?: string }): Promise<{
    success: boolean;
    orders?: BusinessOrder[];
    message?: string;
  }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const qs = new URLSearchParams();
      if (filters?.status) qs.set('status', filters.status);
      if (filters?.orderType) qs.set('orderType', filters.orderType);
      if (filters?.branchId) qs.set('branchId', filters.branchId);
      const qStr = qs.toString();
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders${qStr ? `?${qStr}` : ''}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, orders: parsed.data.orders || [] };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchLiveOrdersDelta(since?: string): Promise<{
    success: boolean;
    serverTime?: string;
    orders?: BusinessOrder[];
    notifications?: OrderNotificationItem[];
    status?: number;
    message?: string;
  }> {
    if (!StorageService.getAuthSession()?.sessionToken) {
      return { success: false, message: 'Unauthenticated' };
    }
    try {
      const url = `${this.getHospitalityBaseUrl()}/api/orders/live${since ? `?since=${encodeURIComponent(since)}` : ''}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        cache: 'no-store',
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return {
        success: true,
        serverTime: parsed.data.serverTime,
        orders: parsed.data.orders || [],
        notifications: parsed.data.notifications || [],
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async markNotificationsReadInD1(notificationIds: string[]): Promise<{ success: boolean }> {
    if (!StorageService.getAuthSession()?.sessionToken || notificationIds.length === 0) return { success: false };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/notifications/read`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationIds }),
      });
      return { success: res.ok };
    } catch {
      return { success: false };
    }
  },

  async registerPushTokenInD1(params: {
    deviceId: string;
    token: string;
    platform: 'web' | 'android' | 'ios';
    deviceLabel?: string;
  }): Promise<{ success: boolean }> {
    if (!StorageService.getAuthSession()?.sessionToken || !params.deviceId || !params.token) {
      return { success: false };
    }
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/notifications/push-token`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      return { success: res.ok };
    } catch {
      return { success: false };
    }
  },

  async disablePushTokenInD1(deviceId: string): Promise<{ success: boolean }> {
    if (!StorageService.getAuthSession()?.sessionToken || !deviceId) {
      return { success: false };
    }
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/notifications/push-token/disable`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId }),
      });
      return { success: res.ok };
    } catch {
      return { success: false };
    }
  },

  async exportNotificationHistoryFromD1(params: {
    from?: string;
    to?: string;
    branchId?: string;
  }): Promise<{
    success: boolean;
    businessName?: string;
    branchScope?: string;
    exportedBy?: string;
    notifications?: OrderNotificationItem[];
    status?: number;
    message?: string;
  }> {
    if (!StorageService.getAuthSession()?.sessionToken) {
      return { success: false, message: 'Unauthenticated' };
    }
    try {
      const query = new URLSearchParams();
      if (params.from) query.set('from', params.from);
      if (params.to) query.set('to', params.to);
      if (params.branchId && params.branchId !== 'all') query.set('branchId', params.branchId);
      const qs = query.toString();
      const res = await fetch(
        `${this.getHospitalityBaseUrl()}/api/notifications/export${qs ? `?${qs}` : ''}`,
        {
          method: 'GET',
          headers: this.getAuthHeaders(),
          cache: 'no-store',
        }
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return {
        success: true,
        businessName: parsed.data.businessName,
        branchScope: parsed.data.branchScope,
        exportedBy: parsed.data.exportedBy,
        notifications: Array.isArray(parsed.data.notifications) ? parsed.data.notifications : [],
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async syncOrderToD1(order: any): Promise<{
    success: boolean;
    order?: BusinessOrder;
    conflict?: boolean;
    idempotent?: boolean;
    status?: number;
    message?: string;
  }> {
    if (!this.isConfigured() || !StorageService.getAuthSession()?.sessionToken) {
      return { success: false, message: 'Offline or unauthenticated' };
    }
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ order }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return {
          success: false,
          status: res.status,
          conflict: Boolean(parsed.data?.conflict || res.status === 409),
          message: parsed.data?.error || `HTTP ${res.status}`,
        };
      }
      return {
        success: true,
        order: parsed.data.order as BusinessOrder | undefined,
        idempotent: Boolean(parsed.data.idempotent),
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async claimDepartmentTaskInD1(
    orderId: string,
    taskId: string
  ): Promise<{ success: boolean; conflict?: boolean; status?: number; order?: BusinessOrder; task?: OrderDepartmentTask; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(
        `${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(orderId)}/tasks/${encodeURIComponent(taskId)}/claim`,
        {
          method: 'POST',
          headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
          body: '{}',
        }
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return {
          success: false,
          status: res.status,
          conflict: Boolean(parsed.data?.conflict || res.status === 409),
          message: parsed.data?.error || `HTTP ${res.status}`,
        };
      }
      return { success: true, order: parsed.data.order, task: parsed.data.task };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async updateDepartmentTaskStatusInD1(
    orderId: string,
    taskId: string,
    status: OrderDepartmentTask['status']
  ): Promise<{ success: boolean; status?: number; order?: BusinessOrder; task?: OrderDepartmentTask; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(
        `${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(orderId)}/tasks/${encodeURIComponent(taskId)}/status`,
        {
          method: 'POST',
          headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, order: parsed.data.order, task: parsed.data.task };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async forwardOrderInD1(
    orderId: string,
    payload: { toAttendantId?: string; toAttendantName?: string; toDepartmentId?: string; toDepartmentName?: string; taskId?: string; reason?: string }
  ): Promise<{ success: boolean; status?: number; order?: BusinessOrder; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(orderId)}/forward`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, order: parsed.data.order };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async transitionOrderInD1(
    order: any,
    status: string,
    reason?: string,
    expectedCheckoutAt?: string
  ): Promise<{ success: boolean; status?: number; order?: BusinessOrder; message?: string }> {
    if (!this.isConfigured() || !StorageService.getAuthSession()?.sessionToken) {
      return { success: false, message: 'Offline or unauthenticated' };
    }
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(order.id)}/status`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ order, status, reason, ...(expectedCheckoutAt ? { expectedCheckoutAt } : {}) }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, order: parsed.data.order as BusinessOrder | undefined };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async recordOrderPaymentInD1(
    orderId: string,
    payload: { amount: number; method: string; reference?: string; notes?: string; submitForVerification?: boolean; finalizeCompletion?: boolean }
  ): Promise<{ success: boolean; status?: number; order?: BusinessOrder; paymentEntry?: OrderPaymentEntry; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(orderId)}/payments`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, order: parsed.data.order, paymentEntry: parsed.data.paymentEntry };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async verifyAndCompleteOrderInD1(
    orderId: string,
    payload: { amountPaid?: number; paymentMethod?: string; discountAmount?: number; receiptId?: string }
  ): Promise<{ success: boolean; duplicate?: boolean; status?: number; order?: BusinessOrder; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(orderId)}/verify-complete`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return {
          success: false,
          status: res.status,
          duplicate: Boolean(parsed.data?.duplicate),
          message: parsed.data?.error || `HTTP ${res.status}`,
        };
      }
      return { success: true, order: parsed.data.order };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async completeOrderPaymentInD1(order: any): Promise<{
    success: boolean;
    duplicate?: boolean;
    status?: number;
    order?: BusinessOrder;
    message?: string;
  }> {
    if (!this.isConfigured() || !StorageService.getAuthSession()?.sessionToken) {
      return { success: false, message: 'Offline or unauthenticated' };
    }
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(order.id)}/complete-payment`, {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order,
          amountPaid: order.amountPaid,
          paymentMethod: order.paymentMethod,
          discountAmount: order.discountAmount,
          receiptId: order.receiptId,
        }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return {
          success: false,
          status: res.status,
          duplicate: Boolean(parsed.data?.duplicate),
          message: parsed.data?.error || `HTTP ${res.status}`,
        };
      }
      return { success: true, order: parsed.data.order as BusinessOrder | undefined };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async refundOrderInD1(
    orderId: string,
    payload: { amount: number; method?: string; reason: string }
  ): Promise<{ success: boolean; status?: number; order?: BusinessOrder; refundEntry?: OrderRefundEntry; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(orderId)}/refund`, {
        method: 'POST',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, order: parsed.data.order, refundEntry: parsed.data.refundEntry };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async updateOrderInD1(
    order: BusinessOrder
  ): Promise<{ success: boolean; status?: number; order?: BusinessOrder; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(order.id)}`, {
        method: 'PUT',
        headers: { ...this.getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ order }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true, order: parsed.data.order as BusinessOrder | undefined };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async deleteOrderInD1(
    orderId: string
  ): Promise<{ success: boolean; status?: number; message?: string }> {
    if (!StorageService.getAuthSession()?.sessionToken) return { success: false, message: 'Unauthenticated' };
    try {
      const res = await fetch(`${this.getHospitalityBaseUrl()}/api/orders/${encodeURIComponent(orderId)}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, parsed.data);
        return { success: false, status: res.status, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable' };
    }
  },

  async fetchPublicQrCatalog(
    pageId: string,
    emailOverride?: string,
    timeoutMs = 6000
  ): Promise<{
    success: boolean;
    expired?: boolean;
    allowCustomerOrdering?: boolean;
    allowWhatsAppOrdering?: boolean;
    currency?: string;
    businessName?: string;
    venueType?: string;
    menuCategories?: string[];
    menuItems?: PublicCustomerMenuItem[];
    rooms?: PublicCustomerRoom[];
    services?: PublicCustomerService[];
    message?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const effectiveWorkerUrl = isWorkerHostOrigin(currentOrigin)
      ? currentOrigin
      : (config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    if (!effectiveWorkerUrl || !pageId) {
      return { success: false, message: 'Public catalog unavailable' };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const cleanEmail = (emailOverride || '').toLowerCase().trim();
      const params = new URLSearchParams();
      if (cleanEmail) params.set('email', cleanEmail);
      params.set('_t', String(Date.now()));
      const res = await fetch(
        `${normalizeUrl(effectiveWorkerUrl)}/api/public/qr-catalog/${encodeURIComponent(pageId)}?${params.toString()}`,
        {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        return {
          success: false,
          expired: Boolean(parsed.data?.expired),
          message: parsed.data?.error || `HTTP ${res.status}`,
        };
      }
      return {
        success: true,
        allowCustomerOrdering: parsed.data.allowCustomerOrdering !== false,
        allowWhatsAppOrdering: parsed.data.allowWhatsAppOrdering !== false,
        currency: parsed.data.currency,
        businessName: parsed.data.businessName,
        venueType: parsed.data.venueType,
        menuCategories: Array.isArray(parsed.data.menuCategories)
          ? parsed.data.menuCategories
              .map((c: any) => (typeof c === 'string' ? c : String(c?.name || '')))
              .filter(Boolean)
          : [],
        menuItems: Array.isArray(parsed.data.menuItems) ? parsed.data.menuItems : [],
        rooms: Array.isArray(parsed.data.rooms) ? parsed.data.rooms : [],
        services: Array.isArray(parsed.data.services) ? parsed.data.services : [],
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to load catalog' };
    } finally {
      clearTimeout(timeoutId);
    }
  },

  async submitPublicCustomerOrder(payload: {
    pageId: string;
    ownerEmailHint?: string;
    clientRequestId?: string;
    orderKind: 'menu' | 'room';
    orderType?: 'dine_in' | 'bar_counter' | 'takeaway' | 'delivery' | 'room_booking';
    customerName?: string;
    customerPhone?: string;
    tableNumber?: string;
    roomNumber?: string;
    deliveryAddress?: string;
    notes?: string;
    items?: Array<{
      menuItemId: string;
      serviceId?: string;
      itemName?: string;
      quantity: number;
      variant?: string;
      specialInstructions?: string;
      additionalFeeSelections?: Array<{ id: string; quantity: number }>;
    }>;
    roomBooking?: {
      roomId?: string;
      roomNumber?: string;
      stayType: 'overnight' | 'short_stay' | 'hourly';
      checkInAt: string;
      expectedCheckoutAt: string;
      guestsCount?: number;
    };
  }): Promise<{
    success: boolean;
    status?: number;
    conflict?: boolean;
    expired?: boolean;
    idempotent?: boolean;
    order?: PublicCustomerOrderStatusView;
    message?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const effectiveWorkerUrl = isWorkerHostOrigin(currentOrigin)
      ? currentOrigin
      : (config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    if (!effectiveWorkerUrl) {
      return { success: false, message: 'Order service URL unavailable' };
    }

    try {
      const res = await fetch(`${normalizeUrl(effectiveWorkerUrl)}/api/public/customer-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        return {
          success: false,
          status: res.status,
          conflict: Boolean(parsed.data?.conflict),
          expired: Boolean(parsed.data?.expired),
          message: parsed.data?.error || `Unable to submit order (HTTP ${res.status})`,
        };
      }
      return {
        success: true,
        status: res.status,
        idempotent: Boolean(parsed.data?.idempotent),
        order: parsed.data.order as PublicCustomerOrderStatusView,
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network unavailable while sending order' };
    }
  },

  async fetchPublicCustomerOrder(
    orderId: string,
    trackingToken: string
  ): Promise<{ success: boolean; status?: number; order?: PublicCustomerOrderStatusView; message?: string }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const effectiveWorkerUrl = isWorkerHostOrigin(currentOrigin)
      ? currentOrigin
      : (config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    if (!effectiveWorkerUrl || !orderId || !trackingToken) {
      return { success: false, message: 'Missing order tracking reference' };
    }

    try {
      const params = new URLSearchParams({ token: trackingToken, _t: String(Date.now()) });
      const res = await fetch(
        `${normalizeUrl(effectiveWorkerUrl)}/api/public/customer-orders/${encodeURIComponent(orderId)}?${params.toString()}`,
        {
          method: 'GET',
          cache: 'no-store',
        }
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        return {
          success: false,
          status: res.status,
          message: parsed.data?.error || `HTTP ${res.status}`,
        };
      }
      return { success: true, order: parsed.data.order as PublicCustomerOrderStatusView };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to refresh order status' };
    }
  },

  async trackPublicCustomerOrders(
    orders: Array<{ orderId: string; trackingToken: string }>
  ): Promise<{ success: boolean; orders?: PublicCustomerOrderStatusView[]; message?: string }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const effectiveWorkerUrl = isWorkerHostOrigin(currentOrigin)
      ? currentOrigin
      : (config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    if (!effectiveWorkerUrl || orders.length === 0) {
      return { success: true, orders: [] };
    }

    try {
      const res = await fetch(`${normalizeUrl(effectiveWorkerUrl)}/api/public/customer-orders/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (!res.ok || !parsed.data?.ok) {
        return { success: false, message: parsed.data?.error || `HTTP ${res.status}` };
      }
      return {
        success: true,
        orders: Array.isArray(parsed.data.orders) ? (parsed.data.orders as PublicCustomerOrderStatusView[]) : [],
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to track orders' };
    }
  },

  async requestPasswordReset(email: string): Promise<{ success: boolean; message?: string }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    try {
      const res = await fetch(`${cleanUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (res.ok && parsed.ok) {
        return {
          success: true,
          message: parsed.data?.message || 'Check your email for the 6-digit password reset code.',
        };
      }
      return {
        success: false,
        message: parsed.data?.error || parsed.error || `Request failed (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to send reset code.' };
    }
  },

  async confirmPasswordReset(
    email: string,
    code: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    try {
      const res = await fetch(`${cleanUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, newPassword }),
      });
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      if (res.ok && parsed.ok) {
        return {
          success: true,
          message: parsed.data?.message || 'Password reset successfully! You can now sign in.',
        };
      }
      return {
        success: false,
        message: parsed.data?.error || parsed.error || `Reset failed (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to reset password.' };
    }
  },

  async triggerBrevoAlert(params: {
    type: 'low_stock_alert' | 'expiry_warning';
    title: string;
    message: string;
    itemKey: string;
    meta?: Record<string, any>;
  }): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const sessionToken = StorageService.getAuthSession()?.sessionToken;
    if (!sessionToken) return;
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);
    if (!cleanUrl) return;

    try {
      await fetch(`${cleanUrl}/api/notifications/brevo-alert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Brivu-Session': sessionToken,
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(params),
      });
    } catch {
      // Non-blocking operational email notification
    }
  },

  async createPesapalSubscriptionCheckout(params: {
    tierId: 'basic' | 'growth' | 'enterprise';
    planId: '1-month' | '6-months' | '1-year';
    currency?: string;
  }): Promise<{
    ok: boolean;
    redirectUrl?: string;
    orderTrackingId?: string;
    merchantReference?: string;
    currency?: string;
    amount?: number;
    authRequired?: boolean;
    error?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    if (!cleanUrl) {
      return { ok: false, error: 'Server endpoint is not configured.' };
    }

    const headers = this.getAuthHeaders();
    headers['Content-Type'] = 'application/json';

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/pesapal/create-order`, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify(params),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      const data = parsed.data;
      if (!res.ok || !parsed.ok || !data?.ok || !data?.redirectUrl) {
        emitSessionExpiredIfUnauthorized(res.status, data);
        return {
          ok: false,
          authRequired: Boolean(data?.authRequired || res.status === 401),
          error: data?.error || parsed.error || `Unable to start Pesapal checkout (HTTP ${res.status}).`,
        };
      }

      let isSafePesapalUrl = false;
      try {
        const parsedUrl = new URL(String(data.redirectUrl));
        isSafePesapalUrl =
          parsedUrl.protocol === 'https:' &&
          (parsedUrl.hostname === 'pay.pesapal.com' ||
            parsedUrl.hostname === 'cybqa.pesapal.com' ||
            parsedUrl.hostname.endsWith('.pesapal.com'));
      } catch {}

      if (!isSafePesapalUrl) {
        return { ok: false, error: 'Received an invalid Pesapal checkout link.' };
      }

      return {
        ok: true,
        redirectUrl: String(data.redirectUrl),
        orderTrackingId: data.orderTrackingId ? String(data.orderTrackingId) : undefined,
        merchantReference: data.merchantReference ? String(data.merchantReference) : undefined,
        currency: data.currency ? String(data.currency) : undefined,
        amount: typeof data.amount === 'number' ? data.amount : undefined,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.name === 'AbortError'
          ? 'Pesapal checkout request timed out. Please try again.'
          : err?.message || 'Unable to connect to Pesapal payment service.',
      };
    }
  },

  async verifyPesapalSubscriptionOrder(params?: {
    orderTrackingId?: string;
    merchantReference?: string;
  }): Promise<{
    ok: boolean;
    verified?: boolean;
    failed?: boolean;
    status?: string;
    subscription?: any;
    trialInfo?: any;
    message?: string;
    error?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);

    if (!cleanUrl) {
      return { ok: false, error: 'Server endpoint is not configured.' };
    }

    const headers = this.getAuthHeaders();
    headers['Content-Type'] = 'application/json';

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      let res: Response;
      try {
        res = await fetch(`${cleanUrl}/api/pesapal/verify-order`, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify(params || {}),
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      const data = parsed.data;
      if (!res.ok || !parsed.ok || !data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, data);
        return {
          ok: false,
          error: data?.error || parsed.error || `Verification failed (HTTP ${res.status}).`,
        };
      }

      if (data.verified && data.subscription) {
        StorageService.saveSubscription(data.subscription);
      }

      return {
        ok: true,
        verified: Boolean(data.verified),
        failed: Boolean(data.failed),
        status: data.status ? String(data.status) : undefined,
        subscription: data.subscription || undefined,
        trialInfo: data.trialInfo || undefined,
        message: data.message ? String(data.message) : undefined,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Unable to verify Pesapal payment right now.',
      };
    }
  },

  async _fetchDomainWithTimeout(
    fullUrl: string,
    init: RequestInit,
    timeoutMs = 10000
  ): Promise<Response> {
    const attemptFetch = async (attemptUrl: string): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(attemptUrl, {
          ...init,
          cache: 'no-store',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    };
    try {
      return await attemptFetch(fullUrl);
    } catch (firstErr: any) {
      const msg = String(firstErr?.message || '');
      const isTransient =
        firstErr?.name === 'AbortError' ||
        /failed to fetch|network|load failed|abort|timeout/i.test(msg);
      if (!isTransient || String(init.method || 'GET').toUpperCase() !== 'GET') {
        throw firstErr;
      }
      await new Promise((r) => setTimeout(r, 250));
      const sep = fullUrl.includes('?') ? '&' : '?';
      return await attemptFetch(`${fullUrl}${sep}_r=${Date.now()}`);
    }
  },

  async fetchMyDomainInfo(): Promise<{
    ok: boolean;
    subdomain?: string;
    domainUrl?: string;
    aliases?: string[];
    suggestedSlug?: string;
    hiddenFromSearchPages?: string[];
    error?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);
    if (!cleanUrl) return { ok: false, error: 'Server URL not configured.' };
    try {
      const headers = this.getAuthHeaders();
      const userEmail = this.getUserEmail();
      if (userEmail) {
        headers['X-User-Email'] = userEmail;
        headers['X-User-Id'] = userEmail;
      }
      const query = userEmail ? `?email=${encodeURIComponent(userEmail)}` : '';
      const res = await this._fetchDomainWithTimeout(
        `${cleanUrl}/api/domains/me${query}`,
        { method: 'GET', headers },
        15000
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      const data = parsed.data;
      if (!res.ok || !parsed.ok || !data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, data);
        return { ok: false, error: data?.error || parsed.error || `HTTP ${res.status}` };
      }
      if (data.subdomain) {
        StorageService.setAuthoritativeSubdomain(
          String(data.subdomain),
          Array.isArray(data.aliases) ? data.aliases : undefined
        );
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
        }
      }
      const hiddenFromSearchPages = Array.isArray(data.hiddenFromSearchPages)
        ? data.hiddenFromSearchPages.map((k: any) => String(k || '').toLowerCase().trim()).filter(Boolean)
        : [];
      return {
        ok: true,
        subdomain: data.subdomain ? String(data.subdomain) : undefined,
        domainUrl: data.domainUrl ? String(data.domainUrl) : undefined,
        aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : [],
        suggestedSlug: data.suggestedSlug ? String(data.suggestedSlug) : undefined,
        hiddenFromSearchPages,
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        ok: false,
        error: isTimeout
          ? 'Connection timed out while loading domain details. Please check your internet and try again.'
          : err?.message || 'Unable to load domain details.',
      };
    }
  },

  async checkSubdomainAvailability(subdomain: string): Promise<{
    ok: boolean;
    available: boolean;
    slug: string;
    domainUrl?: string;
    ownedBySelf?: boolean;
    error?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);
    if (!cleanUrl) return { ok: false, available: false, slug: '', error: 'Server URL not configured.' };
    try {
      const headers = this.getAuthHeaders();
      const userEmail = this.getUserEmail();
      if (userEmail) {
        headers['X-User-Email'] = userEmail;
        headers['X-User-Id'] = userEmail;
      }
      const res = await this._fetchDomainWithTimeout(
        `${cleanUrl}/api/domains/check?subdomain=${encodeURIComponent(subdomain)}`,
        { method: 'GET', headers },
        10000
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      const data = parsed.data;
      if (!res.ok || !parsed.ok || !data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, data);
        return {
          ok: false,
          available: false,
          slug: String(data?.slug || ''),
          error: data?.error || parsed.error || `HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        available: Boolean(data.available),
        slug: String(data.slug || ''),
        domainUrl: data.domainUrl ? String(data.domainUrl) : undefined,
        ownedBySelf: Boolean(data.ownedBySelf),
        error: data.error ? String(data.error) : undefined,
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        ok: false,
        available: false,
        slug: '',
        error: isTimeout
          ? 'Availability check timed out. Please check your internet connection and tap Check again.'
          : err?.message === 'Failed to fetch'
          ? 'Network request failed. Please check your connection or refresh the app and try again.'
          : err?.message || 'Could not check subdomain availability.',
      };
    }
  },

  async claimBusinessSubdomain(subdomain: string): Promise<{
    ok: boolean;
    subdomain?: string;
    domainUrl?: string;
    aliases?: string[];
    error?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);
    if (!cleanUrl) return { ok: false, error: 'Server URL not configured.' };
    try {
      const headers = this.getAuthHeaders();
      headers['Content-Type'] = 'application/json';
      const userEmail = this.getUserEmail();
      if (userEmail) {
        headers['X-User-Email'] = userEmail;
        headers['X-User-Id'] = userEmail;
      }
      const res = await this._fetchDomainWithTimeout(
        `${cleanUrl}/api/domains/claim`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ subdomain }),
        },
        12000
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      const data = parsed.data;
      if (!res.ok || !parsed.ok || !data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, data);
        return {
          ok: false,
          error: data?.error || parsed.error || `Could not save subdomain (HTTP ${res.status}).`,
        };
      }
      if (data.subdomain) {
        StorageService.setAuthoritativeSubdomain(
          String(data.subdomain),
          Array.isArray(data.aliases) ? data.aliases : undefined
        );
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
        }
      }
      return {
        ok: true,
        subdomain: data.subdomain ? String(data.subdomain) : undefined,
        domainUrl: data.domainUrl ? String(data.domainUrl) : undefined,
        aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : [],
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        ok: false,
        error: isTimeout
          ? 'Saving subdomain timed out. Please check your connection and try again.'
          : err?.message === 'Failed to fetch'
          ? 'Network request failed. Please check your connection or refresh the app and try again.'
          : err?.message || 'Unable to update subdomain right now.',
      };
    }
  },

  async releaseSubdomainAlias(subdomain: string): Promise<{
    ok: boolean;
    aliases?: string[];
    error?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);
    if (!cleanUrl) return { ok: false, error: 'Server URL not configured.' };
    try {
      const headers = this.getAuthHeaders();
      headers['Content-Type'] = 'application/json';
      const res = await this._fetchDomainWithTimeout(
        `${cleanUrl}/api/domains/release-alias`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ subdomain }),
        },
        10000
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      const data = parsed.data;
      if (!res.ok || !parsed.ok || !data?.ok) {
        return { ok: false, error: data?.error || parsed.error || `HTTP ${res.status}` };
      }
      const current = StorageService.getProfile();
      if (current.subdomain) {
        StorageService.setAuthoritativeSubdomain(
          current.subdomain,
          Array.isArray(data.aliases) ? data.aliases : []
        );
      }
      return {
        ok: true,
        aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : [],
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        ok: false,
        error: isTimeout
          ? 'Request timed out. Please try again.'
          : err?.message || 'Could not release legacy alias.',
      };
    }
  },

  async setDomainPageSearchVisibility(
    pageKey: string,
    hidden: boolean
  ): Promise<{
    ok: boolean;
    hiddenFromSearchPages?: string[];
    error?: string;
  }> {
    const config = this.getConfig();
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const cleanUrl = isWorkerHostOrigin(currentOrigin)
      ? normalizeUrl(currentOrigin)
      : normalizeUrl(config.workerUrl || DEFAULT_CLOUDFLARE_CONFIG.workerUrl);
    if (!cleanUrl) return { ok: false, error: 'Server URL not configured.' };
    try {
      const headers = this.getAuthHeaders();
      headers['Content-Type'] = 'application/json';
      const res = await this._fetchDomainWithTimeout(
        `${cleanUrl}/api/domains/search-visibility`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ pageKey, hidden }),
        },
        10000
      );
      const parsed = parseWorkerResponse(await res.text().catch(() => ''));
      const data = parsed.data;
      if (!res.ok || !parsed.ok || !data?.ok) {
        emitSessionExpiredIfUnauthorized(res.status, data);
        return { ok: false, error: data?.error || parsed.error || `HTTP ${res.status}` };
      }
      const savedKeys = Array.isArray(data.hiddenFromSearchPages)
        ? data.hiddenFromSearchPages.map((k: any) => String(k || '').toLowerCase().trim()).filter(Boolean)
        : [];
      try {
        const current = StorageService.getProfile();
        StorageService.saveProfile({ ...current, hiddenFromSearchPages: savedKeys });
      } catch {}
      return { ok: true, hiddenFromSearchPages: savedKeys };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        ok: false,
        error: isTimeout
          ? 'Request timed out. Please try again.'
          : err?.message || 'Could not update search visibility.',
      };
    }
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('brivu_auto_cloud_sync_request', () => {
    if (CloudflareService.shouldAutoSyncData()) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
  });
}
