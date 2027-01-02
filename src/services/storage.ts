import {
  AppBackupData,
  AppSettings,
  ActiveScreen,
  DefaultStartPageConfig,
  BusinessProfile,
  Receipt,
  ReceiptTemplateId,
  ReceiptItem,
  InventoryProduct,
  InventoryProductVariant,
  InventorySale,
  InventoryExpense,
  InventoryDebt,
  ShoppingListItem,
  ShoppingCategory,
  ShoppingFolder,
  ProductCategory,
  Customer,
  CustomerPaymentRecord,
  PaymentMethod,
  PosDraftOrder,
  BusinessAgent,
  AgentLedgerRecord,
  BusinessWorker,
  StaffAttendanceRecord,
  StaffLossRecord,
  StaffSaleRecord,
  StaffIncidentRecord,
  StaffDutyRecord,
  StaffSalaryPaymentRecord,
  SchoolTermConfig,
  SchoolTermFilterId,
  SchoolTermArchive,
  QRCodeHostedPage,
  WebsiteAppQrItem,
  SocialQrItem,
  EventQrItem,
  RoomQrItem,
  UserSubscription,
  AppLockConfig,
  CloudflareConfig,
  ThermalPrinterDevice,
  BrivuUser,
  BrivuAuthSession,
  BusinessTypeId,
  SectorRecord,
  Supplier,
  SupplierPayment,
  StockPurchase,
  PurchaseFolder,
  StockPurchaseItem,
  StockPurchaseStoreSplit,
  PurchaseStatus,
  PurchaseAllocationEntry,
  PurchaseAttachment,
  ProductUnitConfig,
  StockMovement,
  StockMovementType,
  StockDisplayMode,
  StockBatch,
  BatchAllocation,
  StaffGuestPermissions,
  GuestPermissionKey,
  GuestVisit,
  GuestRoomAssignment,
  GuestAmenityCatalogItem,
  GuestAmenityRequest,
  GuestSpecialRequest,
  BusinessOrder,
  StaffOrderPermissions,
  OrderPermissionKey,
  BusinessBranch,
  BusinessDepartment,
  MenuCategory,
  MenuItem,
  BusinessRoom,
  OrderNotificationItem,
  OfflineOrderMutation,
  WorkerAllowedPages,
  WorkerPageKey,
  StaffQrPermissions,
  QrPermissionKey,
  HotelFacility,
  FacilityUsageRecord,
  FacilityActivityEntry,
  PriceOverrideRecord,
  SalePriceTier,
  BusinessStore,
  StockTransferRecord,
  StockTransferStatus,
  ReturnedItemRecord,
  CashRegisterSession,
  CashRegisterMovement,
  CashRegisterSessionMetrics,
  CashRegisterBreakdownItem,
  SalesLead,
  MoneyTransaction,
  FinancialYearConfig,
  AdminCrudPermissions,
  AdminRole,
  BusinessAdminMember,
  ActivityLogAction,
  ActivityLogEntry,
  VatSettings,
  EfrisAccountConfig,
  EfrisDictionaryData,
  EfrisFiscalLog,
  EfrisInvoiceRecord,
  EfrisProductMapping,
  SocialPlatformId,
  SocialAccountConnection,
  SocialScheduledPost,
} from '../types';
import { PushNotificationService } from './pushNotificationService';
import { CloudflareService } from './cloudflareService';
import { QRHostingService } from './qrHostingService';
import {
  DEFAULT_STAFF_ORDER_PERMISSIONS,
  FULL_OWNER_ALLOWED_PAGES,
  FULL_OWNER_ORDER_PERMISSIONS,
  FULL_QR_ACCESS_PERMISSIONS,
  buildAdminOrderPermissions,
  buildAdminQrPermissions,
  intervalsOverlap,
  isOrderPreparingOrLater,
  resolveWorkerAllowedPages,
  resolveWorkerQrPermissions,
} from '../utils/orderHelpers';
import { resolveCloudMediaUrl } from '../utils/mediaUrl';
import {
  isMeaningfulBusinessNameForSubdomain,
  sanitizeSubdomainSlug,
  suggestSubdomainFromBusinessName,
} from '../utils/subdomain';
import {
  allocateStockFEFO,
  calculateBatchExpiryStatus,
  formatInventoryStockLabel,
  getCostPerBaseUnit,
  getDaysUntilExpiry,
  getProductBaseUnit,
  getProductLowStockThreshold,
  getProductStockValuation,
  getUnexpiredAvailableStockBase,
  isProductLowStock,
  normalizeProductUnits,
  roundCurrency,
  roundStockQty,
  roundUnitCost,
  shouldTriggerLowStockAlert,
  toBaseUnits,
  validateProductSellingPrice,
} from '../utils/unitConversion';
import {
  getPlanEntitlements,
  normalizeSubscriptionTier,
  PlanEntitlements,
  resolveEffectivePlanTier,
} from '../utils/planEntitlements';
import {
  isNotificationInCurrentKampalaMonth,
} from '../utils/notificationHelpers';

const STORAGE_KEYS = {
  PROFILE: 'quickreceipt_business_profile_v1',
  SETTINGS: 'quickreceipt_app_settings_v1',
  RECEIPTS: 'quickreceipt_receipts_list_v1',
  DRAFT: 'quickreceipt_current_draft_v1',
  INVENTORY_PRODUCTS: 'quickreceipt_inventory_products_v1',
  INVENTORY_SALES: 'quickreceipt_inventory_sales_v1',
  INVENTORY_EXPENSES: 'quickreceipt_inventory_expenses_v1',
  INVENTORY_DEBTS: 'quickreceipt_inventory_debts_v1',
  SUPPLIERS: 'brivu_inventory_suppliers_v1',
  STOCK_PURCHASES: 'brivu_inventory_purchases_v1',
  PURCHASE_FOLDERS: 'brivu_purchase_folders_v1',
  STOCK_MOVEMENTS: 'brivu_inventory_movements_v1',
  SHOPPING_LIST: 'quickreceipt_shopping_list_v1',
  SHOPPING_CATEGORIES: 'quickreceipt_shopping_categories_v1',
  SHOPPING_FOLDERS: 'brivu_shopping_folders_v1',
  PRODUCT_CATEGORIES: 'quickreceipt_product_categories_v1',
  CUSTOMERS: 'quickreceipt_customers_v1',
  CUSTOMER_PAYMENTS: 'brivu_customer_payments_v1',
  SUPPLIER_PAYMENTS: 'brivu_supplier_payments_v1',
  AGENTS: 'quickreceipt_agents_v1',
  AGENT_LEDGER: 'quickreceipt_agent_ledger_v1',
  WORKERS: 'quickreceipt_workers_v1',
  STAFF_ATTENDANCE: 'quickreceipt_staff_attendance_v1',
  STAFF_LOSSES: 'quickreceipt_staff_losses_v1',
  STAFF_SALES: 'quickreceipt_staff_sales_v1',
  STAFF_INCIDENTS: 'quickreceipt_staff_incidents_v1',
  STAFF_DUTIES: 'brivu_staff_duties_v1',
  STAFF_SALARY_PAYMENTS: 'brivu_staff_salary_payments_v1',
  SCHOOL_TERMS: 'brivu_school_terms_v1',
  SCHOOL_TERM_ARCHIVES: 'brivu_school_term_archives_v1',
  ACTIVE_SCHOOL_TERM: 'brivu_active_school_term_v1',
  QR_HOSTED_PAGES: 'quickreceipt_qr_hosted_pages_v1',
  WEBSITES_QR: 'quickreceipt_websites_apps_qr_v1',
  SOCIALS_QR: 'quickreceipt_socials_qr_v1',
  EVENTS_QR: 'quickreceipt_events_qr_v1',
  ROOMS_QR: 'quickreceipt_rooms_qr_v1',
  SUBSCRIPTION: 'quickreceipt_subscription_v1',
  APP_LOCK: 'quickreceipt_app_lock_config_v1',
  APP_LOCKED_STATE: 'quickreceipt_app_locked_state_v1',
  CLOUDFLARE: 'quickreceipt_cloudflare_config_v1',
  DELETED_RECEIPTS: 'quickreceipt_deleted_receipt_ids_v1',
  DELETED_PRODUCTS: 'brivu_deleted_products_v1',
  DELETED_EVENTS_QR: 'quickreceipt_deleted_events_qr_v1',
  DELETED_WEBSITES_QR: 'quickreceipt_deleted_websites_qr_v1',
  DELETED_ROOMS: 'brivu_deleted_rooms_v1',
  DELETED_QR_ASSETS: 'quickreceipt_deleted_qr_assets_v1',
  INITIAL_PROFILE_SETUP_DONE: 'quickreceipt_initial_profile_setup_done_v1',
  INSTALL_DATE: 'quickreceipt_install_date_v1',
  BRIVU_USER_ID: 'quickreceipt_brivu_user_id_v1',
  AUTH_USER: 'brivu_auth_user_v1',
  AUTH_SESSION: 'brivu_auth_session_v1',
  ACTIVE_WORKSPACE_USER: 'quickreceipt_active_workspace_user_v1',
  STOCK_VIEW_MODE: 'quickreceipt_stock_view_mode_v1',
  SECTOR_RECORDS: 'brivu_sector_records_v1',
  DELETED_SECTOR_RECORDS: 'brivu_deleted_sector_records_v1',
  GUEST_VISITS: 'brivu_guest_visits_v1',
  GUEST_ROOM_ASSIGNMENTS: 'brivu_guest_room_assignments_v1',
  GUEST_AMENITIES: 'brivu_guest_amenities_v1',
  GUEST_AMENITY_CATALOG: 'brivu_guest_amenity_catalog_v1',
  GUEST_REQUESTS: 'brivu_guest_requests_v1',
  ORDERS: 'brivu_orders_v1',
  DELETED_ORDERS: 'brivu_deleted_orders_v1',
  BRANCHES: 'brivu_branches_v1',
  DEPARTMENTS: 'brivu_departments_v1',
  MENU_CATEGORIES: 'brivu_menu_categories_v1',
  DELETED_MENU_CATEGORIES: 'brivu_menu_cats_deleted_ids_v1',
  MENU_ITEMS: 'brivu_menu_items_v1',
  DELETED_MENU_ITEMS: 'brivu_deleted_menu_items_v1',
  BUSINESS_ROOMS: 'brivu_business_rooms_v1',
  ORDER_NOTIFICATIONS: 'brivu_order_notifications_v1',
  OFFLINE_ORDER_QUEUE: 'brivu_offline_order_queue_v1',
  HOTEL_FACILITIES: 'brivu_hotel_facilities_v1',
  DELETED_FACILITIES: 'brivu_deleted_facilities_v1',
  FACILITY_USAGES: 'brivu_facility_usages_v1',
  DELETED_FACILITY_USAGES: 'brivu_deleted_facility_usages_v1',
  PRICE_OVERRIDES: 'brivu_price_overrides_v1',
  BUSINESS_STORES: 'brivu_business_stores_v1',
  STOCK_TRANSFERS: 'brivu_stock_transfers_v1',
  RETURNED_ITEMS: 'brivu_returned_items_v1',
  CASH_REGISTER_SESSIONS: 'brivu_cash_registers_v1',
  POS_DRAFTS: 'brivu_pos_drafts_v1',
  SALES_LEADS: 'brivu_sales_leads_v1',
  MONEY_TRANSACTIONS: 'brivu_money_transactions_v1',
  FINANCIAL_YEARS: 'brivu_financial_years_v1',
  ADMIN_ROLES: 'brivu_admin_roles_v1',
  DELETED_ADMIN_ROLES: 'brivu_deleted_admin_roles_v1',
  ADMIN_MEMBERS: 'brivu_admin_members_v1',
  DELETED_ADMIN_MEMBERS: 'brivu_deleted_admin_members_v1',
  ACTIVITY_LOGS: 'brivu_activity_logs_v1',
  VAT_SETTINGS: 'brivu_vat_settings_v1',
  EFRIS_CONFIG: 'brivu_efris_config_v1',
  EFRIS_MAPPINGS: 'brivu_efris_mappings_v1',
  EFRIS_LOGS: 'brivu_efris_logs_v1',
  EFRIS_INVOICES: 'brivu_efris_invoices_v1',
  EFRIS_DICTIONARIES: 'brivu_efris_dictionaries_v1',
  SOCIAL_CONNECTIONS: 'brivu_social_connections_v1',
  SOCIAL_POSTS: 'brivu_social_posts_v1',
};

export const ADMIN_LIFETIME_EMAILS = [
  'shapesmm7@gmail.com',
  'tabsmrman@gmail.com',
] as const;

export function isAdminLifetimeEmail(email?: string | null): boolean {
  const clean = String(email || '').toLowerCase().trim();
  if (!clean) return false;
  return (ADMIN_LIFETIME_EMAILS as readonly string[]).includes(clean);
}

function normalizeQrAssetKey(urlOrKey?: string): string {
  if (!urlOrKey || typeof urlOrKey !== 'string') return '';
  let clean = urlOrKey.trim();
  if (!clean || clean.startsWith('data:')) return '';
  if (clean.includes('/api/files/')) {
    clean = clean.split('/api/files/')[1] || '';
  }
  clean = clean.split('?')[0].split('#')[0].replace(/^\/+/, '');
  try {
    clean = decodeURIComponent(clean);
  } catch {}
  return clean.replace(/%40/gi, '@').trim();
}

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  name: '',
  description: '',
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  taxNumber: '',
  website: '',
  currency: 'UGX',
  customFooter: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountName: '',
  bankBranchSwift: '',
  mobileMoneyMerchant: '',
  mobileMoneyName: '',
  defaultPaymentInstructions: '',
};

export const DEFAULT_SETTINGS: AppSettings = {
  currency: 'UGX',
  receiptPrefix: 'REC-',
  nextReceiptNumber: 1,
  invoicePrefix: 'INV-',
  nextInvoiceNumber: 1,
  numberPadding: 2,
  defaultPaymentMethod: 'Cash',
  defaultTemplate: 'modern',
  defaultDueDateDays: 14,
  defaultPaymentTerms: 'Net 14',
  defaultTaxRate: 0,
  customFooter: '',
  darkMode: false,
  hapticsEnabled: true,
  allowNegativeInventory: false,
  stockDisplayMode: 'both',
};

// No sample receipts by default
export const INITIAL_SAMPLE_RECEIPTS: Receipt[] = [];

const BRANCH_SCOPED_STORAGE_KEYS = new Set<string>([
  STORAGE_KEYS.PROFILE,
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.DRAFT,
  STORAGE_KEYS.QR_HOSTED_PAGES,
  STORAGE_KEYS.WEBSITES_QR,
  STORAGE_KEYS.SOCIALS_QR,
  STORAGE_KEYS.EVENTS_QR,
  STORAGE_KEYS.ROOMS_QR,
  STORAGE_KEYS.DELETED_EVENTS_QR,
  STORAGE_KEYS.DELETED_WEBSITES_QR,
  STORAGE_KEYS.DELETED_ROOMS,
  STORAGE_KEYS.DELETED_PRODUCTS,
  STORAGE_KEYS.DELETED_RECEIPTS,
  STORAGE_KEYS.SECTOR_RECORDS,
  STORAGE_KEYS.DELETED_SECTOR_RECORDS,
  STORAGE_KEYS.SCHOOL_TERMS,
  STORAGE_KEYS.SCHOOL_TERM_ARCHIVES,
  STORAGE_KEYS.ACTIVE_SCHOOL_TERM,
  STORAGE_KEYS.GUEST_VISITS,
  STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS,
  STORAGE_KEYS.GUEST_AMENITIES,
  STORAGE_KEYS.GUEST_AMENITY_CATALOG,
  STORAGE_KEYS.GUEST_REQUESTS,
  STORAGE_KEYS.DELETED_ORDERS,
  STORAGE_KEYS.DEPARTMENTS,
  STORAGE_KEYS.MENU_CATEGORIES,
  STORAGE_KEYS.DELETED_MENU_CATEGORIES,
  STORAGE_KEYS.MENU_ITEMS,
  STORAGE_KEYS.DELETED_MENU_ITEMS,
  STORAGE_KEYS.ORDER_NOTIFICATIONS,
  STORAGE_KEYS.OFFLINE_ORDER_QUEUE,
  STORAGE_KEYS.DELETED_FACILITIES,
  STORAGE_KEYS.DELETED_FACILITY_USAGES,
  STORAGE_KEYS.PRICE_OVERRIDES,
  STORAGE_KEYS.FINANCIAL_YEARS,
  STORAGE_KEYS.ADMIN_ROLES,
  STORAGE_KEYS.DELETED_ADMIN_ROLES,
  STORAGE_KEYS.ADMIN_MEMBERS,
  STORAGE_KEYS.DELETED_ADMIN_MEMBERS,
  STORAGE_KEYS.VAT_SETTINGS,
  STORAGE_KEYS.EFRIS_CONFIG,
  STORAGE_KEYS.EFRIS_MAPPINGS,
  STORAGE_KEYS.EFRIS_LOGS,
  STORAGE_KEYS.EFRIS_INVOICES,
  STORAGE_KEYS.EFRIS_DICTIONARIES,
  STORAGE_KEYS.SOCIAL_CONNECTIONS,
  STORAGE_KEYS.SOCIAL_POSTS,
  STORAGE_KEYS.STAFF_SALES,
  STORAGE_KEYS.STAFF_LOSSES,
  STORAGE_KEYS.STAFF_SALARY_PAYMENTS,
  STORAGE_KEYS.STAFF_ATTENDANCE,
  STORAGE_KEYS.STAFF_INCIDENTS,
  STORAGE_KEYS.STAFF_DUTIES,
  STORAGE_KEYS.AGENT_LEDGER,
]);

function getRawActiveBranchId(): string {
  try {
    const raw = localStorage.getItem('brivu_active_branch_id_v1');
    if (!raw) return 'main';
    const parsed = JSON.parse(raw);
    return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : 'main';
  } catch {
    return 'main';
  }
}

function resolveBranchScopedKey(key: string): string {
  if (!BRANCH_SCOPED_STORAGE_KEYS.has(key)) return key;
  const activeId = getRawActiveBranchId();
  if (!activeId || activeId === 'main' || activeId === 'all') return key;
  return `${key}__branch_${activeId}`;
}

function branchScopedRawKey(baseKey: string): string {
  const activeId = getRawActiveBranchId();
  if (!activeId || activeId === 'main' || activeId === 'all') return baseKey;
  return `${baseKey}__branch_${activeId}`;
}

// Session in-memory fallback cache so writes never silently vanish within the session if localStorage quota is exceeded
const inMemoryStorageFallback = new Map<string, string>();

// Helper to safely read from localStorage (with in-memory fallback)
function readFromStorage<T>(key: string, defaultValue: T): T {
  const targetKey = resolveBranchScopedKey(key);
  try {
    const item = localStorage.getItem(targetKey);
    if (item !== null) {
      inMemoryStorageFallback.set(targetKey, item);
      return JSON.parse(item) as T;
    }
    const memItem = inMemoryStorageFallback.get(targetKey);
    if (memItem !== undefined) {
      return JSON.parse(memItem) as T;
    }
    return defaultValue;
  } catch (err) {
    try {
      const memItem = inMemoryStorageFallback.get(targetKey);
      if (memItem !== undefined) {
        return JSON.parse(memItem) as T;
      }
    } catch {}
    console.warn(`Failed reading ${targetKey} from localStorage:`, err);
    return defaultValue;
  }
}

// Helper to test if an error was caused by localStorage quota limit
function isQuotaError(err: unknown): boolean {
  if (err instanceof DOMException) {
    return (
      err.code === 22 ||
      err.code === 1014 ||
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    );
  }
  const str = String(err).toLowerCase();
  return str.includes('quota') || str.includes('exceeded');
}

const LEGACY_PROFILE_COLOR_KEYS = [
  'accentColor',
  'headerBgColor',
  'headerTextColor',
  'totalBgColor',
  'totalTextColor',
  'paperBgColor',
  'receiptTextColor',
  'metaTextColor',
  'paymentTextColor',
  'footerTextColor',
] as const;

function stripLegacyProfileColors(profile: BusinessProfile): BusinessProfile {
  if (!profile || typeof profile !== 'object') return profile;
  const cleaned = { ...profile } as BusinessProfile & Record<string, unknown>;
  for (const key of LEGACY_PROFILE_COLOR_KEYS) {
    if (key in cleaned) {
      delete cleaned[key];
    }
  }
  return cleaned;
}

// Clean oversized base64 images from hosted pages to prevent quota overflow
function sanitizeHostedPagesImages(pages: QRCodeHostedPage[], stripAllBase64 = false): QRCodeHostedPage[] {
  return pages.map((page) => ({
    ...page,
    coverImage: stripAllBase64 || (page.coverImage && page.coverImage.startsWith('data:') && page.coverImage.length > 400000)
      ? (stripAllBase64 && page.coverImage?.startsWith('data:') ? undefined : (page.coverImage?.startsWith('data:') ? undefined : page.coverImage))
      : page.coverImage,
    logo: stripAllBase64 || (page.logo && page.logo.startsWith('data:') && page.logo.length > 400000)
      ? (stripAllBase64 && page.logo?.startsWith('data:') ? undefined : (page.logo?.startsWith('data:') ? undefined : page.logo))
      : page.logo,
    photos: (page.photos || [])
      .slice(0, stripAllBase64 ? 6 : 30)
      .map((photo) => ({
        ...photo,
        url: (stripAllBase64 && photo.url.startsWith('data:')) || (photo.url && photo.url.startsWith('data:') && photo.url.length > 400000)
          ? ''
          : photo.url,
      }))
      .filter((photo) => Boolean(photo.url)),
    menuItems: (page.menuItems || []).map((item) => ({
      ...item,
      photoUrl: (stripAllBase64 && item.photoUrl?.startsWith('data:')) || (item.photoUrl && item.photoUrl.startsWith('data:') && item.photoUrl.length > 400000)
        ? undefined
        : item.photoUrl,
    })),
  }));
}

let isImportingBackup = false;

const INVENTORY_CLOUD_SYNC_STORAGE_KEYS = new Set<string>([
  STORAGE_KEYS.INVENTORY_PRODUCTS,
  STORAGE_KEYS.INVENTORY_SALES,
  STORAGE_KEYS.INVENTORY_EXPENSES,
  STORAGE_KEYS.INVENTORY_DEBTS,
  STORAGE_KEYS.SUPPLIERS,
  STORAGE_KEYS.SUPPLIER_PAYMENTS,
  STORAGE_KEYS.STOCK_PURCHASES,
  STORAGE_KEYS.PURCHASE_FOLDERS,
  STORAGE_KEYS.STOCK_MOVEMENTS,
  STORAGE_KEYS.SHOPPING_LIST,
  STORAGE_KEYS.SHOPPING_CATEGORIES,
  STORAGE_KEYS.SHOPPING_FOLDERS,
  STORAGE_KEYS.PRODUCT_CATEGORIES,
  STORAGE_KEYS.CUSTOMERS,
  STORAGE_KEYS.CUSTOMER_PAYMENTS,
  STORAGE_KEYS.AGENTS,
  STORAGE_KEYS.AGENT_LEDGER,
  STORAGE_KEYS.WORKERS,
  STORAGE_KEYS.STAFF_ATTENDANCE,
  STORAGE_KEYS.STAFF_LOSSES,
  STORAGE_KEYS.STAFF_SALES,
  STORAGE_KEYS.STAFF_INCIDENTS,
  STORAGE_KEYS.STAFF_DUTIES,
  STORAGE_KEYS.STAFF_SALARY_PAYMENTS,
  STORAGE_KEYS.SCHOOL_TERMS,
  STORAGE_KEYS.SCHOOL_TERM_ARCHIVES,
  STORAGE_KEYS.SECTOR_RECORDS,
  STORAGE_KEYS.DELETED_SECTOR_RECORDS,
  STORAGE_KEYS.GUEST_VISITS,
  STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS,
  STORAGE_KEYS.GUEST_AMENITIES,
  STORAGE_KEYS.GUEST_AMENITY_CATALOG,
  STORAGE_KEYS.GUEST_REQUESTS,
  STORAGE_KEYS.ORDERS,
  STORAGE_KEYS.DELETED_ORDERS,
  STORAGE_KEYS.DELETED_PRODUCTS,
  STORAGE_KEYS.BRANCHES,
  STORAGE_KEYS.DEPARTMENTS,
  STORAGE_KEYS.MENU_CATEGORIES,
  STORAGE_KEYS.DELETED_MENU_CATEGORIES,
  STORAGE_KEYS.MENU_ITEMS,
  STORAGE_KEYS.DELETED_MENU_ITEMS,
  STORAGE_KEYS.BUSINESS_ROOMS,
  STORAGE_KEYS.HOTEL_FACILITIES,
  STORAGE_KEYS.DELETED_FACILITIES,
  STORAGE_KEYS.FACILITY_USAGES,
  STORAGE_KEYS.DELETED_FACILITY_USAGES,
  STORAGE_KEYS.PRICE_OVERRIDES,
  STORAGE_KEYS.BUSINESS_STORES,
  STORAGE_KEYS.STOCK_TRANSFERS,
  STORAGE_KEYS.RETURNED_ITEMS,
  STORAGE_KEYS.CASH_REGISTER_SESSIONS,
  STORAGE_KEYS.POS_DRAFTS,
  STORAGE_KEYS.SALES_LEADS,
  STORAGE_KEYS.MONEY_TRANSACTIONS,
  STORAGE_KEYS.FINANCIAL_YEARS,
  STORAGE_KEYS.ADMIN_ROLES,
  STORAGE_KEYS.DELETED_ADMIN_ROLES,
  STORAGE_KEYS.ADMIN_MEMBERS,
  STORAGE_KEYS.DELETED_ADMIN_MEMBERS,
  STORAGE_KEYS.ACTIVITY_LOGS,
]);

const AUTO_CLOUD_SYNC_STORAGE_KEYS = new Set<string>([
  STORAGE_KEYS.PROFILE,
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.RECEIPTS,
  STORAGE_KEYS.DELETED_RECEIPTS,
  ...INVENTORY_CLOUD_SYNC_STORAGE_KEYS,
]);

function emitAutoCloudSyncIfNeeded(key: string): void {
  if (isImportingBackup || typeof window === 'undefined') return;
  if (!AUTO_CLOUD_SYNC_STORAGE_KEYS.has(key)) return;
  try {
    const sub = readFromStorage<UserSubscription | null>(STORAGE_KEYS.SUBSCRIPTION, null);
    const authUser = readFromStorage<BrivuUser | null>(STORAGE_KEYS.AUTH_USER, null);
    if (authUser?.isAssignedAdmin) {
      const p = authUser.adminPermissions;
      if (p && !p.add && !p.edit && !p.delete) {
        return;
      }
      window.dispatchEvent(new CustomEvent('brivu_auto_cloud_sync_request'));
      return;
    }
    if (authUser?.isWorkerSession) {
      window.dispatchEvent(new CustomEvent('brivu_auto_cloud_sync_request'));
      return;
    }
    const isAdmin = isAdminLifetimeEmail(authUser?.email);
    const tier = resolveEffectivePlanTier(sub, isAdmin);
    const entitlements = getPlanEntitlements(tier, isAdmin);
    const daysSinceInstall = (() => {
      try {
        const rawInstall = localStorage.getItem(STORAGE_KEYS.INSTALL_DATE);
        if (!rawInstall) return 0;
        const parsed = Date.parse(rawInstall);
        if (!Number.isFinite(parsed)) return 0;
        return Math.floor((Date.now() - parsed) / (1000 * 60 * 60 * 24));
      } catch {
        return 0;
      }
    })();
    const isTrialSchoolKey =
      daysSinceInstall <= 7 &&
      (key === STORAGE_KEYS.SECTOR_RECORDS ||
        key === STORAGE_KEYS.SCHOOL_TERMS ||
        key === STORAGE_KEYS.SCHOOL_TERM_ARCHIVES ||
        key === STORAGE_KEYS.DELETED_SECTOR_RECORDS);
    if (
      entitlements.autoCloudSync ||
      (INVENTORY_CLOUD_SYNC_STORAGE_KEYS.has(key) && entitlements.autoInventoryCloudSync) ||
      isTrialSchoolKey
    ) {
      window.dispatchEvent(new CustomEvent('brivu_auto_cloud_sync_request'));
    }
  } catch {}
}

// Helper to safely write to localStorage with automatic quota recovery
function writeToStorage<T>(key: string, value: T): boolean {
  const wrote = writeRawToStorage(key, value);
  if (wrote) {
    emitAutoCloudSyncIfNeeded(key);
  }
  return wrote;
}

function writeRawToStorage<T>(key: string, value: T): boolean {
  const targetKey = resolveBranchScopedKey(key);
  let serialized = '';
  try {
    const raw = JSON.stringify(value);
    if (typeof raw !== 'string') return false;
    serialized = raw;
    inMemoryStorageFallback.set(targetKey, serialized);
  } catch (serializeErr) {
    console.warn(`Failed serializing ${key}:`, serializeErr);
    return false;
  }

  try {
    localStorage.setItem(targetKey, serialized);
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      console.warn(`LocalStorage quota reached for key "${key}". Running storage recovery...`);

      // 1. Clear non-essential cached drafts & volatile caches
      try {
        localStorage.removeItem(resolveBranchScopedKey(STORAGE_KEYS.DRAFT));
        localStorage.removeItem(resolveBranchScopedKey(STORAGE_KEYS.EFRIS_LOGS));
        localStorage.removeItem(resolveBranchScopedKey(STORAGE_KEYS.EFRIS_DICTIONARIES));
      } catch {}

      // 2. Trim oversized activity logs safely (keep most recent 150 entries)
      if (key !== STORAGE_KEYS.ACTIVITY_LOGS) {
        try {
          const logsKey = resolveBranchScopedKey(STORAGE_KEYS.ACTIVITY_LOGS);
          const rawLogs = localStorage.getItem(logsKey);
          if (rawLogs && rawLogs.length > 80000) {
            const parsedLogs = JSON.parse(rawLogs);
            if (Array.isArray(parsedLogs) && parsedLogs.length > 150) {
              localStorage.setItem(logsKey, JSON.stringify(parsedLogs.slice(0, 150)));
            }
          }
        } catch {}
      }

      // 3. Global cleanup: trim duplicate base64 snapshots from receipts
      if (key !== STORAGE_KEYS.RECEIPTS) {
        try {
          const receiptsStorageKey = resolveBranchScopedKey(STORAGE_KEYS.RECEIPTS);
          const rawReceipts = localStorage.getItem(receiptsStorageKey);
          if (rawReceipts && rawReceipts.length > 100000) {
            const parsed = JSON.parse(rawReceipts) as Receipt[];
            const trimmed = parsed.map((r, idx) => {
              if (idx >= 1 && r.businessSnapshot) {
                const snapLogo = r.businessSnapshot.logo;
                const snapSig = r.businessSnapshot.signature;
                return {
                  ...r,
                  businessSnapshot: {
                    ...r.businessSnapshot,
                    logo: typeof snapLogo === 'string' && snapLogo.startsWith('data:') ? undefined : snapLogo,
                    signature: typeof snapSig === 'string' && snapSig.startsWith('data:') ? undefined : snapSig,
                  },
                };
              }
              return r;
            });
            localStorage.setItem(receiptsStorageKey, JSON.stringify(trimmed));
          }
        } catch {}
      }

      // 4. Global cleanup: if target is NOT QR_HOSTED_PAGES, sanitize oversized inline base64 from QR cache
      if (key !== STORAGE_KEYS.QR_HOSTED_PAGES) {
        try {
          const qrStorageKey = resolveBranchScopedKey(STORAGE_KEYS.QR_HOSTED_PAGES);
          const rawQRPages = localStorage.getItem(qrStorageKey);
          if (rawQRPages && rawQRPages.length > 500000) {
            const parsed = JSON.parse(rawQRPages) as QRCodeHostedPage[];
            const cleaned = sanitizeHostedPagesImages(parsed, rawQRPages.length > 900000);
            localStorage.setItem(qrStorageKey, JSON.stringify(cleaned));
          }
        } catch {}
      }

      // Try writing original value again after global cleanup
      try {
        localStorage.setItem(targetKey, serialized);
        return true;
      } catch {}

      // 5. Targeted recovery: QR_HOSTED_PAGES
      if (key === STORAGE_KEYS.QR_HOSTED_PAGES && Array.isArray(value)) {
        try {
          // Attempt 1: sanitize oversized (>400KB) base64 images
          const sanitized = sanitizeHostedPagesImages(value as QRCodeHostedPage[], false);
          localStorage.setItem(targetKey, JSON.stringify(sanitized));
          console.info('Successfully saved QR hosted pages after sanitizing oversized images.');
          return true;
        } catch {
          // Attempt 2: strip all base64 data URLs to guarantee all text, menu dishes, prices, and venue info are preserved
          try {
            const noDataUrls = sanitizeHostedPagesImages(value as QRCodeHostedPage[], true);
            localStorage.setItem(targetKey, JSON.stringify(noDataUrls));
            console.warn('Saved QR hosted pages with base64 images stripped to satisfy storage quota.');
            return true;
          } catch (lastErr) {
            console.warn('Could not persist QR hosted pages to localStorage due to strict quota limits:', lastErr);
            return false;
          }
        }
      }

      // 6. Targeted recovery: INVENTORY_PRODUCTS (preserve product texts & photos as much as quota allows)
      if (key === STORAGE_KEYS.INVENTORY_PRODUCTS && Array.isArray(value)) {
        try {
          const strippedTransient = (value as any[]).map((p) => {
            if (!p || typeof p !== 'object') return p;
            const { imageBackupData, ...rest } = p;
            return rest;
          });
          localStorage.setItem(targetKey, JSON.stringify(strippedTransient));
          return true;
        } catch {
          // Trim progressively larger inline images first before ever dropping normal thumbnails
          for (const maxBytes of [180000, 90000]) {
            try {
              const trimmed = (value as any[]).map((p) => {
                if (!p || typeof p !== 'object') return p;
                const { imageBackupData, ...rest } = p;
                if (typeof rest.image === 'string' && rest.image.startsWith('data:') && rest.image.length > maxBytes) {
                  return { ...rest, image: undefined };
                }
                return rest;
              });
              localStorage.setItem(targetKey, JSON.stringify(trimmed));
              return true;
            } catch {}
          }
          try {
            // Last resort: keep ALL product text records by stripping remaining inline data URIs
            const noInlineImages = (value as any[]).map((p) => {
              if (!p || typeof p !== 'object') return p;
              const { imageBackupData, ...rest } = p;
              if (typeof rest.image === 'string' && rest.image.startsWith('data:')) {
                return { ...rest, image: undefined };
              }
              return rest;
            });
            localStorage.setItem(targetKey, JSON.stringify(noInlineImages));
            return true;
          } catch (lastErr) {
            console.warn('Could not persist inventory products to localStorage:', lastErr);
          }
        }
      }

      // 7. Targeted recovery: RECEIPTS
      if (key === STORAGE_KEYS.RECEIPTS && Array.isArray(value)) {
        try {
          const trimmed = (value as Receipt[]).map((r, idx) => {
            if (idx > 5 && r.businessSnapshot) {
              return {
                ...r,
                businessSnapshot: {
                  ...r.businessSnapshot,
                  logo: undefined,
                  signature: undefined,
                },
              };
            }
            return r;
          });
          localStorage.setItem(targetKey, JSON.stringify(trimmed));
          return true;
        } catch {}
      }
    }

    console.warn(`Failed writing ${key} to localStorage (quota or storage restriction). Continuing with in-memory state:`, err);
    return false;
  }
}

let systemActionExpiresAt = 0;
const inFlightQrAssetUploads = new Map<string, Promise<string | null>>();

function uploadQrDataUriDeduped(
  dedupeKey: string,
  uploadParams: { data: string; filename: string; mimeType: string; folder: string }
): Promise<string | null> {
  const existing = inFlightQrAssetUploads.get(dedupeKey);
  if (existing) {
    return existing;
  }
  const promise = CloudflareService.uploadFile(uploadParams)
    .then((res) => (res.success && res.url ? res.url : null))
    .catch(() => null)
    .finally(() => {
      inFlightQrAssetUploads.delete(dedupeKey);
    });
  inFlightQrAssetUploads.set(dedupeKey, promise);
  return promise;
}

export const StorageService = {
  // Temporary marker for system intents (e.g. system file picker, native share sheet, camera)
  // so that briefly opening an Android system dialog doesn't trigger app lock on return
  markSystemActionActive(durationMs: number = 60000): void {
    systemActionExpiresAt = Date.now() + durationMs;
  },

  consumeSystemActionActive(): boolean {
    if (systemActionExpiresAt > 0 && Date.now() < systemActionExpiresAt) {
      systemActionExpiresAt = 0;
      return true;
    }
    systemActionExpiresAt = 0;
    return false;
  },

  isSystemActionActive(): boolean {
    return systemActionExpiresAt > 0 && Date.now() < systemActionExpiresAt;
  },

  hasSelectedBusinessType(): boolean {
    const isDone = readFromStorage<boolean>('quickreceipt_initial_business_type_done_v1', false);
    if (isDone) return true;
    if (this.hasConfiguredPreferences()) return true;
    const prof = this.getProfile();
    return Boolean(prof?.businessType);
  },

  setInitialBusinessTypeDone(done: boolean = true): void {
    writeToStorage('quickreceipt_initial_business_type_done_v1', done);
  },

  hasConfiguredPreferences(): boolean {
    const isDone = readFromStorage<boolean>('quickreceipt_initial_prefs_done_v1', false);
    if (isDone) return true;
    return readFromStorage<boolean>(STORAGE_KEYS.INITIAL_PROFILE_SETUP_DONE, false);
  },

  setInitialPreferencesDone(done: boolean = true): void {
    writeToStorage('quickreceipt_initial_prefs_done_v1', done);
  },

  getDefaultDialCode(): string {
    const custom = readFromStorage<string>('quickreceipt_default_dial_code_v1', '');
    if (custom && custom.startsWith('+')) return custom;
    const profile = this.getProfile();
    if (profile?.dialCode) return profile.dialCode;
    return '+256';
  },

  setDefaultDialCode(dialCode: string): void {
    if (dialCode && dialCode.startsWith('+')) {
      writeToStorage('quickreceipt_default_dial_code_v1', dialCode);
    }
  },

  hasCompletedProfileOnboarding(): boolean {
    return readFromStorage<boolean>(STORAGE_KEYS.INITIAL_PROFILE_SETUP_DONE, false);
  },

  hasFilledBusinessDetails(): boolean {
    return this.hasCompletedProfileOnboarding();
  },

  hasCompletedInitialProfileSetup(): boolean {
    return this.hasCompletedProfileOnboarding();
  },

  setInitialProfileSetupDone(done: boolean = true): void {
    writeToStorage(STORAGE_KEYS.INITIAL_PROFILE_SETUP_DONE, done);
  },

  getProfile(): BusinessProfile {
    const scopedProfileKey = resolveBranchScopedKey(STORAGE_KEYS.PROFILE);
    const hasBranchSpecificProfile =
      typeof localStorage === 'undefined' ||
      scopedProfileKey === STORAGE_KEYS.PROFILE ||
      localStorage.getItem(scopedProfileKey) !== null;
    const profile = stripLegacyProfileColors(
      readFromStorage<BusinessProfile>(
        STORAGE_KEYS.PROFILE,
        DEFAULT_BUSINESS_PROFILE
      )
    );
    if (!hasBranchSpecificProfile && typeof localStorage !== 'undefined') {
      try {
        const mainRaw = localStorage.getItem(STORAGE_KEYS.PROFILE);
        if (mainRaw) {
          const mainParsed = JSON.parse(mainRaw) as Partial<BusinessProfile>;
          if (mainParsed?.businessType && !profile.businessType) {
            profile.businessType = mainParsed.businessType;
          }
          if (mainParsed?.currency && (!profile.currency || profile.currency === DEFAULT_BUSINESS_PROFILE.currency)) {
            profile.currency = mainParsed.currency;
          }
          if (mainParsed?.dialCode && !profile.dialCode) {
            profile.dialCode = mainParsed.dialCode;
          }
          if (mainParsed?.language && !profile.language) {
            profile.language = mainParsed.language;
          }
          if (mainParsed?.subdomain && !profile.subdomain) {
            profile.subdomain = mainParsed.subdomain;
          }
          if (Array.isArray(mainParsed?.previousSubdomains) && (!Array.isArray(profile.previousSubdomains) || profile.previousSubdomains.length === 0)) {
            profile.previousSubdomains = mainParsed.previousSubdomains;
          }
        }
      } catch {}
    }
    if (profile && profile.customFooter && profile.customFooter.includes('Please keep this receipt for warranty and returns')) {
      profile.customFooter = '';
    }
    if (profile?.subdomain) {
      const normalizedSub = sanitizeSubdomainSlug(profile.subdomain);
      profile.subdomain = normalizedSub || undefined;
    }
    return profile;
  },

  setAuthoritativeSubdomain(subdomain: string, previousSubdomains?: string[]): BusinessProfile {
    const cleanSub = sanitizeSubdomainSlug(subdomain);
    const current = this.getProfile();
    const updated: BusinessProfile = {
      ...current,
      subdomain: cleanSub || current.subdomain,
      previousSubdomains: Array.isArray(previousSubdomains)
        ? previousSubdomains.map((s) => sanitizeSubdomainSlug(s)).filter(Boolean)
        : current.previousSubdomains,
    };
    writeToStorage(STORAGE_KEYS.PROFILE, stripLegacyProfileColors(updated));
    return updated;
  },

  saveProfile(profile: BusinessProfile): boolean {
    const existingProfile = this.getProfile();
    const cleanProfile = stripLegacyProfileColors(profile);
    const explicitSubdomain = sanitizeSubdomainSlug(cleanProfile.subdomain);
    const existingSubdomain = sanitizeSubdomainSlug(existingProfile?.subdomain);

    if (explicitSubdomain) {
      cleanProfile.subdomain = explicitSubdomain;
    } else if (existingSubdomain) {
      // Stability rule: changing Business Name never removes or auto-rewrites an existing subdomain
      cleanProfile.subdomain = existingSubdomain;
    } else if (isMeaningfulBusinessNameForSubdomain(cleanProfile.name)) {
      const suggested = suggestSubdomainFromBusinessName(cleanProfile.name);
      if (suggested) {
        cleanProfile.subdomain = suggested;
      }
    } else {
      delete cleanProfile.subdomain;
    }

    if (!Array.isArray(cleanProfile.previousSubdomains) && Array.isArray(existingProfile?.previousSubdomains)) {
      cleanProfile.previousSubdomains = existingProfile.previousSubdomains;
    }

    const success = writeToStorage(STORAGE_KEYS.PROFILE, cleanProfile);
    if (success) {
      const nextName = (cleanProfile.name || '').trim();
      const prevName = (existingProfile?.name || '').trim();
      if (nextName) {
        try {
          const rawPages = readFromStorage<QRCodeHostedPage[]>(STORAGE_KEYS.QR_HOSTED_PAGES, []);
          if (Array.isArray(rawPages) && rawPages.length > 0) {
            const subSlug = sanitizeSubdomainSlug(cleanProfile.subdomain || existingProfile?.subdomain || '');
            const authEmail = (cleanProfile.email || existingProfile?.email || '').toLowerCase().trim();
            const emailLocal = authEmail.includes('@') ? authEmail.split('@')[0].trim() : '';
            const norm = (v?: string) => (v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            const nextNorm = norm(nextName);
            const staleTitles = new Set<string>(
              [
                '',
                'mybusiness',
                'briivubusiness',
                'brivubusiness',
                'businesspage',
                'customerorders',
                'stockcatalog',
                'onlinestore',
                'storefront',
                'ourbusiness',
                'welcome',
                norm(prevName),
                norm(subSlug),
                norm(emailLocal),
              ].filter(Boolean)
            );
            const shouldReplaceTitle = (title?: string): boolean => {
              const raw = (title || '').trim();
              if (!raw) return true;
              const n = norm(raw);
              if (!n) return true;
              if (n === nextNorm) return false;
              if (raw.endsWith("'s Business")) return true;
              return staleTitles.has(n);
            };
            const isAutoOrdersDesc = (desc?: string): boolean => {
              const d = (desc || '').trim();
              return !d || /^live self-ordering catalog for /i.test(d);
            };
            const isAutoStockDesc = (desc?: string): boolean => {
              const d = (desc || '').trim();
              return !d || /^browse live stock products from /i.test(d) || /^online store for /i.test(d);
            };

            let changed = false;
            const nextPages = rawPages.map((p) => {
              if (!p || typeof p !== 'object') return p;
              const pid = String(p.id || '').toLowerCase();
              const pType = String(p.pageType || '').toLowerCase();
              const isOrders = pType === 'customer_orders' || pid.startsWith('customer-orders');
              const isStock = pType === 'stock_catalog' || pid.startsWith('stock-');
              const isRoomsHub = pType === 'rooms_hub' || pid.startsWith('rooms-hub');
              const isEventsHub = pType === 'events_hub' || pid.startsWith('events-hub');
              const isWebsitesHub = pType === 'websites_hub' || pid.startsWith('websites-hub');
              const isSocialsHub = pType === 'socials_hub' || pid.startsWith('socials-hub');
              const isSingleEvtOrRoom = pType === 'event' || pType === 'room' || pid.startsWith('event-') || pid.startsWith('room-');
              const isBiz =
                !isOrders &&
                !isStock &&
                !isRoomsHub &&
                !isEventsHub &&
                !isWebsitesHub &&
                !isSocialsHub &&
                !isSingleEvtOrRoom;

              const updated = { ...p };
              let pageChanged = false;

              if (p.businessName !== nextName) {
                updated.businessName = nextName;
                pageChanged = true;
              }
              if (isBiz || isOrders || isStock || isRoomsHub || isEventsHub || isWebsitesHub || isSocialsHub) {
                const targetTitle = isRoomsHub ? `${nextName} — Rooms & Prices` : nextName;
                if (p.title !== targetTitle && (isOrders || isStock || isRoomsHub || isEventsHub || isWebsitesHub || isSocialsHub || shouldReplaceTitle(p.title))) {
                  updated.title = targetTitle;
                  pageChanged = true;
                }
              }
              if (isOrders && isAutoOrdersDesc(p.description)) {
                const nextOrdersDesc = `Live self-ordering catalog for ${nextName}.`;
                if (p.description !== nextOrdersDesc) {
                  updated.description = nextOrdersDesc;
                  pageChanged = true;
                }
              }
              if (isStock && isAutoStockDesc(p.description)) {
                const nextStockDesc = `Browse live stock products from ${nextName}.`;
                if (p.description !== nextStockDesc) {
                  updated.description = nextStockDesc;
                  pageChanged = true;
                }
              }

              if (pageChanged) {
                changed = true;
                updated.updatedAt = new Date().toISOString();
                return updated;
              }
              return p;
            });

            if (changed) {
              writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, nextPages);
            }
          }
        } catch {
          // ignore local QR title sync errors
        }
      }

      // Auto-upload compressed logo to Cloudflare R2 (overwritten in place as logo.webp)
      if (cleanProfile.logo && cleanProfile.logo.startsWith('data:image/')) {
        import('../utils/imageCompressor')
          .then(({ compressLogo }) => compressLogo(profile.logo!))
          .then((compressed) => {
            return CloudflareService.uploadFile({
              data: compressed.dataUri,
              filename: 'logo.webp',
              mimeType: compressed.mimeType,
              folder: 'photos',
            });
          })
          .then((res) => {
            if (res.success && res.url) {
              const p = this.getProfile();
              p.logo = res.url;
              writeToStorage(STORAGE_KEYS.PROFILE, p);
              CloudflareService.syncAllToCloudflare().catch(() => {});
            }
          })
          .catch((err) => {
            console.warn('Logo compression/upload note:', err);
          });
      }

      // Signature stays purely in localStorage (used for local PDF receipts/invoices/quotations)
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return success;
  },

  getSettings(): AppSettings {
    const current = readFromStorage<AppSettings>(
      STORAGE_KEYS.SETTINGS,
      DEFAULT_SETTINGS
    );
    const settings = { ...DEFAULT_SETTINGS, ...current };
    if (settings.customFooter === 'Thank you for your business!') {
      settings.customFooter = '';
    }
    // Default to 1 leading zero (2 digits, e.g. 01 instead of legacy 000001)
    if (!settings.numberPadding || settings.numberPadding === 6) {
      settings.numberPadding = 2;
    }
    return settings;
  },

  saveSettings(settings: AppSettings): boolean {
    return writeToStorage(STORAGE_KEYS.SETTINGS, settings);
  },

  getSavedThermalPrinter(): ThermalPrinterDevice | undefined {
    const settings = this.getSettings();
    return settings.defaultPrinter;
  },

  saveThermalPrinter(printer: ThermalPrinterDevice | undefined): boolean {
    const settings = this.getSettings();
    settings.defaultPrinter = printer;
    return this.saveSettings(settings);
  },

  getCustomTemplate(templateId: string) {
    const settings = this.getSettings();
    return settings.templateCustomizations?.[templateId];
  },

  saveCustomTemplate(templateId: string, customization: any): boolean {
    const settings = this.getSettings();
    const map = settings.templateCustomizations || {};
    settings.templateCustomizations = {
      ...map,
      [templateId]: customization,
    };
    return this.saveSettings(settings);
  },

  resetCustomTemplate(templateId: string): boolean {
    const settings = this.getSettings();
    if (!settings.templateCustomizations) return true;
    const map = { ...settings.templateCustomizations };
    delete map[templateId];
    settings.templateCustomizations = map;
    return this.saveSettings(settings);
  },

  applyTemplateToDocuments(
    templateId: ReceiptTemplateId,
    docTypeFilter?: 'receipt' | 'invoice' | 'quotation'
  ): number {
    const rawReceipts = readFromStorage<Receipt[]>(STORAGE_KEYS.RECEIPTS, []);
    let updatedCount = 0;
    const nextReceipts = rawReceipts.map((r) => {
      if (!r || typeof r !== 'object') return r;
      const docType = r.documentType || 'receipt';
      if (docTypeFilter && docType !== docTypeFilter) return r;
      updatedCount++;
      return {
        ...r,
        template: templateId,
      };
    });
    if (updatedCount > 0) {
      writeToStorage(STORAGE_KEYS.RECEIPTS, nextReceipts);
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return updatedCount;
  },

  syncBrandColorsToExistingDocuments(updatedProfile: BusinessProfile): void {
    const resolvedCurrency = updatedProfile.currency || 'UGX';

    const rawReceipts = readFromStorage<Receipt[]>(STORAGE_KEYS.RECEIPTS, []);
    if (Array.isArray(rawReceipts) && rawReceipts.length > 0) {
      const updatedReceipts = rawReceipts.map((r) => {
        if (!r || typeof r !== 'object') return r;
        const nextSnapshot = stripLegacyProfileColors({
          ...(r.businessSnapshot || updatedProfile),
          name: updatedProfile.name || r.businessSnapshot?.name || '',
          description: updatedProfile.description ?? r.businessSnapshot?.description ?? '',
          phone: updatedProfile.phone || r.businessSnapshot?.phone || '',
          whatsapp: updatedProfile.whatsapp || r.businessSnapshot?.whatsapp || '',
          email: updatedProfile.email || r.businessSnapshot?.email || '',
          address: updatedProfile.address || r.businessSnapshot?.address || '',
          taxNumber: updatedProfile.taxNumber || r.businessSnapshot?.taxNumber || '',
          website: updatedProfile.website || r.businessSnapshot?.website || '',
          currency: resolvedCurrency,
          language: updatedProfile.language || r.businessSnapshot?.language,
          customFooter: updatedProfile.customFooter ?? r.businessSnapshot?.customFooter ?? '',
          logo: updatedProfile.logo || r.businessSnapshot?.logo,
          signature: updatedProfile.signature ?? r.businessSnapshot?.signature,
        });

        const cleanedCustomTheme = r.customTheme
          ? {
              ...r.customTheme,
              accentColor: undefined,
              headerBgColor: undefined,
              headerTextColor: undefined,
              totalBgColor: undefined,
              totalTextColor: undefined,
              paperBgColor: undefined,
              receiptTextColor: undefined,
              metaTextColor: undefined,
              paymentTextColor: undefined,
              footerTextColor: undefined,
            }
          : undefined;

        return {
          ...r,
          currency: resolvedCurrency,
          accentColor: undefined,
          customTheme: cleanedCustomTheme,
          businessSnapshot: nextSnapshot,
        };
      });

      writeToStorage(STORAGE_KEYS.RECEIPTS, updatedReceipts);
    }

    // Sync currency to hosted QR pages & Rooms QR items so QR pages & Rooms reflect the profile currency immediately
    const rawHostedPages = readFromStorage<QRCodeHostedPage[]>(STORAGE_KEYS.QR_HOSTED_PAGES, []);
    if (Array.isArray(rawHostedPages) && rawHostedPages.length > 0) {
      const updatedHostedPages = rawHostedPages.map((p) =>
        p && typeof p === 'object' ? { ...p, currency: resolvedCurrency } : p
      );
      writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, updatedHostedPages);
    }

    const rawRooms = readFromStorage<RoomQrItem[]>(STORAGE_KEYS.ROOMS_QR, []);
    if (Array.isArray(rawRooms) && rawRooms.length > 0) {
      const updatedRooms = rawRooms.map((rm) =>
        rm && typeof rm === 'object' ? { ...rm, currency: resolvedCurrency } : rm
      );
      writeToStorage(STORAGE_KEYS.ROOMS_QR, updatedRooms);
    }
  },

  getDeletedReceiptIds(): string[] {
    return readFromStorage<string[]>(STORAGE_KEYS.DELETED_RECEIPTS, []);
  },

  recordDeletedReceipt(id: string, receiptNumber?: string, customerName?: string): void {
    const list = this.getDeletedReceiptIds();
    const set = new Set(list.map((s) => String(s).trim()));
    if (id) {
      set.add(String(id).trim());
      set.add(String(id).trim().toLowerCase());
    }
    if (receiptNumber) {
      set.add(String(receiptNumber).trim());
      set.add(String(receiptNumber).trim().toLowerCase());
    }
    if (customerName && customerName.trim().length > 1) {
      set.add(`cust:${customerName.trim().toLowerCase()}`);
    }
    writeToStorage(STORAGE_KEYS.DELETED_RECEIPTS, Array.from(set));
  },

  unmarkDeletedReceipt(id: string, receiptNumber?: string): void {
    const list = this.getDeletedReceiptIds();
    const idLower = String(id).trim().toLowerCase();
    const numLower = receiptNumber ? String(receiptNumber).trim().toLowerCase() : '';
    const filtered = list.filter((item) => {
      const itemLower = String(item).trim().toLowerCase();
      return itemLower !== idLower && (!numLower || itemLower !== numLower);
    });
    writeToStorage(STORAGE_KEYS.DELETED_RECEIPTS, filtered);
  },

  _getRawReceipts(): Receipt[] {
    const data = localStorage.getItem(resolveBranchScopedKey(STORAGE_KEYS.RECEIPTS));
    const deletedList = this.getDeletedReceiptIds();
    const deletedSet = new Set(deletedList.map((s) => String(s).trim().toLowerCase()));

    if (!data) {
      // First time initialization
      writeToStorage(STORAGE_KEYS.RECEIPTS, INITIAL_SAMPLE_RECEIPTS);
      return INITIAL_SAMPLE_RECEIPTS;
    }
    try {
      const parsed = JSON.parse(data);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((r) => r && typeof r === 'object' && (!r.id || !String(r.id).startsWith('sample-')))
        .filter((r) => {
          const rId = String(r.id || '').trim().toLowerCase();
          const rNum = String(r.receiptNumber || '').trim().toLowerCase();
          const rCust = r.customerName ? `cust:${String(r.customerName).trim().toLowerCase()}` : '';
          if (deletedSet.has(rId) || (rNum && deletedSet.has(rNum))) {
            return false;
          }
          if (rCust && deletedSet.has(rCust)) {
            return false;
          }
          return true;
        })
        .map((r: any): Receipt => {
          const idStr = String(r.id || `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
          const rawNotes = typeof r.notes === 'string' ? r.notes : r.notes;
          const isLegacyMenuOrderReceipt =
            idStr.startsWith('rec-ord-') &&
            typeof rawNotes === 'string' &&
            /\bRoom Service\b/i.test(rawNotes) &&
            !/\bRoom Booking\b/i.test(rawNotes) &&
            !/\bCheck-in:/i.test(rawNotes);

          const cleanText = (val?: string) =>
            String(val || '')
              .replace(/\bRoom Service\b/gi, 'Dine-in')
              .replace(
                /\bRoom\s+(?=Table\b|Counter\b|Booth\b|Bar\b|Area\b|Garden\b|Patio\b|Lounge\b|Terrace\b|Balcony\b)/gi,
                ''
              )
              .replace(/(^|[·|(]\s*)Room\s+/gi, '$1')
              .replace(/\s{2,}/g, ' ')
              .trim();

          return {
            ...r,
            id: idStr,
            receiptNumber: String(r.receiptNumber || 'REC-01'),
            customerName: isLegacyMenuOrderReceipt
              ? cleanText(r.customerName) || 'Walk-in Guest'
              : r.customerName,
            notes: isLegacyMenuOrderReceipt ? cleanText(rawNotes) : rawNotes,
            items: Array.isArray(r.items) ? r.items : [],
            subtotal: typeof r.subtotal === 'number' ? r.subtotal : (parseFloat(r.subtotal) || 0),
            total: typeof r.total === 'number' ? r.total : (parseFloat(r.total) || 0),
            amountPaid: typeof r.amountPaid === 'number' ? r.amountPaid : (parseFloat(r.amountPaid) || 0),
            balance: typeof r.balance === 'number' ? r.balance : 0,
            paymentStatus: r.paymentStatus || 'paid',
            documentType:
              r.documentType === 'quotation'
                ? 'quotation'
                : r.documentType === 'invoice'
                  ? 'invoice'
                  : 'receipt',
            createdAt: r.createdAt || new Date().toISOString(),
            businessSnapshot: r.businessSnapshot || {
              name: '',
              phone: '',
              email: '',
              address: '',
              currency: 'UGX',
            },
          };
        });
    } catch {
      return [];
    }
  },

  getReceipts(): Receipt[] {
    return this.filterByBranch(this._getRawReceipts());
  },

  getReceiptById(id: string): Receipt | undefined {
    const receipts = this._getRawReceipts();
    return receipts.find((r) => r.id === id);
  },

  validateReceiptStock(receipt: Receipt): { ok: boolean; errors: string[] } {
    if (receipt.documentType === 'quotation') {
      return { ok: true, errors: [] };
    }
    const settings = this.getSettings();
    const allowGlobalNeg = Boolean(settings.allowNegativeInventory);
    const warnDays = settings.expiryWarningDays ?? 90;
    const critDays = settings.expiryCriticalDays ?? 30;
    const products = this._getRawInventoryProducts();
    const existingReceipt = this.getReceiptById(receipt.id);

    const prevMap = new Map<string, number>();
    const prevVariantMap = new Map<string, number>();
    if (existingReceipt && Array.isArray(existingReceipt.appliedStockDeductions)) {
      for (const prev of existingReceipt.appliedStockDeductions) {
        if (!prev?.productId) continue;
        prevMap.set(prev.productId, roundStockQty((prevMap.get(prev.productId) || 0) + (prev.baseUnitsDeducted || 0)));
        if (prev.variantId) {
          const vk = `${prev.productId}::${prev.variantId}`;
          prevVariantMap.set(vk, roundStockQty((prevVariantMap.get(vk) || 0) + (prev.baseUnitsDeducted || 0)));
        }
      }
    }

    const nextMap = new Map<string, number>();
    const nextVariantMap = new Map<string, number>();
    for (const item of receipt.items || []) {
      if (!item.inventoryProductId) continue;
      const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
      const baseQty = item.baseUnitsDeducted !== undefined && item.baseUnitsDeducted > 0
        ? roundStockQty(item.baseUnitsDeducted)
        : toBaseUnits(Number(item.quantity) || 0, conv);
      if (baseQty > 0) {
        nextMap.set(item.inventoryProductId, roundStockQty((nextMap.get(item.inventoryProductId) || 0) + baseQty));
        if (item.variantId) {
          const vk = `${item.inventoryProductId}::${item.variantId}`;
          nextVariantMap.set(vk, roundStockQty((nextVariantMap.get(vk) || 0) + baseQty));
        }
      }
    }

    const errors: string[] = [];
    for (const [productId, neededTotal] of nextMap.entries()) {
      const product = products.find((p) => p.id === productId);
      if (!product) continue;
      const alreadyDeducted = prevMap.get(productId) || 0;
      const netAdditional = roundStockQty(neededTotal - alreadyDeducted);
      if (netAdditional <= 0) continue;
      const allowNeg = allowGlobalNeg || Boolean(product.allowNegativeStock);
      const hasBatches = Array.isArray(product.batches) && product.batches.length > 0;
      const usableAvail = hasBatches
        ? getUnexpiredAvailableStockBase(product, warnDays, critDays)
        : roundStockQty(product.quantity || 0);
      if (!allowNeg && roundStockQty(usableAvail - netAdditional) < -1e-6) {
        const expiredOnlyBase = hasBatches
          ? roundStockQty(
              product.batches!.reduce((sum, b) => {
                const rem = roundStockQty(b.remainingQuantityBase || 0);
                return rem > 0 && calculateBatchExpiryStatus(b.expiryDate, warnDays, critDays) === 'Expired'
                  ? sum + rem
                  : sum;
              }, 0)
            )
          : 0;
        const baseUnit = getProductBaseUnit(product);
        if (expiredOnlyBase > 0 && usableAvail <= 0) {
          errors.push(`"${product.name}": remaining stock is EXPIRED and blocked from sale.`);
        } else {
          errors.push(`"${product.name}": only ${formatInventoryStockLabel(product, 'both', usableAvail)} unexpired left (cannot deduct ${netAdditional} ${baseUnit}).`);
        }
      }
    }

    for (const [vk, neededVar] of nextVariantMap.entries()) {
      const [productId, variantId] = vk.split('::');
      const product = products.find((p) => p.id === productId);
      const variant = product?.variants?.find((v) => v.id === variantId);
      if (!product || !variant) continue;
      const netVarAdditional = roundStockQty(neededVar - (prevVariantMap.get(vk) || 0));
      if (netVarAdditional <= 0) continue;
      const allowNeg = allowGlobalNeg || Boolean(product.allowNegativeStock) || Boolean(variant.allowNegativeStock);
      const varAvail = roundStockQty(variant.quantity || 0);
      if (!allowNeg && roundStockQty(varAvail - netVarAdditional) < -1e-6) {
        const unitLbl = variant.unit || getProductBaseUnit(product);
        errors.push(`"${product.name} (${variant.name})": only ${varAvail} ${unitLbl} in stock (cannot deduct ${netVarAdditional} ${unitLbl}).`);
      }
    }

    return { ok: errors.length === 0, errors };
  },

  saveReceipt(receipt: Receipt, options?: { skipStockDeduction?: boolean }): boolean {
    // Unmark from deleted list if user explicitly created/saved this receipt
    this.unmarkDeletedReceipt(receipt.id, receipt.receiptNumber);

    const receipts = this._getRawReceipts();
    const existingIndex = receipts.findIndex((r) => r.id === receipt.id);
    const existingReceipt = existingIndex >= 0 ? receipts[existingIndex] : undefined;
    const isNew = existingIndex < 0;

    // Idempotent stock sync for receipts and invoices (quotations never deduct stock; orders already deduct once)
    let receiptToSave: Receipt = this.stampActiveBranch(receipt);
    if (receipt.documentType !== 'quotation' && !options?.skipStockDeduction) {
      const prevMap = new Map<string, { productName: string; baseUnitsDeducted: number; batchAllocations: BatchAllocation[] }>();
      const prevVariantMap = new Map<string, number>();
      if (existingReceipt && Array.isArray(existingReceipt.appliedStockDeductions)) {
        for (const prev of existingReceipt.appliedStockDeductions) {
          if (!prev?.productId) continue;
          const cur = prevMap.get(prev.productId) || {
            productName: prev.productName,
            baseUnitsDeducted: 0,
            batchAllocations: [],
          };
          cur.baseUnitsDeducted = roundStockQty(cur.baseUnitsDeducted + (prev.baseUnitsDeducted || 0));
          if (Array.isArray(prev.batchAllocations)) {
            cur.batchAllocations.push(...prev.batchAllocations);
          }
          prevMap.set(prev.productId, cur);
          if (prev.variantId) {
            const vk = `${prev.productId}::${prev.variantId}`;
            prevVariantMap.set(vk, roundStockQty((prevVariantMap.get(vk) || 0) + (prev.baseUnitsDeducted || 0)));
          }
        }
      }

      const nextDeductions: NonNullable<Receipt['appliedStockDeductions']> = [];
      const nextMap = new Map<string, { productName: string; unitName?: string; unitQty: number; baseUnits: number }>();
      const nextVariantMap = new Map<string, number>();
      for (const item of receipt.items || []) {
        if (!item.inventoryProductId) continue;
        const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
        const qty = Number(item.quantity) || 0;
        const baseUnits = item.baseUnitsDeducted !== undefined && item.baseUnitsDeducted > 0
          ? roundStockQty(item.baseUnitsDeducted)
          : toBaseUnits(qty, conv);
        if (baseUnits <= 0) continue;
        nextDeductions.push({
          productId: item.inventoryProductId,
          productName: item.name,
          ...(item.variantId ? { variantId: item.variantId, variantName: item.variantName } : {}),
          unitName: item.unitName,
          unitQuantity: qty,
          baseUnitsDeducted: baseUnits,
        });
        const agg = nextMap.get(item.inventoryProductId) || {
          productName: item.name,
          unitName: item.unitName,
          unitQty: 0,
          baseUnits: 0,
        };
        agg.unitQty = roundStockQty(agg.unitQty + qty);
        agg.baseUnits = roundStockQty(agg.baseUnits + baseUnits);
        nextMap.set(item.inventoryProductId, agg);
        if (item.variantId) {
          const vk = `${item.inventoryProductId}::${item.variantId}`;
          nextVariantMap.set(vk, roundStockQty((nextVariantMap.get(vk) || 0) + baseUnits));
        }
      }

      const allAffectedIds = new Set<string>([...prevMap.keys(), ...nextMap.keys()]);
      const productAllocMap = new Map<string, BatchAllocation[]>();
      const lowStockMonitorCandidates: InventoryProduct[] = [];
      if (allAffectedIds.size > 0) {
        const products = this._getRawInventoryProducts();
        const settings = this.getSettings();
        const warnDays = settings.expiryWarningDays ?? 90;
        const critDays = settings.expiryCriticalDays ?? 30;
        const dateStr = (receipt.createdAt || new Date().toISOString()).slice(0, 10);
        const nowIso = new Date().toISOString();

        for (const productId of allAffectedIds) {
          const prevEntry = prevMap.get(productId);
          const prevAmt = prevEntry?.baseUnitsDeducted || 0;
          const prevAllocs = prevEntry?.batchAllocations || [];
          const nextEntry = nextMap.get(productId);
          const nextAmt = nextEntry?.baseUnits || 0;
          const netDeduction = roundStockQty(nextAmt - prevAmt);
          const prod = products.find((p) => p.id === productId);
          if (!prod) continue;

          // Sync any variant-specific stock deltas first
          let variantsChanged = false;
          if (Array.isArray(prod.variants) && prod.variants.length > 0) {
            const allowNegProd = Boolean(settings.allowNegativeInventory || prod.allowNegativeStock);
            for (const v of prod.variants) {
              const vk = `${productId}::${v.id}`;
              const netVar = roundStockQty((nextVariantMap.get(vk) || 0) - (prevVariantMap.get(vk) || 0));
              if (Math.abs(netVar) >= 1e-6) {
                const rawVarAfter = roundStockQty((v.quantity || 0) - netVar);
                v.quantity = (allowNegProd || v.allowNegativeStock) ? rawVarAfter : Math.max(0, rawVarAfter);
                v.updatedAt = nowIso;
                variantsChanged = true;
              }
            }
          }

          if (Math.abs(netDeduction) < 1e-6) {
            if (prevAllocs.length > 0) productAllocMap.set(productId, prevAllocs);
            if (variantsChanged && Array.isArray(prod.variants)) {
              const mainQtyPart = typeof prod.mainQuantity === 'number' ? Math.max(0, prod.mainQuantity) : 0;
              prod.quantity = roundStockQty(mainQtyPart + prod.variants.reduce((s, v) => s + Number(v.quantity || 0), 0));
              prod.updatedAt = nowIso;
            }
            continue;
          }
          const stockBefore = roundStockQty(prod.quantity || 0);
          const allowNeg = Boolean(settings.allowNegativeInventory || prod.allowNegativeStock);
          const hasBatches = Array.isArray(prod.batches) && prod.batches.length > 0;
          let stockAfter = stockBefore;
          let actualCostPerBase = getCostPerBaseUnit(prod);

          if (hasBatches) {
            const batchMap = new Map<string, StockBatch>(prod.batches!.map((b) => [b.id, b]));
            if (netDeduction > 0) {
              const fefo = allocateStockFEFO(prod, netDeduction, 0, undefined, warnDays, critDays);
              for (const alloc of fefo.allocations) {
                const b = batchMap.get(alloc.batchId);
                if (b) {
                  b.remainingQuantityBase = roundStockQty(Math.max(0, (b.remainingQuantityBase || 0) - alloc.quantityBase));
                  b.updatedAt = nowIso;
                }
              }
              const allocatedBase = roundStockQty(fefo.allocations.reduce((s, a) => s + a.quantityBase, 0));
              const totalAllocCost = roundCurrency(fefo.allocations.reduce((s, a) => s + a.totalCost, 0));
              if (allocatedBase > 0) {
                actualCostPerBase = roundUnitCost(totalAllocCost / allocatedBase);
              }
              const batchSum = roundStockQty(prod.batches!.reduce((s, b) => s + Number(b.remainingQuantityBase || 0), 0));
              const unallocatedNet = roundStockQty(netDeduction - allocatedBase);
              stockAfter = unallocatedNet > 1e-6 && allowNeg
                ? roundStockQty(stockBefore - netDeduction)
                : batchSum;
              productAllocMap.set(productId, [...prevAllocs, ...fefo.allocations]);
            } else {
              // Restore net reduction to previously allocated batches (or latest batch)
              let toRestore = Math.abs(netDeduction);
              const updatedAllocs = prevAllocs.map((a) => ({ ...a }));
              for (let i = updatedAllocs.length - 1; i >= 0 && toRestore > 1e-6; i--) {
                const alloc = updatedAllocs[i];
                const b = batchMap.get(alloc.batchId);
                const giveBack = Math.min(toRestore, alloc.quantityBase || toRestore);
                if (b && giveBack > 0) {
                  b.remainingQuantityBase = roundStockQty((b.remainingQuantityBase || 0) + giveBack);
                  b.updatedAt = nowIso;
                  alloc.quantityBase = roundStockQty(Math.max(0, alloc.quantityBase - giveBack));
                  toRestore = roundStockQty(toRestore - giveBack);
                }
              }
              if (toRestore > 1e-6 && prod.batches!.length > 0) {
                const fallbackB = prod.batches![prod.batches!.length - 1];
                fallbackB.remainingQuantityBase = roundStockQty((fallbackB.remainingQuantityBase || 0) + toRestore);
                fallbackB.updatedAt = nowIso;
              }
              stockAfter = roundStockQty(prod.batches!.reduce((s, b) => s + Number(b.remainingQuantityBase || 0), 0));
              productAllocMap.set(
                productId,
                updatedAllocs.filter((a) => (a.quantityBase || 0) > 1e-6)
              );
            }
          } else if (variantsChanged && Array.isArray(prod.variants) && prod.variants.length > 0) {
            const mainQtyPart = typeof prod.mainQuantity === 'number' ? Math.max(0, prod.mainQuantity) : 0;
            stockAfter = roundStockQty(mainQtyPart + prod.variants.reduce((s, v) => s + Number(v.quantity || 0), 0));
          } else {
            const rawAfter = roundStockQty(stockBefore - netDeduction);
            stockAfter = allowNeg ? rawAfter : Math.max(0, rawAfter);
          }

          const actualDelta = roundStockQty(stockAfter - stockBefore);
          prod.quantity = stockAfter;
          prod.updatedAt = nowIso;
          if (actualDelta < 0) {
            lowStockMonitorCandidates.push(prod);
          }
          this.addStockMovement({
            productId: prod.id,
            productName: prod.name,
            type: prevAmt > 0 ? 'receipt_edit' : 'receipt_sale',
            unitName: nextEntry?.unitName || getProductBaseUnit(prod),
            unitQuantity: Math.abs(actualDelta),
            conversionToBase: 1,
            baseDelta: actualDelta,
            stockBeforeBase: stockBefore,
            stockAfterBase: stockAfter,
            unitCostPerBase: actualCostPerBase,
            partyName: receipt.customerName,
            referenceId: receipt.id,
            reason: `${receipt.documentType === 'invoice' ? 'Invoice' : 'Receipt'} ${receipt.receiptNumber}`,
            date: dateStr,
          });
        }
        writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
        for (const candidate of lowStockMonitorCandidates) {
          this.triggerLowStockMonitor(candidate);
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
        }
      }

      // Attach resolved batchAllocations to the first matching product entry so edits/deletes restore exact batches
      const attachedProductSet = new Set<string>();
      const finalDeductions = nextDeductions.map((d) => {
        if (!attachedProductSet.has(d.productId)) {
          attachedProductSet.add(d.productId);
          const allocs = productAllocMap.get(d.productId);
          if (allocs && allocs.length > 0) {
            return { ...d, batchAllocations: allocs };
          }
        }
        return d;
      });

      receiptToSave = {
        ...receiptToSave,
        appliedStockDeductions: finalDeductions.length > 0 ? finalDeductions : undefined,
      };
    }

    let updated: Receipt[];
    if (existingIndex >= 0) {
      updated = [...receipts];
      updated[existingIndex] = receiptToSave;
    } else {
      updated = [receiptToSave, ...receipts];
    }
    const success = writeToStorage(STORAGE_KEYS.RECEIPTS, updated);

    if (success && receiptToSave.documentType !== 'quotation') {
      this.syncStaffSaleForReceipt(receiptToSave);
      const prevNetPaid = existingReceipt
        ? existingReceipt.total > 0
          ? Math.min(existingReceipt.total, Number(existingReceipt.amountPaid || 0))
          : Number(existingReceipt.amountPaid || 0)
        : 0;
      const newNetPaid =
        receiptToSave.total > 0
          ? Math.min(receiptToSave.total, Number(receiptToSave.amountPaid || 0))
          : Number(receiptToSave.amountPaid || 0);
      const deltaPaid = roundCurrency(newNetPaid - prevNetPaid);
      if (deltaPaid > 0) {
        const docLabel = receiptToSave.documentType === 'invoice' ? 'Invoice' : 'Receipt';
        const srcLabel = receiptToSave.documentType === 'invoice' ? 'Invoices' : 'Receipts & POS';
        const baseReason = `${docLabel} ${receiptToSave.receiptNumber}${
          receiptToSave.customerName ? ` · ${receiptToSave.customerName}` : ''
        }`;
        const splits = Array.isArray(receiptToSave.paymentSplits) ? receiptToSave.paymentSplits : [];
        if (!existingReceipt && splits.length > 0) {
          const splitsTotal = splits.reduce((sum, sp) => sum + Math.max(0, Number(sp.amount) || 0), 0);
          const scale = splitsTotal > deltaPaid && splitsTotal > 0 ? deltaPaid / splitsTotal : 1;
          splits.forEach((sp, sIdx) => {
            const spAmt = roundCurrency(Math.max(0, Number(sp.amount) || 0) * scale);
            if (spAmt > 0) {
              this.recordAutoCashRegisterEntry({
                type: 'cash_in',
                amount: spAmt,
                reason: baseReason,
                source: srcLabel,
                sourceRef: `receipt:${receiptToSave.id}:split:${sIdx}:${newNetPaid}`,
                paymentMethod: sp.method || receiptToSave.paymentMethod || 'Cash',
                partyName: receiptToSave.customerName,
                branchId: receiptToSave.branchId,
              });
            }
          });
        } else {
          this.recordAutoCashRegisterEntry({
            type: 'cash_in',
            amount: deltaPaid,
            reason: baseReason,
            source: srcLabel,
            sourceRef: `receipt:${receiptToSave.id}:${newNetPaid}`,
            paymentMethod: receiptToSave.paymentMethod || 'Cash',
            partyName: receiptToSave.customerName,
            branchId: receiptToSave.branchId,
          });
        }
      }
      // Record any price limit overrides on receipt/invoice items
      const prevItemsByKey = new Map<string, ReceiptItem>();
      if (existingReceipt) {
        for (const pit of existingReceipt.items || []) {
          prevItemsByKey.set(pit.id, pit);
        }
      }
      for (const item of receiptToSave.items || []) {
        if (!item.inventoryProductId || !item.priceOverride?.overridden) continue;
        const prevItem = prevItemsByKey.get(item.id);
        const changedPriceOrNew =
          isNew ||
          !prevItem ||
          !prevItem.priceOverride?.overridden ||
          Math.abs((prevItem.unitPrice || 0) - (item.unitPrice || 0)) > 1e-4 ||
          prevItem.priceOverride.priceTier !== item.priceOverride.priceTier;
        if (changedPriceOrNew) {
          this.recordPriceOverride({
            productId: item.inventoryProductId,
            productName: item.name,
            source: receiptToSave.documentType === 'invoice' ? 'invoice' : 'receipt',
            referenceId: receiptToSave.id,
            referenceNumber: receiptToSave.receiptNumber,
            priceTier: item.priceOverride.priceTier,
            enteredUnitPrice: roundCurrency(Number(item.unitPrice) || 0),
            minAllowed: item.priceOverride.minAllowed,
            maxAllowed: item.priceOverride.maxAllowed,
            officialPrice: item.priceOverride.officialPrice,
            unitName: item.unitName,
            conversionToBase: item.conversionToBase,
            quantity: Number(item.quantity) || 0,
            actorId: item.priceOverride.overriddenById,
            actorName: item.priceOverride.overriddenByName,
            isOwner: item.priceOverride.isOwner,
            reason: item.priceOverride.reason,
          });
        }
      }
    }

    if (success && isNew) {
      const currencySymbol = receipt.businessSnapshot.currency || 'UGX';
      const isInvoiceDoc = receipt.documentType === 'invoice';
      const isQuotationDoc = receipt.documentType === 'quotation';

      // Trigger new sale / receipt / quotation notification
      PushNotificationService.triggerBusinessAlert({
        title: isQuotationDoc
          ? `📄 New Quotation: ${receipt.receiptNumber}`
          : isInvoiceDoc
            ? `🧾 New Invoice: ${receipt.receiptNumber}`
            : `🧾 New Receipt: ${receipt.receiptNumber}`,
        body: `${isQuotationDoc ? 'Prepared' : 'Issued'} ${receipt.items.length} item(s) for ${currencySymbol} ${receipt.total.toLocaleString()} to ${receipt.customerName || 'Customer'}`,
        type: 'sale',
      }).catch(() => {});

      // If it's an unpaid invoice, trigger debt reminder
      if (isInvoiceDoc && receipt.paymentStatus !== 'paid') {
        PushNotificationService.triggerBusinessAlert({
          title: `⏳ Invoice Due Reminder: ${receipt.receiptNumber}`,
          body: `Due on ${receipt.dueDate || 'due date'}. Total: ${currencySymbol} ${receipt.total.toLocaleString()} for ${receipt.customerName || 'Customer'}`,
          type: 'debt_reminder',
        }).catch(() => {});
      }
    }

    if (success && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_receipts_changed', { detail: receiptToSave }));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }

    return success;
  },

  /**
   * Saves receipt/invoice/quotation locally and syncs metadata to Cloudflare D1 (never to R2).
   */
  async saveReceiptAsync(receipt: Receipt): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
    const localSuccess = this.saveReceipt(receipt);
    let cloudSynced = false;
    if (localSuccess) {
      try {
        const cloudRes = await CloudflareService.saveSingleReceipt(receipt);
        cloudSynced = Boolean(cloudRes?.success);
      } catch {}
    }
    return {
      success: localSuccess,
      cloudSynced,
      message: cloudSynced ? 'Receipt saved and synced to Cloud!' : 'Receipt saved to device successfully!',
    };
  },

  /**
   * Saves Business Profile to localStorage (and syncs public QR business info when signed in).
   */
  async saveProfileAsync(profile: BusinessProfile): Promise<{ success: boolean; cloudSynced: boolean }> {
    const localSuccess = this.saveProfile(profile);
    return { success: localSuccess, cloudSynced: false };
  },

  deleteReceipt(id: string): boolean {
    const receipts = this._getRawReceipts();
    const target = receipts.find((r) => r.id === id);
    const receiptNumber = target?.receiptNumber;
    const customerName = target?.customerName;

    // Restore any stock deducted by this receipt/invoice
    if (target && target.documentType !== 'quotation' && Array.isArray(target.appliedStockDeductions) && target.appliedStockDeductions.length > 0) {
      const products = this._getRawInventoryProducts();
      let restoredAny = false;
      const nowIso = new Date().toISOString();
      const grouped = new Map<string, { baseToRestore: number; batchAllocations: BatchAllocation[]; variantRestores: Map<string, number> }>();
      for (const ded of target.appliedStockDeductions) {
        if (!ded?.productId || !(ded.baseUnitsDeducted > 0)) continue;
        const cur = grouped.get(ded.productId) || { baseToRestore: 0, batchAllocations: [], variantRestores: new Map<string, number>() };
        cur.baseToRestore = roundStockQty(cur.baseToRestore + ded.baseUnitsDeducted);
        if (ded.variantId) {
          cur.variantRestores.set(ded.variantId, roundStockQty((cur.variantRestores.get(ded.variantId) || 0) + ded.baseUnitsDeducted));
        }
        if (Array.isArray(ded.batchAllocations)) {
          cur.batchAllocations.push(...ded.batchAllocations);
        }
        grouped.set(ded.productId, cur);
      }
      for (const [productId, { baseToRestore, batchAllocations, variantRestores }] of grouped.entries()) {
        const prod = products.find((p) => p.id === productId);
        if (!prod) continue;
        const stockBefore = roundStockQty(prod.quantity || 0);
        let stockAfter = roundStockQty(stockBefore + baseToRestore);
        if (variantRestores.size > 0 && Array.isArray(prod.variants) && prod.variants.length > 0) {
          for (const v of prod.variants) {
            const varAdd = variantRestores.get(v.id);
            if (varAdd && varAdd > 0) {
              v.quantity = roundStockQty((v.quantity || 0) + varAdd);
              v.updatedAt = nowIso;
            }
          }
        }
        if (Array.isArray(prod.batches) && prod.batches.length > 0) {
          const batchMap = new Map<string, StockBatch>(prod.batches.map((b) => [b.id, b]));
          let restoredToBatches = 0;
          for (const alloc of batchAllocations) {
            const b = batchMap.get(alloc.batchId);
            if (b && alloc.quantityBase > 0) {
              b.remainingQuantityBase = roundStockQty((b.remainingQuantityBase || 0) + alloc.quantityBase);
              b.updatedAt = nowIso;
              restoredToBatches = roundStockQty(restoredToBatches + alloc.quantityBase);
            }
          }
          const remainder = roundStockQty(baseToRestore - restoredToBatches);
          if (remainder > 1e-6) {
            const targetBatch = prod.batches[0];
            targetBatch.remainingQuantityBase = roundStockQty((targetBatch.remainingQuantityBase || 0) + remainder);
            targetBatch.updatedAt = nowIso;
          }
          stockAfter = roundStockQty(prod.batches.reduce((s, b) => s + Number(b.remainingQuantityBase || 0), 0));
        } else if (variantRestores.size > 0 && Array.isArray(prod.variants) && prod.variants.length > 0) {
          stockAfter = roundStockQty(prod.variants.reduce((s, v) => s + Number(v.quantity || 0), 0));
        }
        prod.quantity = stockAfter;
        prod.updatedAt = nowIso;
        restoredAny = true;
        this.addStockMovement({
          productId: prod.id,
          productName: prod.name,
          type: 'receipt_delete',
          unitName: getProductBaseUnit(prod),
          unitQuantity: baseToRestore,
          conversionToBase: 1,
          baseDelta: baseToRestore,
          stockBeforeBase: stockBefore,
          stockAfterBase: stockAfter,
          unitCostPerBase: getCostPerBaseUnit(prod),
          partyName: target.customerName,
          referenceId: target.id,
          reason: `Deleted ${target.documentType === 'invoice' ? 'Invoice' : 'Receipt'} ${target.receiptNumber}`,
          date: nowIso.slice(0, 10),
        });
      }
      if (restoredAny) {
        writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
        }
      }
    }

    // Record persistent deletion tombstone
    this.recordDeletedReceipt(id, receiptNumber, customerName);
    this.removeSyncedStaffSaleBySource('receipt', id);

    const filtered = receipts.filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.RECEIPTS, filtered);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_receipts_changed'));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    return ok;
  },

  /**
   * Permanent Receipt Deletion (local + Cloudflare D1 tombstone)
   */
  async deleteReceiptAsync(id: string): Promise<{ success: boolean; cloudSynced: boolean }> {
    const success = this.deleteReceipt(id);
    let cloudSynced = false;
    if (success) {
      try {
        const res = await CloudflareService.deleteReceipt(id);
        cloudSynced = Boolean(res?.success);
      } catch {}
    }
    return { success, cloudSynced };
  },

  /**
   * Generates a new unique receipt number based on current settings
   * Ensures no duplicates even if manual numbering was modified
   */
  generateReceiptNumber(): string {
    const settings = this.getSettings();
    const receipts = this._getRawReceipts();
    const existingNumbers = new Set(receipts.map((r) => r.receiptNumber.trim()));

    let currentNum = settings.nextReceiptNumber;
    const padding = settings.numberPadding === 6 ? 2 : (settings.numberPadding || 2);
    let candidate = `${settings.receiptPrefix}${String(currentNum).padStart(padding, '0')}`;

    while (existingNumbers.has(candidate)) {
      currentNum++;
      candidate = `${settings.receiptPrefix}${String(currentNum).padStart(padding, '0')}`;
    }

    return candidate;
  },

  /**
   * Advances the receipt sequence counter
   */
  advanceReceiptSequence(): void {
    const settings = this.getSettings();
    settings.nextReceiptNumber += 1;
    this.saveSettings(settings);
  },

  /**
   * Generates a new unique invoice number based on current settings
   * Ensures no duplicates even if manual numbering was modified
   */
  generateInvoiceNumber(): string {
    const settings = this.getSettings();
    const receipts = this._getRawReceipts();
    const existingNumbers = new Set(receipts.map((r) => r.receiptNumber.trim()));

    let currentNum = settings.nextInvoiceNumber || 1;
    const prefix = settings.invoicePrefix || 'INV-';
    const padding = settings.numberPadding === 6 ? 2 : (settings.numberPadding || 2);
    let candidate = `${prefix}${String(currentNum).padStart(padding, '0')}`;

    while (existingNumbers.has(candidate)) {
      currentNum++;
      candidate = `${prefix}${String(currentNum).padStart(padding, '0')}`;
    }

    return candidate;
  },

  /**
   * Advances the invoice sequence counter
   */
  advanceInvoiceSequence(): void {
    const settings = this.getSettings();
    settings.nextInvoiceNumber = (settings.nextInvoiceNumber || 1) + 1;
    this.saveSettings(settings);
  },

  /**
   * Generates a new unique quotation number (QTN-01, QTN-02, ...)
   */
  generateQuotationNumber(): string {
    const settings = this.getSettings();
    const receipts = this._getRawReceipts();
    const existingNumbers = new Set(receipts.map((r) => r.receiptNumber.trim()));

    const qtnCount = receipts.filter((r) => r.documentType === 'quotation').length;
    let currentNum = Math.max(1, qtnCount + 1);
    const prefix = 'QTN-';
    const padding = settings.numberPadding === 6 ? 2 : (settings.numberPadding || 2);
    let candidate = `${prefix}${String(currentNum).padStart(padding, '0')}`;

    while (existingNumbers.has(candidate)) {
      currentNum++;
      candidate = `${prefix}${String(currentNum).padStart(padding, '0')}`;
    }

    return candidate;
  },

  /**
   * Converts an invoice into a paid receipt
   */
  convertInvoiceToReceipt(invoice: Receipt): Receipt {
    const newReceiptNumber = this.generateReceiptNumber();
    this.advanceReceiptSequence();

    const newReceipt: Receipt = {
      ...invoice,
      id: `receipt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      documentType: 'receipt',
      receiptNumber: newReceiptNumber,
      createdAt: new Date().toISOString(),
      paymentStatus: 'paid',
      amountPaid: invoice.total,
      balance: 0,
      notes: invoice.notes ? `${invoice.notes} (Converted from ${invoice.receiptNumber})` : `Converted from ${invoice.receiptNumber}`,
    };

    this.saveReceipt(newReceipt);
    return newReceipt;
  },

  /**
   * Converts a receipt into an invoice
   */
  convertReceiptToInvoice(receipt: Receipt): Receipt {
    const newInvoiceNumber = this.generateInvoiceNumber();
    this.advanceInvoiceSequence();

    const dueDate = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0];

    const newInvoice: Receipt = {
      ...receipt,
      id: `invoice-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      documentType: 'invoice',
      receiptNumber: newInvoiceNumber,
      createdAt: new Date().toISOString(),
      dueDate,
      paymentTerms: 'Net 14',
      paymentStatus: 'unpaid',
      amountPaid: 0,
      balance: -receipt.total,
      notes: receipt.notes ? `${receipt.notes} (Created from ${receipt.receiptNumber})` : `Created from ${receipt.receiptNumber}`,
    };

    this.saveReceipt(newInvoice);
    return newInvoice;
  },

  getStats(): {
    totalReceipts: number;
    totalInvoices: number;
    todayReceipts: number;
    todaySales: number;
    pendingInvoices: number;
    totalOutstanding: number;
    recentReceipts: Receipt[];
  } {
    const receipts = this.getReceipts();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let todayReceipts = 0;
    let todaySales = 0;
    let totalReceiptsCount = 0;
    let totalInvoicesCount = 0;
    let pendingInvoicesCount = 0;
    let totalOutstanding = 0;

    for (const r of receipts) {
      if (r.documentType === 'quotation') continue;
      const isInvoice = r.documentType === 'invoice';
      if (isInvoice) {
        totalInvoicesCount++;
        if (r.paymentStatus !== 'paid') {
          pendingInvoicesCount++;
          const owed = r.balance < 0 ? Math.abs(r.balance) : (r.total - (r.amountPaid || 0));
          totalOutstanding += Math.max(0, owed);
        }
      } else {
        totalReceiptsCount++;
      }

      try {
        const rDate = new Date(r.createdAt);
        if (rDate >= today) {
          todayReceipts++;
          todaySales += r.amountPaid || r.total;
        }
      } catch {
        // Skip invalid dates
      }
    }

    return {
      totalReceipts: totalReceiptsCount,
      totalInvoices: totalInvoicesCount,
      todayReceipts,
      todaySales,
      pendingInvoices: pendingInvoicesCount,
      totalOutstanding,
      recentReceipts: receipts.slice(0, 8),
    };
  },

  exportBackup(): AppBackupData & { brivuUserId?: string } {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      brivuUserId: this.getBrivuUserId(),
      profile: this.getProfile(),
      settings: this.getSettings(),
      receipts: this._getRawReceipts(),
      deletedReceiptIds: this.getDeletedReceiptIds(),
      inventoryProducts: this._getRawInventoryProducts(),
      deletedProductIds: this.getDeletedProductIds(),
      inventorySales: readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []),
      inventoryExpenses: readFromStorage<InventoryExpense[]>(STORAGE_KEYS.INVENTORY_EXPENSES, []),
      inventoryDebts: readFromStorage<InventoryDebt[]>(STORAGE_KEYS.INVENTORY_DEBTS, []),
      suppliers: readFromStorage<Supplier[]>(STORAGE_KEYS.SUPPLIERS, []),
      supplierPayments: readFromStorage<SupplierPayment[]>(STORAGE_KEYS.SUPPLIER_PAYMENTS, []),
      stockPurchases: readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []),
      purchaseFolders: readFromStorage<PurchaseFolder[]>(STORAGE_KEYS.PURCHASE_FOLDERS, []),
      stockMovements: readFromStorage<StockMovement[]>(STORAGE_KEYS.STOCK_MOVEMENTS, []),
      shoppingListItems: readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []),
      shoppingCategories: readFromStorage<ShoppingCategory[]>(STORAGE_KEYS.SHOPPING_CATEGORIES, []),
      shoppingFolders: readFromStorage<ShoppingFolder[]>(STORAGE_KEYS.SHOPPING_FOLDERS, []),
      productCategories: readFromStorage<ProductCategory[]>(STORAGE_KEYS.PRODUCT_CATEGORIES, []),
      customers: readFromStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []),
      customerPayments: readFromStorage<CustomerPaymentRecord[]>(STORAGE_KEYS.CUSTOMER_PAYMENTS, []),
      agents: readFromStorage<BusinessAgent[]>(STORAGE_KEYS.AGENTS, []),
      agentLedger: readFromStorage<AgentLedgerRecord[]>(STORAGE_KEYS.AGENT_LEDGER, []),
      workers: readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []),
      staffAttendance: this.getStaffAttendance(),
      staffLosses: this.getStaffLosses(),
      staffSales: this.getStaffSales(),
      staffIncidents: this.getStaffIncidents(),
      staffDuties: this.getStaffDuties(),
      staffSalaryPayments: this.getStaffSalaryPayments(),
      schoolTerms: this.getSchoolTerms(),
      schoolTermArchives: this.getSchoolTermArchives(),
      qrHostedPages: this.getAllHostedPagesForSync(),
      websitesQrItems: this.getWebsitesQrItems(),
      deletedWebsiteIds: this.getDeletedWebsiteIds(),
      socialsQrItems: this.getSocialsQrItems(),
      eventsQrItems: this.getEventsQrItems(),
      deletedEventIds: this.getDeletedEventIds(),
      roomsQrItems: this.getRoomsQrItems(),
      deletedRoomIds: this.getDeletedRoomIds(),
      sectorRecords: this.getSectorRecords(),
      deletedSectorRecordIds: this.getDeletedSectorRecordIds(),
      guestVisits: this.getGuestVisits(),
      guestRoomAssignments: this.getGuestRoomAssignments(),
      guestAmenities: this.getGuestAmenities(),
      guestAmenityCatalog: this.getGuestAmenityCatalog(),
      guestRequests: this.getGuestRequests(),
      orders: this._getRawOrders(),
      deletedOrderIds: this.getDeletedOrderIds(),
      branches: this.getBranches(),
      departments: this.getDepartments(),
      menuCategories: this.getMenuCategories(),
      deletedMenuCategoryIds: this.getDeletedMenuCategoryIds(),
      menuItems: this.getMenuItems(),
      deletedMenuItemIds: this.getDeletedMenuItemIds(),
      businessRooms: this._getRawBusinessRooms(),
      orderNotifications: this.getOrderNotifications(),
      hotelFacilities: this._getRawHotelFacilities(),
      deletedFacilityIds: this.getDeletedFacilityIds(),
      facilityUsages: this._getRawFacilityUsages(),
      deletedFacilityUsageIds: this.getDeletedFacilityUsageIds(),
      businessStores: readFromStorage<BusinessStore[]>(STORAGE_KEYS.BUSINESS_STORES, []),
      stockTransfers: readFromStorage<StockTransferRecord[]>(STORAGE_KEYS.STOCK_TRANSFERS, []),
      returnedItems: readFromStorage<ReturnedItemRecord[]>(STORAGE_KEYS.RETURNED_ITEMS, []),
      cashRegisterSessions: readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []),
      posDrafts: readFromStorage<PosDraftOrder[]>(STORAGE_KEYS.POS_DRAFTS, []),
      salesLeads: readFromStorage<SalesLead[]>(STORAGE_KEYS.SALES_LEADS, []),
      moneyTransactions: readFromStorage<MoneyTransaction[]>(STORAGE_KEYS.MONEY_TRANSACTIONS, []),
      financialYears: readFromStorage<FinancialYearConfig[]>(STORAGE_KEYS.FINANCIAL_YEARS, []),
      adminRoles: this.getAdminRoles(),
      adminMembers: this.getAdminMembers().map((m: any) => {
        if (!m || typeof m !== 'object') return m;
        const { pin: _p, password: _pw, pinHash: _ph, passwordHash: _pwh, ...safe } = m;
        return safe;
      }),
      activityLogs: readFromStorage<ActivityLogEntry[]>(STORAGE_KEYS.ACTIVITY_LOGS, []),
      vatSettings: this.getVatSettings(),
      efrisConfig: this.getEfrisConfig(),
      efrisMappings: this.getEfrisProductMappings(),
      efrisLogs: this.getEfrisFiscalLogs(),
      efrisInvoices: this.getEfrisInvoices(),
      efrisDictionaries: this.getEfrisDictionaries(),
      socialConnections: this.getSocialConnections(),
      socialPosts: this.getSocialPosts(),
    };
  },

  importBackup(backupData: AppBackupData, replaceExisting = false): { success: boolean; message: string } {
    if (!backupData || typeof backupData !== 'object') {
      return { success: false, message: 'Invalid backup file format' };
    }

    const collectArrays = (...candidates: any[]): any[] | null => {
      const nonEmpty = candidates.filter((c) => Array.isArray(c) && c.length > 0);
      if (nonEmpty.length > 0) {
        const merged: any[] = [];
        for (const arr of nonEmpty) {
          merged.push(...arr);
        }
        return merged;
      }
      const anyArr = candidates.find((c) => Array.isArray(c));
      return anyArr ? [] : null;
    };

    const rawAny = backupData as any;
    const incomingProducts = collectArrays(
      rawAny.inventoryProducts,
      rawAny.products,
      rawAny.items,
      rawAny.stock,
      rawAny.inventory
    );

    const incomingReceipts = collectArrays(
      rawAny.receipts,
      rawAny.invoices,
      rawAny.quotations,
      rawAny.documents
    );

    const incomingCustomers = collectArrays(rawAny.customers, rawAny.clients);
    const incomingWorkers = collectArrays(rawAny.workers, rawAny.staff, rawAny.employees);

    const hasProfileContent = Boolean(
      backupData.profile &&
        typeof backupData.profile === 'object' &&
        (
          (backupData.profile.name && String(backupData.profile.name).trim() !== '') ||
          (backupData.profile.phone && String(backupData.profile.phone).trim() !== '') ||
          (backupData.profile.email && String(backupData.profile.email).trim() !== '') ||
          (backupData.profile.address && String(backupData.profile.address).trim() !== '') ||
          (backupData.profile.taxNumber && String(backupData.profile.taxNumber).trim() !== '') ||
          (backupData.profile.website && String(backupData.profile.website).trim() !== '') ||
          backupData.profile.logo ||
          backupData.profile.signature ||
          (backupData.profile as any).logoBackupData ||
          (backupData.profile as any).signatureBackupData
        )
    );

    const hasAnyContent =
      (incomingReceipts && incomingReceipts.length > 0) ||
      (incomingProducts && incomingProducts.length > 0) ||
      (Array.isArray(backupData.inventorySales) && backupData.inventorySales.length > 0) ||
      (Array.isArray(backupData.inventoryExpenses) && backupData.inventoryExpenses.length > 0) ||
      (Array.isArray(backupData.inventoryDebts) && backupData.inventoryDebts.length > 0) ||
      (Array.isArray(backupData.suppliers) && backupData.suppliers.length > 0) ||
      (Array.isArray(backupData.supplierPayments) && backupData.supplierPayments.length > 0) ||
      (Array.isArray(backupData.stockPurchases) && backupData.stockPurchases.length > 0) ||
      (Array.isArray(backupData.stockMovements) && backupData.stockMovements.length > 0) ||
      (Array.isArray(backupData.businessStores) && backupData.businessStores.length > 0) ||
      (Array.isArray(backupData.stockTransfers) && backupData.stockTransfers.length > 0) ||
      (Array.isArray(backupData.returnedItems) && backupData.returnedItems.length > 0) ||
      (Array.isArray(backupData.cashRegisterSessions) && backupData.cashRegisterSessions.length > 0) ||
      (Array.isArray(backupData.posDrafts) && backupData.posDrafts.length > 0) ||
      (Array.isArray(backupData.salesLeads) && backupData.salesLeads.length > 0) ||
      (Array.isArray(backupData.moneyTransactions) && backupData.moneyTransactions.length > 0) ||
      (Array.isArray(backupData.financialYears) && backupData.financialYears.length > 0) ||
      (Array.isArray(backupData.activityLogs) && backupData.activityLogs.length > 0) ||
      (Array.isArray(backupData.adminMembers) && backupData.adminMembers.length > 0) ||
      (Array.isArray(backupData.productCategories) && backupData.productCategories.length > 0) ||
      (Array.isArray(backupData.shoppingCategories) && backupData.shoppingCategories.length > 0) ||
      (Array.isArray(backupData.shoppingFolders) && backupData.shoppingFolders.length > 0) ||
      (Array.isArray(backupData.customerPayments) && backupData.customerPayments.length > 0) ||
      (Array.isArray(backupData.agentLedger) && backupData.agentLedger.length > 0) ||
      (Array.isArray(backupData.staffAttendance) && backupData.staffAttendance.length > 0) ||
      (Array.isArray(backupData.staffLosses) && backupData.staffLosses.length > 0) ||
      (Array.isArray(backupData.staffSales) && backupData.staffSales.length > 0) ||
      (Array.isArray(backupData.staffIncidents) && backupData.staffIncidents.length > 0) ||
      (Array.isArray(backupData.qrHostedPages) && backupData.qrHostedPages.length > 0) ||
      (incomingCustomers && incomingCustomers.length > 0) ||
      (Array.isArray(backupData.agents) && backupData.agents.length > 0) ||
      (incomingWorkers && incomingWorkers.length > 0) ||
      (Array.isArray(backupData.shoppingListItems) && backupData.shoppingListItems.length > 0) ||
      (Array.isArray(backupData.websitesQrItems) && backupData.websitesQrItems.length > 0) ||
      (Array.isArray(backupData.socialsQrItems) && backupData.socialsQrItems.length > 0) ||
      (Array.isArray(backupData.eventsQrItems) && backupData.eventsQrItems.length > 0) ||
      (Array.isArray(backupData.sectorRecords) && backupData.sectorRecords.length > 0) ||
      (Array.isArray((backupData as any).deletedSectorRecordIds) && (backupData as any).deletedSectorRecordIds.length > 0) ||
      (Array.isArray(backupData.schoolTerms) && backupData.schoolTerms.length > 0) ||
      (Array.isArray(backupData.schoolTermArchives) && backupData.schoolTermArchives.length > 0) ||
      (Array.isArray(backupData.guestVisits) && backupData.guestVisits.length > 0) ||
      (Array.isArray(backupData.guestRoomAssignments) && backupData.guestRoomAssignments.length > 0) ||
      (Array.isArray(backupData.guestAmenities) && backupData.guestAmenities.length > 0) ||
      (Array.isArray(backupData.guestRequests) && backupData.guestRequests.length > 0) ||
      (Array.isArray(backupData.orders) && backupData.orders.length > 0) ||
      (Array.isArray(backupData.branches) && backupData.branches.length > 0) ||
      (Array.isArray(backupData.departments) && backupData.departments.length > 0) ||
      (Array.isArray(backupData.menuCategories) && backupData.menuCategories.length > 0) ||
      (Array.isArray(backupData.menuItems) && backupData.menuItems.length > 0) ||
      (Array.isArray(backupData.businessRooms) && backupData.businessRooms.length > 0) ||
      (Array.isArray(backupData.hotelFacilities) && backupData.hotelFacilities.length > 0) ||
      (Array.isArray(backupData.facilityUsages) && backupData.facilityUsages.length > 0) ||
      (Array.isArray((backupData as any).files) && (backupData as any).files.length > 0) ||
      hasProfileContent;
    if (!hasAnyContent) {
      return { success: false, message: 'This backup file has 0 records (empty snapshot).' };
    }

    isImportingBackup = true;
    try {
      if (backupData.profile && hasProfileContent) {
        const {
          logoBackupData,
          signatureBackupData,
          ...rawIncomingProfile
        } = backupData.profile as any;
        const incomingLogo = rawIncomingProfile.logo || logoBackupData;
        const incomingSig = rawIncomingProfile.signature || signatureBackupData;
        const currentProfile = this.getProfile();
        if (replaceExisting) {
          this.saveProfile({
            ...currentProfile,
            ...rawIncomingProfile,
            name: rawIncomingProfile.name || currentProfile.name || '',
            phone: rawIncomingProfile.phone || currentProfile.phone || '',
            email: rawIncomingProfile.email || currentProfile.email || '',
            currency: rawIncomingProfile.currency || currentProfile.currency || 'UGX',
            subdomain: rawIncomingProfile.subdomain || currentProfile.subdomain,
            previousSubdomains: Array.isArray(rawIncomingProfile.previousSubdomains)
              ? rawIncomingProfile.previousSubdomains
              : currentProfile.previousSubdomains,
            logo: incomingLogo || currentProfile.logo,
            signature: incomingSig || currentProfile.signature,
          });
        } else {
          this.saveProfile({
            ...rawIncomingProfile,
            ...currentProfile,
            name: currentProfile.name || rawIncomingProfile.name || '',
            phone: currentProfile.phone || rawIncomingProfile.phone || '',
            email: currentProfile.email || rawIncomingProfile.email || '',
            currency: currentProfile.currency || rawIncomingProfile.currency || 'UGX',
            subdomain: rawIncomingProfile.subdomain || currentProfile.subdomain,
            previousSubdomains: Array.isArray(rawIncomingProfile.previousSubdomains)
              ? rawIncomingProfile.previousSubdomains
              : currentProfile.previousSubdomains,
            logo: currentProfile.logo || incomingLogo,
            signature: currentProfile.signature || incomingSig,
          });
        }
      }
      if (backupData.settings) {
        if (replaceExisting) {
          this.saveSettings({
            ...this.getSettings(),
            ...backupData.settings,
          });
        }
      }

      const isSameReceiptRecord = (a: any, b: any): boolean => {
        if (!a || !b) return false;
        const numA = String(a.receiptNumber || '').trim().toLowerCase();
        const numB = String(b.receiptNumber || '').trim().toLowerCase();
        const typeA = String(a.documentType || 'receipt').toLowerCase();
        const typeB = String(b.documentType || 'receipt').toLowerCase();
        if (numA && numB && numA !== numB) return false;
        if (typeA !== typeB) return false;
        if (a.createdAt && b.createdAt && a.createdAt === b.createdAt) return true;
        const custA = String(a.customerName || '').trim().toLowerCase();
        const custB = String(b.customerName || '').trim().toLowerCase();
        const totalA = Number(a.total || 0);
        const totalB = Number(b.total || 0);
        const itemsLenA = Array.isArray(a.items) ? a.items.length : 0;
        const itemsLenB = Array.isArray(b.items) ? b.items.length : 0;
        return custA === custB && Math.abs(totalA - totalB) < 0.01 && itemsLenA === itemsLenB;
      };

      // 3. Receipts, Invoices & Quotations (respect persistent deletedReceiptIds tombstones in Merge Mode)
      const incomingDeletedReceipts = Array.isArray(backupData.deletedReceiptIds) ? backupData.deletedReceiptIds : [];
      if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_RECEIPTS, []);
      } else if (incomingDeletedReceipts.length > 0) {
        const mergedDeletedSet = new Set([
          ...this.getDeletedReceiptIds().map((s) => String(s).trim().toLowerCase()),
          ...incomingDeletedReceipts.map((s) => String(s).trim().toLowerCase()),
        ].filter(Boolean));
        writeToStorage(STORAGE_KEYS.DELETED_RECEIPTS, Array.from(mergedDeletedSet));
      }

      const activeDeletedReceiptSet = new Set(
        this.getDeletedReceiptIds().map((s) => String(s).trim().toLowerCase())
      );
      const isReceiptDeleted = (r: any): boolean => {
        if (!r || typeof r !== 'object') return false;
        const rId = String(r.id || '').trim().toLowerCase();
        const rNum = String(r.receiptNumber || '').trim().toLowerCase();
        const rCust = r.customerName ? `cust:${String(r.customerName).trim().toLowerCase()}` : '';
        return Boolean(
          (rId && activeDeletedReceiptSet.has(rId)) ||
          (rNum && activeDeletedReceiptSet.has(rNum)) ||
          (rCust && activeDeletedReceiptSet.has(rCust))
        );
      };

      if (incomingReceipts) {
        const existing = readFromStorage<Receipt[]>(STORAGE_KEYS.RECEIPTS, []);
        const receiptMap = new Map<string, any>();
        existing.forEach((r) => {
          if (r && r.id && !String(r.id).startsWith('sample-') && (replaceExisting || !isReceiptDeleted(r))) {
            receiptMap.set(String(r.id), r);
          }
        });

        incomingReceipts.forEach((r, idx) => {
          if (!r || typeof r !== 'object') return;
          if (r.id && String(r.id).startsWith('sample-')) return;
          const rid = String(
            r.id ||
              (r.receiptNumber
                ? `rec-restored-${String(r.receiptNumber).trim()}-${idx}`
                : `rec-restored-${idx}-${Date.now()}`)
          );
          const normalizedRec = { ...r, id: rid };
          if (!replaceExisting && isReceiptDeleted(normalizedRec)) return;
          const prev = receiptMap.get(rid);
          if (!prev) {
            receiptMap.set(rid, normalizedRec);
          } else if (!isSameReceiptRecord(prev, normalizedRec)) {
            const uniqueRestoredId = `${rid}-restored-${idx}-${Math.random().toString(36).slice(2, 6)}`;
            receiptMap.set(uniqueRestoredId, { ...normalizedRec, id: uniqueRestoredId });
          } else if (replaceExisting) {
            receiptMap.set(rid, normalizedRec);
          }
        });

        const sortedReceipts = Array.from(receiptMap.values()).sort(
          (a, b) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime()
        );
        writeToStorage(STORAGE_KEYS.RECEIPTS, sortedReceipts);
      } else if (!replaceExisting && activeDeletedReceiptSet.size > 0) {
        const existing = readFromStorage<Receipt[]>(STORAGE_KEYS.RECEIPTS, []);
        const filteredExisting = existing.filter((r) => !isReceiptDeleted(r));
        if (filteredExisting.length !== existing.length) {
          writeToStorage(STORAGE_KEYS.RECEIPTS, filteredExisting);
        }
      }

      // 4. Inventory Products (normalize image/photo aliases, prefer embedded data URIs over broken local/workers.dev URIs, preserve existing local products)
      const isValidDataImage = (val: any): val is string =>
        typeof val === 'string' && val.trim().startsWith('data:image/');
      const isUnreliableNonDataUri = (val: any): boolean => {
        if (typeof val !== 'string' || !val.trim()) return true;
        const s = val.trim().toLowerCase();
        return (
          s.startsWith('blob:') ||
          s.startsWith('file:') ||
          s.startsWith('capacitor:') ||
          s.startsWith('content:') ||
          s.startsWith('/api/files/') ||
          s.includes('workers.dev')
        );
      };
      const pickBestImage = (rawImg: any, backupImg: any): string | undefined => {
        if (isValidDataImage(rawImg)) return rawImg;
        if (isValidDataImage(backupImg) && isUnreliableNonDataUri(rawImg)) return backupImg;
        if (typeof rawImg === 'string' && rawImg.trim()) {
          return rawImg
            .replace(/https?:\/\/brivu\.shapesmm7\.workers\.dev/gi, 'https://briivu.com')
            .replace(/https?:\/\/brivu\.shapesmm\.com/gi, 'https://briivu.com');
        }
        if (isValidDataImage(backupImg)) return backupImg;
        return undefined;
      };

      const incomingDeletedProducts = Array.isArray((backupData as any).deletedProductIds)
        ? (backupData as any).deletedProductIds
        : [];
      if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_PRODUCTS, []);
      } else if (incomingDeletedProducts.length > 0) {
        const mergedDelProducts = Array.from(
          new Set(
            [
              ...this.getDeletedProductIds().map((s) => String(s).trim().toLowerCase()),
              ...incomingDeletedProducts.map((s: any) => String(s || '').trim().toLowerCase()),
            ].filter(Boolean)
          )
        ).slice(-500);
        writeToStorage(STORAGE_KEYS.DELETED_PRODUCTS, mergedDelProducts);
      }
      const deletedProductIdSet = new Set(
        this.getDeletedProductIds().map((s) => String(s).trim().toLowerCase())
      );

      if (Array.isArray(incomingProducts)) {
        const normalizeProduct = (raw: any, existing?: any, preferExisting = false): InventoryProduct => {
          const {
            imageBackupData,
            photoUrl,
            imageUrl,
            photo,
            ...rest
          } = raw || {};
          const rawCandidate = rest.image || photoUrl || imageUrl || photo;
          const incomingImg = pickBestImage(rawCandidate, imageBackupData);
          const resolvedImage = preferExisting
            ? (existing?.image || incomingImg || undefined)
            : (incomingImg || existing?.image || undefined);
          const resolvedName = String(
            (preferExisting ? (existing?.name || rest.name || rest.productName || rest.title) : (rest.name || rest.productName || rest.title || existing?.name)) ||
              'Unnamed Product'
          );
          const resolvedItemId = String(
            (preferExisting
              ? (existing?.itemId ?? rest.itemId ?? rest.barcode ?? rest.sku)
              : (rest.itemId ?? rest.barcode ?? rest.sku ?? existing?.itemId)) ?? ''
          );
          const normalizedVariants = Array.isArray(rest.variants)
            ? rest.variants.map((v: any) => ({
                ...v,
                image: pickBestImage(v?.image, v?.imageBackupData) || undefined,
              }))
            : existing?.variants;
          if (preferExisting && existing) {
            return {
              ...rest,
              ...existing,
              id: String(existing.id),
              itemId: resolvedItemId,
              name: resolvedName,
              description: existing.description || rest.description,
              quantity: Number(existing.quantity ?? rest.quantity ?? rest.stockQuantity ?? rest.stock ?? 0),
              costPrice: Number(existing.costPrice ?? rest.costPrice ?? rest.cost ?? 0),
              sellingPrice: Number(existing.sellingPrice ?? rest.sellingPrice ?? rest.price ?? 0),
              unit: existing.unit || rest.unit || 'Pcs',
              image: resolvedImage,
              variants: existing.variants?.length ? existing.variants : normalizedVariants,
            };
          }
          return {
            ...existing,
            ...rest,
            id: String(rest.id),
            itemId: resolvedItemId,
            name: resolvedName,
            description: rest.description || existing?.description,
            quantity: Number(rest.quantity ?? rest.stockQuantity ?? rest.stock ?? existing?.quantity ?? 0),
            costPrice: Number(rest.costPrice ?? rest.cost ?? existing?.costPrice ?? 0),
            sellingPrice: Number(rest.sellingPrice ?? rest.price ?? existing?.sellingPrice ?? 0),
            unit: rest.unit || existing?.unit || 'Pcs',
            image: resolvedImage,
            variants: normalizedVariants,
          };
        };

        const existing = this._getRawInventoryProducts();
        const productMap = new Map<string, any>();
        existing.forEach((p) => {
          if (p && p.id && (replaceExisting || !deletedProductIdSet.has(String(p.id).trim().toLowerCase()))) {
            productMap.set(String(p.id), p);
          }
        });
        incomingProducts.forEach((p: any, idx: number) => {
          if (!p || typeof p !== 'object') return;
          const fallbackId = p.id || p.productId || (p.itemId ? `prod-${p.itemId}` : `prod-restored-${idx}`);
          const pid = String(fallbackId);
          if (!replaceExisting && deletedProductIdSet.has(pid.trim().toLowerCase())) return;
          const prev = productMap.get(pid);
          if (!prev) {
            productMap.set(pid, normalizeProduct({ ...p, id: pid }));
          } else {
            const prevName = String(prev.name || '').trim().toLowerCase();
            const incName = String(p.name || p.productName || p.title || '').trim().toLowerCase();
            const prevCode = String(prev.itemId || prev.barcode || '').trim().toLowerCase();
            const incCode = String(p.itemId || p.barcode || '').trim().toLowerCase();
            if (prevName && incName && prevName !== incName && prevCode !== incCode) {
              const uniqueId = `${pid}-restored-${idx}-${Math.random().toString(36).slice(2, 5)}`;
              productMap.set(uniqueId, normalizeProduct({ ...p, id: uniqueId }));
            } else {
              productMap.set(pid, normalizeProduct({ ...p, id: pid }, prev, !replaceExisting));
            }
          }
        });
        const finalProducts = Array.from(productMap.values());
        let savedProducts = writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, finalProducts);
        if (!savedProducts && finalProducts.length > 0) {
          // Compact duplicate base64 snapshots from older receipts if storage quota is tight, then retry
          try {
            const curReceipts = readFromStorage<Receipt[]>(STORAGE_KEYS.RECEIPTS, []);
            if (curReceipts.length > 0) {
              const compacted = curReceipts.map((r) =>
                r.businessSnapshot
                  ? {
                      ...r,
                      businessSnapshot: {
                        ...r.businessSnapshot,
                        logo: typeof r.businessSnapshot.logo === 'string' && r.businessSnapshot.logo.startsWith('data:') ? undefined : r.businessSnapshot.logo,
                        signature: typeof r.businessSnapshot.signature === 'string' && r.businessSnapshot.signature.startsWith('data:') ? undefined : r.businessSnapshot.signature,
                      },
                    }
                  : r
              );
              localStorage.setItem(resolveBranchScopedKey(STORAGE_KEYS.RECEIPTS), JSON.stringify(compacted));
            }
          } catch {}
          savedProducts = writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, finalProducts);
        }
      }

      const mergeByIdPreservingLocalNonMatching = <T extends { id?: any }>(
        existingList: T[],
        incomingList: T[],
        replaceMatching: boolean
      ): T[] => {
        const map = new Map<string, T>();
        existingList.forEach((item) => {
          if (item && item.id) map.set(String(item.id), item);
        });
        incomingList.forEach((item) => {
          if (!item || !item.id) return;
          const id = String(item.id);
          if (!map.has(id) || replaceMatching) {
            map.set(id, item);
          }
        });
        return Array.from(map.values());
      };

      // 5. Inventory Sales
      if (Array.isArray(backupData.inventorySales)) {
        writeToStorage(
          STORAGE_KEYS.INVENTORY_SALES,
          mergeByIdPreservingLocalNonMatching(readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []), backupData.inventorySales, replaceExisting)
        );
      }

      // 6. Inventory Expenses
      if (Array.isArray(backupData.inventoryExpenses)) {
        writeToStorage(
          STORAGE_KEYS.INVENTORY_EXPENSES,
          mergeByIdPreservingLocalNonMatching(readFromStorage<InventoryExpense[]>(STORAGE_KEYS.INVENTORY_EXPENSES, []), backupData.inventoryExpenses, replaceExisting)
        );
      }

      // 7. Inventory Debts
      if (Array.isArray(backupData.inventoryDebts)) {
        writeToStorage(
          STORAGE_KEYS.INVENTORY_DEBTS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<InventoryDebt[]>(STORAGE_KEYS.INVENTORY_DEBTS, []), backupData.inventoryDebts, replaceExisting)
        );
      }

      // 7b. Multi-Unit Suppliers, Supplier Payments, Purchases & Stock Movements (idempotent merge by ID)
      if (Array.isArray(backupData.suppliers)) {
        writeToStorage(
          STORAGE_KEYS.SUPPLIERS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<Supplier[]>(STORAGE_KEYS.SUPPLIERS, []), backupData.suppliers, replaceExisting)
        );
      }
      if (Array.isArray(backupData.supplierPayments)) {
        writeToStorage(
          STORAGE_KEYS.SUPPLIER_PAYMENTS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<SupplierPayment[]>(STORAGE_KEYS.SUPPLIER_PAYMENTS, []), backupData.supplierPayments, replaceExisting)
        );
      }
      if (Array.isArray(backupData.stockPurchases)) {
        writeToStorage(
          STORAGE_KEYS.STOCK_PURCHASES,
          mergeByIdPreservingLocalNonMatching(readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []), backupData.stockPurchases, replaceExisting)
        );
      }
      if (Array.isArray(backupData.stockMovements)) {
        const mergedMovements = mergeByIdPreservingLocalNonMatching(
          readFromStorage<StockMovement[]>(STORAGE_KEYS.STOCK_MOVEMENTS, []),
          backupData.stockMovements,
          replaceExisting
        ).sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        writeToStorage(STORAGE_KEYS.STOCK_MOVEMENTS, mergedMovements.slice(0, 2000));
      }

      // 8. Shopping List Items
      if (Array.isArray(backupData.shoppingListItems)) {
        writeToStorage(
          STORAGE_KEYS.SHOPPING_LIST,
          mergeByIdPreservingLocalNonMatching(readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []), backupData.shoppingListItems, replaceExisting)
        );
      }

      // 9. Categories & Folders (preserve existing + restore backup)
      if (Array.isArray(backupData.shoppingCategories)) {
        writeToStorage(
          STORAGE_KEYS.SHOPPING_CATEGORIES,
          mergeByIdPreservingLocalNonMatching(readFromStorage<ShoppingCategory[]>(STORAGE_KEYS.SHOPPING_CATEGORIES, []), backupData.shoppingCategories, replaceExisting)
        );
      }
      if (Array.isArray(backupData.shoppingFolders)) {
        writeToStorage(
          STORAGE_KEYS.SHOPPING_FOLDERS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<ShoppingFolder[]>(STORAGE_KEYS.SHOPPING_FOLDERS, []), backupData.shoppingFolders, replaceExisting)
        );
      }
      if (Array.isArray(backupData.purchaseFolders)) {
        writeToStorage(
          STORAGE_KEYS.PURCHASE_FOLDERS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<PurchaseFolder[]>(STORAGE_KEYS.PURCHASE_FOLDERS, []), backupData.purchaseFolders, replaceExisting)
        );
      }
      if (Array.isArray(backupData.productCategories)) {
        writeToStorage(
          STORAGE_KEYS.PRODUCT_CATEGORIES,
          mergeByIdPreservingLocalNonMatching(readFromStorage<ProductCategory[]>(STORAGE_KEYS.PRODUCT_CATEGORIES, []), backupData.productCategories, replaceExisting)
        );
      }

      // 10. Customers / Clients
      if (incomingCustomers) {
        const normalizeCustomer = (raw: any, existing?: any, preferExisting = false) => {
          const { profilePicBackupData, photoUrl, ...rest } = raw || {};
          const incomingPic = pickBestImage(rest.profilePic || photoUrl, profilePicBackupData);
          if (preferExisting && existing) {
            return {
              ...rest,
              ...existing,
              profilePic: existing.profilePic || incomingPic || undefined,
            };
          }
          return {
            ...existing,
            ...rest,
            profilePic: incomingPic || existing?.profilePic || undefined,
          };
        };
        const existing = readFromStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
        const customerMap = new Map<string, any>();
        existing.forEach((c) => { if (c && c.id) customerMap.set(String(c.id), c); });
        incomingCustomers.forEach((c: any) => {
          if (c && c.id) {
            const prev = customerMap.get(String(c.id));
            customerMap.set(String(c.id), normalizeCustomer(c, prev, !replaceExisting));
          }
        });
        writeToStorage(STORAGE_KEYS.CUSTOMERS, Array.from(customerMap.values()));
      }

      // 11. Agents & Agent Ledger
      if (Array.isArray(backupData.agents)) {
        const normalizeAgent = (raw: any, existing?: any, preferExisting = false) => {
          const { profilePicBackupData, photoUrl, ...rest } = raw || {};
          const incomingPic = pickBestImage(rest.profilePic || photoUrl, profilePicBackupData);
          if (preferExisting && existing) {
            return {
              ...rest,
              ...existing,
              profilePic: existing.profilePic || incomingPic || undefined,
            };
          }
          return {
            ...existing,
            ...rest,
            profilePic: incomingPic || existing?.profilePic || undefined,
          };
        };
        const existing = readFromStorage<BusinessAgent[]>(STORAGE_KEYS.AGENTS, []);
        const agentMap = new Map<string, any>();
        existing.forEach((a) => { if (a && a.id) agentMap.set(String(a.id), a); });
        backupData.agents.forEach((a: any) => {
          if (a && a.id) {
            const prev = agentMap.get(String(a.id));
            agentMap.set(String(a.id), normalizeAgent(a, prev, !replaceExisting));
          }
        });
        writeToStorage(STORAGE_KEYS.AGENTS, Array.from(agentMap.values()));
      }
      if (Array.isArray(backupData.agentLedger)) {
        writeToStorage(
          STORAGE_KEYS.AGENT_LEDGER,
          mergeByIdPreservingLocalNonMatching(readFromStorage<AgentLedgerRecord[]>(STORAGE_KEYS.AGENT_LEDGER, []), backupData.agentLedger, replaceExisting)
        );
      }

      // 12. Workers / Staff
      if (incomingWorkers) {
        const normalizeWorker = (raw: any, existing?: any, preferExisting = false) => {
          const { profilePicBackupData, photoUrl, ...rest } = raw || {};
          const incomingPic = pickBestImage(rest.profilePic || photoUrl, profilePicBackupData);
          if (preferExisting && existing) {
            return {
              ...rest,
              ...existing,
              profilePic: existing.profilePic || incomingPic || undefined,
            };
          }
          return {
            ...existing,
            ...rest,
            profilePic: incomingPic || existing?.profilePic || undefined,
          };
        };
        const existing = readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []);
        const workerMap = new Map<string, any>();
        existing.forEach((w) => { if (w && w.id) workerMap.set(String(w.id), w); });
        incomingWorkers.forEach((w: any) => {
          if (w && w.id) {
            const prev = workerMap.get(String(w.id));
            workerMap.set(String(w.id), normalizeWorker(w, prev, !replaceExisting));
          }
        });
        writeToStorage(STORAGE_KEYS.WORKERS, Array.from(workerMap.values()));
      }

      // 13. Staff Records (preserve existing + restore backup records)
      if (Array.isArray(backupData.staffAttendance)) {
        writeToStorage(
          STORAGE_KEYS.STAFF_ATTENDANCE,
          mergeByIdPreservingLocalNonMatching(this.getStaffAttendance(), backupData.staffAttendance, replaceExisting)
        );
      }
      if (Array.isArray(backupData.staffLosses)) {
        writeToStorage(
          STORAGE_KEYS.STAFF_LOSSES,
          mergeByIdPreservingLocalNonMatching(this.getStaffLosses(), backupData.staffLosses, replaceExisting)
        );
      }
      if (Array.isArray(backupData.staffSales)) {
        writeToStorage(
          STORAGE_KEYS.STAFF_SALES,
          mergeByIdPreservingLocalNonMatching(this.getStaffSales(), backupData.staffSales, replaceExisting)
        );
      }
      if (Array.isArray(backupData.staffIncidents)) {
        writeToStorage(
          STORAGE_KEYS.STAFF_INCIDENTS,
          mergeByIdPreservingLocalNonMatching(this.getStaffIncidents(), backupData.staffIncidents, replaceExisting)
        );
      }
      if (Array.isArray(backupData.staffDuties)) {
        writeToStorage(
          STORAGE_KEYS.STAFF_DUTIES,
          mergeByIdPreservingLocalNonMatching(this.getStaffDuties(), backupData.staffDuties, replaceExisting)
        );
      }
      if (Array.isArray(backupData.staffSalaryPayments)) {
        writeToStorage(
          STORAGE_KEYS.STAFF_SALARY_PAYMENTS,
          mergeByIdPreservingLocalNonMatching(this.getStaffSalaryPayments(), backupData.staffSalaryPayments, replaceExisting)
        );
      }
      if (Array.isArray(backupData.schoolTerms) && backupData.schoolTerms.length > 0) {
        if (replaceExisting) {
          writeToStorage(STORAGE_KEYS.SCHOOL_TERMS, backupData.schoolTerms);
        } else {
          const savedLocalTerms = readFromStorage<SchoolTermConfig[]>(STORAGE_KEYS.SCHOOL_TERMS, []);
          const localMap = new Map<string, SchoolTermConfig>();
          for (const lt of Array.isArray(savedLocalTerms) ? savedLocalTerms : []) {
            if (lt?.id) localMap.set(String(lt.id), lt);
          }
          for (const it of backupData.schoolTerms) {
            if (!it?.id) continue;
            const id = String(it.id);
            const prev = localMap.get(id);
            if (!prev) {
              localMap.set(id, it);
            } else {
              const prevTs = new Date((prev as any).updatedAt || (prev as any).createdAt || 0).getTime() || 0;
              const incTs = new Date((it as any).updatedAt || (it as any).createdAt || 0).getTime() || 0;
              const prevHasDates = Boolean(prev.startDate || prev.endDate);
              const incHasDates = Boolean(it.startDate || it.endDate);
              if (incTs > prevTs || (!prevHasDates && incHasDates)) {
                localMap.set(id, { ...prev, ...it });
              }
            }
          }
          writeToStorage(STORAGE_KEYS.SCHOOL_TERMS, Array.from(localMap.values()));
        }
      }
      if (Array.isArray(backupData.schoolTermArchives) && backupData.schoolTermArchives.length > 0) {
        writeToStorage(
          STORAGE_KEYS.SCHOOL_TERM_ARCHIVES,
          mergeByIdPreservingLocalNonMatching(
            this.getSchoolTermArchives(),
            backupData.schoolTermArchives,
            replaceExisting
          )
        );
      }

      // 14. QR Hosted Pages & Items (preserve all Business QR info, menus, socials, photos, websites, socials, events)
      const isNonBusinessQrPage = (p: any): boolean => {
        if (!p || typeof p !== 'object') return true;
        const pid = String(p.id || '').toLowerCase();
        const ptype = String(p.pageType || '').toLowerCase();
        return (
          ptype === 'websites_hub' ||
          ptype === 'socials_hub' ||
          ptype === 'events_hub' ||
          ptype === 'event' ||
          ptype === 'rooms_hub' ||
          ptype === 'room' ||
          pid.startsWith('event-') ||
          pid.startsWith('events-hub-') ||
          pid.startsWith('room-') ||
          pid.startsWith('rooms-hub-') ||
          pid.startsWith('websites-hub-') ||
          pid.startsWith('socials-hub-') ||
          pid.startsWith('test-event-') ||
          pid.startsWith('web-') ||
          pid.startsWith('social-')
        );
      };

      const isBlankDefaultBizPage = (p: any): boolean => {
        if (!p || typeof p !== 'object') return true;
        const hasMenu = Array.isArray(p.menuItems) && p.menuItems.length > 0;
        const hasPhotos = Array.isArray(p.photos) && p.photos.length > 0;
        const hasMenuImages = Array.isArray(p.menuImages) && p.menuImages.length > 0;
        const hasCustomSocials = Array.isArray(p.customSocialLinks) && p.customSocialLinks.length > 0;
        const hasSocialLinks = Boolean(
          p.socialLinks &&
            typeof p.socialLinks === 'object' &&
            Object.values(p.socialLinks).some((v: any) => typeof v === 'string' && v.trim() !== '')
        );
        const hasExtraCats =
          Array.isArray(p.menuCategories) &&
          p.menuCategories.some((c: any) => typeof c === 'string' && c.trim() !== '' && c.trim() !== 'All');
        const hasTextDetails = Boolean(
          (p.description && String(p.description).trim() !== '') ||
          (p.tagline && String(p.tagline).trim() !== '') ||
          (p.wifiName && String(p.wifiName).trim() !== '') ||
          (p.wifiPassword && String(p.wifiPassword).trim() !== '') ||
          (p.openingHours && String(p.openingHours).trim() !== '') ||
          (p.announcement && String(p.announcement).trim() !== '') ||
          (p.googleMapsUrl && String(p.googleMapsUrl).trim() !== '') ||
          p.coverImage ||
          p.logo
        );
        return !hasMenu && !hasPhotos && !hasMenuImages && !hasCustomSocials && !hasSocialLinks && !hasExtraCats && !hasTextDetails;
      };

      const mergeBizQrPage = (base: any, incoming: any): any => {
        const isGenericTitle = (t?: string) =>
          !t || !t.trim() || t.trim() === 'Briivu Business' || t.trim() === 'Brivu Business' || t.trim() === 'My Business' || t.trim().endsWith("'s Business");
        const stripStockMenu = (arr: any) =>
          Array.isArray(arr)
            ? arr.filter((i: any) => i && !String(i.id || '').startsWith('prod-'))
            : [];
        const baseCleanMenu = stripStockMenu(base?.menuItems);
        const incomingCleanMenu = stripStockMenu(incoming?.menuItems);
        const hadStockStripped =
          (Array.isArray(base?.menuItems) && baseCleanMenu.length !== base.menuItems.length) ||
          (Array.isArray(incoming?.menuItems) && incomingCleanMenu.length !== incoming.menuItems.length);
        const baseTs = base?.updatedAt ? new Date(base.updatedAt).getTime() || 0 : 0;
        const incomingTs = incoming?.updatedAt ? new Date(incoming.updatedAt).getTime() || 0 : 0;
        const incomingIsStrictlyNewer = incomingTs > baseTs && !isBlankDefaultBizPage(incoming);
        const baseIsStrictlyNewer = baseTs > incomingTs && !isBlankDefaultBizPage(base);
        const finalMenu = incomingIsStrictlyNewer
          ? incomingCleanMenu
          : baseIsStrictlyNewer
          ? baseCleanMenu
          : (incomingCleanMenu.length > 0 ? incomingCleanMenu : baseCleanMenu);
        const pickNonEmptyArr = (preferred: any, fallback: any) =>
          Array.isArray(preferred) && preferred.length > 0
            ? preferred
            : Array.isArray(fallback)
            ? fallback
            : [];
        const finalPhotos = incomingIsStrictlyNewer
          ? (Array.isArray(incoming?.photos) ? incoming.photos : [])
          : baseIsStrictlyNewer
          ? (Array.isArray(base?.photos) ? base.photos : [])
          : pickNonEmptyArr(incoming?.photos, base?.photos);
        const finalMenuImages = incomingIsStrictlyNewer
          ? (Array.isArray(incoming?.menuImages) ? incoming.menuImages : [])
          : baseIsStrictlyNewer
          ? (Array.isArray(base?.menuImages) ? base.menuImages : [])
          : pickNonEmptyArr(incoming?.menuImages, base?.menuImages);
        const finalCustomSocials = incomingIsStrictlyNewer
          ? (Array.isArray(incoming?.customSocialLinks) ? incoming.customSocialLinks : [])
          : baseIsStrictlyNewer
          ? (Array.isArray(base?.customSocialLinks) ? base.customSocialLinks : [])
          : pickNonEmptyArr(incoming?.customSocialLinks, base?.customSocialLinks);
        const finalCover = incomingIsStrictlyNewer
          ? incoming?.coverImage
          : baseIsStrictlyNewer
          ? base?.coverImage
          : (incoming?.coverImage || base?.coverImage);
        const finalLogo = incomingIsStrictlyNewer
          ? incoming?.logo
          : baseIsStrictlyNewer
          ? base?.logo
          : (incoming?.logo || base?.logo);
        const catsSet = new Set<string>(['All']);
        for (const c of [...(Array.isArray(base?.menuCategories) ? base.menuCategories : []), ...(Array.isArray(incoming?.menuCategories) ? incoming.menuCategories : [])]) {
          if (typeof c === 'string' && c.trim() && c.trim() !== 'All') {
            if (hadStockStripped && c.trim() === 'Items' && !finalMenu.some((m: any) => m.category === 'Items')) {
              continue;
            }
            catsSet.add(c.trim());
          }
        }
        const mergedSocialLinks = {
          instagram: incoming?.socialLinks?.instagram || base?.socialLinks?.instagram || '',
          facebook: incoming?.socialLinks?.facebook || base?.socialLinks?.facebook || '',
          website: incoming?.socialLinks?.website || base?.socialLinks?.website || '',
        };
        return {
          ...base,
          ...incoming,
          id: base?.id && !String(base.id).startsWith('user_') ? base.id : incoming?.id || base?.id,
          title: !isGenericTitle(incoming?.title)
            ? incoming.title
            : !isGenericTitle(base?.title)
            ? base.title
            : incoming?.title || base?.title || '',
          tagline: incoming?.tagline || base?.tagline || '',
          description: incoming?.description || base?.description || '',
          phone: incoming?.phone || base?.phone || '',
          whatsapp: incoming?.whatsapp || base?.whatsapp || '',
          email: incoming?.email || base?.email || '',
          userEmail: incoming?.userEmail || base?.userEmail || '',
          address: incoming?.address || base?.address || '',
          googleMapsUrl: incoming?.googleMapsUrl || base?.googleMapsUrl || '',
          wifiName: incoming?.wifiName || base?.wifiName || '',
          wifiPassword: incoming?.wifiPassword || base?.wifiPassword || '',
          openingHours: incoming?.openingHours || base?.openingHours || '',
          announcement: incoming?.announcement || base?.announcement || '',
          currency: incoming?.currency || base?.currency || 'UGX',
          coverImage: finalCover,
          logo: finalLogo,
          socialLinks: mergedSocialLinks,
          customSocialLinks: finalCustomSocials,
          photos: finalPhotos,
          menuImages: finalMenuImages,
          menuItems: finalMenu,
          menuCategories: Array.from(catsSet),
          qrDarkColor: incoming?.qrDarkColor || base?.qrDarkColor || '#000000',
          qrEyeColor: incoming?.qrEyeColor || base?.qrEyeColor || '#000000',
          qrLightColor: incoming?.qrLightColor || base?.qrLightColor || '#ffffff',
          qrBoxBgColor: incoming?.qrBoxBgColor || base?.qrBoxBgColor || '#ffffff',
          qrBoxBorderColor: incoming?.qrBoxBorderColor || base?.qrBoxBorderColor || '#e2e8f0',
        };
      };

      const extractedWebFromPages: WebsiteAppQrItem[] = [];
      const extractedSocFromPages: SocialQrItem[] = [];
      const extractedEvtFromPages: EventQrItem[] = [];
      const extractedRoomsFromPages: RoomQrItem[] = [];
      if (Array.isArray(backupData.qrHostedPages)) {
        for (const p of backupData.qrHostedPages as any[]) {
          if (!p || typeof p !== 'object') continue;
          if (Array.isArray(p.websitesQrItems)) {
            extractedWebFromPages.push(...p.websitesQrItems);
          }
          if (Array.isArray(p.socialsQrItems)) {
            extractedSocFromPages.push(...p.socialsQrItems);
          }
          if (Array.isArray(p.eventsQrItems)) {
            extractedEvtFromPages.push(...p.eventsQrItems);
          }
          if (Array.isArray(p.roomsQrItems)) {
            extractedRoomsFromPages.push(...p.roomsQrItems);
          }
        }
      }

      if (Array.isArray(backupData.qrHostedPages)) {
        const incomingBizPages = backupData.qrHostedPages.filter((p: any) => !isNonBusinessQrPage(p));
        if (incomingBizPages.length > 0) {
          const deletedAssetSet = new Set(
            this.getDeletedQrAssetKeys().map((k) => k.toLowerCase())
          );
          const liveCloudFileKeySet = new Set<string>();
          if (Array.isArray((backupData as any).files)) {
            for (const f of (backupData as any).files) {
              const rawKey = typeof f === 'string' ? f : (f?.key || f?.id || f?.url || '');
              const normLive = normalizeQrAssetKey(rawKey).toLowerCase();
              if (normLive) liveCloudFileKeySet.add(normLive);
            }
          }
          const isDeletedAssetUrl = (val?: unknown): boolean => {
            if (typeof val !== 'string' || !val.trim()) return false;
            const norm = normalizeQrAssetKey(val).toLowerCase();
            if (!norm) return false;
            // If Cloudflare sync/pull reports this exact key as live in R2/D1 files, never treat it as deleted
            if (liveCloudFileKeySet.has(norm)) {
              this.unmarkQrAssetDeleted(val);
              return false;
            }
            if (deletedAssetSet.has(norm)) return true;
            try {
              const dec = decodeURIComponent(norm).toLowerCase();
              if (liveCloudFileKeySet.has(dec) || liveCloudFileKeySet.has(dec.replace(/%40/g, '@'))) {
                this.unmarkQrAssetDeleted(val);
                return false;
              }
              if (deletedAssetSet.has(dec)) return true;
              if (deletedAssetSet.has(dec.replace(/%40/g, '@'))) return true;
            } catch {}
            return false;
          };
          const stripDeletedAssetsFromBizPage = (p: any) => {
            if (!p || typeof p !== 'object') return p;
            const nextPhotos = Array.isArray(p.photos)
              ? p.photos.filter((ph: any) => !isDeletedAssetUrl(typeof ph === 'string' ? ph : ph?.url))
              : p.photos;
            const nextMenuImages = Array.isArray(p.menuImages)
              ? p.menuImages.filter((mi: any) => !isDeletedAssetUrl(typeof mi === 'string' ? mi : mi?.url))
              : p.menuImages;
            const nextMenuItems = Array.isArray(p.menuItems)
              ? p.menuItems.map((it: any) =>
                  it && isDeletedAssetUrl(it.photoUrl) ? { ...it, photoUrl: undefined } : it
                )
              : p.menuItems;
            return {
              ...p,
              photos: nextPhotos,
              menuImages: nextMenuImages,
              menuItems: nextMenuItems,
              coverImage: isDeletedAssetUrl(p.coverImage) ? undefined : p.coverImage,
              logo: isDeletedAssetUrl(p.logo) ? undefined : p.logo,
            };
          };
          const cleanedIncomingBizPages = incomingBizPages.map(stripDeletedAssetsFromBizPage);

          const existing = this.getHostedQRPages();
          // Drop blank auto-created default page if cloud backup has real business pages
          const existingReal = existing.filter((p) => !isBlankDefaultBizPage(p));
          const hasIncomingReal = cleanedIncomingBizPages.some((p) => !isBlankDefaultBizPage(p));
          const seedList = !hasIncomingReal || existingReal.length > 0 ? (existingReal.length > 0 ? existingReal : existing) : [];

          const qrMap = new Map<string, any>();
          seedList.forEach((p) => {
            if (p && p.id) qrMap.set(p.id, p);
          });

          cleanedIncomingBizPages.forEach((incomingPage: any) => {
            if (!incomingPage || !incomingPage.id) return;
            const current = qrMap.get(incomingPage.id);
            if (current) {
              qrMap.set(incomingPage.id, mergeBizQrPage(current, incomingPage));
            } else {
              const isCanonicalBiz =
                String(incomingPage.id).startsWith('user_') && String(incomingPage.id).endsWith('_business');
              const existingKeys = Array.from(qrMap.keys());
              if (isCanonicalBiz && existingKeys.length > 0) {
                const primaryKey = existingKeys[0];
                const primary = qrMap.get(primaryKey);
                qrMap.set(primaryKey, mergeBizQrPage(primary, incomingPage));
              } else {
                qrMap.set(incomingPage.id, incomingPage);
              }
            }
          });

          const finalBizPages = Array.from(qrMap.values()).map(stripDeletedAssetsFromBizPage);
          if (finalBizPages.length > 0) {
            writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, finalBizPages);
          }
        }
      }

      if (Array.isArray((backupData as any).deletedWebsiteIds) && (backupData as any).deletedWebsiteIds.length > 0) {
        const mergedDeletedWebs = Array.from(
          new Set([
            ...(replaceExisting ? [] : this.getDeletedWebsiteIds().map((s) => String(s).trim().toLowerCase())),
            ...(backupData as any).deletedWebsiteIds.map((s: any) => String(s || '').trim().toLowerCase()),
          ].filter(Boolean))
        ).slice(-500);
        writeToStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, mergedDeletedWebs);
      } else if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, []);
      }

      const deletedWebsiteIdSet = new Set(
        this.getDeletedWebsiteIds().map((s) => String(s).trim().toLowerCase())
      );
      const rawIncomingWebItems = [
        ...(Array.isArray(backupData.websitesQrItems) ? backupData.websitesQrItems : []),
        ...extractedWebFromPages,
      ];
      const incomingWebItems = rawIncomingWebItems.filter(
        (w: any) => w && w.id && !deletedWebsiteIdSet.has(String(w.id).trim().toLowerCase())
      );
      if (incomingWebItems.length > 0) {
        const mergedWebs = mergeByIdPreservingLocalNonMatching(this.getWebsitesQrItems(), incomingWebItems, replaceExisting)
          .filter((w: any) => w && w.id && !deletedWebsiteIdSet.has(String(w.id).trim().toLowerCase()));
        writeToStorage(STORAGE_KEYS.WEBSITES_QR, mergedWebs);
      } else if (deletedWebsiteIdSet.size > 0 || (replaceExisting && Array.isArray(backupData.websitesQrItems))) {
        const filteredLocalWebs = replaceExisting
          ? []
          : this.getWebsitesQrItems().filter(
              (w: any) => w && w.id && !deletedWebsiteIdSet.has(String(w.id).trim().toLowerCase())
            );
        writeToStorage(STORAGE_KEYS.WEBSITES_QR, filteredLocalWebs);
      }

      const incomingSocItems = [
        ...(Array.isArray(backupData.socialsQrItems) ? backupData.socialsQrItems : []),
        ...extractedSocFromPages,
      ];
      if (incomingSocItems.length > 0) {
        writeToStorage(
          STORAGE_KEYS.SOCIALS_QR,
          mergeByIdPreservingLocalNonMatching(this.getSocialsQrItems(), incomingSocItems, replaceExisting)
        );
      }

      if (Array.isArray(backupData.deletedEventIds) && backupData.deletedEventIds.length > 0) {
        const mergedDeletedEvents = Array.from(
          new Set([
            ...(replaceExisting ? [] : this.getDeletedEventIds().map((s) => String(s).trim().toLowerCase())),
            ...backupData.deletedEventIds.map((s) => String(s).trim().toLowerCase()),
          ].filter(Boolean))
        ).slice(-250);
        writeToStorage(STORAGE_KEYS.DELETED_EVENTS_QR, mergedDeletedEvents);
      } else if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_EVENTS_QR, []);
      }

      const deletedEventIdSet = new Set(
        this.getDeletedEventIds().map((s) => String(s).trim().toLowerCase())
      );
      const rawIncomingEvtItems = [
        ...(Array.isArray(backupData.eventsQrItems) ? backupData.eventsQrItems : []),
        ...extractedEvtFromPages,
      ];
      const incomingEvtItems = rawIncomingEvtItems.filter(
        (evt: any) => evt && evt.id && !deletedEventIdSet.has(String(evt.id).trim().toLowerCase())
      );
      if (incomingEvtItems.length > 0) {
        const mergedEvents = mergeByIdPreservingLocalNonMatching(this.getEventsQrItems(), incomingEvtItems, replaceExisting)
          .filter((evt: any) => evt && evt.id && !deletedEventIdSet.has(String(evt.id).trim().toLowerCase()));
        writeToStorage(STORAGE_KEYS.EVENTS_QR, mergedEvents);
      } else if (deletedEventIdSet.size > 0 || (replaceExisting && Array.isArray(backupData.eventsQrItems))) {
        const filteredLocalEvents = replaceExisting
          ? []
          : this.getEventsQrItems().filter(
              (evt: any) => evt && evt.id && !deletedEventIdSet.has(String(evt.id).trim().toLowerCase())
            );
        writeToStorage(STORAGE_KEYS.EVENTS_QR, filteredLocalEvents);
      }

      if (Array.isArray((backupData as any).deletedRoomIds) && (backupData as any).deletedRoomIds.length > 0) {
        const mergedDeletedRooms = Array.from(
          new Set(
            [
              ...(replaceExisting ? [] : this.getDeletedRoomIds().map((s) => String(s).trim().toLowerCase())),
              ...(backupData as any).deletedRoomIds.map((s: any) => String(s || '').trim().toLowerCase()),
            ].filter(Boolean)
          )
        ).slice(-500);
        writeToStorage(STORAGE_KEYS.DELETED_ROOMS, mergedDeletedRooms);
      } else if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_ROOMS, []);
      }

      const deletedRoomIdSet = new Set(
        this.getDeletedRoomIds().map((s) => String(s).trim().toLowerCase())
      );
      const rawIncomingRoomsItems = [
        ...(Array.isArray(backupData.roomsQrItems) ? backupData.roomsQrItems : []),
        ...extractedRoomsFromPages,
      ];
      const incomingRoomsItems = rawIncomingRoomsItems.filter(
        (rm: any) => rm && rm.id && !deletedRoomIdSet.has(String(rm.id).trim().toLowerCase())
      );
      if (incomingRoomsItems.length > 0) {
        const mergedRooms = mergeByIdPreservingLocalNonMatching(this.getRoomsQrItems(), incomingRoomsItems, replaceExisting)
          .filter((rm: any) => rm && rm.id && !deletedRoomIdSet.has(String(rm.id).trim().toLowerCase()));
        writeToStorage(STORAGE_KEYS.ROOMS_QR, mergedRooms);
      } else if (deletedRoomIdSet.size > 0 || (replaceExisting && Array.isArray(backupData.roomsQrItems))) {
        const filteredLocalQrRooms = replaceExisting
          ? []
          : this.getRoomsQrItems().filter(
              (rm: any) => rm && rm.id && !deletedRoomIdSet.has(String(rm.id).trim().toLowerCase())
            );
        writeToStorage(STORAGE_KEYS.ROOMS_QR, filteredLocalQrRooms);
      }

      if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_SECTOR_RECORDS, []);
      } else if (
        Array.isArray((backupData as any).deletedSectorRecordIds) &&
        (backupData as any).deletedSectorRecordIds.length > 0
      ) {
        const mergedDelSec = Array.from(
          new Set(
            [
              ...this.getDeletedSectorRecordIds().map((s) => String(s).trim().toLowerCase()),
              ...(backupData as any).deletedSectorRecordIds.map((s: any) => String(s || '').trim().toLowerCase()),
            ].filter(Boolean)
          )
        ).slice(-1000);
        writeToStorage(STORAGE_KEYS.DELETED_SECTOR_RECORDS, mergedDelSec);
      }
      const deletedSectorRecordIdSet = new Set(
        this.getDeletedSectorRecordIds().map((s) => String(s).trim().toLowerCase())
      );

      if (Array.isArray(backupData.sectorRecords)) {
        const existingLocalSec = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];
        const secMap = new Map<string, SectorRecord>();
        if (!replaceExisting) {
          for (const rec of existingLocalSec) {
            if (rec?.id && !deletedSectorRecordIdSet.has(String(rec.id).trim().toLowerCase())) {
              secMap.set(String(rec.id), rec);
            }
          }
        }
        for (const inc of backupData.sectorRecords) {
          if (!inc || !inc.id) continue;
          const sid = String(inc.id);
          if (!replaceExisting && deletedSectorRecordIdSet.has(sid.trim().toLowerCase())) continue;
          const prev = secMap.get(sid);
          if (!prev || replaceExisting) {
            secMap.set(sid, inc);
          } else {
            const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime() || 0;
            const incTs = new Date(inc.updatedAt || inc.createdAt || 0).getTime() || 0;
            if (incTs >= prevTs) {
              secMap.set(sid, inc);
            }
          }
        }
        writeToStorage(STORAGE_KEYS.SECTOR_RECORDS, Array.from(secMap.values()));
      } else if (!replaceExisting && deletedSectorRecordIdSet.size > 0) {
        const existingLocalSec = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];
        writeToStorage(
          STORAGE_KEYS.SECTOR_RECORDS,
          existingLocalSec.filter(
            (rec) => rec?.id && !deletedSectorRecordIdSet.has(String(rec.id).trim().toLowerCase())
          )
        );
      }

      if (Array.isArray(backupData.guestVisits) && backupData.guestVisits.length > 0) {
        writeToStorage(
          STORAGE_KEYS.GUEST_VISITS,
          mergeByIdPreservingLocalNonMatching(this.getGuestVisits(), backupData.guestVisits, replaceExisting)
        );
      }
      if (Array.isArray(backupData.guestRoomAssignments) && backupData.guestRoomAssignments.length > 0) {
        writeToStorage(
          STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS,
          mergeByIdPreservingLocalNonMatching(this.getGuestRoomAssignments(), backupData.guestRoomAssignments, replaceExisting)
        );
      }
      if (Array.isArray(backupData.guestAmenities) && backupData.guestAmenities.length > 0) {
        writeToStorage(
          STORAGE_KEYS.GUEST_AMENITIES,
          mergeByIdPreservingLocalNonMatching(this.getGuestAmenities(), backupData.guestAmenities, replaceExisting)
        );
      }
      if (Array.isArray(backupData.guestAmenityCatalog) && backupData.guestAmenityCatalog.length > 0) {
        writeToStorage(
          STORAGE_KEYS.GUEST_AMENITY_CATALOG,
          mergeByIdPreservingLocalNonMatching(this.getGuestAmenityCatalog(), backupData.guestAmenityCatalog, replaceExisting)
        );
      }
      if (Array.isArray(backupData.guestRequests) && backupData.guestRequests.length > 0) {
        writeToStorage(
          STORAGE_KEYS.GUEST_REQUESTS,
          mergeByIdPreservingLocalNonMatching(this.getGuestRequests(), backupData.guestRequests, replaceExisting)
        );
      }
      if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_ORDERS, []);
      } else if (Array.isArray(backupData.deletedOrderIds) && backupData.deletedOrderIds.length > 0) {
        const mergedDeletedOrders = Array.from(
          new Set(
            [
              ...this.getDeletedOrderIds().map((s) => String(s).trim().toLowerCase()),
              ...backupData.deletedOrderIds.map((s) => String(s).trim().toLowerCase()),
            ].filter(Boolean)
          )
        ).slice(-500);
        writeToStorage(STORAGE_KEYS.DELETED_ORDERS, mergedDeletedOrders);
      }
      const deletedOrderIdSet = new Set(
        this.getDeletedOrderIds().map((s) => String(s).trim().toLowerCase())
      );

      if (Array.isArray(backupData.orders) && backupData.orders.length > 0) {
        const filteredIncomingOrders = replaceExisting
          ? backupData.orders
          : backupData.orders.filter((o: any) => o && o.id && !deletedOrderIdSet.has(String(o.id).trim().toLowerCase()));
        const mergedOrders = mergeByIdPreservingLocalNonMatching(
          this._getRawOrders(),
          filteredIncomingOrders,
          replaceExisting
        )
          .filter((o: any) => replaceExisting || (o && o.id && !deletedOrderIdSet.has(String(o.id).trim().toLowerCase())))
          .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        writeToStorage(STORAGE_KEYS.ORDERS, mergedOrders);
      } else if (!replaceExisting && deletedOrderIdSet.size > 0) {
        const filteredLocalOrders = this._getRawOrders().filter(
          (o: any) => o && o.id && !deletedOrderIdSet.has(String(o.id).trim().toLowerCase())
        );
        writeToStorage(STORAGE_KEYS.ORDERS, filteredLocalOrders);
      }

      if (Array.isArray(backupData.branches) && backupData.branches.length > 0) {
        writeToStorage(
          STORAGE_KEYS.BRANCHES,
          mergeByIdPreservingLocalNonMatching(this.getBranches(), backupData.branches, replaceExisting)
        );
      }
      if (Array.isArray(backupData.departments) && backupData.departments.length > 0) {
        writeToStorage(
          STORAGE_KEYS.DEPARTMENTS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<BusinessDepartment[]>(STORAGE_KEYS.DEPARTMENTS, []), backupData.departments, replaceExisting)
        );
      }

      if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_MENU_CATEGORIES, []);
        writeToStorage(STORAGE_KEYS.DELETED_MENU_ITEMS, []);
      } else {
        const incDelCats = Array.isArray((backupData as any).deletedMenuCategoryIds)
          ? (backupData as any).deletedMenuCategoryIds
          : [];
        if (incDelCats.length > 0) {
          const mergedCats = Array.from(
            new Set(
              [
                ...this.getDeletedMenuCategoryIds().map((s) => String(s).trim().toLowerCase()),
                ...incDelCats.map((s: any) => String(s || '').trim().toLowerCase()),
              ].filter(Boolean)
            )
          ).slice(-500);
          writeToStorage(STORAGE_KEYS.DELETED_MENU_CATEGORIES, mergedCats);
        }
        const incDelItems = Array.isArray((backupData as any).deletedMenuItemIds)
          ? (backupData as any).deletedMenuItemIds
          : [];
        if (incDelItems.length > 0) {
          const mergedItems = Array.from(
            new Set(
              [
                ...this.getDeletedMenuItemIds().map((s) => String(s).trim().toLowerCase()),
                ...incDelItems.map((s: any) => String(s || '').trim().toLowerCase()),
              ].filter(Boolean)
            )
          ).slice(-500);
          writeToStorage(STORAGE_KEYS.DELETED_MENU_ITEMS, mergedItems);
        }
      }
      const deletedMenuCatSet = new Set(
        this.getDeletedMenuCategoryIds().map((s) => String(s).trim().toLowerCase())
      );
      const deletedMenuItemSet = new Set(
        this.getDeletedMenuItemIds().map((s) => String(s).trim().toLowerCase())
      );

      if (Array.isArray(backupData.menuCategories) && backupData.menuCategories.length > 0) {
        const filteredCats = replaceExisting
          ? backupData.menuCategories
          : backupData.menuCategories.filter((c: any) => c && c.id && !deletedMenuCatSet.has(String(c.id).trim().toLowerCase()));
        writeToStorage(
          STORAGE_KEYS.MENU_CATEGORIES,
          mergeByIdPreservingLocalNonMatching(this.getMenuCategories(), filteredCats, replaceExisting).filter(
            (c: any) => replaceExisting || (c && c.id && !deletedMenuCatSet.has(String(c.id).trim().toLowerCase()))
          )
        );
      } else if (!replaceExisting && deletedMenuCatSet.size > 0) {
        writeToStorage(
          STORAGE_KEYS.MENU_CATEGORIES,
          this.getMenuCategories().filter((c: any) => c && c.id && !deletedMenuCatSet.has(String(c.id).trim().toLowerCase()))
        );
      }
      if (Array.isArray(backupData.menuItems) && backupData.menuItems.length > 0) {
        const filteredItems = replaceExisting
          ? backupData.menuItems
          : backupData.menuItems.filter((m: any) => m && m.id && !deletedMenuItemSet.has(String(m.id).trim().toLowerCase()));
        writeToStorage(
          STORAGE_KEYS.MENU_ITEMS,
          mergeByIdPreservingLocalNonMatching(this.getMenuItems(), filteredItems, replaceExisting).filter(
            (m: any) => replaceExisting || (m && m.id && !deletedMenuItemSet.has(String(m.id).trim().toLowerCase()))
          )
        );
      } else if (!replaceExisting && deletedMenuItemSet.size > 0) {
        writeToStorage(
          STORAGE_KEYS.MENU_ITEMS,
          this.getMenuItems().filter((m: any) => m && m.id && !deletedMenuItemSet.has(String(m.id).trim().toLowerCase()))
        );
      }

      if (Array.isArray(backupData.businessRooms) && backupData.businessRooms.length > 0) {
        const filteredIncomingBizRooms = backupData.businessRooms.filter((rm: any) => {
          if (!rm || !rm.id) return false;
          const ids = [rm.id, rm.linkedQrRoomId, rm.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
          return !ids.some((id) => deletedRoomIdSet.has(id));
        });
        const mergedBizRooms = mergeByIdPreservingLocalNonMatching(
          this._getRawBusinessRooms(),
          filteredIncomingBizRooms,
          replaceExisting
        ).filter((rm: any) => {
          if (!rm || !rm.id) return false;
          const ids = [rm.id, rm.linkedQrRoomId, rm.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
          return !ids.some((id) => deletedRoomIdSet.has(id));
        });
        writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, mergedBizRooms);
      } else if (deletedRoomIdSet.size > 0 || (replaceExisting && Array.isArray(backupData.businessRooms))) {
        const filteredLocalBizRooms = replaceExisting
          ? []
          : (readFromStorage<BusinessRoom[]>(STORAGE_KEYS.BUSINESS_ROOMS, []) || []).filter((rm: any) => {
              if (!rm || !rm.id) return false;
              const ids = [rm.id, rm.linkedQrRoomId, rm.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
              return !ids.some((id) => deletedRoomIdSet.has(id));
            });
        writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, filteredLocalBizRooms);
      }
      if (Array.isArray(backupData.orderNotifications) && backupData.orderNotifications.length > 0) {
        const mergedNotifs = mergeByIdPreservingLocalNonMatching(
          this.getOrderNotifications(),
          backupData.orderNotifications,
          replaceExisting
        )
          .filter((n: any) => replaceExisting || !n?.orderId || !deletedOrderIdSet.has(String(n.orderId).trim().toLowerCase()))
          .slice(0, 150);
        writeToStorage(STORAGE_KEYS.ORDER_NOTIFICATIONS, mergedNotifs);
      } else if (!replaceExisting && deletedOrderIdSet.size > 0) {
        writeToStorage(
          STORAGE_KEYS.ORDER_NOTIFICATIONS,
          this.getOrderNotifications().filter((n: any) => !n?.orderId || !deletedOrderIdSet.has(String(n.orderId).trim().toLowerCase()))
        );
      }

      if (replaceExisting) {
        writeToStorage(STORAGE_KEYS.DELETED_FACILITIES, []);
        writeToStorage(STORAGE_KEYS.DELETED_FACILITY_USAGES, []);
      } else {
        const incDelFac = Array.isArray((backupData as any).deletedFacilityIds)
          ? (backupData as any).deletedFacilityIds
          : [];
        if (incDelFac.length > 0) {
          const mergedFac = Array.from(
            new Set(
              [
                ...this.getDeletedFacilityIds().map((s) => String(s).trim().toLowerCase()),
                ...incDelFac.map((s: any) => String(s || '').trim().toLowerCase()),
              ].filter(Boolean)
            )
          ).slice(-500);
          writeToStorage(STORAGE_KEYS.DELETED_FACILITIES, mergedFac);
        }
        const incDelFacUsage = Array.isArray((backupData as any).deletedFacilityUsageIds)
          ? (backupData as any).deletedFacilityUsageIds
          : [];
        if (incDelFacUsage.length > 0) {
          const mergedUsage = Array.from(
            new Set(
              [
                ...this.getDeletedFacilityUsageIds().map((s) => String(s).trim().toLowerCase()),
                ...incDelFacUsage.map((s: any) => String(s || '').trim().toLowerCase()),
              ].filter(Boolean)
            )
          ).slice(-500);
          writeToStorage(STORAGE_KEYS.DELETED_FACILITY_USAGES, mergedUsage);
        }
      }
      const deletedFacSet = new Set(
        this.getDeletedFacilityIds().map((s) => String(s).trim().toLowerCase())
      );
      const deletedFacUsageSet = new Set(
        this.getDeletedFacilityUsageIds().map((s) => String(s).trim().toLowerCase())
      );

      if (Array.isArray(backupData.hotelFacilities) && backupData.hotelFacilities.length > 0) {
        const filteredFacs = replaceExisting
          ? backupData.hotelFacilities
          : backupData.hotelFacilities.filter((f: any) => f && f.id && !deletedFacSet.has(String(f.id).trim().toLowerCase()));
        writeToStorage(
          STORAGE_KEYS.HOTEL_FACILITIES,
          mergeByIdPreservingLocalNonMatching(this._getRawHotelFacilities(), filteredFacs, replaceExisting).filter(
            (f: any) => replaceExisting || (f && f.id && !deletedFacSet.has(String(f.id).trim().toLowerCase()))
          )
        );
      } else if (!replaceExisting && deletedFacSet.size > 0) {
        writeToStorage(
          STORAGE_KEYS.HOTEL_FACILITIES,
          this._getRawHotelFacilities().filter((f: any) => f && f.id && !deletedFacSet.has(String(f.id).trim().toLowerCase()))
        );
      }
      if (Array.isArray(backupData.facilityUsages) && backupData.facilityUsages.length > 0) {
        const filteredUsages = replaceExisting
          ? backupData.facilityUsages
          : backupData.facilityUsages.filter((u: any) => u && u.id && !deletedFacUsageSet.has(String(u.id).trim().toLowerCase()));
        writeToStorage(
          STORAGE_KEYS.FACILITY_USAGES,
          mergeByIdPreservingLocalNonMatching(this._getRawFacilityUsages(), filteredUsages, replaceExisting).filter(
            (u: any) => replaceExisting || (u && u.id && !deletedFacUsageSet.has(String(u.id).trim().toLowerCase()))
          )
        );
      } else if (!replaceExisting && deletedFacUsageSet.size > 0) {
        writeToStorage(
          STORAGE_KEYS.FACILITY_USAGES,
          this._getRawFacilityUsages().filter((u: any) => u && u.id && !deletedFacUsageSet.has(String(u.id).trim().toLowerCase()))
        );
      }
      if (Array.isArray(backupData.businessStores)) {
        writeToStorage(
          STORAGE_KEYS.BUSINESS_STORES,
          mergeByIdPreservingLocalNonMatching(readFromStorage<BusinessStore[]>(STORAGE_KEYS.BUSINESS_STORES, []), backupData.businessStores, replaceExisting)
        );
      }
      if (Array.isArray(backupData.stockTransfers)) {
        writeToStorage(
          STORAGE_KEYS.STOCK_TRANSFERS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<StockTransferRecord[]>(STORAGE_KEYS.STOCK_TRANSFERS, []), backupData.stockTransfers, replaceExisting)
        );
      }
      if (Array.isArray(backupData.returnedItems)) {
        writeToStorage(
          STORAGE_KEYS.RETURNED_ITEMS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<ReturnedItemRecord[]>(STORAGE_KEYS.RETURNED_ITEMS, []), backupData.returnedItems, replaceExisting)
        );
      }
      if (Array.isArray(backupData.cashRegisterSessions)) {
        writeToStorage(
          STORAGE_KEYS.CASH_REGISTER_SESSIONS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []), backupData.cashRegisterSessions, replaceExisting)
        );
      }
      if (Array.isArray(backupData.posDrafts)) {
        writeToStorage(
          STORAGE_KEYS.POS_DRAFTS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<PosDraftOrder[]>(STORAGE_KEYS.POS_DRAFTS, []), backupData.posDrafts, replaceExisting)
        );
      }
      if (Array.isArray(backupData.salesLeads)) {
        writeToStorage(
          STORAGE_KEYS.SALES_LEADS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<SalesLead[]>(STORAGE_KEYS.SALES_LEADS, []), backupData.salesLeads, replaceExisting)
        );
      }
      if (Array.isArray(backupData.moneyTransactions)) {
        writeToStorage(
          STORAGE_KEYS.MONEY_TRANSACTIONS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<MoneyTransaction[]>(STORAGE_KEYS.MONEY_TRANSACTIONS, []), backupData.moneyTransactions, replaceExisting)
        );
      }
      if (Array.isArray(backupData.financialYears)) {
        writeToStorage(
          STORAGE_KEYS.FINANCIAL_YEARS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<FinancialYearConfig[]>(STORAGE_KEYS.FINANCIAL_YEARS, []), backupData.financialYears, replaceExisting)
        );
      }
      if (replaceExisting) {
        writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_ROLES, []);
        writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_MEMBERS, []);
      } else {
        const incDelRoles = Array.isArray((backupData as any).deletedAdminRoleIds)
          ? (backupData as any).deletedAdminRoleIds
          : [];
        if (incDelRoles.length > 0) {
          const merged = Array.from(
            new Set(
              [
                ...this.getDeletedAdminRoleIds().map((s) => String(s).trim().toLowerCase()),
                ...incDelRoles.map((s: any) => String(s || '').trim().toLowerCase()),
              ].filter(Boolean)
            )
          ).slice(-500);
          writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_ROLES, merged);
        }
        const incDelMembers = Array.isArray((backupData as any).deletedAdminMemberIds)
          ? (backupData as any).deletedAdminMemberIds
          : [];
        if (incDelMembers.length > 0) {
          const merged = Array.from(
            new Set(
              [
                ...this.getDeletedAdminMemberIds().map((s) => String(s).trim().toLowerCase()),
                ...incDelMembers.map((s: any) => String(s || '').trim().toLowerCase()),
              ].filter(Boolean)
            )
          ).slice(-500);
          writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_MEMBERS, merged);
        }
      }
      const deletedRoleSet = new Set(
        this.getDeletedAdminRoleIds().map((s) => String(s).trim().toLowerCase())
      );
      const deletedMemberSet = new Set(
        this.getDeletedAdminMemberIds().map((s) => String(s).trim().toLowerCase())
      );

      if (Array.isArray(backupData.adminRoles)) {
        const filteredRoles = replaceExisting
          ? backupData.adminRoles
          : backupData.adminRoles.filter((r: any) => r && r.id && !deletedRoleSet.has(String(r.id).trim().toLowerCase()));
        writeToStorage(
          STORAGE_KEYS.ADMIN_ROLES,
          mergeByIdPreservingLocalNonMatching(this.getAdminRoles(), filteredRoles, replaceExisting).filter(
            (r: any) => replaceExisting || (r && r.id && !deletedRoleSet.has(String(r.id).trim().toLowerCase()))
          )
        );
      } else if (!replaceExisting && deletedRoleSet.size > 0) {
        writeToStorage(
          STORAGE_KEYS.ADMIN_ROLES,
          this.getAdminRoles().filter((r: any) => r && r.id && !deletedRoleSet.has(String(r.id).trim().toLowerCase()))
        );
      }
      if (Array.isArray(backupData.adminMembers)) {
        const sanitizedIncomingMembers = backupData.adminMembers
          .filter((m: any) => m && m.id && (replaceExisting || !deletedMemberSet.has(String(m.id).trim().toLowerCase())))
          .map((m: any) => {
            const { pin: _p, password: _pw, pinHash: _ph, passwordHash: _pwh, ...safe } = m;
            return safe;
          });
        writeToStorage(
          STORAGE_KEYS.ADMIN_MEMBERS,
          mergeByIdPreservingLocalNonMatching(this.getAdminMembers(), sanitizedIncomingMembers, replaceExisting).filter(
            (m: any) => replaceExisting || (m && m.id && !deletedMemberSet.has(String(m.id).trim().toLowerCase()))
          )
        );
      } else if (!replaceExisting && deletedMemberSet.size > 0) {
        writeToStorage(
          STORAGE_KEYS.ADMIN_MEMBERS,
          this.getAdminMembers().filter((m: any) => m && m.id && !deletedMemberSet.has(String(m.id).trim().toLowerCase()))
        );
      }
      if (Array.isArray(backupData.activityLogs)) {
        writeToStorage(
          STORAGE_KEYS.ACTIVITY_LOGS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<ActivityLogEntry[]>(STORAGE_KEYS.ACTIVITY_LOGS, []), backupData.activityLogs, replaceExisting).slice(0, 1000)
        );
      }
      if (Array.isArray(backupData.customerPayments)) {
        writeToStorage(
          STORAGE_KEYS.CUSTOMER_PAYMENTS,
          mergeByIdPreservingLocalNonMatching(readFromStorage<CustomerPaymentRecord[]>(STORAGE_KEYS.CUSTOMER_PAYMENTS, []), backupData.customerPayments, replaceExisting)
        );
      }
      if (backupData.vatSettings && typeof backupData.vatSettings === 'object') {
        writeToStorage(STORAGE_KEYS.VAT_SETTINGS, backupData.vatSettings);
      }
      if (backupData.efrisConfig && typeof backupData.efrisConfig === 'object') {
        const raw = backupData.efrisConfig as unknown as Record<string, unknown>;
        const {
          rsaPrivateKeyPem: _rsa,
          privateKey: _pk,
          apiSecret: _sec,
          apiKey: _ak,
          aesKey: _aes,
          ...safeCfg
        } = raw;
        writeToStorage(STORAGE_KEYS.EFRIS_CONFIG, safeCfg);
      }
      if (Array.isArray(backupData.efrisMappings)) {
        writeToStorage(STORAGE_KEYS.EFRIS_MAPPINGS, backupData.efrisMappings);
      }
      if (Array.isArray(backupData.efrisLogs)) {
        writeToStorage(STORAGE_KEYS.EFRIS_LOGS, backupData.efrisLogs.slice(0, 200));
      }
      if (Array.isArray(backupData.efrisInvoices)) {
        writeToStorage(STORAGE_KEYS.EFRIS_INVOICES, backupData.efrisInvoices.slice(0, 200));
      }
      if (backupData.efrisDictionaries && typeof backupData.efrisDictionaries === 'object') {
        writeToStorage(STORAGE_KEYS.EFRIS_DICTIONARIES, backupData.efrisDictionaries);
      }
      if (Array.isArray(backupData.socialConnections)) {
        writeToStorage(STORAGE_KEYS.SOCIAL_CONNECTIONS, backupData.socialConnections);
      }
      if (Array.isArray(backupData.socialPosts)) {
        writeToStorage(
          STORAGE_KEYS.SOCIAL_POSTS,
          mergeByIdPreservingLocalNonMatching(this.getSocialPosts(), backupData.socialPosts, replaceExisting)
        );
      }
      const recCount = Array.isArray(incomingReceipts) ? incomingReceipts.length : 0;
      const prodCount = Array.isArray(incomingProducts) ? incomingProducts.length : 0;
      return {
        success: true,
        message: `Successfully restored ${recCount} receipts/invoices, ${prodCount} inventory products, and settings!`,
      };
    } catch (err: unknown) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Failed to import backup data',
      };
    } finally {
      isImportingBackup = false;
    }
  },

  // --- INVENTORY & STOCK MANAGEMENT ---
  getDeletedProductIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_PRODUCTS, []);
    return Array.isArray(raw) ? raw : [];
  },

  recordDeletedProductId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedProductIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      writeToStorage(STORAGE_KEYS.DELETED_PRODUCTS, [...current, clean].slice(-500));
    }
  },

  unmarkDeletedProductId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedProductIds();
    const next = current.filter((x) => String(x).trim().toLowerCase() !== clean);
    if (next.length !== current.length) {
      writeToStorage(STORAGE_KEYS.DELETED_PRODUCTS, next);
    }
  },

  getInventoryProducts(): InventoryProduct[] {
    const products = readFromStorage<InventoryProduct[]>(STORAGE_KEYS.INVENTORY_PRODUCTS, []);
    const deletedSet = new Set(this.getDeletedProductIds().map((x) => String(x || '').trim().toLowerCase()));
    const filtered = deletedSet.size === 0 ? products : (products || []).filter((p) => p && p.id && !deletedSet.has(String(p.id).trim().toLowerCase()));
    return this.filterByBranch(filtered);
  },

  isItemIdTaken(itemId: string, excludeProductId?: string): boolean {
    if (!itemId || !itemId.trim()) return false;
    const cleanId = itemId.trim().toLowerCase();
    const products = this.getInventoryProducts();
    return products.some(
      (p) => p.id !== excludeProductId && p.itemId.trim().toLowerCase() === cleanId
    );
  },

  saveInventoryProduct(product: InventoryProduct): boolean {
    if (product?.id) this.unmarkDeletedProductId(product.id);
    const activeBr = this.getActiveBranchId();
    if (activeBr && activeBr !== 'main' && activeBr !== 'all' && !product.branchId) {
      product.branchId = activeBr;
    }
    const products = readFromStorage<InventoryProduct[]>(STORAGE_KEYS.INVENTORY_PRODUCTS, []);

    // Prevent saving duplicate Item ID
    const duplicate = products.find(
      (p) => p.id !== product.id && p.itemId.trim().toLowerCase() === product.itemId.trim().toLowerCase()
    );
    if (duplicate) {
      console.warn(`Product with ID "${product.itemId}" already exists ("${duplicate.name}")`);
      return false;
    }

    const existingIndex = products.findIndex((p) => p.id === product.id);
    const prevProduct = existingIndex >= 0 ? products[existingIndex] : undefined;
    const norm = normalizeProductUnits(product);

    let batches: StockBatch[] = Array.isArray(product.batches)
      ? [...product.batches]
      : prevProduct && Array.isArray(prevProduct.batches)
      ? [...prevProduct.batches]
      : [];

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    const normalizedVariants: InventoryProductVariant[] | undefined = Array.isArray(product.variants) && product.variants.length > 0
      ? product.variants.map((v) => ({
          ...v,
          quantity: roundStockQty(Math.max(0, Number(v.quantity || 0))),
          costPrice: roundUnitCost(Math.max(0, Number(v.costPrice || 0))),
          sellingPrice: roundCurrency(Math.max(0, Number(v.sellingPrice || 0))),
          updatedAt: nowIso,
        }))
      : undefined;

    const variantQtySum = normalizedVariants
      ? roundStockQty(normalizedVariants.reduce((sum, v) => sum + (v.quantity || 0), 0))
      : undefined;

    const mainQtyForVariants = normalizedVariants
      ? product.mainQuantity !== undefined && Number.isFinite(Number(product.mainQuantity))
        ? roundStockQty(Math.max(0, Number(product.mainQuantity)))
        : prevProduct && typeof prevProduct.mainQuantity === 'number'
        ? roundStockQty(Math.max(0, prevProduct.mainQuantity))
        : undefined
      : undefined;

    const requestedQty = variantQtySum !== undefined
      ? roundStockQty((mainQtyForVariants ?? 0) + variantQtySum)
      : roundStockQty(Number(product.quantity ?? 0));

    if (normalizedVariants && batches.length === 1 && batches[0].batchNumber === 'INITIAL') {
      batches[0] = {
        ...batches[0],
        originalQuantityBase: requestedQty,
        remainingQuantityBase: requestedQty,
        updatedAt: nowIso,
      };
    } else if (batches.length === 0 && requestedQty > 0) {
      batches = [
        {
          id: `batch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          batchNumber: 'INITIAL',
          expiryDate: undefined,
          originalQuantityBase: requestedQty,
          remainingQuantityBase: requestedQty,
          purchaseUnitName: norm.purchaseUnit,
          purchaseUnitCost: norm.purchaseUnitCost,
          unitCost: norm.costPerBaseUnit,
          purchaseDate: todayIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ];
    } else if (prevProduct && Array.isArray(product.batches) === false && batches.length > 0) {
      // Preserve existing batches on product edit; if user manually adjusted quantity on form, apply delta cleanly
      const batchSum = roundStockQty(batches.reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0));
      const delta = roundStockQty(requestedQty - batchSum);
      if (Math.abs(delta) > 1e-6) {
        if (delta > 0) {
          batches.push({
            id: `batch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            batchNumber: `ADJ-${Date.now().toString().slice(-5)}`,
            expiryDate: undefined,
            originalQuantityBase: delta,
            remainingQuantityBase: delta,
            purchaseUnitName: norm.purchaseUnit,
            purchaseUnitCost: norm.purchaseUnitCost,
            unitCost: norm.costPerBaseUnit,
            purchaseDate: todayIso,
            notes: 'Stock adjusted while editing product',
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        } else {
          let toDeduct = Math.abs(delta);
          for (let i = 0; i < batches.length && toDeduct > 1e-6; i++) {
            const avail = roundStockQty(Number(batches[i].remainingQuantityBase || 0));
            if (avail <= 0) continue;
            const take = Math.min(avail, toDeduct);
            batches[i] = {
              ...batches[i],
              remainingQuantityBase: roundStockQty(avail - take),
              updatedAt: nowIso,
            };
            toDeduct = roundStockQty(toDeduct - take);
          }
        }
      }
    }

    const totalQty =
      normalizedVariants
        ? roundStockQty((mainQtyForVariants ?? 0) + variantQtySum!)
        : batches.length > 0
        ? roundStockQty(batches.reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0))
        : requestedQty;

    const parseOptQty = (val: unknown): number | undefined => {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? roundStockQty(n) : undefined;
    };
    const parseOptPrice = (val: unknown): number | undefined => {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? roundUnitCost(n) : undefined;
    };

    const normalizedProduct: InventoryProduct = {
      ...product,
      quantity: totalQty,
      mainQuantity: mainQtyForVariants,
      unit: norm.baseUnit,
      baseUnit: norm.baseUnit,
      purchaseUnit: norm.purchaseUnit,
      purchaseConversion: norm.purchaseConversion,
      purchaseUnitCost: norm.purchaseUnitCost,
      costPrice: norm.costPerBaseUnit,
      sellingPrice: norm.baseSellingPrice,
      unitConfigs: norm.unitConfigs,
      multiUnitEnabled: norm.multiUnitEnabled,
      variants: normalizedVariants,
      lowStockLevel: parseOptQty(product.lowStockLevel),
      maxStockLevel: parseOptQty(product.maxStockLevel),
      minRetailPrice: parseOptPrice(product.minRetailPrice),
      maxRetailPrice: parseOptPrice(product.maxRetailPrice),
      minWholesalePrice: parseOptPrice(product.minWholesalePrice),
      maxWholesalePrice: parseOptPrice(product.maxWholesalePrice),
      batches,
      updatedAt: nowIso,
    };

    if (existingIndex >= 0) {
      products[existingIndex] = normalizedProduct;
    } else {
      products.unshift(normalizedProduct);
    }
    const success = writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);

    if (success) {
      if (!prevProduct && normalizedProduct.quantity !== 0) {
        this.addStockMovement({
          productId: normalizedProduct.id,
          productName: normalizedProduct.name,
          type: 'initial',
          unitName: normalizedProduct.baseUnit || 'pcs',
          unitQuantity: Math.abs(normalizedProduct.quantity),
          conversionToBase: 1,
          baseDelta: normalizedProduct.quantity,
          stockBeforeBase: 0,
          stockAfterBase: normalizedProduct.quantity,
          unitCostPerBase: normalizedProduct.costPrice,
          totalValue: roundCurrency(normalizedProduct.quantity * normalizedProduct.costPrice),
          reason: 'Initial opening stock',
          date: todayIso,
        });
      } else if (prevProduct) {
        const diff = roundStockQty(normalizedProduct.quantity - (prevProduct.quantity || 0));
        if (Math.abs(diff) >= 1e-6) {
          this.addStockMovement({
            productId: normalizedProduct.id,
            productName: normalizedProduct.name,
            type: 'adjustment',
            unitName: normalizedProduct.baseUnit || 'pcs',
            unitQuantity: Math.abs(diff),
            conversionToBase: 1,
            baseDelta: diff,
            stockBeforeBase: roundStockQty(prevProduct.quantity || 0),
            stockAfterBase: normalizedProduct.quantity,
            unitCostPerBase: normalizedProduct.costPrice,
            totalValue: roundCurrency(Math.abs(diff) * normalizedProduct.costPrice),
            reason: 'Edited product stock level',
            date: todayIso,
          });
        }
      }
    }

    if (success) {
      this.triggerLowStockMonitor(normalizedProduct);
      this.checkAndNotifyBatchExpiries([normalizedProduct]);
      const efrisCfg = this.getEfrisConfig();
      if (efrisCfg.connected && efrisCfg.autoSyncProducts) {
        const mappings = this.getEfrisProductMappings();
        const existingMap = mappings.find((m) => m.productId === normalizedProduct.id);
        const unitLabel = String(normalizedProduct.baseUnit || normalizedProduct.unit || 'pcs').trim();
        const lowerU = unitLabel.toLowerCase();
        const defaultUraUnit =
          lowerU.includes('kg')
            ? { code: '102', label: 'Kilogram (KG)' }
            : lowerU.includes('ltr') || lowerU.includes('litre') || lowerU.includes('liter')
            ? { code: '103', label: 'Litre (L)' }
            : lowerU.includes('box') || lowerU.includes('carton') || lowerU.includes('ctn')
            ? { code: '104', label: 'Box / Carton' }
            : lowerU.includes('pack') || lowerU.includes('pkt')
            ? { code: '105', label: 'Packet' }
            : lowerU.includes('m') && lowerU.length <= 6
            ? { code: '106', label: 'Metre (M)' }
            : { code: '101', label: 'Per Piece (PCE)' };
        const taxRate = Number(normalizedProduct.taxPercent ?? 18);
        const autoTaxCat =
          taxRate === 0
            ? existingMap?.taxCategory === 'EXEMPT'
              ? 'EXEMPT'
              : 'ZERO_RATED'
            : 'STANDARD';
        const nextMapping: EfrisProductMapping = {
          productId: normalizedProduct.id,
          productName: normalizedProduct.name,
          sku: normalizedProduct.itemId,
          commodityCode: existingMap?.commodityCode || '50202300',
          commodityName: existingMap?.commodityName || 'General Retail & Consumer Goods',
          measureUnitCode: existingMap?.measureUnitCode || defaultUraUnit.code,
          measureUnitLabel: existingMap?.measureUnitLabel || defaultUraUnit.label,
          taxCategory: existingMap?.taxCategory || autoTaxCat,
          exciseDutyCode: existingMap?.exciseDutyCode,
          sellingPrice: normalizedProduct.sellingPrice,
          taxRate,
          syncStatus: 'pending',
          uraGoodsCode: existingMap?.uraGoodsCode,
          lastSyncedAt: existingMap?.lastSyncedAt,
        };
        this.saveEfrisProductMapping(nextMapping);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('brivu_efris_product_queued', {
              detail: { product: normalizedProduct, mapping: nextMapping },
            })
          );
        }
      }
      // Auto-upload inline product & variant photos to Cloudflare R2 so they show on both Web and Android
      const hasInlineMain = Boolean(normalizedProduct.image && normalizedProduct.image.startsWith('data:image/'));
      const inlineVariantEntries = Array.isArray(normalizedProduct.variants)
        ? normalizedProduct.variants
            .map((v, idx) => ({ v, idx }))
            .filter(({ v }) => Boolean(v.image && v.image.startsWith('data:image/')))
        : [];
      if (hasInlineMain || inlineVariantEntries.length > 0) {
        const targetProdId = normalizedProduct.id;
        void (async () => {
          try {
            if (!this.getAuthSession()?.sessionToken) return;
            let updatedMainUrl: string | undefined;
            const updatedVarUrls = new Map<string, string>();
            if (hasInlineMain && normalizedProduct.image) {
              const res = await CloudflareService.uploadFile({
                data: normalizedProduct.image,
                filename: `prod_${targetProdId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}.webp`,
                mimeType: 'image/webp',
                folder: 'photos',
              });
              if (res.success && res.url) {
                updatedMainUrl = resolveCloudMediaUrl(res.url) || res.url;
              }
            }
            for (const { v } of inlineVariantEntries) {
              if (!v.image) continue;
              const res = await CloudflareService.uploadFile({
                data: v.image,
                filename: `prodv_${v.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}.webp`,
                mimeType: 'image/webp',
                folder: 'photos',
              });
              if (res.success && res.url) {
                updatedVarUrls.set(v.id, resolveCloudMediaUrl(res.url) || res.url);
              }
            }
            if (updatedMainUrl || updatedVarUrls.size > 0) {
              const list = readFromStorage<InventoryProduct[]>(STORAGE_KEYS.INVENTORY_PRODUCTS, []);
              const idx = list.findIndex((p) => p.id === targetProdId);
              if (idx >= 0) {
                const cur = list[idx];
                list[idx] = {
                  ...cur,
                  ...(updatedMainUrl ? { image: updatedMainUrl } : {}),
                  ...(updatedVarUrls.size > 0 && Array.isArray(cur.variants)
                    ? {
                        variants: cur.variants.map((vv) =>
                          updatedVarUrls.has(vv.id) ? { ...vv, image: updatedVarUrls.get(vv.id)! } : vv
                        ),
                      }
                    : {}),
                  updatedAt: new Date().toISOString(),
                };
                writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, list);
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
                }
                CloudflareService.syncAllToCloudflare().catch(() => {});
              }
            }
          } catch (uploadErr) {
            console.warn('Product photo R2 upload note:', uploadErr);
          }
        })();
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      }
    }

    return success;
  },

  replaceProductImageUrls(
    updates: Array<{ productId: string; image?: string; variantImages?: Record<string, string> }>
  ): boolean {
    if (!Array.isArray(updates) || updates.length === 0) return false;
    const map = new Map(updates.map((u) => [u.productId, u]));
    const products = readFromStorage<InventoryProduct[]>(STORAGE_KEYS.INVENTORY_PRODUCTS, []);
    let changed = false;
    const next = (products || []).map((p) => {
      const upd = map.get(p.id);
      if (!upd) return p;
      let prodChanged = false;
      let nextImage = p.image;
      if (upd.image && upd.image !== p.image) {
        nextImage = upd.image;
        prodChanged = true;
      }
      let nextVariants = p.variants;
      if (upd.variantImages && Array.isArray(p.variants)) {
        nextVariants = p.variants.map((v) => {
          const vUrl = upd.variantImages![v.id];
          if (vUrl && vUrl !== v.image) {
            prodChanged = true;
            return { ...v, image: vUrl };
          }
          return v;
        });
      }
      if (!prodChanged) return p;
      changed = true;
      return { ...p, image: nextImage, variants: nextVariants, updatedAt: new Date().toISOString() };
    });
    if (changed) {
      writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      }
    }
    return changed;
  },

  deleteInventoryProduct(id: string): void {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return;
    this.recordDeletedProductId(id);
    const products = readFromStorage<InventoryProduct[]>(STORAGE_KEYS.INVENTORY_PRODUCTS, []);
    const remaining = (products || []).filter((p) => p.id !== id);
    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, remaining);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
  },

  getNextInventoryItemId(): string {
    const products = this.getInventoryProducts();
    let maxId = 0;
    for (const p of products) {
      const parsed = parseInt(p.itemId, 10);
      if (!isNaN(parsed) && parsed > maxId) {
        maxId = parsed;
      }
    }
    return String(maxId + 1);
  },

  updateInventoryProductStock(productId: string, newQuantity: number): void {
    const products = this._getRawInventoryProducts();
    const product = products.find((p) => p.id === productId);
    if (product) {
      const settings = this.getSettings();
      const allowNeg = Boolean(settings.allowNegativeInventory || product.allowNegativeStock);
      const targetQty = roundStockQty(allowNeg ? newQuantity : Math.max(0, newQuantity));
      const delta = roundStockQty(targetQty - (product.quantity || 0));
      if (Math.abs(delta) > 1e-6 && Array.isArray(product.batches) && product.batches.length > 0) {
        const nowIso = new Date().toISOString();
        if (delta < 0) {
          let rem = Math.abs(delta);
          for (const b of product.batches) {
            if (rem <= 1e-6) break;
            const avail = roundStockQty(b.remainingQuantityBase || 0);
            if (avail <= 0) continue;
            const take = Math.min(avail, rem);
            b.remainingQuantityBase = roundStockQty(avail - take);
            b.updatedAt = nowIso;
            rem = roundStockQty(rem - take);
          }
        } else {
          const targetBatch = product.batches[product.batches.length - 1];
          targetBatch.remainingQuantityBase = roundStockQty((targetBatch.remainingQuantityBase || 0) + delta);
          targetBatch.updatedAt = nowIso;
        }
      }
      product.quantity = targetQty;
      product.updatedAt = new Date().toISOString();
      writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      }

      this.triggerLowStockMonitor(product);
    }
  },

  tryAdjustInventoryProductStock(
    productId: string,
    delta: number
  ): { success: boolean; stockBefore: number; stockAfter: number; batchAllocations?: BatchAllocation[]; error?: string } {
    const products = this._getRawInventoryProducts();
    const product = products.find((p) => p.id === productId);
    if (!product) {
      return { success: false, stockBefore: 0, stockAfter: 0, error: 'Product not found.' };
    }
    const stockBefore = roundStockQty(product.quantity || 0);
    const settings = this.getSettings();
    const warnDays = settings.expiryWarningDays ?? 90;
    const critDays = settings.expiryCriticalDays ?? 30;
    const allowNeg = Boolean(settings.allowNegativeInventory || product.allowNegativeStock);
    const hasBatches = Array.isArray(product.batches) && product.batches.length > 0;
    const usableAvail = hasBatches
      ? getUnexpiredAvailableStockBase(product, warnDays, critDays)
      : stockBefore;

    if (delta < 0 && !allowNeg && roundStockQty(usableAvail + delta) < -1e-6) {
      return {
        success: false,
        stockBefore,
        stockAfter: stockBefore,
        error: `Insufficient unexpired stock for "${product.name}". Available: ${formatInventoryStockLabel(product, 'both', usableAvail)}.`,
      };
    }

    const candidateAfter = roundStockQty(stockBefore + delta);
    const stockAfterTarget = allowNeg ? candidateAfter : Math.max(0, candidateAfter);
    const actualDelta = roundStockQty(stockAfterTarget - stockBefore);
    let batchAllocations: BatchAllocation[] | undefined;

    if (Math.abs(actualDelta) > 1e-6 && hasBatches) {
      const nowIso = new Date().toISOString();
      if (actualDelta < 0) {
        const fefo = allocateStockFEFO(product, Math.abs(actualDelta), 0, undefined, warnDays, critDays);
        if (fefo.allocations.length > 0) {
          batchAllocations = fefo.allocations;
          const batchMap = new Map<string, StockBatch>(product.batches!.map((b) => [b.id, b]));
          for (const alloc of fefo.allocations) {
            const b = batchMap.get(alloc.batchId);
            if (b) {
              b.remainingQuantityBase = roundStockQty(Math.max(0, (b.remainingQuantityBase || 0) - alloc.quantityBase));
              b.updatedAt = nowIso;
            }
          }
        }
      } else {
        const targetBatch = product.batches![product.batches!.length - 1];
        targetBatch.remainingQuantityBase = roundStockQty((targetBatch.remainingQuantityBase || 0) + actualDelta);
        targetBatch.updatedAt = nowIso;
      }
      const batchSum = roundStockQty(product.batches!.reduce((s, b) => s + Number(b.remainingQuantityBase || 0), 0));
      product.quantity = actualDelta < 0 && allowNeg && batchSum === 0 && stockAfterTarget < 0 ? stockAfterTarget : batchSum;
    } else {
      product.quantity = stockAfterTarget;
    }

    const stockAfter = roundStockQty(product.quantity || 0);
    product.updatedAt = new Date().toISOString();
    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }

    this.triggerLowStockMonitor(product);

    return { success: true, stockBefore, stockAfter, batchAllocations };
  },

  adjustInventoryProductStock(productId: string, delta: number): void {
    const products = this._getRawInventoryProducts();
    const product = products.find((p) => p.id === productId);
    if (product) {
      const settings = this.getSettings();
      const warnDays = settings.expiryWarningDays ?? 90;
      const critDays = settings.expiryCriticalDays ?? 30;
      const allowNeg = Boolean(settings.allowNegativeInventory || product.allowNegativeStock);
      const stockBefore = roundStockQty(product.quantity || 0);
      const rawNext = roundStockQty(stockBefore + delta);
      const stockAfter = allowNeg ? rawNext : Math.max(0, rawNext);
      const actualDelta = roundStockQty(stockAfter - stockBefore);
      if (Math.abs(actualDelta) > 1e-6 && Array.isArray(product.batches) && product.batches.length > 0) {
        const nowIso = new Date().toISOString();
        if (actualDelta < 0) {
          const fefo = allocateStockFEFO(product, Math.abs(actualDelta), 0, undefined, warnDays, critDays);
          const batchMap = new Map<string, StockBatch>(product.batches.map((b) => [b.id, b]));
          for (const alloc of fefo.allocations) {
            const b = batchMap.get(alloc.batchId);
            if (b) {
              b.remainingQuantityBase = roundStockQty(Math.max(0, (b.remainingQuantityBase || 0) - alloc.quantityBase));
              b.updatedAt = nowIso;
            }
          }
        } else {
          const targetBatch = product.batches[product.batches.length - 1];
          targetBatch.remainingQuantityBase = roundStockQty((targetBatch.remainingQuantityBase || 0) + actualDelta);
          targetBatch.updatedAt = nowIso;
        }
        const batchSum = roundStockQty(product.batches.reduce((s, b) => s + Number(b.remainingQuantityBase || 0), 0));
        product.quantity = actualDelta < 0 && allowNeg && batchSum === 0 && stockAfter < 0 ? stockAfter : batchSum;
      } else {
        product.quantity = stockAfter;
      }
      product.updatedAt = new Date().toISOString();
      writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      }

      this.triggerLowStockMonitor(product);
    }
  },

  // --- STOCK VIEW PREFERENCE (Grid vs List) ---
  getStockViewMode(): 'grid' | 'list' {
    return readFromStorage<'grid' | 'list'>(STORAGE_KEYS.STOCK_VIEW_MODE, 'grid');
  },

  setStockViewMode(mode: 'grid' | 'list'): void {
    writeToStorage(STORAGE_KEYS.STOCK_VIEW_MODE, mode);
  },

  // --- SUPPLIERS, PURCHASES & STOCK MOVEMENTS ---
  getSuppliers(): Supplier[] {
    return this.filterByBranch(readFromStorage<Supplier[]>(STORAGE_KEYS.SUPPLIERS, []));
  },

  saveSupplier(supplierData: Omit<Supplier, 'id' | 'createdAt'> & { id?: string }): Supplier {
    const suppliers = readFromStorage<Supplier[]>(STORAGE_KEYS.SUPPLIERS, []);
    const now = new Date().toISOString();
    if (supplierData.id) {
      const idx = suppliers.findIndex((s) => s.id === supplierData.id);
      if (idx >= 0) {
        const updated: Supplier = { ...suppliers[idx], ...supplierData, updatedAt: now };
        suppliers[idx] = updated;
        writeToStorage(STORAGE_KEYS.SUPPLIERS, suppliers);
        return updated;
      }
    }
    const created: Supplier = this.stampActiveBranch({
      ...supplierData,
      id: supplierData.id || `sup-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    });
    suppliers.unshift(created);
    writeToStorage(STORAGE_KEYS.SUPPLIERS, suppliers);
    return created;
  },

  deleteSupplier(id: string): boolean {
    const next = readFromStorage<Supplier[]>(STORAGE_KEYS.SUPPLIERS, []).filter((s) => s.id !== id);
    return writeToStorage(STORAGE_KEYS.SUPPLIERS, next);
  },

  getSupplierPayments(supplierId?: string): SupplierPayment[] {
    const payments = this.filterByBranch(readFromStorage<SupplierPayment[]>(STORAGE_KEYS.SUPPLIER_PAYMENTS, []));
    if (supplierId) {
      return payments.filter((p) => p.supplierId === supplierId);
    }
    return payments;
  },

  saveSupplierPayment(input: Omit<SupplierPayment, 'id' | 'createdAt'> & { id?: string }): SupplierPayment {
    const payments = readFromStorage<SupplierPayment[]>(STORAGE_KEYS.SUPPLIER_PAYMENTS, []);
    const now = new Date().toISOString();
    const created: SupplierPayment = this.stampActiveBranch({
      ...input,
      id: input.id || `spay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: now,
    });
    payments.unshift(created);
    writeToStorage(STORAGE_KEYS.SUPPLIER_PAYMENTS, payments);
    if (created.amount > 0) {
      this.recordAutoCashRegisterEntry({
        type: 'cash_out',
        amount: created.amount,
        reason: `Supplier Payment · ${created.supplierName}${created.notes ? ` (${created.notes})` : ''}`,
        source: 'Supplier Payments',
        sourceRef: `spay:${created.id}`,
        paymentMethod: created.paymentMethod || 'Cash',
        partyName: created.supplierName,
        branchId: created.branchId,
      });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return created;
  },

  deleteSupplierPayment(id: string): boolean {
    const next = readFromStorage<SupplierPayment[]>(STORAGE_KEYS.SUPPLIER_PAYMENTS, []).filter((p) => p.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.SUPPLIER_PAYMENTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  getStockPurchases(productId?: string): StockPurchase[] {
    const all = this.filterByBranch(readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []));
    if (productId) {
      return all.filter((p) => p.productId === productId);
    }
    return all;
  },

  getPurchaseFolders(): PurchaseFolder[] {
    const raw = readFromStorage<PurchaseFolder[]>(STORAGE_KEYS.PURCHASE_FOLDERS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  addPurchaseFolder(name: string): PurchaseFolder {
    const trimmed = name.trim();
    const folders = readFromStorage<PurchaseFolder[]>(STORAGE_KEYS.PURCHASE_FOLDERS, []);
    const now = new Date().toISOString();
    const folder: PurchaseFolder = this.stampActiveBranch({
      id: `pfold-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      createdAt: now,
      updatedAt: now,
    });
    writeToStorage(STORAGE_KEYS.PURCHASE_FOLDERS, [folder, ...folders]);
    this.logActivity({
      module: 'Purchases',
      action: 'added',
      summary: `Created purchase folder "${folder.name}"`,
    });
    return folder;
  },

  renamePurchaseFolder(id: string, name: string): boolean {
    const trimmed = name.trim();
    if (!trimmed) return false;
    const folders = readFromStorage<PurchaseFolder[]>(STORAGE_KEYS.PURCHASE_FOLDERS, []);
    const idx = folders.findIndex((f) => f.id === id);
    if (idx === -1) return false;
    folders[idx] = { ...folders[idx], name: trimmed, updatedAt: new Date().toISOString() };
    const ok = writeToStorage(STORAGE_KEYS.PURCHASE_FOLDERS, folders);
    if (ok) {
      this.logActivity({
        module: 'Purchases',
        action: 'edited',
        summary: `Renamed purchase folder to "${trimmed}"`,
      });
    }
    return ok;
  },

  deletePurchaseFolder(id: string): void {
    const rawFolders = readFromStorage<PurchaseFolder[]>(STORAGE_KEYS.PURCHASE_FOLDERS, []);
    const target = rawFolders.find((f) => f.id === id);
    writeToStorage(
      STORAGE_KEYS.PURCHASE_FOLDERS,
      rawFolders.filter((f) => f.id !== id)
    );
    // Preserve all purchase records by moving them to Uncategorized (clear folderId)
    const purchases = readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []);
    let movedCount = 0;
    const updatedPurchases = purchases.map((p) => {
      if (p.folderId === id) {
        movedCount += 1;
        const { folderId: _removed, ...rest } = p;
        return { ...rest, updatedAt: new Date().toISOString() } as StockPurchase;
      }
      return p;
    });
    if (movedCount > 0) {
      writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, updatedPurchases);
    }
    if (target) {
      this.logActivity({
        module: 'Purchases',
        action: 'deleted',
        summary: `Deleted purchase folder "${target.name}"${movedCount > 0 ? ` (${movedCount} moved to Uncategorized)` : ''}`,
      });
    }
  },

  movePurchaseToFolder(purchaseId: string, folderId?: string): boolean {
    const purchases = readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []);
    const idx = purchases.findIndex((p) => p.id === purchaseId);
    if (idx === -1) return false;
    const next = { ...purchases[idx], updatedAt: new Date().toISOString() } as StockPurchase;
    if (folderId && folderId.trim()) {
      next.folderId = folderId.trim();
    } else {
      delete next.folderId;
    }
    purchases[idx] = next;
    return writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, purchases);
  },

  getStockMovements(productId?: string): StockMovement[] {
    const all = this.filterByBranch(readFromStorage<StockMovement[]>(STORAGE_KEYS.STOCK_MOVEMENTS, []));
    if (productId) {
      return all.filter((m) => m.productId === productId);
    }
    return all;
  },

  addStockMovement(data: Omit<StockMovement, 'id' | 'createdAt'>): StockMovement {
    const all = readFromStorage<StockMovement[]>(STORAGE_KEYS.STOCK_MOVEMENTS, []);
    const created: StockMovement = this.stampActiveBranch({
      ...data,
      id: `mov-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    });
    const next = [created, ...all].slice(0, 2000);
    writeToStorage(STORAGE_KEYS.STOCK_MOVEMENTS, next);
    return created;
  },

  recordStockPurchase(input: {
    productId: string;
    supplierId?: string;
    supplierName?: string;
    destinationType?: 'stock' | 'store' | 'split';
    storeId?: string;
    storeName?: string;
    stockQuantityInUnit?: number;
    storeSplits?: Array<{ storeId: string; storeName: string; quantityInUnit: number }>;
    unitId?: string;
    unitName: string;
    quantityInUnit: number;
    conversionToBase: number;
    unitCost: number;
    batchNumber?: string;
    manufacturingDate?: string;
    expiryDate?: string;
    date?: string;
    notes?: string;
    updateProductPurchaseCost?: boolean;
  }): { success: boolean; purchase?: StockPurchase; stockAfterBase?: number; matchedExistingBatch?: boolean; error?: string } {
    const qty = Number(input.quantityInUnit);
    const conv = Number(input.conversionToBase);
    const unitCost = Math.max(0, Number(input.unitCost) || 0);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { success: false, error: 'Purchase quantity must be greater than 0.' };
    }
    if (!Number.isFinite(conv) || conv <= 0) {
      return { success: false, error: 'Unit conversion factor must be greater than 0.' };
    }

    const products = this._getRawInventoryProducts();
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) {
      return { success: false, error: 'Product not found.' };
    }

    const baseUnitsAdded = toBaseUnits(qty, conv);
    const stockBefore = roundStockQty(prod.quantity || 0);
    const costPerBase = roundUnitCost(unitCost / conv);
    const totalCost = roundCurrency(qty * unitCost);
    const dateStr = input.date || new Date().toISOString().slice(0, 10);

    // Use the exact manufacturer batch/lot number if supplied; never fabricate a Brivu replacement code.
    const batchNumber = (input.batchNumber || '').trim();
    const expiryDate = input.expiryDate?.trim() || undefined;
    const manufacturingDate = input.manufacturingDate?.trim() || undefined;
    const nowIso = new Date().toISOString();

    const currentBatches = Array.isArray(prod.batches) ? [...prod.batches] : [];
    const existingBatchIdx = batchNumber
      ? currentBatches.findIndex(
          (b) => (b.batchNumber || '').trim().toLowerCase() === batchNumber.toLowerCase()
        )
      : -1;

    let matchedExistingBatch = false;
    if (existingBatchIdx >= 0) {
      matchedExistingBatch = true;
      const prevBatch = currentBatches[existingBatchIdx];
      const prevRem = roundStockQty(Math.max(0, Number(prevBatch.remainingQuantityBase || 0)));
      const nextRem = roundStockQty(prevRem + baseUnitsAdded);
      const prevUnitCost = Number(prevBatch.unitCost ?? costPerBase);
      const nextUnitCost =
        unitCost > 0
          ? prevRem > 0
            ? roundUnitCost(((prevRem * prevUnitCost) + (baseUnitsAdded * costPerBase)) / nextRem)
            : costPerBase
          : prevUnitCost;

      currentBatches[existingBatchIdx] = {
        ...prevBatch,
        batchNumber: batchNumber || prevBatch.batchNumber,
        // Never overwrite existing manufacturing/expiry dates of an existing batch; fill only if previously missing
        manufacturingDate: prevBatch.manufacturingDate || manufacturingDate,
        expiryDate: prevBatch.expiryDate || expiryDate,
        originalQuantityBase: roundStockQty((prevBatch.originalQuantityBase || 0) + baseUnitsAdded),
        remainingQuantityBase: nextRem,
        purchaseUnitName: input.unitName || prevBatch.purchaseUnitName,
        purchaseUnitCost: unitCost > 0 ? unitCost : prevBatch.purchaseUnitCost,
        unitCost: nextUnitCost,
        supplierId: input.supplierId || prevBatch.supplierId,
        supplierName: input.supplierName || prevBatch.supplierName,
        purchaseDate: dateStr,
        notes: input.notes || prevBatch.notes,
        writtenOffAt: undefined,
        updatedAt: nowIso,
      };
      prod.batches = currentBatches;
    } else {
      const newBatch: StockBatch = {
        id: `batch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        batchNumber,
        manufacturingDate,
        expiryDate,
        originalQuantityBase: baseUnitsAdded,
        remainingQuantityBase: baseUnitsAdded,
        purchaseUnitName: input.unitName,
        purchaseUnitCost: unitCost,
        unitCost: costPerBase,
        supplierId: input.supplierId,
        supplierName: input.supplierName,
        purchaseDate: dateStr,
        notes: input.notes,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      prod.batches = [...currentBatches, newBatch];
    }

    const totalQty = (prod.batches || []).reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0);
    const stockAfter = roundStockQty(totalQty);

    prod.quantity = stockAfter;
    prod.updatedAt = nowIso;

    // Update product-level default purchase cost hint without altering any historical batch costs
    if (input.updateProductPurchaseCost !== false && unitCost > 0) {
      prod.costPrice = costPerBase;
      if (prod.purchaseUnit && prod.purchaseUnit.toLowerCase() === input.unitName.trim().toLowerCase()) {
        prod.purchaseUnitCost = unitCost;
      }
      if (Array.isArray(prod.unitConfigs)) {
        prod.unitConfigs = prod.unitConfigs.map((uc) => ({
          ...uc,
          purchasePrice: roundCurrency(costPerBase * uc.conversionToBase),
        }));
      }
    }

    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);

    const purchaseDestination = input.destinationType || (input.storeSplits && input.storeSplits.length > 0 ? 'split' : input.storeId ? 'store' : 'stock');
    const purchase: StockPurchase = this.stampActiveBranch({
      id: `purch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      productId: prod.id,
      productName: prod.name,
      supplierId: input.supplierId,
      supplierName: input.supplierName,
      destinationType: purchaseDestination,
      storeId: input.storeId,
      storeName: input.storeName,
      stockQuantityInUnit: input.stockQuantityInUnit,
      storeSplits: input.storeSplits,
      unitId: input.unitId,
      unitName: input.unitName,
      quantityInUnit: qty,
      conversionToBase: conv,
      baseUnitsAdded,
      unitCost,
      totalCost,
      batchNumber: batchNumber || undefined,
      manufacturingDate,
      expiryDate,
      date: dateStr,
      notes: input.notes,
      createdAt: nowIso,
    });
    const purchases = readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []);
    purchases.unshift(purchase);
    writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, purchases);

    // Integrate with Stores and Stock Transfers seamlessly
    if (purchaseDestination === 'store' && input.storeId) {
      const stores = this.getStores();
      const targetStore = stores.find((s) => s.id === input.storeId);
      if (targetStore) {
        this.createStockTransfer({
          productId: prod.id,
          unitName: input.unitName,
          quantityInUnit: qty,
          conversionToBase: conv,
          fromStoreName: 'Main Stock',
          toStoreId: targetStore.id,
          toStoreName: targetStore.name,
          status: 'Completed',
          date: dateStr,
          notes: `Purchase direct intake (${qty} ${input.unitName}) to ${targetStore.name}`,
        });
      }
    } else if (purchaseDestination === 'split' && Array.isArray(input.storeSplits) && input.storeSplits.length > 0) {
      const stores = this.getStores();
      for (const split of input.storeSplits) {
        const splitQty = Number(split.quantityInUnit || 0);
        if (splitQty <= 0) continue;
        const targetStore = stores.find((s) => s.id === split.storeId);
        if (targetStore) {
          this.createStockTransfer({
            productId: prod.id,
            unitName: input.unitName,
            quantityInUnit: splitQty,
            conversionToBase: conv,
            fromStoreName: 'Main Stock',
            toStoreId: targetStore.id,
            toStoreName: targetStore.name,
            status: 'Completed',
            date: dateStr,
            notes: `Purchase split allocation (${splitQty} ${input.unitName}) to ${targetStore.name}`,
          });
        }
      }
    }

    this.addStockMovement({
      productId: prod.id,
      productName: prod.name,
      type: 'purchase',
      unitName: input.unitName,
      unitQuantity: qty,
      conversionToBase: conv,
      baseDelta: baseUnitsAdded,
      stockBeforeBase: stockBefore,
      stockAfterBase: stockAfter,
      unitCostPerBase: costPerBase,
      totalValue: totalCost,
      partyName: input.supplierName,
      referenceId: purchase.id,
      reason:
        input.notes ||
        `Purchased ${qty} ${input.unitName}${batchNumber ? ` (Batch ${batchNumber})` : ''}`,
      date: dateStr,
    });

    this.checkAndNotifyBatchExpiries([prod]);

    if (!input.supplierId && totalCost > 0) {
      this.recordAutoCashRegisterEntry({
        type: 'cash_out',
        amount: totalCost,
        reason: `Stock Purchase: ${prod.name} (${qty} ${input.unitName})`,
        source: 'Stock Purchases',
        sourceRef: `purch:${purchase.id}`,
        paymentMethod: 'Cash',
        partyName: input.supplierName,
        branchId: purchase.branchId,
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }

    return { success: true, purchase, stockAfterBase: stockAfter, matchedExistingBatch };
  },

  _applyAllocatedPurchaseStockIntake(input: {
    productId: string;
    allocatedStockInUnit: number;
    allocatedStores: Array<{ storeId: string; storeName: string; quantityInUnit: number }>;
    unitName: string;
    conversionToBase: number;
    unitCost: number;
    sellingPrice?: number;
    taxPercent?: number;
    batchNumber?: string;
    manufacturingDate?: string;
    expiryDate?: string;
    supplierId?: string;
    supplierName?: string;
    dateStr: string;
    notes?: string;
    purchaseRefId: string;
    purchaseRefLabel: string;
  }): { allocatedBase: number; entries: PurchaseAllocationEntry[] } {
    const conv = Math.max(0.0001, Number(input.conversionToBase) || 1);
    const stockQty = Math.max(0, roundStockQty(Number(input.allocatedStockInUnit) || 0));
    const cleanStores = (input.allocatedStores || [])
      .map((s) => ({
        storeId: s.storeId,
        storeName: s.storeName,
        quantityInUnit: Math.max(0, roundStockQty(Number(s.quantityInUnit) || 0)),
      }))
      .filter((s) => s.storeId && s.quantityInUnit > 0);

    const totalAllocatedUnit = roundStockQty(
      stockQty + cleanStores.reduce((sum, s) => sum + s.quantityInUnit, 0)
    );
    if (totalAllocatedUnit <= 0) {
      return { allocatedBase: 0, entries: [] };
    }

    const products = this._getRawInventoryProducts();
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) {
      return { allocatedBase: 0, entries: [] };
    }

    const baseUnitsAdded = toBaseUnits(totalAllocatedUnit, conv);
    const stockBefore = roundStockQty(prod.quantity || 0);
    const unitCost = Math.max(0, Number(input.unitCost) || 0);
    const costPerBase = roundUnitCost(unitCost / conv);
    const nowIso = new Date().toISOString();
    const batchNumber = (input.batchNumber || '').trim();
    const expiryDate = input.expiryDate?.trim() || undefined;
    const manufacturingDate = input.manufacturingDate?.trim() || undefined;

    const currentBatches = Array.isArray(prod.batches) ? [...prod.batches] : [];
    const existingBatchIdx = batchNumber
      ? currentBatches.findIndex(
          (b) => (b.batchNumber || '').trim().toLowerCase() === batchNumber.toLowerCase()
        )
      : -1;

    if (existingBatchIdx >= 0) {
      const prevBatch = currentBatches[existingBatchIdx];
      const prevRem = roundStockQty(Math.max(0, Number(prevBatch.remainingQuantityBase || 0)));
      const nextRem = roundStockQty(prevRem + baseUnitsAdded);
      const prevUnitCost = Number(prevBatch.unitCost ?? costPerBase);
      const nextUnitCost =
        unitCost > 0
          ? prevRem > 0
            ? roundUnitCost(((prevRem * prevUnitCost) + (baseUnitsAdded * costPerBase)) / nextRem)
            : costPerBase
          : prevUnitCost;

      currentBatches[existingBatchIdx] = {
        ...prevBatch,
        batchNumber: batchNumber || prevBatch.batchNumber,
        manufacturingDate: prevBatch.manufacturingDate || manufacturingDate,
        expiryDate: prevBatch.expiryDate || expiryDate,
        originalQuantityBase: roundStockQty((prevBatch.originalQuantityBase || 0) + baseUnitsAdded),
        remainingQuantityBase: nextRem,
        purchaseUnitName: input.unitName || prevBatch.purchaseUnitName,
        purchaseUnitCost: unitCost > 0 ? unitCost : prevBatch.purchaseUnitCost,
        unitCost: nextUnitCost,
        supplierId: input.supplierId || prevBatch.supplierId,
        supplierName: input.supplierName || prevBatch.supplierName,
        purchaseDate: input.dateStr,
        notes: input.notes || prevBatch.notes,
        writtenOffAt: undefined,
        updatedAt: nowIso,
      };
      prod.batches = currentBatches;
    } else {
      const newBatch: StockBatch = {
        id: `batch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        batchNumber,
        manufacturingDate,
        expiryDate,
        originalQuantityBase: baseUnitsAdded,
        remainingQuantityBase: baseUnitsAdded,
        purchaseUnitName: input.unitName,
        purchaseUnitCost: unitCost,
        unitCost: costPerBase,
        supplierId: input.supplierId,
        supplierName: input.supplierName,
        purchaseDate: input.dateStr,
        notes: input.notes,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      prod.batches = [...currentBatches, newBatch];
    }

    const totalQty = (prod.batches || []).reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0);
    const stockAfter = roundStockQty(totalQty);
    prod.quantity = stockAfter;
    prod.updatedAt = nowIso;

    if (unitCost > 0) {
      prod.costPrice = costPerBase;
      if (prod.purchaseUnit && prod.purchaseUnit.toLowerCase() === input.unitName.trim().toLowerCase()) {
        prod.purchaseUnitCost = unitCost;
      }
      if (Array.isArray(prod.unitConfigs)) {
        prod.unitConfigs = prod.unitConfigs.map((uc) => ({
          ...uc,
          purchasePrice: roundCurrency(costPerBase * uc.conversionToBase),
        }));
      }
    }

    if (input.sellingPrice !== undefined && Number(input.sellingPrice) > 0) {
      const sellPerBase = roundCurrency(Number(input.sellingPrice) / conv);
      if (prod.sellingPrice <= 0) {
        prod.sellingPrice = sellPerBase;
      }
    }

    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);

    const destParts: string[] = [];
    if (stockQty > 0) destParts.push(`Main Stock (${stockQty} ${input.unitName})`);
    for (const sp of cleanStores) destParts.push(`${sp.storeName} (${sp.quantityInUnit} ${input.unitName})`);

    this.addStockMovement({
      productId: prod.id,
      productName: prod.name,
      type: 'purchase',
      unitName: input.unitName,
      unitQuantity: totalAllocatedUnit,
      conversionToBase: conv,
      baseDelta: baseUnitsAdded,
      stockBeforeBase: stockBefore,
      stockAfterBase: stockAfter,
      unitCostPerBase: costPerBase,
      totalValue: roundCurrency(totalAllocatedUnit * unitCost),
      partyName: input.supplierName,
      referenceId: input.purchaseRefId,
      reason:
        input.notes ||
        `${input.purchaseRefLabel}: ${totalAllocatedUnit} ${input.unitName} -> ${destParts.join(', ')}${batchNumber ? ` [Batch ${batchNumber}]` : ''}`,
      date: input.dateStr,
    });

    const entries: PurchaseAllocationEntry[] = [];
    if (stockQty > 0) {
      entries.push({
        id: `alloc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        destinationType: 'stock',
        storeName: 'Main Stock',
        quantityInUnit: stockQty,
        baseUnits: toBaseUnits(stockQty, conv),
        date: input.dateStr,
        notes: input.notes || `${input.purchaseRefLabel} intake to Main Stock`,
        createdAt: nowIso,
      });
    }

    const stores = this.getStores();
    for (const sp of cleanStores) {
      const targetStore = stores.find((s) => s.id === sp.storeId);
      if (targetStore) {
        this.createStockTransfer({
          productId: prod.id,
          unitName: input.unitName,
          quantityInUnit: sp.quantityInUnit,
          conversionToBase: conv,
          fromStoreName: 'Main Stock',
          toStoreId: targetStore.id,
          toStoreName: targetStore.name,
          status: 'Completed',
          date: input.dateStr,
          notes: `${input.purchaseRefLabel} allocation (${sp.quantityInUnit} ${input.unitName}) to ${targetStore.name}`,
        });
      }
      entries.push({
        id: `alloc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        destinationType: 'store',
        storeId: sp.storeId,
        storeName: targetStore?.name || sp.storeName,
        quantityInUnit: sp.quantityInUnit,
        baseUnits: toBaseUnits(sp.quantityInUnit, conv),
        date: input.dateStr,
        notes: input.notes || `${input.purchaseRefLabel} allocation to ${targetStore?.name || sp.storeName}`,
        createdAt: nowIso,
      });
    }

    this.checkAndNotifyBatchExpiries([prod]);
    return { allocatedBase: baseUnitsAdded, entries };
  },

  recordMultiItemPurchase(input: {
    supplierId?: string;
    supplierName?: string;
    folderId?: string;
    date?: string;
    status?: PurchaseStatus;
    paymentMethod?: PaymentMethod;
    amountPaid?: number;
    attachments?: PurchaseAttachment[];
    notes?: string;
    items: Array<{
      productId?: string;
      isNewProduct?: boolean;
      name: string;
      itemId?: string;
      barcode?: string;
      category?: string;
      description?: string;
      color?: string;
      sizes?: string[];
      unitId?: string;
      unitName: string;
      quantityInUnit: number;
      conversionToBase: number;
      unitCost: number;
      sellingPrice?: number;
      taxPercent?: number;
      batchNumber?: string;
      manufacturingDate?: string;
      expiryDate?: string;
      doesNotExpire?: boolean;
      multiUnitEnabled?: boolean;
      mainUnitName?: string;
      baseUnit?: string;
      unitConfigs?: ProductUnitConfig[];
      allowNegativeStock?: boolean;
      lowStockLevel?: number;
      maxStockLevel?: number;
      minRetailPrice?: number;
      maxRetailPrice?: number;
      minWholesalePrice?: number;
      maxWholesalePrice?: number;
      destinationType: 'stock' | 'store' | 'split' | 'unallocated';
      storeId?: string;
      storeName?: string;
      stockQuantityInUnit?: number;
      storeSplits?: Array<{ storeId: string; storeName: string; quantityInUnit: number }>;
    }>;
  }): { success: boolean; purchase?: StockPurchase; error?: string } {
    if (!Array.isArray(input.items) || input.items.length === 0) {
      return { success: false, error: 'Add at least one product before saving the purchase.' };
    }

    const nowIso = new Date().toISOString();
    const dateStr = input.date || nowIso.slice(0, 10);
    const status: PurchaseStatus = input.status || 'Completed';
    const paymentMethod: PaymentMethod = input.paymentMethod || 'Cash';
    const purchaseId = `purch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const referenceNumber = `PUR-${String(Date.now()).slice(-6)}`;

    // Validate all item rows first before mutating products or stores
    for (let i = 0; i < input.items.length; i++) {
      const it = input.items[i];
      if (!it.name || !it.name.trim()) {
        return { success: false, error: `Item #${i + 1} is missing a product name.` };
      }
      const qty = Number(it.quantityInUnit);
      const conv = Number(it.conversionToBase);
      if (!Number.isFinite(qty) || qty <= 0) {
        return { success: false, error: `Quantity for "${it.name}" must be greater than 0.` };
      }
      if (!Number.isFinite(conv) || conv <= 0) {
        return { success: false, error: `Unit conversion for "${it.name}" must be greater than 0.` };
      }
      if (it.destinationType === 'store' && !it.storeId) {
        return { success: false, error: `Select a destination store for "${it.name}".` };
      }
      if (it.destinationType === 'split') {
        const stockPart = Math.max(0, Number(it.stockQuantityInUnit) || 0);
        const storePart = (it.storeSplits || []).reduce((s, sp) => s + Math.max(0, Number(sp.quantityInUnit) || 0), 0);
        const totalAllocated = roundStockQty(stockPart + storePart);
        if (totalAllocated > roundStockQty(qty) + 1e-6) {
          return {
            success: false,
            error: `Allocated quantity (${totalAllocated}) for "${it.name}" exceeds purchased quantity (${qty}).`,
          };
        }
        for (const sp of it.storeSplits || []) {
          if (Number(sp.quantityInUnit) > 0 && !sp.storeId) {
            return { success: false, error: `Select a store for every store split row on "${it.name}".` };
          }
        }
      }
    }

    const builtItems: StockPurchaseItem[] = [];
    let grandTotal = 0;
    let totalBaseAdded = 0;
    let totalQuantityUnits = 0;

    for (const it of input.items) {
      const qty = roundStockQty(Number(it.quantityInUnit));
      const conv = Math.max(0.0001, Number(it.conversionToBase) || 1);
      const unitCost = Math.max(0, Number(it.unitCost) || 0);
      const taxRate = Math.max(0, Number(it.taxPercent) || 0);
      const baseLineCost = roundCurrency(qty * unitCost);
      const itemTotalCost = taxRate > 0 ? roundCurrency(baseLineCost * (1 + taxRate / 100)) : baseLineCost;
      const baseUnitsTotal = toBaseUnits(qty, conv);

      // Resolve or create product ONCE without duplicates
      const currentProducts = this.getInventoryProducts();
      const trimmedName = it.name.trim();
      const trimmedCode = (it.barcode || it.itemId || '').trim().toLowerCase();
      let resolvedProd =
        (it.productId ? currentProducts.find((p) => p.id === it.productId) : undefined) ||
        (trimmedCode
          ? currentProducts.find(
              (p) =>
                (p.barcode && p.barcode.trim().toLowerCase() === trimmedCode) ||
                (p.itemId && p.itemId.trim().toLowerCase() === trimmedCode)
            )
          : undefined) ||
        currentProducts.find((p) => p.name.trim().toLowerCase() === trimmedName.toLowerCase());

      const costPerBase = roundUnitCost(unitCost / conv);
      const sellPerBase =
        it.sellingPrice !== undefined && Number(it.sellingPrice) >= 0
          ? roundCurrency(Number(it.sellingPrice) / conv)
          : resolvedProd?.sellingPrice || 0;

      if (!resolvedProd) {
        const newProdId = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const resolvedBaseUnit = (it.baseUnit || it.unitName || 'pcs').trim();
        const normalizedUnitConfigs =
          Array.isArray(it.unitConfigs) && it.unitConfigs.length > 0
            ? it.unitConfigs
            : [
                {
                  id: `uc-${Date.now()}`,
                  unitName: it.unitName.trim() || resolvedBaseUnit,
                  conversionToBase: conv,
                  purchasePrice: unitCost,
                  sellingPrice: Math.max(0, Number(it.sellingPrice) || 0),
                  isBase: conv === 1,
                  isSellable: true,
                },
              ];

        resolvedProd = {
          id: newProdId,
          itemId: it.itemId?.trim() || it.barcode?.trim() || `SKU-${Date.now().toString().slice(-5)}`,
          barcode: it.barcode?.trim() || undefined,
          supplierId: input.supplierId || undefined,
          name: trimmedName,
          category: it.category?.trim() || undefined,
          description: it.description?.trim() || undefined,
          color: it.color?.trim() || undefined,
          sizes: it.sizes && it.sizes.length > 0 ? it.sizes : undefined,
          quantity: 0,
          unit: resolvedBaseUnit,
          baseUnit: resolvedBaseUnit,
          purchaseUnit: it.mainUnitName?.trim() || it.unitName.trim() || resolvedBaseUnit,
          purchaseConversion: conv,
          purchaseUnitCost: unitCost,
          costPrice: costPerBase,
          sellingPrice: sellPerBase,
          taxPercent: taxRate,
          multiUnitEnabled: Boolean(it.multiUnitEnabled || normalizedUnitConfigs.length > 1),
          unitConfigs: normalizedUnitConfigs,
          allowNegativeStock: Boolean(it.allowNegativeStock),
          lowStockLevel: it.lowStockLevel,
          maxStockLevel: it.maxStockLevel,
          minRetailPrice: it.minRetailPrice,
          maxRetailPrice: it.maxRetailPrice,
          minWholesalePrice: it.minWholesalePrice,
          maxWholesalePrice: it.maxWholesalePrice,
          batches: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        this.saveInventoryProduct(resolvedProd);
      } else {
        // Carry over newly configured unit/batch/advanced product details safely without duplicating
        const patched: InventoryProduct = {
          ...resolvedProd,
          category: resolvedProd.category || it.category?.trim() || undefined,
          description: resolvedProd.description || it.description?.trim() || undefined,
          color: resolvedProd.color || it.color?.trim() || undefined,
          sizes: resolvedProd.sizes && resolvedProd.sizes.length > 0 ? resolvedProd.sizes : it.sizes,
          taxPercent: taxRate > 0 ? taxRate : resolvedProd.taxPercent,
          sellingPrice: sellPerBase > 0 && resolvedProd.sellingPrice <= 0 ? sellPerBase : resolvedProd.sellingPrice,
          unitConfigs:
            it.multiUnitEnabled && it.unitConfigs && it.unitConfigs.length > 1 && !resolvedProd.multiUnitEnabled
              ? it.unitConfigs
              : resolvedProd.unitConfigs,
          multiUnitEnabled:
            resolvedProd.multiUnitEnabled || Boolean(it.multiUnitEnabled && it.unitConfigs && it.unitConfigs.length > 1),
          baseUnit:
            it.multiUnitEnabled && it.baseUnit && !resolvedProd.multiUnitEnabled ? it.baseUnit : resolvedProd.baseUnit,
          purchaseUnit:
            it.multiUnitEnabled && it.mainUnitName && !resolvedProd.multiUnitEnabled
              ? it.mainUnitName
              : resolvedProd.purchaseUnit,
          lowStockLevel: it.lowStockLevel !== undefined ? it.lowStockLevel : resolvedProd.lowStockLevel,
          maxStockLevel: it.maxStockLevel !== undefined ? it.maxStockLevel : resolvedProd.maxStockLevel,
          minRetailPrice: it.minRetailPrice !== undefined ? it.minRetailPrice : resolvedProd.minRetailPrice,
          maxRetailPrice: it.maxRetailPrice !== undefined ? it.maxRetailPrice : resolvedProd.maxRetailPrice,
          minWholesalePrice: it.minWholesalePrice !== undefined ? it.minWholesalePrice : resolvedProd.minWholesalePrice,
          maxWholesalePrice: it.maxWholesalePrice !== undefined ? it.maxWholesalePrice : resolvedProd.maxWholesalePrice,
          allowNegativeStock:
            it.allowNegativeStock !== undefined ? it.allowNegativeStock : resolvedProd.allowNegativeStock,
          updatedAt: nowIso,
        };
        this.saveInventoryProduct(patched);
        resolvedProd = patched;
      }

      // Compute immediate allocation (skipped if status is Cancelled or destinationType is unallocated)
      let allocStock = 0;
      let allocStores: StockPurchaseStoreSplit[] = [];
      let effectiveDest: 'stock' | 'store' | 'split' | 'unallocated' = it.destinationType;

      if (status === 'Cancelled' || it.destinationType === 'unallocated') {
        effectiveDest = 'unallocated';
        allocStock = 0;
        allocStores = [];
      } else if (it.destinationType === 'stock') {
        allocStock = qty;
      } else if (it.destinationType === 'store' && it.storeId) {
        const stName =
          it.storeName || this.getStores().find((s) => s.id === it.storeId)?.name || 'Store';
        allocStores = [{ storeId: it.storeId, storeName: stName, quantityInUnit: qty, baseUnits: baseUnitsTotal }];
      } else if (it.destinationType === 'split') {
        allocStock = Math.max(0, roundStockQty(Number(it.stockQuantityInUnit) || 0));
        allocStores = (it.storeSplits || [])
          .filter((sp) => sp.storeId && Number(sp.quantityInUnit) > 0)
          .map((sp) => {
            const stName =
              sp.storeName || this.getStores().find((s) => s.id === sp.storeId)?.name || 'Store';
            const q = roundStockQty(Number(sp.quantityInUnit));
            return { storeId: sp.storeId, storeName: stName, quantityInUnit: q, baseUnits: toBaseUnits(q, conv) };
          });
        if (allocStock === 0 && allocStores.length === 0) {
          effectiveDest = 'unallocated';
        }
      }

      const intake = this._applyAllocatedPurchaseStockIntake({
        productId: resolvedProd.id,
        allocatedStockInUnit: allocStock,
        allocatedStores: allocStores,
        unitName: it.unitName,
        conversionToBase: conv,
        unitCost,
        sellingPrice: it.sellingPrice,
        taxPercent: taxRate,
        batchNumber: it.batchNumber,
        manufacturingDate: it.manufacturingDate,
        expiryDate: it.doesNotExpire ? undefined : it.expiryDate,
        supplierId: input.supplierId,
        supplierName: input.supplierName,
        dateStr,
        notes: input.notes,
        purchaseRefId: purchaseId,
        purchaseRefLabel: referenceNumber,
      });

      const allocatedInUnit = roundStockQty(
        allocStock + allocStores.reduce((s, sp) => s + sp.quantityInUnit, 0)
      );
      const unallocatedInUnit = Math.max(0, roundStockQty(qty - allocatedInUnit));

      builtItems.push({
        id: `pitem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: resolvedProd.id,
        isNewProduct: Boolean(it.isNewProduct),
        productName: resolvedProd.name,
        itemId: resolvedProd.itemId,
        barcode: resolvedProd.barcode,
        category: resolvedProd.category,
        description: resolvedProd.description,
        color: resolvedProd.color,
        sizes: resolvedProd.sizes,
        unitId: it.unitId,
        unitName: it.unitName,
        quantityInUnit: qty,
        conversionToBase: conv,
        baseUnitsTotal,
        unitCost,
        sellingPrice: it.sellingPrice,
        taxPercent: taxRate,
        totalCost: itemTotalCost,
        batchNumber: it.batchNumber?.trim() || undefined,
        manufacturingDate: it.manufacturingDate?.trim() || undefined,
        expiryDate: it.doesNotExpire ? undefined : it.expiryDate?.trim() || undefined,
        doesNotExpire: Boolean(it.doesNotExpire),
        multiUnitEnabled: resolvedProd.multiUnitEnabled,
        mainUnitName: resolvedProd.purchaseUnit,
        baseUnit: resolvedProd.baseUnit,
        unitConfigs: resolvedProd.unitConfigs,
        allowNegativeStock: resolvedProd.allowNegativeStock,
        lowStockLevel: resolvedProd.lowStockLevel,
        maxStockLevel: resolvedProd.maxStockLevel,
        minRetailPrice: resolvedProd.minRetailPrice,
        maxRetailPrice: resolvedProd.maxRetailPrice,
        minWholesalePrice: resolvedProd.minWholesalePrice,
        maxWholesalePrice: resolvedProd.maxWholesalePrice,
        destinationType: effectiveDest,
        allocatedToStockInUnit: allocStock,
        allocatedToStores: allocStores,
        allocatedQuantityInUnit: allocatedInUnit,
        unallocatedQuantityInUnit: unallocatedInUnit,
        allocationHistory: intake.entries,
      });

      grandTotal = roundCurrency(grandTotal + itemTotalCost);
      totalBaseAdded = roundStockQty(totalBaseAdded + intake.allocatedBase);
      totalQuantityUnits = roundStockQty(totalQuantityUnits + qty);
    }

    const paid = Math.max(0, Math.min(grandTotal, roundCurrency(Number(input.amountPaid ?? grandTotal) || 0)));
    const balanceDue = Math.max(0, roundCurrency(grandTotal - paid));
    const firstItem = builtItems[0];
    const destSet = new Set(builtItems.map((i) => i.destinationType));
    const topDest: StockPurchase['destinationType'] =
      destSet.size === 1 ? builtItems[0].destinationType : 'mixed';

    const purchase: StockPurchase = this.stampActiveBranch({
      id: purchaseId,
      referenceNumber,
      productId: firstItem.productId,
      productName:
        builtItems.length === 1
          ? firstItem.productName
          : `${firstItem.productName} + ${builtItems.length - 1} more`,
      supplierId: input.supplierId,
      supplierName: input.supplierName,
      folderId: input.folderId?.trim() || undefined,
      destinationType: topDest,
      storeId:
        builtItems.length === 1 && firstItem.allocatedToStores.length === 1 && firstItem.allocatedToStockInUnit === 0
          ? firstItem.allocatedToStores[0].storeId
          : undefined,
      storeName:
        builtItems.length === 1 && firstItem.allocatedToStores.length === 1 && firstItem.allocatedToStockInUnit === 0
          ? firstItem.allocatedToStores[0].storeName
          : undefined,
      stockQuantityInUnit: builtItems.reduce((s, i) => s + i.allocatedToStockInUnit, 0),
      storeSplits: builtItems.flatMap((i) => i.allocatedToStores),
      unitId: firstItem.unitId,
      unitName: builtItems.length === 1 ? firstItem.unitName : 'items',
      quantityInUnit: totalQuantityUnits,
      conversionToBase: builtItems.length === 1 ? firstItem.conversionToBase : 1,
      baseUnitsAdded: totalBaseAdded,
      unitCost: builtItems.length === 1 ? firstItem.unitCost : grandTotal,
      totalCost: grandTotal,
      batchNumber: builtItems.length === 1 ? firstItem.batchNumber : undefined,
      manufacturingDate: builtItems.length === 1 ? firstItem.manufacturingDate : undefined,
      expiryDate: builtItems.length === 1 ? firstItem.expiryDate : undefined,
      date: dateStr,
      status,
      paymentMethod,
      amountPaid: paid,
      balanceDue,
      items: builtItems,
      attachments: input.attachments && input.attachments.length > 0 ? input.attachments : undefined,
      notes: input.notes?.trim() || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const purchases = readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []);
    purchases.unshift(purchase);
    writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, purchases);

    this.logActivity({
      module: 'Purchases',
      action: 'added',
      summary: `Recorded purchase ${referenceNumber} (${builtItems.length} ${builtItems.length === 1 ? 'item' : 'items'}) totaling ${grandTotal}`,
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }

    return { success: true, purchase };
  },

  allocatePurchaseItemDestination(input: {
    purchaseId: string;
    itemId: string;
    stockQuantityInUnit: number;
    storeSplits: Array<{ storeId: string; storeName: string; quantityInUnit: number }>;
    date?: string;
    notes?: string;
  }): { success: boolean; purchase?: StockPurchase; error?: string } {
    const purchases = readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []);
    const pIdx = purchases.findIndex((p) => p.id === input.purchaseId);
    if (pIdx < 0) return { success: false, error: 'Purchase record not found.' };
    const origPurchase = purchases[pIdx];
    if (origPurchase.status === 'Cancelled') {
      return { success: false, error: 'Cannot allocate stock on a cancelled purchase.' };
    }

    const nowIso = new Date().toISOString();
    const dateStr = input.date || origPurchase.date || nowIso.slice(0, 10);

    // Upgrade legacy purchase transparently without losing existing history
    const normalizedItems: StockPurchaseItem[] =
      Array.isArray(origPurchase.items) && origPurchase.items.length > 0
        ? origPurchase.items.map((it) => ({ ...it }))
        : [
            {
              id: `${origPurchase.id}-item-0`,
              productId: origPurchase.productId,
              productName: origPurchase.productName,
              unitId: origPurchase.unitId,
              unitName: origPurchase.unitName,
              quantityInUnit: origPurchase.quantityInUnit,
              conversionToBase: origPurchase.conversionToBase,
              baseUnitsTotal: toBaseUnits(origPurchase.quantityInUnit, origPurchase.conversionToBase),
              unitCost: origPurchase.unitCost,
              totalCost: origPurchase.totalCost,
              batchNumber: origPurchase.batchNumber,
              manufacturingDate: origPurchase.manufacturingDate,
              expiryDate: origPurchase.expiryDate,
              destinationType: origPurchase.destinationType === 'mixed' ? 'split' : (origPurchase.destinationType || 'stock'),
              allocatedToStockInUnit:
                origPurchase.destinationType === 'store'
                  ? 0
                  : origPurchase.destinationType === 'split'
                  ? Number(origPurchase.stockQuantityInUnit || 0)
                  : origPurchase.quantityInUnit,
              allocatedToStores: origPurchase.storeSplits
                ? [...origPurchase.storeSplits]
                : origPurchase.storeId
                ? [
                    {
                      storeId: origPurchase.storeId,
                      storeName: origPurchase.storeName || 'Store',
                      quantityInUnit: origPurchase.quantityInUnit,
                    },
                  ]
                : [],
              allocatedQuantityInUnit: origPurchase.quantityInUnit,
              unallocatedQuantityInUnit: 0,
              allocationHistory: [],
            },
          ];

    const iIdx = normalizedItems.findIndex((it) => it.id === input.itemId);
    if (iIdx < 0) return { success: false, error: 'Purchase product item not found.' };
    const item = normalizedItems[iIdx];

    const addStockQty = Math.max(0, roundStockQty(Number(input.stockQuantityInUnit) || 0));
    const addStores = (input.storeSplits || [])
      .map((s) => ({
        storeId: s.storeId,
        storeName: s.storeName || this.getStores().find((st) => st.id === s.storeId)?.name || 'Store',
        quantityInUnit: Math.max(0, roundStockQty(Number(s.quantityInUnit) || 0)),
      }))
      .filter((s) => s.storeId && s.quantityInUnit > 0);

    const requestedTotal = roundStockQty(addStockQty + addStores.reduce((s, sp) => s + sp.quantityInUnit, 0));
    if (requestedTotal <= 0) {
      return { success: false, error: 'Enter at least one quantity to allocate to Main Stock or a Store.' };
    }
    if (requestedTotal > roundStockQty(item.unallocatedQuantityInUnit) + 1e-6) {
      return {
        success: false,
        error: `Cannot allocate ${requestedTotal} ${item.unitName}. Only ${item.unallocatedQuantityInUnit} ${item.unitName} remain unallocated.`,
      };
    }

    const intake = this._applyAllocatedPurchaseStockIntake({
      productId: item.productId,
      allocatedStockInUnit: addStockQty,
      allocatedStores: addStores,
      unitName: item.unitName,
      conversionToBase: item.conversionToBase,
      unitCost: item.unitCost,
      sellingPrice: item.sellingPrice,
      taxPercent: item.taxPercent,
      batchNumber: item.batchNumber,
      manufacturingDate: item.manufacturingDate,
      expiryDate: item.expiryDate,
      supplierId: origPurchase.supplierId,
      supplierName: origPurchase.supplierName,
      dateStr,
      notes: input.notes,
      purchaseRefId: origPurchase.id,
      purchaseRefLabel: origPurchase.referenceNumber || origPurchase.id,
    });

    if (intake.allocatedBase <= 0) {
      return { success: false, error: 'Could not find linked product in stock to allocate.' };
    }

    const mergedStores: StockPurchaseStoreSplit[] = [...(item.allocatedToStores || [])];
    for (const sp of addStores) {
      const existingIdx = mergedStores.findIndex((m) => m.storeId === sp.storeId);
      if (existingIdx >= 0) {
        const nextQty = roundStockQty(mergedStores[existingIdx].quantityInUnit + sp.quantityInUnit);
        mergedStores[existingIdx] = {
          ...mergedStores[existingIdx],
          quantityInUnit: nextQty,
          baseUnits: toBaseUnits(nextQty, item.conversionToBase),
        };
      } else {
        mergedStores.push({
          storeId: sp.storeId,
          storeName: sp.storeName,
          quantityInUnit: sp.quantityInUnit,
          baseUnits: toBaseUnits(sp.quantityInUnit, item.conversionToBase),
        });
      }
    }

    const nextStockAlloc = roundStockQty((item.allocatedToStockInUnit || 0) + addStockQty);
    const nextTotalAlloc = roundStockQty((item.allocatedQuantityInUnit || 0) + requestedTotal);
    const nextUnalloc = Math.max(0, roundStockQty(item.quantityInUnit - nextTotalAlloc));

    const nextItemDest: StockPurchaseItem['destinationType'] =
      nextTotalAlloc <= 0
        ? 'unallocated'
        : nextStockAlloc > 0 && mergedStores.length === 0
        ? 'stock'
        : nextStockAlloc === 0 && mergedStores.length === 1
        ? 'store'
        : 'split';

    normalizedItems[iIdx] = {
      ...item,
      destinationType: nextItemDest,
      allocatedToStockInUnit: nextStockAlloc,
      allocatedToStores: mergedStores,
      allocatedQuantityInUnit: nextTotalAlloc,
      unallocatedQuantityInUnit: nextUnalloc,
      allocationHistory: [...(item.allocationHistory || []), ...intake.entries],
    };

    const destSet = new Set(normalizedItems.map((i) => i.destinationType));
    const topDest: StockPurchase['destinationType'] =
      destSet.size === 1 ? normalizedItems[0].destinationType : 'mixed';

    const updatedPurchase: StockPurchase = {
      ...origPurchase,
      items: normalizedItems,
      destinationType: topDest,
      baseUnitsAdded: roundStockQty((origPurchase.baseUnitsAdded || 0) + intake.allocatedBase),
      stockQuantityInUnit: normalizedItems.reduce((s, i) => s + i.allocatedToStockInUnit, 0),
      storeSplits: normalizedItems.flatMap((i) => i.allocatedToStores),
      updatedAt: nowIso,
    };

    purchases[pIdx] = updatedPurchase;
    writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, purchases);

    this.logActivity({
      module: 'Purchases',
      action: 'edited',
      summary: `Allocated ${requestedTotal} ${item.unitName} of ${item.productName} under ${origPurchase.referenceNumber || origPurchase.id}`,
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }

    return { success: true, purchase: updatedPurchase };
  },

  updatePurchasePaymentOrStatus(
    purchaseId: string,
    patch: {
      status?: PurchaseStatus;
      additionalPayment?: number;
      paymentMethod?: PaymentMethod;
      notes?: string;
      attachments?: PurchaseAttachment[];
    }
  ): { success: boolean; purchase?: StockPurchase } {
    const purchases = readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []);
    const idx = purchases.findIndex((p) => p.id === purchaseId);
    if (idx < 0) return { success: false };

    const curr = purchases[idx];
    const total = Math.max(0, Number(curr.totalCost || 0));
    const prevPaid = curr.amountPaid !== undefined ? Number(curr.amountPaid) : total;
    const added = Math.max(0, Number(patch.additionalPayment || 0));
    const nextPaid = Math.min(total, roundCurrency(prevPaid + added));
    const nextBalance = Math.max(0, roundCurrency(total - nextPaid));

    const updated: StockPurchase = {
      ...curr,
      status: patch.status !== undefined ? patch.status : curr.status,
      paymentMethod: patch.paymentMethod !== undefined ? patch.paymentMethod : curr.paymentMethod,
      amountPaid: added > 0 || curr.amountPaid !== undefined ? nextPaid : curr.amountPaid,
      balanceDue: added > 0 || curr.balanceDue !== undefined ? nextBalance : curr.balanceDue,
      notes: patch.notes !== undefined ? patch.notes : curr.notes,
      attachments: patch.attachments !== undefined ? patch.attachments : curr.attachments,
      updatedAt: new Date().toISOString(),
    };

    purchases[idx] = updated;
    writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, purchases);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return { success: true, purchase: updated };
  },

  deleteStockPurchase(id: string): boolean {
    const allPurchases = readFromStorage<StockPurchase[]>(STORAGE_KEYS.STOCK_PURCHASES, []);
    const target = allPurchases.find((p) => p.id === id);
    const next = allPurchases.filter((p) => p.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, next);
    if (ok) {
      if (target) {
        this.logActivity({
          module: 'Purchases',
          action: 'deleted',
          summary: `Deleted purchase ${target.referenceNumber || target.productName}`,
        });
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
      }
    }
    return ok;
  },

  recordStockAdjustment(input: {
    productId: string;
    type: 'return' | 'damage' | 'loss' | 'adjustment';
    direction?: 'add' | 'deduct' | 'set';
    unitName: string;
    unitQuantity: number;
    conversionToBase: number;
    batchId?: string;
    reason?: string;
    partyName?: string;
    date?: string;
  }): { success: boolean; stockBeforeBase?: number; stockAfterBase?: number; error?: string } {
    const qty = Number(input.unitQuantity);
    const conv = Number(input.conversionToBase);
    if (!Number.isFinite(qty) || (input.direction !== 'set' && qty <= 0) || (input.direction === 'set' && qty < 0)) {
      return { success: false, error: 'Quantity must be valid and greater than 0.' };
    }
    if (!Number.isFinite(conv) || conv <= 0) {
      return { success: false, error: 'Unit conversion factor must be greater than 0.' };
    }

    const products = this._getRawInventoryProducts();
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) {
      return { success: false, error: 'Product not found.' };
    }

    const stockBefore = roundStockQty(prod.quantity || 0);
    const convertedBase = toBaseUnits(qty, conv);
    let baseDelta = 0;

    if (input.direction === 'set') {
      baseDelta = roundStockQty(convertedBase - stockBefore);
    } else if (input.type === 'return' || input.direction === 'add') {
      baseDelta = convertedBase;
    } else {
      baseDelta = -convertedBase;
    }

    const candidateAfter = roundStockQty(stockBefore + baseDelta);
    const settings = this.getSettings();
    const allowNeg = Boolean(settings.allowNegativeInventory || prod.allowNegativeStock);
    if (!allowNeg && candidateAfter < -1e-6) {
      return {
        success: false,
        stockBeforeBase: stockBefore,
        error: `Cannot reduce stock below zero for "${prod.name}". Available: ${formatInventoryStockLabel(prod, 'both')}.`,
      };
    }

    const stockAfter = allowNeg ? candidateAfter : Math.max(0, candidateAfter);
    const actualDelta = roundStockQty(stockAfter - stockBefore);
    const nowIso = new Date().toISOString();

    if (Array.isArray(prod.batches) && prod.batches.length > 0 && Math.abs(actualDelta) > 1e-6) {
      if (actualDelta < 0) {
        let toDeduct = Math.abs(actualDelta);
        if (input.batchId) {
          const tb = prod.batches.find((b) => b.id === input.batchId);
          if (tb) {
            const avail = roundStockQty(tb.remainingQuantityBase || 0);
            const take = Math.min(avail, toDeduct);
            tb.remainingQuantityBase = roundStockQty(avail - take);
            tb.updatedAt = nowIso;
            toDeduct = roundStockQty(toDeduct - take);
          }
        }
        for (const b of prod.batches) {
          if (toDeduct <= 1e-6) break;
          const avail = roundStockQty(b.remainingQuantityBase || 0);
          if (avail <= 0) continue;
          const take = Math.min(avail, toDeduct);
          b.remainingQuantityBase = roundStockQty(avail - take);
          b.updatedAt = nowIso;
          toDeduct = roundStockQty(toDeduct - take);
        }
      } else {
        const tb = input.batchId
          ? prod.batches.find((b) => b.id === input.batchId)
          : prod.batches[prod.batches.length - 1];
        if (tb) {
          tb.remainingQuantityBase = roundStockQty((tb.remainingQuantityBase || 0) + actualDelta);
          tb.updatedAt = nowIso;
        }
      }
      prod.quantity = roundStockQty(prod.batches.reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0));
    } else {
      prod.quantity = stockAfter;
    }

    prod.updatedAt = nowIso;
    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);

    const costPerBase = getCostPerBaseUnit(prod);
    this.addStockMovement({
      productId: prod.id,
      productName: prod.name,
      type: input.type,
      unitName: input.unitName,
      unitQuantity: qty,
      conversionToBase: conv,
      baseDelta: actualDelta,
      stockBeforeBase: stockBefore,
      stockAfterBase: prod.quantity,
      unitCostPerBase: costPerBase,
      totalValue: roundCurrency(Math.abs(actualDelta) * costPerBase),
      partyName: input.partyName,
      referenceId: input.batchId,
      reason: input.reason || `${input.type.toUpperCase()}: ${qty} ${input.unitName}`,
      date: input.date || nowIso.slice(0, 10),
    });

    this.triggerLowStockMonitor(prod);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }

    return { success: true, stockBeforeBase: stockBefore, stockAfterBase: prod.quantity };
  },

  getInventorySales(): InventorySale[] {
    return this.filterByBranch(readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []));
  },

  validateSaleStockAvailability(
    productId: string | undefined,
    unitQuantity: number,
    conversionToBase: number = 1,
    alreadyDeductedBase: number = 0,
    preferredBatchId?: string,
    variantId?: string
  ): { ok: boolean; availableBase: number; neededBase: number; error?: string } {
    if (!productId) return { ok: true, availableBase: 0, neededBase: 0 };
    const prod = this._getRawInventoryProducts().find((p) => p.id === productId);
    if (!prod) return { ok: true, availableBase: 0, neededBase: 0 };

    const settings = this.getSettings();
    const allowNeg = Boolean(settings.allowNegativeInventory || prod.allowNegativeStock);
    const neededBase = toBaseUnits(unitQuantity, conversionToBase > 0 ? conversionToBase : 1);

    if (variantId && Array.isArray(prod.variants) && prod.variants.length > 0) {
      const matchedVariant = prod.variants.find((v) => v.id === variantId);
      if (matchedVariant) {
        const allowVarNeg = allowNeg || Boolean(matchedVariant.allowNegativeStock);
        const varAvail = roundStockQty((matchedVariant.quantity || 0) + alreadyDeductedBase);
        if (!allowVarNeg && roundStockQty(varAvail - neededBase) < -1e-6) {
          return {
            ok: false,
            availableBase: varAvail,
            neededBase,
            error: `Insufficient stock for "${prod.name} (${matchedVariant.name})". Available: ${varAvail} ${matchedVariant.unit || getProductBaseUnit(prod)}.`,
          };
        }
        return { ok: true, availableBase: varAvail, neededBase };
      }
    }

    const warnDays = settings.expiryWarningDays ?? 90;
    const critDays = settings.expiryCriticalDays ?? 30;
    const hasBatches = Array.isArray(prod.batches) && prod.batches.length > 0;

    if (preferredBatchId && hasBatches) {
      const chosen = prod.batches!.find((b) => b.id === preferredBatchId);
      if (chosen && calculateBatchExpiryStatus(chosen.expiryDate, warnDays, critDays) === 'Expired') {
        return {
          ok: false,
          availableBase: 0,
          neededBase,
          error: `Batch "${chosen.batchNumber}" for "${prod.name}" is expired (${chosen.expiryDate}) and cannot be sold.`,
        };
      }
    }

    const unexpiredBase = hasBatches
      ? getUnexpiredAvailableStockBase(prod, warnDays, critDays)
      : roundStockQty(prod.quantity || 0);
    const effectiveAvailable = roundStockQty(unexpiredBase + alreadyDeductedBase);

    if (!allowNeg && roundStockQty(effectiveAvailable - neededBase) < -1e-6) {
      const expiredOnlyBase = hasBatches
        ? roundStockQty(
            prod.batches!.reduce((sum, b) => {
              const rem = roundStockQty(b.remainingQuantityBase || 0);
              return rem > 0 && calculateBatchExpiryStatus(b.expiryDate, warnDays, critDays) === 'Expired'
                ? sum + rem
                : sum;
            }, 0)
          )
        : 0;
      return {
        ok: false,
        availableBase: effectiveAvailable,
        neededBase,
        error:
          expiredOnlyBase > 0 && effectiveAvailable <= 0
            ? `All remaining stock for "${prod.name}" (${formatInventoryStockLabel(prod, 'both', expiredOnlyBase)}) is EXPIRED and blocked from sale.`
            : `Insufficient unexpired stock for "${prod.name}". Available: ${formatInventoryStockLabel(prod, 'both', effectiveAvailable)}.`,
      };
    }
    return { ok: true, availableBase: effectiveAvailable, neededBase };
  },

  recordInventorySale(
    saleData: Omit<InventorySale, 'id' | 'createdAt'> & { preferredBatchId?: string; skipCashRegister?: boolean }
  ): InventorySale {
    const { preferredBatchId, skipCashRegister, ...cleanInputSaleData } = saleData;
    const sales = readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []);
    const conv = cleanInputSaleData.conversionToBase && cleanInputSaleData.conversionToBase > 0 ? cleanInputSaleData.conversionToBase : 1;
    const baseUnitsDeducted = cleanInputSaleData.baseUnitsDeducted !== undefined && cleanInputSaleData.baseUnitsDeducted > 0
      ? roundStockQty(cleanInputSaleData.baseUnitsDeducted)
      : toBaseUnits(cleanInputSaleData.quantity, conv);

    const linkedProduct = cleanInputSaleData.productId
      ? this._getRawInventoryProducts().find((p) => p.id === cleanInputSaleData.productId)
      : undefined;

    let costPerBaseUnit = cleanInputSaleData.costPerBaseUnit !== undefined
      ? cleanInputSaleData.costPerBaseUnit
      : linkedProduct
        ? getCostPerBaseUnit(linkedProduct)
        : roundCurrency((cleanInputSaleData.costPrice || 0) / conv);

    const totalPrice = roundCurrency(
      cleanInputSaleData.totalPrice !== undefined ? cleanInputSaleData.totalPrice : cleanInputSaleData.quantity * cleanInputSaleData.sellingPrice
    );
    let totalCost = roundCurrency(baseUnitsDeducted * costPerBaseUnit);
    let profit = roundCurrency(totalPrice - totalCost);
    let batchAllocations = cleanInputSaleData.batchAllocations;

    const saleId = `sale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    let remainingStock = cleanInputSaleData.remainingStock;

    if (linkedProduct) {
      const sellingPricePerBase = baseUnitsDeducted > 0
        ? totalPrice / baseUnitsDeducted
        : roundCurrency(cleanInputSaleData.sellingPrice / conv);
      const saleSettings = this.getSettings();
      const saleWarnDays = saleSettings.expiryWarningDays ?? 90;
      const saleCritDays = saleSettings.expiryCriticalDays ?? 30;
      const stockBeforeBase = roundStockQty(linkedProduct.quantity || 0);

      // Update matched variant quantity if variantId was sold, or mainQuantity if main product was sold
      const matchedVariant = cleanInputSaleData.variantId && Array.isArray(linkedProduct.variants)
        ? linkedProduct.variants.find((v) => v.id === cleanInputSaleData.variantId)
        : undefined;
      const hasIndependentMainQty =
        !matchedVariant &&
        Array.isArray(linkedProduct.variants) &&
        linkedProduct.variants.length > 0 &&
        typeof linkedProduct.mainQuantity === 'number';
      if (matchedVariant) {
        const allowVarNeg = Boolean(saleSettings.allowNegativeInventory || linkedProduct.allowNegativeStock || matchedVariant.allowNegativeStock);
        const rawVarAfter = roundStockQty((matchedVariant.quantity || 0) - baseUnitsDeducted);
        matchedVariant.quantity = allowVarNeg ? rawVarAfter : Math.max(0, rawVarAfter);
        matchedVariant.updatedAt = new Date().toISOString();
      } else if (hasIndependentMainQty) {
        const allowMainNeg = Boolean(saleSettings.allowNegativeInventory || linkedProduct.allowNegativeStock);
        const rawMainAfter = roundStockQty((linkedProduct.mainQuantity || 0) - baseUnitsDeducted);
        linkedProduct.mainQuantity = allowMainNeg ? rawMainAfter : Math.max(0, rawMainAfter);
      }

      const fefoResult = allocateStockFEFO(
        linkedProduct,
        baseUnitsDeducted,
        sellingPricePerBase,
        preferredBatchId,
        saleWarnDays,
        saleCritDays
      );
      if (fefoResult.allocations.length > 0) {
        batchAllocations = fefoResult.allocations;
        const batchMap = new Map<string, StockBatch>((linkedProduct.batches || []).map((b) => [b.id, b]));
        for (const alloc of fefoResult.allocations) {
          const b = batchMap.get(alloc.batchId);
          if (b) {
            b.remainingQuantityBase = roundStockQty(Math.max(0, b.remainingQuantityBase - alloc.quantityBase));
            b.updatedAt = new Date().toISOString();
          }
        }
        linkedProduct.quantity = (matchedVariant || hasIndependentMainQty) && Array.isArray(linkedProduct.variants)
          ? roundStockQty(
              (typeof linkedProduct.mainQuantity === 'number' ? Math.max(0, linkedProduct.mainQuantity) : 0) +
                linkedProduct.variants.reduce((sum, v) => sum + Number(v.quantity || 0), 0)
            )
          : roundStockQty((linkedProduct.batches || []).reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0));
        const allProducts = this._getRawInventoryProducts();
        const pIdx = allProducts.findIndex((p) => p.id === linkedProduct.id);
        if (pIdx >= 0) {
          allProducts[pIdx] = linkedProduct;
          writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, allProducts);
        }

        const totalBatchCost = roundCurrency(fefoResult.allocations.reduce((sum, a) => sum + a.totalCost, 0));
        // Add fallback cost if negative inventory allowed extra base units beyond available batches
        const unbatchedBase = Math.max(0, roundStockQty(baseUnitsDeducted - fefoResult.allocations.reduce((s, a) => s + a.quantityBase, 0)));
        const extraCost = roundCurrency(unbatchedBase * getCostPerBaseUnit(linkedProduct));
        totalCost = roundCurrency(totalBatchCost + extraCost);
        costPerBaseUnit = roundUnitCost(totalCost / (baseUnitsDeducted > 0 ? baseUnitsDeducted : 1));
        profit = roundCurrency(totalPrice - totalCost);
        remainingStock = matchedVariant
          ? matchedVariant.quantity
          : hasIndependentMainQty
          ? linkedProduct.mainQuantity!
          : linkedProduct.quantity;
      } else if ((matchedVariant || hasIndependentMainQty) && Array.isArray(linkedProduct.variants)) {
        linkedProduct.quantity = roundStockQty(
          (typeof linkedProduct.mainQuantity === 'number' ? Math.max(0, linkedProduct.mainQuantity) : 0) +
            linkedProduct.variants.reduce((sum, v) => sum + Number(v.quantity || 0), 0)
        );
        linkedProduct.updatedAt = new Date().toISOString();
        const allProducts = this._getRawInventoryProducts();
        const pIdx = allProducts.findIndex((p) => p.id === linkedProduct.id);
        if (pIdx >= 0) {
          allProducts[pIdx] = linkedProduct;
          writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, allProducts);
        }
        remainingStock = matchedVariant ? matchedVariant.quantity : linkedProduct.mainQuantity!;
      } else {
        const adj = this.tryAdjustInventoryProductStock(linkedProduct.id, -baseUnitsDeducted);
        if (adj.success) {
          remainingStock = adj.stockAfter;
        }
      }

      this.triggerLowStockMonitor(linkedProduct);

      this.addStockMovement({
        productId: linkedProduct.id,
        productName: cleanInputSaleData.variantName ? `${linkedProduct.name} (${cleanInputSaleData.variantName})` : linkedProduct.name,
        type: 'sale',
        unitName: cleanInputSaleData.unitName || getProductBaseUnit(linkedProduct),
        unitQuantity: cleanInputSaleData.quantity,
        conversionToBase: conv,
        baseDelta: -baseUnitsDeducted,
        stockBeforeBase: stockBeforeBase,
        stockAfterBase: remainingStock ?? roundStockQty(stockBeforeBase - baseUnitsDeducted),
        unitCostPerBase: costPerBaseUnit,
        totalValue: totalPrice,
        partyName: cleanInputSaleData.customerName,
        referenceId: saleId,
        reason: `Sold ${cleanInputSaleData.quantity} ${cleanInputSaleData.unitName || getProductBaseUnit(linkedProduct)}${batchAllocations?.length ? ` (${batchAllocations.map((a) => a.batchNumber).join(', ')})` : ''}`,
        date: cleanInputSaleData.date,
      });
    }

    const activeAuthForSale = this.getAuthUser();
    const isRegularWorkerSale = Boolean(
      activeAuthForSale?.isWorkerSession &&
        !activeAuthForSale?.isAssignedAdmin &&
        activeAuthForSale?.workerId
    );
    const stampedCreatedByWorkerId =
      cleanInputSaleData.createdByWorkerId ||
      (isRegularWorkerSale ? activeAuthForSale!.workerId : undefined);
    const resolvedServedByWorkerId =
      cleanInputSaleData.servedByWorkerId ||
      (isRegularWorkerSale ? activeAuthForSale!.workerId : undefined);
    const resolvedWorkerName =
      cleanInputSaleData.servedByName ||
      (resolvedServedByWorkerId
        ? readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []).find((w) => w.id === resolvedServedByWorkerId)?.name ||
          (isRegularWorkerSale ? activeAuthForSale?.name : undefined)
        : undefined);

    const newSale: InventorySale = this.stampActiveBranch({
      ...cleanInputSaleData,
      id: saleId,
      createdByWorkerId: stampedCreatedByWorkerId,
      servedByWorkerId: resolvedServedByWorkerId,
      servedByName: resolvedWorkerName,
      unitName: cleanInputSaleData.unitName || (linkedProduct ? getProductBaseUnit(linkedProduct) : undefined),
      conversionToBase: conv,
      baseUnitsDeducted,
      costPerBaseUnit,
      costPrice: roundCurrency(costPerBaseUnit * conv),
      totalPrice,
      profit,
      batchAllocations,
      remainingStock,
      createdAt: new Date().toISOString(),
    });
    sales.unshift(newSale);
    writeToStorage(STORAGE_KEYS.INVENTORY_SALES, sales);

    this.syncStaffSaleForInventorySale(newSale);

    if (
      !skipCashRegister &&
      !newSale.receiptId &&
      !newSale.sourceOrderId &&
      !newSale.sourceFacilityUsageId &&
      newSale.totalPrice > 0
    ) {
      const splits = Array.isArray(newSale.paymentSplits) ? newSale.paymentSplits : [];
      if (splits.length > 0) {
        splits.forEach((sp, sIdx) => {
          const amt = roundCurrency(Math.max(0, Number(sp.amount) || 0));
          if (amt > 0) {
            this.recordAutoCashRegisterEntry({
              type: 'cash_in',
              amount: amt,
              reason: `Sale: ${newSale.productName} (${newSale.quantity} ${newSale.unitName || 'unit'})`,
              source: 'Quick Sale',
              sourceRef: `sale:${newSale.id}:split:${sIdx}`,
              paymentMethod: sp.method || newSale.paymentMethod || 'Cash',
              partyName: newSale.customerName,
              branchId: newSale.branchId,
            });
          }
        });
      } else {
        this.recordAutoCashRegisterEntry({
          type: 'cash_in',
          amount: newSale.totalPrice,
          reason: `Sale: ${newSale.productName} (${newSale.quantity} ${newSale.unitName || 'unit'})`,
          source: 'Quick Sale',
          sourceRef: `sale:${newSale.id}`,
          paymentMethod: newSale.paymentMethod || 'Cash',
          partyName: newSale.customerName,
          branchId: newSale.branchId,
        });
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      if ((newSale as { documentType?: string }).documentType !== 'quotation') {
        window.dispatchEvent(new CustomEvent('brivu_efris_sale_completed', { detail: newSale }));
      }
    }

    return newSale;
  },

  recordCompletedOrderSale(
    saleData: Omit<InventorySale, 'id' | 'createdAt'> & { skipStockAdjustment?: boolean; skipCashRegister?: boolean }
  ): InventorySale {
    const { skipStockAdjustment, skipCashRegister, ...cleanSaleData } = saleData;
    if (!skipStockAdjustment) {
      return this.recordInventorySale({ ...cleanSaleData, skipCashRegister });
    }
    const sales = readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []);
    // Deduplicate sales tied to the same facility usage record
    if (cleanSaleData.sourceFacilityUsageId) {
      const existingIdx = sales.findIndex(
        (s) => s.sourceFacilityUsageId === cleanSaleData.sourceFacilityUsageId
      );
      if (existingIdx >= 0) {
        const prev = sales[existingIdx];
        const totalPrice = roundCurrency(
          cleanSaleData.totalPrice !== undefined
            ? cleanSaleData.totalPrice
            : cleanSaleData.quantity * cleanSaleData.sellingPrice
        );
        const updatedSale: InventorySale = {
          ...prev,
          ...cleanSaleData,
          id: prev.id,
          totalPrice,
          profit: totalPrice,
          createdAt: prev.createdAt,
        };
        sales[existingIdx] = updatedSale;
        writeToStorage(STORAGE_KEYS.INVENTORY_SALES, sales);
        this.syncStaffSaleForInventorySale(updatedSale);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
        }
        return updatedSale;
      }
    }
    const conv = cleanSaleData.conversionToBase && cleanSaleData.conversionToBase > 0 ? cleanSaleData.conversionToBase : 1;
    const baseUnitsDeducted = cleanSaleData.baseUnitsDeducted !== undefined && cleanSaleData.baseUnitsDeducted > 0
      ? roundStockQty(cleanSaleData.baseUnitsDeducted)
      : toBaseUnits(cleanSaleData.quantity, conv);
    const linkedProduct = cleanSaleData.productId
      ? this._getRawInventoryProducts().find((p) => p.id === cleanSaleData.productId)
      : undefined;
    const costPerBaseUnit = cleanSaleData.costPerBaseUnit !== undefined
      ? cleanSaleData.costPerBaseUnit
      : linkedProduct
        ? getCostPerBaseUnit(linkedProduct)
        : roundCurrency((cleanSaleData.costPrice || 0) / conv);
    const totalPrice = roundCurrency(
      cleanSaleData.totalPrice !== undefined ? cleanSaleData.totalPrice : cleanSaleData.quantity * cleanSaleData.sellingPrice
    );
    const totalCost = roundCurrency(baseUnitsDeducted * costPerBaseUnit);
    const profit = roundCurrency(totalPrice - totalCost);
    const saleId = `sale-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const resolvedWorkerName =
      cleanSaleData.servedByName ||
      (cleanSaleData.servedByWorkerId
        ? readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []).find((w) => w.id === cleanSaleData.servedByWorkerId)?.name
        : undefined);

    const newSale: InventorySale = this.stampActiveBranch({
      ...cleanSaleData,
      id: saleId,
      servedByName: resolvedWorkerName,
      unitName: cleanSaleData.unitName || (linkedProduct ? getProductBaseUnit(linkedProduct) : undefined),
      conversionToBase: conv,
      baseUnitsDeducted,
      costPerBaseUnit,
      costPrice: roundCurrency(costPerBaseUnit * conv),
      totalPrice,
      profit,
      remainingStock: linkedProduct ? roundStockQty(linkedProduct.quantity || 0) : cleanSaleData.remainingStock,
      createdAt: new Date().toISOString(),
    });
    sales.unshift(newSale);
    writeToStorage(STORAGE_KEYS.INVENTORY_SALES, sales);
    this.syncStaffSaleForInventorySale(newSale);
    if (!skipCashRegister && newSale.totalPrice > 0) {
      if (newSale.sourceFacilityUsageId) {
        this.recordAutoCashRegisterEntry({
          type: 'cash_in',
          amount: newSale.totalPrice,
          reason: `${newSale.sourceFacilityName || newSale.productName}${newSale.customerName ? ` · ${newSale.customerName}` : ''}`,
          source: 'Facilities',
          sourceRef: `facility-usage:${newSale.sourceFacilityUsageId}`,
          paymentMethod: newSale.paymentMethod || 'Cash',
          partyName: newSale.customerName,
          branchId: newSale.branchId,
        });
      } else if (newSale.sourceOrderId) {
        this.recordAutoCashRegisterEntry({
          type: 'cash_in',
          amount: newSale.totalPrice,
          reason: `Order Sale: ${newSale.productName}${newSale.customerName ? ` · ${newSale.customerName}` : ''}`,
          source: 'Orders',
          sourceRef: `order:${newSale.sourceOrderId}`,
          paymentMethod: newSale.paymentMethod || 'Cash',
          partyName: newSale.customerName,
          branchId: newSale.branchId,
        });
      } else if (!newSale.receiptId) {
        this.recordAutoCashRegisterEntry({
          type: 'cash_in',
          amount: newSale.totalPrice,
          reason: `Sale: ${newSale.productName}`,
          source: 'Sales',
          sourceRef: `sale:${newSale.id}`,
          paymentMethod: newSale.paymentMethod || 'Cash',
          partyName: newSale.customerName,
          branchId: newSale.branchId,
        });
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      if ((newSale as { documentType?: string }).documentType !== 'quotation') {
        window.dispatchEvent(new CustomEvent('brivu_efris_sale_completed', { detail: newSale }));
      }
    }
    return newSale;
  },

  deleteInventorySale(id: string, restoreStock: boolean = true): void {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return;
    const sales = readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []);
    const saleToDelete = sales.find((s) => s.id === id);
    if (saleToDelete && restoreStock && saleToDelete.productId) {
      const conv = saleToDelete.conversionToBase && saleToDelete.conversionToBase > 0 ? saleToDelete.conversionToBase : 1;
      const baseToRestore = saleToDelete.baseUnitsDeducted !== undefined && saleToDelete.baseUnitsDeducted > 0
        ? roundStockQty(saleToDelete.baseUnitsDeducted)
        : toBaseUnits(saleToDelete.quantity, conv);
      const allProducts = this._getRawInventoryProducts();
      const prod = allProducts.find((p) => p.id === saleToDelete.productId);
      const stockBefore = roundStockQty(prod?.quantity || 0);
      const matchedVariant = prod && saleToDelete.variantId && Array.isArray(prod.variants)
        ? prod.variants.find((v) => v.id === saleToDelete.variantId)
        : undefined;
      const hasMainQtyRestore =
        prod &&
        !matchedVariant &&
        Array.isArray(prod.variants) &&
        prod.variants.length > 0 &&
        typeof prod.mainQuantity === 'number';
      if (matchedVariant) {
        matchedVariant.quantity = roundStockQty((matchedVariant.quantity || 0) + baseToRestore);
        matchedVariant.updatedAt = new Date().toISOString();
      } else if (hasMainQtyRestore) {
        prod.mainQuantity = roundStockQty((prod.mainQuantity || 0) + baseToRestore);
      }

      if (prod && Array.isArray(saleToDelete.batchAllocations) && saleToDelete.batchAllocations.length > 0 && Array.isArray(prod.batches)) {
        const nowIso = new Date().toISOString();
        const batchMap = new Map<string, StockBatch>(prod.batches.map((b) => [b.id, b]));
        let restoredTotal = 0;
        for (const alloc of saleToDelete.batchAllocations) {
          const b = batchMap.get(alloc.batchId);
          if (b) {
            b.remainingQuantityBase = roundStockQty((b.remainingQuantityBase || 0) + alloc.quantityBase);
            b.updatedAt = nowIso;
            restoredTotal = roundStockQty(restoredTotal + alloc.quantityBase);
          }
        }
        const remUnrestored = roundStockQty(baseToRestore - restoredTotal);
        if (remUnrestored > 1e-6 && prod.batches.length > 0) {
          prod.batches[0].remainingQuantityBase = roundStockQty((prod.batches[0].remainingQuantityBase || 0) + remUnrestored);
          prod.batches[0].updatedAt = nowIso;
        }
        prod.quantity = (matchedVariant || hasMainQtyRestore) && Array.isArray(prod.variants)
          ? roundStockQty(
              (typeof prod.mainQuantity === 'number' ? Math.max(0, prod.mainQuantity) : 0) +
                prod.variants.reduce((sum, v) => sum + Number(v.quantity || 0), 0)
            )
          : roundStockQty(prod.batches.reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0));
        prod.updatedAt = nowIso;
        writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, allProducts);
      } else if (prod && (matchedVariant || hasMainQtyRestore) && Array.isArray(prod.variants)) {
        prod.quantity = roundStockQty(
          (typeof prod.mainQuantity === 'number' ? Math.max(0, prod.mainQuantity) : 0) +
            prod.variants.reduce((sum, v) => sum + Number(v.quantity || 0), 0)
        );
        prod.updatedAt = new Date().toISOString();
        writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, allProducts);
      } else {
        this.adjustInventoryProductStock(saleToDelete.productId, baseToRestore);
      }

      if (prod) {
        this.addStockMovement({
          productId: prod.id,
          productName: prod.name,
          type: 'sale_delete',
          unitName: saleToDelete.unitName || getProductBaseUnit(prod),
          unitQuantity: saleToDelete.quantity,
          conversionToBase: conv,
          baseDelta: baseToRestore,
          stockBeforeBase: stockBefore,
          stockAfterBase: roundStockQty(stockBefore + baseToRestore),
          unitCostPerBase: saleToDelete.costPerBaseUnit ?? getCostPerBaseUnit(prod),
          referenceId: saleToDelete.id,
          reason: `Deleted sale (${saleToDelete.quantity} ${saleToDelete.unitName || getProductBaseUnit(prod)})`,
          date: new Date().toISOString().slice(0, 10),
        });
      }
    }
    const filtered = sales.filter((s) => s.id !== id);
    writeToStorage(STORAGE_KEYS.INVENTORY_SALES, filtered);
    this.removeSyncedStaffSaleBySource('sale', id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
  },

  updateInventorySale(id: string, updates: Partial<InventorySale>): boolean {
    const sales = readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []);
    const index = sales.findIndex((s) => s.id === id);
    if (index === -1) return false;
    const oldSale = sales[index];
    const oldConv = oldSale.conversionToBase && oldSale.conversionToBase > 0 ? oldSale.conversionToBase : 1;
    const oldBase = oldSale.baseUnitsDeducted !== undefined && oldSale.baseUnitsDeducted > 0
      ? roundStockQty(oldSale.baseUnitsDeducted)
      : toBaseUnits(oldSale.quantity, oldConv);

    const newQty = updates.quantity !== undefined ? updates.quantity : oldSale.quantity;
    const newConv = updates.conversionToBase !== undefined && updates.conversionToBase > 0
      ? updates.conversionToBase
      : oldConv;
    const newBase = updates.baseUnitsDeducted !== undefined
      ? roundStockQty(updates.baseUnitsDeducted)
      : toBaseUnits(newQty, newConv);

    let costPerBase = updates.costPerBaseUnit !== undefined
      ? updates.costPerBaseUnit
      : oldSale.costPerBaseUnit !== undefined
        ? oldSale.costPerBaseUnit
        : roundCurrency((oldSale.costPrice || 0) / oldConv);

    const newPrice = updates.sellingPrice !== undefined ? updates.sellingPrice : oldSale.sellingPrice;
    const totalPrice = roundCurrency(newQty * newPrice);
    let totalCost = roundCurrency(newBase * costPerBase);
    let profit = roundCurrency(totalPrice - totalCost);

    const baseDiff = roundStockQty(newBase - oldBase);
    let remainingStock = oldSale.remainingStock;
    let updatedAllocations = oldSale.batchAllocations ? oldSale.batchAllocations.map((a) => ({ ...a })) : undefined;

    if (Math.abs(baseDiff) >= 1e-6 && oldSale.productId) {
      const allProducts = this._getRawInventoryProducts();
      const prod = allProducts.find((p) => p.id === oldSale.productId);
      const settings = this.getSettings();
      const warnDays = settings.expiryWarningDays ?? 90;
      const critDays = settings.expiryCriticalDays ?? 30;
      const allowNeg = Boolean(settings.allowNegativeInventory || prod?.allowNegativeStock);
      const activeVarId = updates.variantId ?? oldSale.variantId;
      const matchedVariant = prod && activeVarId && Array.isArray(prod.variants)
        ? prod.variants.find((v) => v.id === activeVarId)
        : undefined;
      if (matchedVariant) {
        const allowVarNeg = allowNeg || Boolean(matchedVariant.allowNegativeStock);
        const rawVarAfter = roundStockQty((matchedVariant.quantity || 0) - baseDiff);
        if (baseDiff > 0 && !allowVarNeg && rawVarAfter < -1e-6) {
          return false;
        }
        matchedVariant.quantity = allowVarNeg ? rawVarAfter : Math.max(0, rawVarAfter);
        matchedVariant.updatedAt = new Date().toISOString();
      }

      if (prod && Array.isArray(prod.batches) && prod.batches.length > 0) {
        const stockBefore = roundStockQty(prod.quantity || 0);
        const nowIso = new Date().toISOString();
        const batchMap = new Map<string, StockBatch>(prod.batches.map((b) => [b.id, b]));
        if (baseDiff > 0) {
          const usableAvail = getUnexpiredAvailableStockBase(prod, warnDays, critDays);
          if (!allowNeg && !matchedVariant && roundStockQty(usableAvail - baseDiff) < -1e-6) {
            return false;
          }
          const sellingPerBase = newBase > 0 ? totalPrice / newBase : 0;
          const fefo = allocateStockFEFO(prod, baseDiff, sellingPerBase, undefined, warnDays, critDays);
          for (const alloc of fefo.allocations) {
            const b = batchMap.get(alloc.batchId);
            if (b) {
              b.remainingQuantityBase = roundStockQty(Math.max(0, (b.remainingQuantityBase || 0) - alloc.quantityBase));
              b.updatedAt = nowIso;
            }
          }
          updatedAllocations = [...(updatedAllocations || []), ...fefo.allocations];
        } else {
          let toRestore = Math.abs(baseDiff);
          if (updatedAllocations && updatedAllocations.length > 0) {
            for (let i = updatedAllocations.length - 1; i >= 0 && toRestore > 1e-6; i--) {
              const alloc = updatedAllocations[i];
              const giveBack = Math.min(toRestore, alloc.quantityBase || toRestore);
              const b = batchMap.get(alloc.batchId);
              if (b && giveBack > 0) {
                b.remainingQuantityBase = roundStockQty((b.remainingQuantityBase || 0) + giveBack);
                b.updatedAt = nowIso;
                alloc.quantityBase = roundStockQty(Math.max(0, alloc.quantityBase - giveBack));
                alloc.totalCost = roundCurrency(alloc.quantityBase * alloc.unitCost);
                toRestore = roundStockQty(toRestore - giveBack);
              }
            }
            updatedAllocations = updatedAllocations.filter((a) => (a.quantityBase || 0) > 1e-6);
          }
          if (toRestore > 1e-6 && prod.batches.length > 0) {
            const fb = prod.batches[0];
            fb.remainingQuantityBase = roundStockQty((fb.remainingQuantityBase || 0) + toRestore);
            fb.updatedAt = nowIso;
          }
        }
        prod.quantity = matchedVariant && Array.isArray(prod.variants)
          ? roundStockQty(
              (typeof prod.mainQuantity === 'number' ? Math.max(0, prod.mainQuantity) : 0) +
                prod.variants.reduce((s, v) => s + Number(v.quantity || 0), 0)
            )
          : roundStockQty(prod.batches.reduce((s, b) => s + Number(b.remainingQuantityBase || 0), 0));
        prod.updatedAt = nowIso;
        writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, allProducts);
        remainingStock = matchedVariant ? matchedVariant.quantity : prod.quantity;
        if (baseDiff > 0) {
          this.triggerLowStockMonitor(prod);
        }

        if (updatedAllocations && updatedAllocations.length > 0) {
          const allocCost = roundCurrency(updatedAllocations.reduce((s, a) => s + a.totalCost, 0));
          const allocQty = roundStockQty(updatedAllocations.reduce((s, a) => s + a.quantityBase, 0));
          const unbatched = Math.max(0, roundStockQty(newBase - allocQty));
          totalCost = roundCurrency(allocCost + unbatched * getCostPerBaseUnit(prod));
          costPerBase = newBase > 0 ? roundUnitCost(totalCost / newBase) : costPerBase;
          profit = roundCurrency(totalPrice - totalCost);
        }

        this.addStockMovement({
          productId: prod.id,
          productName: prod.name,
          type: 'sale_edit',
          unitName: updates.unitName || oldSale.unitName || getProductBaseUnit(prod),
          unitQuantity: newQty,
          conversionToBase: newConv,
          baseDelta: roundStockQty(prod.quantity - stockBefore),
          stockBeforeBase: stockBefore,
          stockAfterBase: prod.quantity,
          unitCostPerBase: costPerBase,
          totalValue: totalPrice,
          referenceId: oldSale.id,
          reason: `Updated sale (${newQty} ${updates.unitName || oldSale.unitName || getProductBaseUnit(prod)})`,
          date: updates.date || oldSale.date,
        });
      } else if (prod && matchedVariant && Array.isArray(prod.variants)) {
        const stockBefore = roundStockQty(prod.quantity || 0);
        prod.quantity = roundStockQty(
          (typeof prod.mainQuantity === 'number' ? Math.max(0, prod.mainQuantity) : 0) +
            prod.variants.reduce((s, v) => s + Number(v.quantity || 0), 0)
        );
        prod.updatedAt = new Date().toISOString();
        writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, allProducts);
        remainingStock = matchedVariant.quantity;
        this.addStockMovement({
          productId: prod.id,
          productName: `${prod.name} (${matchedVariant.name})`,
          type: 'sale_edit',
          unitName: updates.unitName || oldSale.unitName || getProductBaseUnit(prod),
          unitQuantity: newQty,
          conversionToBase: newConv,
          baseDelta: roundStockQty(prod.quantity - stockBefore),
          stockBeforeBase: stockBefore,
          stockAfterBase: prod.quantity,
          unitCostPerBase: costPerBase,
          totalValue: totalPrice,
          referenceId: oldSale.id,
          reason: `Updated sale (${newQty} ${updates.unitName || oldSale.unitName || getProductBaseUnit(prod)})`,
          date: updates.date || oldSale.date,
        });
      } else {
        const adj = this.tryAdjustInventoryProductStock(oldSale.productId, -baseDiff);
        if (!adj.success) {
          return false;
        }
        remainingStock = adj.stockAfter;
        if (prod) {
          this.addStockMovement({
            productId: prod.id,
            productName: prod.name,
            type: 'sale_edit',
            unitName: updates.unitName || oldSale.unitName || getProductBaseUnit(prod),
            unitQuantity: newQty,
            conversionToBase: newConv,
            baseDelta: roundStockQty(adj.stockAfter - adj.stockBefore),
            stockBeforeBase: adj.stockBefore,
            stockAfterBase: adj.stockAfter,
            unitCostPerBase: costPerBase,
            totalValue: totalPrice,
            referenceId: oldSale.id,
            reason: `Updated sale (${newQty} ${updates.unitName || oldSale.unitName || getProductBaseUnit(prod)})`,
            date: updates.date || oldSale.date,
          });
        }
      }
    }

    const resolvedWorkerName =
      updates.servedByWorkerId === ''
        ? undefined
        : updates.servedByName ||
          (updates.servedByWorkerId
            ? readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []).find((w) => w.id === updates.servedByWorkerId)?.name
            : oldSale.servedByName);
    const resolvedWorkerId =
      updates.servedByWorkerId === ''
        ? undefined
        : updates.servedByWorkerId !== undefined
          ? updates.servedByWorkerId
          : oldSale.servedByWorkerId;

    const updated: InventorySale = {
      ...oldSale,
      ...updates,
      servedByWorkerId: resolvedWorkerId,
      servedByName: resolvedWorkerName,
      conversionToBase: newConv,
      baseUnitsDeducted: newBase,
      costPerBaseUnit: costPerBase,
      costPrice: roundCurrency(costPerBase * newConv),
      totalPrice,
      profit,
      batchAllocations: updatedAllocations,
      remainingStock,
    };

    sales[index] = updated;
    writeToStorage(STORAGE_KEYS.INVENTORY_SALES, sales);
    this.syncStaffSaleForInventorySale(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return true;
  },

  getInventoryExpenses(): InventoryExpense[] {
    return this.filterByBranch(readFromStorage<InventoryExpense[]>(STORAGE_KEYS.INVENTORY_EXPENSES, []));
  },

  recordInventoryExpense(expenseData: Omit<InventoryExpense, 'id' | 'createdAt'> & { skipCashRegister?: boolean }): InventoryExpense {
    const { skipCashRegister, ...cleanExpenseData } = expenseData;
    const expenses = readFromStorage<InventoryExpense[]>(STORAGE_KEYS.INVENTORY_EXPENSES, []);
    const newExpense: InventoryExpense = this.stampActiveBranch({
      ...cleanExpenseData,
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    });
    expenses.unshift(newExpense);
    writeToStorage(STORAGE_KEYS.INVENTORY_EXPENSES, expenses);
    if (!skipCashRegister && newExpense.amount > 0) {
      this.recordAutoCashRegisterEntry({
        type: 'cash_out',
        amount: newExpense.amount,
        reason: `${newExpense.title}${newExpense.category ? ` (${newExpense.category})` : ''}`,
        source: 'Expenses',
        sourceRef: `exp:${newExpense.id}`,
        paymentMethod: 'Cash',
        branchId: newExpense.branchId,
      });
    }
    return newExpense;
  },

  deleteInventoryExpense(id: string): void {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return;
    const expenses = readFromStorage<InventoryExpense[]>(STORAGE_KEYS.INVENTORY_EXPENSES, []).filter((e) => e.id !== id);
    writeToStorage(STORAGE_KEYS.INVENTORY_EXPENSES, expenses);
  },

  updateInventoryExpense(updated: InventoryExpense): boolean {
    const expenses = readFromStorage<InventoryExpense[]>(STORAGE_KEYS.INVENTORY_EXPENSES, []);
    const idx = expenses.findIndex((e) => e.id === updated.id);
    if (idx !== -1) {
      expenses[idx] = updated;
      writeToStorage(STORAGE_KEYS.INVENTORY_EXPENSES, expenses);
      return true;
    }
    return false;
  },

  getInventoryDebts(): InventoryDebt[] {
    return this.filterByBranch(readFromStorage<InventoryDebt[]>(STORAGE_KEYS.INVENTORY_DEBTS, []));
  },

  recordInventoryDebt(
    debtData: Omit<InventoryDebt, 'id' | 'createdAt' | 'status'> & {
      status?: 'unpaid' | 'paid' | 'partial';
      paidAmount?: number;
      skipCashRegister?: boolean;
    }
  ): InventoryDebt {
    const { skipCashRegister, ...cleanDebtData } = debtData;
    const debts = readFromStorage<InventoryDebt[]>(STORAGE_KEYS.INVENTORY_DEBTS, []);
    // Prevent duplicate debt records for the same facility usage record
    if (cleanDebtData.sourceFacilityUsageId) {
      const existingIdx = debts.findIndex(
        (d) => d.sourceFacilityUsageId === cleanDebtData.sourceFacilityUsageId
      );
      if (existingIdx >= 0) {
        const updatedDebt: InventoryDebt = {
          ...debts[existingIdx],
          ...cleanDebtData,
          id: debts[existingIdx].id,
          createdAt: debts[existingIdx].createdAt,
          status: cleanDebtData.status || debts[existingIdx].status,
          paidAmount: cleanDebtData.paidAmount !== undefined ? cleanDebtData.paidAmount : (debts[existingIdx].paidAmount || 0),
        };
        debts[existingIdx] = updatedDebt;
        writeToStorage(STORAGE_KEYS.INVENTORY_DEBTS, debts);
        return updatedDebt;
      }
    }
    const newDebt: InventoryDebt = this.stampActiveBranch({
      ...cleanDebtData,
      id: `debt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      status: cleanDebtData.status || 'unpaid',
      paidAmount: cleanDebtData.paidAmount || 0,
      createdAt: new Date().toISOString(),
    });
    debts.unshift(newDebt);
    writeToStorage(STORAGE_KEYS.INVENTORY_DEBTS, debts);

    if (!skipCashRegister && !newDebt.sourceFacilityUsageId && (newDebt.paidAmount || 0) > 0) {
      this.recordAutoCashRegisterEntry({
        type: 'cash_in',
        amount: Number(newDebt.paidAmount || 0),
        reason: `Debt Payment · ${newDebt.customerName} (${newDebt.productTaken})`,
        source: 'Debt Payments',
        sourceRef: `debt:${newDebt.id}:${newDebt.paidAmount}`,
        paymentMethod: 'Cash',
        partyName: newDebt.customerName,
        branchId: newDebt.branchId,
      });
    }

    // Trigger Debt Reminder Notification
    if (newDebt.amount > (newDebt.paidAmount || 0)) {
      PushNotificationService.triggerBusinessAlert({
        title: `💳 Customer Debt Recorded: ${newDebt.customerName}`,
        body: `Amount: ${newDebt.amount.toLocaleString()} due on ${newDebt.dueDate || 'due date'}. Status: ${newDebt.status.toUpperCase()}`,
        type: 'debt_reminder',
      }).catch(() => {});
    }

    return newDebt;
  },

  syncFacilityUsageFromDebt(debt: InventoryDebt, options?: { deleted?: boolean }): void {
    if (!debt) return;
    const usages = this._getRawFacilityUsages();
    const idx = usages.findIndex(
      (u) =>
        (debt.sourceFacilityUsageId && u.id === debt.sourceFacilityUsageId) ||
        (u.debtId && u.debtId === debt.id)
    );
    if (idx < 0) return;

    const current = usages[idx];
    const nowIso = new Date().toISOString();
    const actorCtx = this.getActiveActorContext();

    if (options?.deleted) {
      const nextUsage: FacilityUsageRecord = {
        ...current,
        debtId: undefined,
        updatedAt: nowIso,
      };
      usages[idx] = nextUsage;
      writeToStorage(STORAGE_KEYS.FACILITY_USAGES, usages);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      }
      return;
    }

    const prevStatus = current.paymentStatus;
    if (debt.status === 'paid') {
      // Create or reuse exactly 1 InventorySale so facility revenue & Paid Users update immediately without duplicates
      const unitLabel =
        current.pricingMethod === 'per_hour'
          ? 'hr'
          : current.pricingMethod === 'per_person'
          ? 'person'
          : 'session';
      const rawSales = readFromStorage<InventorySale[]>(STORAGE_KEYS.INVENTORY_SALES, []);
      const existingSale = rawSales.find(
        (s) =>
          (current.salesTransactionId && s.id === current.salesTransactionId) ||
          s.sourceFacilityUsageId === current.id
      );
      const settledSale =
        existingSale ||
        this.recordCompletedOrderSale({
          skipStockAdjustment: true,
          productName: `${current.facilityName} · Facility Service`,
          quantity: current.unitsCount || 1,
          unitName: unitLabel,
          costPrice: 0,
          sellingPrice: current.unitPrice,
          totalPrice: current.totalAmount,
          profit: current.totalAmount,
          customerName: current.customerName,
          servedByWorkerId: current.assignedWorkerId || current.registeredByWorkerId,
          servedByName: current.assignedWorkerName || current.registeredByName,
          date: (debt.settledAt || nowIso).slice(0, 10),
          sourceFacilityUsageId: current.id,
          sourceFacilityId: current.facilityId,
          sourceFacilityName: current.facilityName,
        });

      const actEntry: FacilityActivityEntry = {
        id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        at: nowIso,
        action: 'debt_settled',
        summary: `${actorCtx.actorName} settled facility debt for ${current.customerName} (${current.facilityName})`,
        actorId: actorCtx.actorId,
        actorName: actorCtx.actorName,
        actorRole: actorCtx.actorRole,
        previousStatus: prevStatus,
        newStatus: 'paid',
        amountDelta: roundCurrency(Math.max(0, current.totalAmount - (current.amountPaid || 0))),
      };
      const updatedUsage: FacilityUsageRecord = {
        ...current,
        paymentStatus: 'paid',
        amountPaid: current.totalAmount,
        paidAt: debt.settledAt || nowIso,
        paymentProcessedByWorkerId: actorCtx.actorId,
        paymentProcessedByName: actorCtx.actorName,
        salesRecorded: true,
        salesTransactionId: settledSale.id,
        debtId: debt.id,
        updatedAt: nowIso,
        activityHistory:
          prevStatus === 'paid'
            ? current.activityHistory || []
            : [...(current.activityHistory || []), actEntry],
      };
      usages[idx] = updatedUsage;
      writeToStorage(STORAGE_KEYS.FACILITY_USAGES, usages);
      if (StorageService.getAuthSession()?.sessionToken) {
        void CloudflareService.saveFacilityUsageToD1(updatedUsage).catch(() => {});
      }
    } else {
      // Unpaid or incomplete partial debt must NEVER count as received facility revenue
      const linkedSales = this.getInventorySales().filter(
        (s) =>
          (current.salesTransactionId && s.id === current.salesTransactionId) ||
          s.sourceFacilityUsageId === current.id
      );
      for (const s of linkedSales) {
        this.deleteInventorySale(s.id, false);
      }

      const nextStatus = debt.status === 'partial' ? 'partial' : 'unpaid';
      const nextPaid =
        nextStatus === 'partial'
          ? Math.min(current.totalAmount, roundCurrency(Number(debt.paidAmount || 0)))
          : 0;
      const actEntry: FacilityActivityEntry = {
        id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        at: nowIso,
        action: nextStatus === 'partial' ? 'payment_recorded' : 'payment_reverted',
        summary:
          nextStatus === 'partial'
            ? `${actorCtx.actorName} recorded partial facility debt payment (${nextPaid.toLocaleString()})`
            : `${actorCtx.actorName} marked facility debt as unpaid (${current.facilityName})`,
        actorId: actorCtx.actorId,
        actorName: actorCtx.actorName,
        actorRole: actorCtx.actorRole,
        previousStatus: prevStatus,
        newStatus: nextStatus,
      };
      const updatedUsage: FacilityUsageRecord = {
        ...current,
        paymentStatus: nextStatus,
        amountPaid: nextPaid,
        paidAt: undefined,
        salesRecorded: false,
        salesTransactionId: undefined,
        debtId: debt.id,
        updatedAt: nowIso,
        activityHistory:
          prevStatus === nextStatus && current.amountPaid === nextPaid
            ? current.activityHistory || []
            : [...(current.activityHistory || []), actEntry],
      };
      usages[idx] = updatedUsage;
      writeToStorage(STORAGE_KEYS.FACILITY_USAGES, usages);
      if (StorageService.getAuthSession()?.sessionToken) {
        void CloudflareService.saveFacilityUsageToD1(updatedUsage).catch(() => {});
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
  },

  updateInventoryDebt(id: string, updates: Partial<InventoryDebt>, skipFacilitySync = false, skipCashRegister = false): boolean {
    const debts = readFromStorage<InventoryDebt[]>(STORAGE_KEYS.INVENTORY_DEBTS, []);
    const idx = debts.findIndex((d) => d.id === id);
    if (idx === -1) return false;
    const prevPaid = Number(debts[idx].paidAmount || 0);
    debts[idx] = { ...debts[idx], ...updates };
    const nextPaid = Number(debts[idx].paidAmount || 0);
    const deltaPaid = roundCurrency(nextPaid - prevPaid);
    const ok = writeToStorage(STORAGE_KEYS.INVENTORY_DEBTS, debts);
    if (ok && !skipFacilitySync) {
      this.syncFacilityUsageFromDebt(debts[idx]);
    }
    if (ok && !skipCashRegister && !debts[idx].sourceFacilityUsageId && deltaPaid > 0) {
      this.recordAutoCashRegisterEntry({
        type: 'cash_in',
        amount: deltaPaid,
        reason: `Debt Payment · ${debts[idx].customerName} (${debts[idx].productTaken})`,
        source: 'Debt Payments',
        sourceRef: `debt:${debts[idx].id}:${nextPaid}`,
        paymentMethod: 'Cash',
        partyName: debts[idx].customerName,
        branchId: debts[idx].branchId,
      });
    }
    return ok;
  },

  deleteInventoryDebt(id: string, skipFacilitySync = false): void {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return;
    const allDebts = readFromStorage<InventoryDebt[]>(STORAGE_KEYS.INVENTORY_DEBTS, []);
    const target = allDebts.find((d) => d.id === id);
    const debts = allDebts.filter((d) => d.id !== id);
    writeToStorage(STORAGE_KEYS.INVENTORY_DEBTS, debts);
    if (target && !skipFacilitySync) {
      this.syncFacilityUsageFromDebt(target, { deleted: true });
    }
  },

  markInventoryDebtPaid(id: string, paidAmount?: number, skipFacilitySync = false, skipCashRegister = false): void {
    const debts = readFromStorage<InventoryDebt[]>(STORAGE_KEYS.INVENTORY_DEBTS, []);
    const debt = debts.find((d) => d.id === id);
    if (debt) {
      const prevPaid = Number(debt.paidAmount || 0);
      if (paidAmount !== undefined && paidAmount < debt.amount) {
        debt.status = 'partial';
        debt.paidAmount = paidAmount;
      } else {
        debt.status = 'paid';
        debt.paidAmount = debt.amount;
        debt.settledAt = new Date().toISOString();
      }
      const nextPaid = Number(debt.paidAmount || 0);
      const deltaPaid = roundCurrency(nextPaid - prevPaid);
      writeToStorage(STORAGE_KEYS.INVENTORY_DEBTS, debts);
      if (!skipFacilitySync) {
        this.syncFacilityUsageFromDebt(debt);
      }
      if (!skipCashRegister && !debt.sourceFacilityUsageId && deltaPaid > 0) {
        this.recordAutoCashRegisterEntry({
          type: 'cash_in',
          amount: deltaPaid,
          reason: `Debt Payment · ${debt.customerName} (${debt.productTaken})`,
          source: 'Debt Payments',
          sourceRef: `debt:${debt.id}:${nextPaid}`,
          paymentMethod: 'Cash',
          partyName: debt.customerName,
          branchId: debt.branchId,
        });
      }
    }
  },

  getInventoryStats() {
    const products = this.getInventoryProducts();
    const sales = this.getInventorySales();
    const expenses = this.getInventoryExpenses();

    let totalUnits = 0;
    let totalStockValue = 0;
    let totalCostValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of products) {
      const val = getProductStockValuation(p);
      totalUnits = roundStockQty(totalUnits + val.baseQty);
      totalStockValue = roundCurrency(totalStockValue + val.totalRetailValue);
      totalCostValue = roundCurrency(totalCostValue + val.totalCostValue);
      if (val.baseQty <= 0) {
        outOfStockCount++;
      } else if (isProductLowStock(p, val.baseQty)) {
        lowStockCount++;
      }
    }

    let totalSalesAmount = 0;
    let totalNetProfit = 0;
    for (const s of sales) {
      totalSalesAmount += s.totalPrice;
      totalNetProfit += s.profit;
    }

    let totalExpensesAmount = 0;
    for (const e of expenses) {
      totalExpensesAmount += e.amount;
    }
    totalNetProfit -= totalExpensesAmount;

    // Today's sales
    const todayStr = new Date().toISOString().split('T')[0];
    let todaySalesAmount = 0;
    let todaySalesCount = 0;
    for (const s of sales) {
      if (s.date === todayStr || s.createdAt.startsWith(todayStr)) {
        todaySalesAmount += s.totalPrice;
        todaySalesCount++;
      }
    }

    return {
      totalProducts: products.length,
      totalUnits,
      totalStockValue,
      totalCostValue,
      lowStockCount,
      outOfStockCount,
      totalSalesAmount,
      totalExpensesAmount,
      totalNetProfit,
      todaySalesAmount,
      todaySalesCount,
    };
  },

  getShoppingListItems(): ShoppingListItem[] {
    return this.filterByBranch(readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []));
  },

  getShoppingList(): ShoppingListItem[] {
    return this.getShoppingListItems();
  },

  addShoppingListItem(itemData: Omit<ShoppingListItem, 'id' | 'createdAt' | 'checked'> & { checked?: boolean }): ShoppingListItem {
    const items = readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []);
    const newItem: ShoppingListItem = this.stampActiveBranch({
      ...itemData,
      id: `shop-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      checked: itemData.checked || false,
      createdAt: new Date().toISOString(),
    });
    items.push(newItem); // Keep normal order (append to end of list)
    writeToStorage(STORAGE_KEYS.SHOPPING_LIST, items);
    return newItem;
  },

  updateShoppingListItem(id: string, updates: Partial<ShoppingListItem>): boolean {
    const items = readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []);
    const idx = items.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    items[idx] = { ...items[idx], ...updates };
    return writeToStorage(STORAGE_KEYS.SHOPPING_LIST, items);
  },

  deleteShoppingListItem(id: string): void {
    const items = readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []).filter((item) => item.id !== id);
    writeToStorage(STORAGE_KEYS.SHOPPING_LIST, items);
  },

  clearCheckedShoppingListItems(): void {
    const branchIds = new Set(this.getShoppingListItems().filter((i) => i.checked).map((i) => i.id));
    const items = readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []).filter((item) => !branchIds.has(item.id));
    writeToStorage(STORAGE_KEYS.SHOPPING_LIST, items);
  },

  clearAllShoppingListItems(): void {
    const branchIds = new Set(this.getShoppingListItems().map((i) => i.id));
    const remaining = readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []).filter((item) => !branchIds.has(item.id));
    writeToStorage(STORAGE_KEYS.SHOPPING_LIST, remaining);
  },

  getShoppingCategories(): ShoppingCategory[] {
    return this.filterByBranch(readFromStorage<ShoppingCategory[]>(STORAGE_KEYS.SHOPPING_CATEGORIES, []));
  },

  addShoppingCategory(name: string, color?: string): ShoppingCategory {
    const cats = readFromStorage<ShoppingCategory[]>(STORAGE_KEYS.SHOPPING_CATEGORIES, []);
    const newCat: ShoppingCategory = this.stampActiveBranch({
      id: `cat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: name.trim(),
      color: color || '#64748b',
      createdAt: new Date().toISOString(),
    });
    cats.push(newCat);
    writeToStorage(STORAGE_KEYS.SHOPPING_CATEGORIES, cats);
    return newCat;
  },

  deleteShoppingCategory(id: string): void {
    const cats = readFromStorage<ShoppingCategory[]>(STORAGE_KEYS.SHOPPING_CATEGORIES, []).filter((cat) => cat.id !== id);
    writeToStorage(STORAGE_KEYS.SHOPPING_CATEGORIES, cats);

    // Re-assign items in deleted category to undefined or empty string
    const items = readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []).map((item) => {
      if (item.categoryId === id) {
        const { categoryId, ...rest } = item;
        return rest as any;
      }
      return item;
    });
    writeToStorage(STORAGE_KEYS.SHOPPING_LIST, items);
  },

  getShoppingFolders(): ShoppingFolder[] {
    const raw = readFromStorage<ShoppingFolder[]>(STORAGE_KEYS.SHOPPING_FOLDERS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  addShoppingFolder(name: string, notes?: string, color?: string): ShoppingFolder {
    const folders = readFromStorage<ShoppingFolder[]>(STORAGE_KEYS.SHOPPING_FOLDERS, []);
    const now = new Date().toISOString();
    const folder: ShoppingFolder = this.stampActiveBranch({
      id: `sfold-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: name.trim(),
      notes: notes?.trim() || undefined,
      color: color || '#0284c7',
      createdAt: now,
      updatedAt: now,
    });
    const next = [folder, ...folders];
    writeToStorage(STORAGE_KEYS.SHOPPING_FOLDERS, next);
    this.logActivity({
      module: 'Shopping List',
      action: 'added',
      summary: `Created shopping folder "${folder.name}"`,
    });
    return folder;
  },

  updateShoppingFolder(id: string, updates: Partial<ShoppingFolder>): boolean {
    const folders = readFromStorage<ShoppingFolder[]>(STORAGE_KEYS.SHOPPING_FOLDERS, []);
    const idx = folders.findIndex((f) => f.id === id);
    if (idx === -1) return false;
    folders[idx] = { ...folders[idx], ...updates, updatedAt: new Date().toISOString() };
    return writeToStorage(STORAGE_KEYS.SHOPPING_FOLDERS, folders);
  },

  deleteShoppingFolder(id: string, deleteItemsInside = false): void {
    const rawFolders = readFromStorage<ShoppingFolder[]>(STORAGE_KEYS.SHOPPING_FOLDERS, []);
    const target = rawFolders.find((f) => f.id === id);
    const folders = rawFolders.filter((f) => f.id !== id);
    writeToStorage(STORAGE_KEYS.SHOPPING_FOLDERS, folders);

    const items = readFromStorage<ShoppingListItem[]>(STORAGE_KEYS.SHOPPING_LIST, []);
    if (deleteItemsInside) {
      writeToStorage(
        STORAGE_KEYS.SHOPPING_LIST,
        items.filter((item) => item.folderId !== id)
      );
    } else {
      const cleaned = items.map((item) => {
        if (item.folderId === id) {
          const { folderId, ...rest } = item;
          return rest as ShoppingListItem;
        }
        return item;
      });
      writeToStorage(STORAGE_KEYS.SHOPPING_LIST, cleaned);
    }
    if (target) {
      this.logActivity({
        module: 'Shopping List',
        action: 'deleted',
        summary: `Deleted shopping folder "${target.name}"`,
      });
    }
  },

  getProductCategories(): ProductCategory[] {
    return this.filterByBranch(readFromStorage<ProductCategory[]>(STORAGE_KEYS.PRODUCT_CATEGORIES, []));
  },

  addProductCategory(name: string, color?: string, parentCategoryId?: string): ProductCategory {
    const cats = readFromStorage<ProductCategory[]>(STORAGE_KEYS.PRODUCT_CATEGORIES, []);
    const cleanParent = typeof parentCategoryId === 'string' && parentCategoryId.trim() ? parentCategoryId.trim() : undefined;
    const newCat: ProductCategory = this.stampActiveBranch({
      id: `pcat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: name.trim(),
      color: color || '#64748b',
      ...(cleanParent ? { parentCategoryId: cleanParent } : {}),
      createdAt: new Date().toISOString(),
    });
    cats.push(newCat);
    writeToStorage(STORAGE_KEYS.PRODUCT_CATEGORIES, cats);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return newCat;
  },

  updateProductCategory(updated: ProductCategory): ProductCategory | null {
    const cats = readFromStorage<ProductCategory[]>(STORAGE_KEYS.PRODUCT_CATEGORIES, []);
    const idx = cats.findIndex((c) => c.id === updated.id);
    if (idx < 0) return null;
    const cleanParent =
      updated.parentCategoryId && updated.parentCategoryId !== updated.id
        ? updated.parentCategoryId.trim() || undefined
        : undefined;
    const nextCat: ProductCategory = {
      ...cats[idx],
      ...updated,
      parentCategoryId: cleanParent,
    };
    cats[idx] = nextCat;
    writeToStorage(STORAGE_KEYS.PRODUCT_CATEGORIES, cats);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return nextCat;
  },

  deleteProductCategory(id: string): void {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return;
    const existingCats = readFromStorage<ProductCategory[]>(STORAGE_KEYS.PRODUCT_CATEGORIES, []);
    const target = existingCats.find((c) => c.id === id);
    const fallbackParent = target?.parentCategoryId;
    const cats = existingCats
      .filter((cat) => cat.id !== id)
      .map((cat) =>
        cat.parentCategoryId === id
          ? { ...cat, parentCategoryId: fallbackParent || undefined }
          : cat
      );
    writeToStorage(STORAGE_KEYS.PRODUCT_CATEGORIES, cats);

    // Re-assign products in deleted category to uncategorized
    const products = this._getRawInventoryProducts().map((prod) => {
      if (prod.categoryId === id) {
        const { categoryId, ...rest } = prod;
        return rest as any;
      }
      return prod;
    });
    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
  },

  // Save in-progress draft to recover if user accidentally closes app
  saveDraft(draft: Partial<Receipt>): void {
    writeToStorage(STORAGE_KEYS.DRAFT, draft);
  },

  getDraft(): Partial<Receipt> | null {
    return readFromStorage<Partial<Receipt> | null>(STORAGE_KEYS.DRAFT, null);
  },

  clearDraft(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.DRAFT);
    } catch {
      // ignore
    }
  },

  // --- CUSTOMER MANAGEMENT (LocalStorage Only) ---
  getCustomers(): Customer[] {
    return this.filterByBranch(readFromStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []));
  },

  saveCustomers(customers: Customer[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.CUSTOMERS, customers);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  addCustomer(customer: Omit<Customer, 'id' | 'createdAt'>): Customer {
    const customers = readFromStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
    const newCustomer: Customer = this.stampActiveBranch({
      ...customer,
      id: `cust-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    });
    customers.unshift(newCustomer);
    writeToStorage(STORAGE_KEYS.CUSTOMERS, customers);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return newCustomer;
  },

  updateCustomer(id: string, updates: Partial<Customer>): boolean {
    const customers = readFromStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
    const index = customers.findIndex((c) => c.id === id);
    if (index === -1) return false;
    customers[index] = { ...customers[index], ...updates };
    const ok = writeToStorage(STORAGE_KEYS.CUSTOMERS, customers);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  deleteCustomer(id: string): boolean {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return false;
    const customers = readFromStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
    const filtered = customers.filter((c) => c.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.CUSTOMERS, filtered);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  syncStudentParentToCustomers(params: {
    studentName: string;
    studentClass?: string;
    parentName?: string;
    parentPhone?: string;
  }): void {
    const pName = (params.parentName || '').trim();
    const pPhone = (params.parentPhone || '').trim();
    const stuName = (params.studentName || '').trim();
    const stuClass = (params.studentClass || '').trim();
    if (!pName && !pPhone) return;

    const customers = readFromStorage<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
    const normPhone = (val: string) => val.replace(/\D/g, '').slice(-9);
    const targetDigits = normPhone(pPhone);

    const existingIndex = customers.findIndex((c) => {
      if (targetDigits.length >= 7 && normPhone(c.contact || '') === targetDigits) return true;
      if (pName && c.name.trim().toLowerCase() === pName.toLowerCase()) return true;
      return false;
    });

    const studentTag = stuClass ? `${stuName} (${stuClass})` : stuName;

    if (existingIndex >= 0) {
      const existing = customers[existingIndex];
      const existingNotes = (existing.notes || '').trim();
      let nextNotes = existingNotes;
      if (stuName && !existingNotes.toLowerCase().includes(stuName.toLowerCase())) {
        nextNotes = existingNotes ? `${existingNotes} · Student: ${studentTag}` : `Parent of ${studentTag}`;
      }
      customers[existingIndex] = {
        ...existing,
        name: pName || existing.name,
        contact: pPhone || existing.contact,
        notes: nextNotes || existing.notes,
      };
      writeToStorage(STORAGE_KEYS.CUSTOMERS, customers);
    } else {
      const newParent: Customer = this.stampActiveBranch({
        id: `cust-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: pName || `Parent of ${stuName}`,
        contact: pPhone || '',
        location: stuClass ? `Class: ${stuClass}` : undefined,
        notes: stuName ? `Parent of ${studentTag}` : undefined,
        createdAt: new Date().toISOString(),
      });
      customers.unshift(newParent);
      writeToStorage(STORAGE_KEYS.CUSTOMERS, customers);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
  },

  // --- AGENT MANAGEMENT (LocalStorage Only) ---
  getAgents(): BusinessAgent[] {
    return this.filterByBranch(readFromStorage<BusinessAgent[]>(STORAGE_KEYS.AGENTS, []));
  },

  saveAgents(agents: BusinessAgent[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.AGENTS, agents);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  addAgent(agent: Omit<BusinessAgent, 'id' | 'createdAt'>): BusinessAgent {
    const agents = readFromStorage<BusinessAgent[]>(STORAGE_KEYS.AGENTS, []);
    const newAgent: BusinessAgent = this.stampActiveBranch({
      ...agent,
      id: `agent-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    });
    agents.unshift(newAgent);
    writeToStorage(STORAGE_KEYS.AGENTS, agents);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return newAgent;
  },

  updateAgent(id: string, updates: Partial<BusinessAgent>): boolean {
    const agents = readFromStorage<BusinessAgent[]>(STORAGE_KEYS.AGENTS, []);
    const index = agents.findIndex((a) => a.id === id);
    if (index === -1) return false;
    agents[index] = { ...agents[index], ...updates };
    const ok = writeToStorage(STORAGE_KEYS.AGENTS, agents);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  deleteAgent(id: string): boolean {
    const agents = readFromStorage<BusinessAgent[]>(STORAGE_KEYS.AGENTS, []);
    const filtered = agents.filter((a) => a.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.AGENTS, filtered);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  // --- AGENT LEDGER / STOCK & PAYMENT RECORDS ---
  getAgentLedger(agentId?: string): AgentLedgerRecord[] {
    const records = this.filterByBranch(readFromStorage<AgentLedgerRecord[]>(STORAGE_KEYS.AGENT_LEDGER, []));
    if (!agentId) return records;
    return records.filter((r) => r.agentId === agentId);
  },

  addAgentLedgerRecord(record: Omit<AgentLedgerRecord, 'id' | 'createdAt'>): AgentLedgerRecord {
    const records = readFromStorage<AgentLedgerRecord[]>(STORAGE_KEYS.AGENT_LEDGER, []);
    const newRecord: AgentLedgerRecord = this.stampActiveBranch({
      ...record,
      id: `agledger-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    });
    records.unshift(newRecord);
    writeToStorage(STORAGE_KEYS.AGENT_LEDGER, records);
    return newRecord;
  },

  updateAgentLedgerRecord(id: string, updates: Partial<AgentLedgerRecord>): boolean {
    const records = readFromStorage<AgentLedgerRecord[]>(STORAGE_KEYS.AGENT_LEDGER, []);
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return false;
    records[index] = { ...records[index], ...updates };
    return writeToStorage(STORAGE_KEYS.AGENT_LEDGER, records);
  },

  deleteAgentLedgerRecord(id: string): boolean {
    const records = readFromStorage<AgentLedgerRecord[]>(STORAGE_KEYS.AGENT_LEDGER, []);
    const filtered = records.filter((r) => r.id !== id);
    return writeToStorage(STORAGE_KEYS.AGENT_LEDGER, filtered);
  },

  // --- WORKER / STAFF MANAGEMENT (LocalStorage Only) ---
  getWorkers(): BusinessWorker[] {
    return this.filterByBranch(readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []));
  },

  saveWorkers(incoming: BusinessWorker[]): boolean {
    const existing = readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []);
    const existingMap = new Map(existing.map((w) => [w.id, w]));
    const authUser = this.getAuthUser();
    const hasKeys = (obj: any): boolean =>
      Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);
    const pickPermObj = (incObj: any, prevObj: any, authFallback?: any) => {
      if (hasKeys(incObj)) return { ...incObj };
      if (hasKeys(prevObj)) return { ...prevObj };
      if (hasKeys(authFallback)) return { ...authFallback };
      return undefined;
    };

    const merged = incoming.map((rawInc) => {
      const inc = rawInc as any;
      const prev = existingMap.get(inc.id) as any;
      const isSelfWorker = Boolean(authUser?.isWorkerSession && authUser.workerId === inc.id);
      const orderPermissions = pickPermObj(
        inc.orderPermissions,
        prev?.orderPermissions,
        isSelfWorker ? authUser?.workerPermissions : undefined
      );
      const allowedPages = pickPermObj(
        inc.allowedPages,
        prev?.allowedPages,
        isSelfWorker ? authUser?.allowedPages : undefined
      );
      const qrPermissions = pickPermObj(
        inc.qrPermissions,
        prev?.qrPermissions,
        isSelfWorker ? authUser?.qrPermissions : undefined
      );
      const guestPermissions = pickPermObj(
        inc.guestPermissions,
        prev?.guestPermissions,
        isSelfWorker ? authUser?.guestPermissions : undefined
      );
      return {
        ...(prev || {}),
        ...inc,
        phone: inc.phone || prev?.phone || '',
        salary: typeof inc.salary === 'number' && inc.salary > 0 ? inc.salary : (prev?.salary ?? inc.salary ?? 0),
        ...(orderPermissions ? { orderPermissions } : {}),
        ...(allowedPages ? { allowedPages } : {}),
        ...(qrPermissions ? { qrPermissions } : {}),
        ...(guestPermissions ? { guestPermissions } : {}),
      };
    });
    const incomingIds = new Set(incoming.map((w) => w.id));
    for (const p of existing) {
      if (!incomingIds.has(p.id)) {
        merged.push(p);
      }
    }
    const ok = writeToStorage(STORAGE_KEYS.WORKERS, merged);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  addWorker(worker: Omit<BusinessWorker, 'id' | 'createdAt'>): BusinessWorker {
    const workers = readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []);
    const newWorker: BusinessWorker = this.stampActiveBranch({
      ...worker,
      id: `worker-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    });
    workers.unshift(newWorker);
    writeToStorage(STORAGE_KEYS.WORKERS, workers);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return newWorker;
  },

  updateWorker(id: string, updates: Partial<BusinessWorker>): boolean {
    const workers = readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []);
    const index = workers.findIndex((w) => w.id === id);
    if (index === -1) return false;
    workers[index] = { ...workers[index], ...updates };
    const ok = writeToStorage(STORAGE_KEYS.WORKERS, workers);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  deleteWorker(id: string): boolean {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return false;
    const workers = readFromStorage<BusinessWorker[]>(STORAGE_KEYS.WORKERS, []);
    const filtered = workers.filter((w) => w.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.WORKERS, filtered);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  // --- STAFF ATTENDANCE MANAGEMENT ---
  getStaffAttendance(workerId?: string): StaffAttendanceRecord[] {
    const records = readFromStorage<StaffAttendanceRecord[]>(STORAGE_KEYS.STAFF_ATTENDANCE, []);
    if (workerId) {
      return records.filter((r) => r.workerId === workerId);
    }
    return records;
  },

  saveStaffAttendance(records: StaffAttendanceRecord[]): boolean {
    return writeToStorage(STORAGE_KEYS.STAFF_ATTENDANCE, records);
  },

  addStaffAttendance(record: Omit<StaffAttendanceRecord, 'id' | 'createdAt'>): StaffAttendanceRecord {
    const records = this.getStaffAttendance();
    const newRecord: StaffAttendanceRecord = {
      ...record,
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    records.unshift(newRecord);
    writeToStorage(STORAGE_KEYS.STAFF_ATTENDANCE, records);

    // Trigger notification
    const workerName = this.getWorkers().find((w) => w.id === record.workerId)?.name || 'Staff Member';
    PushNotificationService.triggerBusinessAlert({
      title: `👤 Staff Check-in: ${workerName}`,
      body: `Status: ${record.status.toUpperCase()} (${record.date})`,
      type: 'staff',
    }).catch(() => {});

    return newRecord;
  },

  updateStaffAttendance(id: string, updates: Partial<StaffAttendanceRecord>): boolean {
    const records = this.getStaffAttendance();
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return false;
    records[index] = { ...records[index], ...updates };
    return writeToStorage(STORAGE_KEYS.STAFF_ATTENDANCE, records);
  },

  deleteStaffAttendance(id: string): boolean {
    const records = this.getStaffAttendance();
    const filtered = records.filter((r) => r.id !== id);
    return writeToStorage(STORAGE_KEYS.STAFF_ATTENDANCE, filtered);
  },

  // --- STAFF LOSSES MANAGEMENT ---
  getStaffLosses(workerId?: string): StaffLossRecord[] {
    const records = readFromStorage<StaffLossRecord[]>(STORAGE_KEYS.STAFF_LOSSES, []);
    if (workerId) {
      return records.filter((r) => r.workerId === workerId);
    }
    return records;
  },

  saveStaffLosses(records: StaffLossRecord[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.STAFF_LOSSES, records);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return ok;
  },

  addStaffLoss(record: Omit<StaffLossRecord, 'id' | 'createdAt'>): StaffLossRecord {
    const records = this.getStaffLosses();
    const newRecord: StaffLossRecord = {
      ...record,
      id: `loss-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    records.unshift(newRecord);
    writeToStorage(STORAGE_KEYS.STAFF_LOSSES, records);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return newRecord;
  },

  updateStaffLoss(id: string, updates: Partial<StaffLossRecord>): boolean {
    const records = this.getStaffLosses();
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return false;
    records[index] = { ...records[index], ...updates };
    const ok = writeToStorage(STORAGE_KEYS.STAFF_LOSSES, records);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return ok;
  },

  deleteStaffLoss(id: string): boolean {
    const records = this.getStaffLosses();
    const filtered = records.filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.STAFF_LOSSES, filtered);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return ok;
  },

  // --- STAFF SALES MANAGEMENT ---
  getStaffSales(workerId?: string): StaffSaleRecord[] {
    const records = readFromStorage<StaffSaleRecord[]>(STORAGE_KEYS.STAFF_SALES, []);
    if (workerId) {
      return records.filter((r) => r.workerId === workerId);
    }
    return records;
  },

  saveStaffSales(records: StaffSaleRecord[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.STAFF_SALES, records);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return ok;
  },

  addStaffSale(record: Omit<StaffSaleRecord, 'id' | 'createdAt'>): StaffSaleRecord {
    const records = this.getStaffSales();
    const newRecord: StaffSaleRecord = {
      ...record,
      id: `ssale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    records.unshift(newRecord);
    writeToStorage(STORAGE_KEYS.STAFF_SALES, records);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return newRecord;
  },

  updateStaffSale(id: string, updates: Partial<StaffSaleRecord>): boolean {
    const records = this.getStaffSales();
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return false;
    records[index] = { ...records[index], ...updates };
    const ok = writeToStorage(STORAGE_KEYS.STAFF_SALES, records);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return ok;
  },

  syncStaffSaleForInventorySale(sale: InventorySale): void {
    const records = this.getStaffSales();
    const existingIdx = records.findIndex((r) => r.sourceSaleId === sale.id);

    if (!sale.servedByWorkerId) {
      if (existingIdx >= 0) {
        const filtered = records.filter((r) => r.sourceSaleId !== sale.id);
        writeToStorage(STORAGE_KEYS.STAFF_SALES, filtered);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
        }
      }
      return;
    }

    const itemLabel =
      sale.quantity > 1
        ? `${sale.quantity}${sale.unitName ? ` ${sale.unitName}` : 'x'} ${sale.productName}`
        : sale.productName;
    const saleDate = (sale.date || sale.createdAt || new Date().toISOString()).slice(0, 10);

    if (existingIdx >= 0) {
      records[existingIdx] = {
        ...records[existingIdx],
        workerId: sale.servedByWorkerId,
        date: saleDate,
        itemSold: itemLabel,
        item: sale.productName,
        amount: sale.totalPrice,
        customerName: sale.customerName,
      };
      writeToStorage(STORAGE_KEYS.STAFF_SALES, records);
    } else {
      const newRecord: StaffSaleRecord = {
        id: `ssale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        workerId: sale.servedByWorkerId,
        date: saleDate,
        itemSold: itemLabel,
        item: sale.productName,
        amount: sale.totalPrice,
        customerName: sale.customerName,
        notes: 'Recorded via Sales',
        sourceSaleId: sale.id,
        createdAt: sale.createdAt || new Date().toISOString(),
      };
      records.unshift(newRecord);
      writeToStorage(STORAGE_KEYS.STAFF_SALES, records);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
  },

  syncStaffSaleForReceipt(receipt: Receipt): void {
    if (receipt.documentType === 'quotation') return;
    const records = this.getStaffSales();
    const existingIdx = records.findIndex((r) => r.sourceReceiptId === receipt.id);

    if (!receipt.servedByWorkerId) {
      if (existingIdx >= 0) {
        const filtered = records.filter((r) => r.sourceReceiptId !== receipt.id);
        writeToStorage(STORAGE_KEYS.STAFF_SALES, filtered);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
        }
      }
      return;
    }

    const docLabel = receipt.documentType === 'invoice' ? 'Invoice' : 'Receipt';
    const itemSummary =
      (receipt.items || [])
        .map((it) => `${it.quantity}${it.unitName ? ` ${it.unitName}` : 'x'} ${it.name}`)
        .filter(Boolean)
        .join(', ') || `${docLabel} #${receipt.receiptNumber}`;
    const saleDate = (receipt.createdAt || new Date().toISOString()).slice(0, 10);

    if (existingIdx >= 0) {
      records[existingIdx] = {
        ...records[existingIdx],
        workerId: receipt.servedByWorkerId,
        date: saleDate,
        itemSold: itemSummary,
        item: itemSummary,
        amount: receipt.total,
        customerName: receipt.customerName,
        notes: `${docLabel} #${receipt.receiptNumber}`,
      };
      writeToStorage(STORAGE_KEYS.STAFF_SALES, records);
    } else {
      const newRecord: StaffSaleRecord = {
        id: `ssale-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        workerId: receipt.servedByWorkerId,
        date: saleDate,
        itemSold: itemSummary,
        item: itemSummary,
        amount: receipt.total,
        customerName: receipt.customerName,
        notes: `${docLabel} #${receipt.receiptNumber}`,
        sourceReceiptId: receipt.id,
        createdAt: receipt.createdAt || new Date().toISOString(),
      };
      records.unshift(newRecord);
      writeToStorage(STORAGE_KEYS.STAFF_SALES, records);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
  },

  removeSyncedStaffSaleBySource(sourceType: 'sale' | 'receipt', sourceId: string): void {
    const records = this.getStaffSales();
    const filtered = records.filter((r) =>
      sourceType === 'sale' ? r.sourceSaleId !== sourceId : r.sourceReceiptId !== sourceId
    );
    if (filtered.length !== records.length) {
      writeToStorage(STORAGE_KEYS.STAFF_SALES, filtered);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
      }
    }
  },

  deleteStaffSale(id: string): boolean {
    const adminAccess = this.getActiveAdminAccess();
    if (adminAccess.isAssignedAdmin && !adminAccess.permissions.delete) return false;
    const records = this.getStaffSales();
    const target = records.find((r) => r.id === id);
    const filtered = records.filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.STAFF_SALES, filtered);
    if (ok && target?.sourceSaleId) {
      const sales = this.getInventorySales();
      const sIdx = sales.findIndex((s) => s.id === target.sourceSaleId);
      if (sIdx >= 0) {
        sales[sIdx] = {
          ...sales[sIdx],
          servedByWorkerId: undefined,
          servedByName: undefined,
        };
        writeToStorage(STORAGE_KEYS.INVENTORY_SALES, sales);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
        }
      }
    }
    return ok;
  },

  // --- STAFF INCIDENTS & MISTAKES MANAGEMENT ---
  getStaffIncidents(workerId?: string): StaffIncidentRecord[] {
    const records = readFromStorage<StaffIncidentRecord[]>(STORAGE_KEYS.STAFF_INCIDENTS, []);
    if (workerId) {
      return records.filter((r) => r.workerId === workerId);
    }
    return records;
  },

  saveStaffIncidents(records: StaffIncidentRecord[]): boolean {
    return writeToStorage(STORAGE_KEYS.STAFF_INCIDENTS, records);
  },

  addStaffIncident(record: Omit<StaffIncidentRecord, 'id' | 'createdAt'>): StaffIncidentRecord {
    const records = this.getStaffIncidents();
    const newRecord: StaffIncidentRecord = {
      ...record,
      id: `inc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    records.unshift(newRecord);
    writeToStorage(STORAGE_KEYS.STAFF_INCIDENTS, records);

    // Trigger Staff Incident Notification
    const workerName = this.getWorkers().find((w) => w.id === record.workerId)?.name || 'Staff Member';
    PushNotificationService.triggerBusinessAlert({
      title: `🚨 Staff Incident: ${record.title || record.type}`,
      body: `Staff: ${workerName} | Type: ${record.type} | ${record.notes || 'Logged in manager system.'}`,
      type: 'staff',
    }).catch(() => {});

    return newRecord;
  },

  updateStaffIncident(id: string, updates: Partial<StaffIncidentRecord>): boolean {
    const records = this.getStaffIncidents();
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return false;
    records[index] = { ...records[index], ...updates };
    return writeToStorage(STORAGE_KEYS.STAFF_INCIDENTS, records);
  },

  deleteStaffIncident(id: string): boolean {
    const records = this.getStaffIncidents();
    const filtered = records.filter((r) => r.id !== id);
    return writeToStorage(STORAGE_KEYS.STAFF_INCIDENTS, filtered);
  },

  // --- STAFF CLASSES, SUBJECTS & DUTIES (SCHOOL STAFF) ---
  getStaffDuties(workerId?: string): StaffDutyRecord[] {
    const records = readFromStorage<StaffDutyRecord[]>(STORAGE_KEYS.STAFF_DUTIES, []);
    if (workerId) {
      return records.filter((r) => r.workerId === workerId);
    }
    return records;
  },

  addStaffDuty(record: Omit<StaffDutyRecord, 'id' | 'createdAt'>): StaffDutyRecord {
    const records = this.getStaffDuties();
    const newRecord: StaffDutyRecord = {
      ...record,
      id: `sduty-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    records.unshift(newRecord);
    writeToStorage(STORAGE_KEYS.STAFF_DUTIES, records);
    return newRecord;
  },

  updateStaffDuty(id: string, updates: Partial<StaffDutyRecord>): boolean {
    const records = this.getStaffDuties();
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return false;
    records[index] = { ...records[index], ...updates };
    return writeToStorage(STORAGE_KEYS.STAFF_DUTIES, records);
  },

  deleteStaffDuty(id: string): boolean {
    const records = this.getStaffDuties();
    const filtered = records.filter((r) => r.id !== id);
    return writeToStorage(STORAGE_KEYS.STAFF_DUTIES, filtered);
  },

  // --- STAFF SALARY & ADVANCE PAYMENTS ---
  getStaffSalaryPayments(workerId?: string): StaffSalaryPaymentRecord[] {
    const records = readFromStorage<StaffSalaryPaymentRecord[]>(STORAGE_KEYS.STAFF_SALARY_PAYMENTS, []);
    if (workerId) {
      return records.filter((r) => r.workerId === workerId);
    }
    return records;
  },

  addStaffSalaryPayment(record: Omit<StaffSalaryPaymentRecord, 'id' | 'createdAt'>): StaffSalaryPaymentRecord {
    const records = this.getStaffSalaryPayments();
    const newRecord: StaffSalaryPaymentRecord = {
      ...record,
      id: `spay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    records.unshift(newRecord);
    writeToStorage(STORAGE_KEYS.STAFF_SALARY_PAYMENTS, records);
    if (newRecord.amount > 0) {
      const workerName = this.getWorkers().find((w) => w.id === newRecord.workerId)?.name;
      this.recordAutoCashRegisterEntry({
        type: 'cash_out',
        amount: newRecord.amount,
        reason: `Staff ${newRecord.type === 'advance' ? 'Advance' : 'Salary'}${workerName ? ` · ${workerName}` : ''}${newRecord.notes ? ` (${newRecord.notes})` : ''}`,
        source: 'Staff Payroll',
        sourceRef: `spay-staff:${newRecord.id}`,
        paymentMethod: 'Cash',
        partyName: workerName,
      });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return newRecord;
  },

  deleteStaffSalaryPayment(id: string): boolean {
    const records = this.getStaffSalaryPayments();
    const filtered = records.filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.STAFF_SALARY_PAYMENTS, filtered);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    }
    return ok;
  },

  // --- SCHOOL TERMS CONFIGURATION, ARCHIVES & ACTIVE FILTER ---
  getSchoolTerms(): SchoolTermConfig[] {
    const currentYear = String(new Date().getFullYear());
    const defaults: SchoolTermConfig[] = [
      { id: 'term1', name: 'Term 1', academicYear: currentYear, startDate: '', endDate: '', status: 'planned' },
      { id: 'term2', name: 'Term 2', academicYear: currentYear, startDate: '', endDate: '', status: 'planned' },
      { id: 'term3', name: 'Term 3', academicYear: currentYear, startDate: '', endDate: '', status: 'planned' },
    ];
    const normalizeYear = (yr?: string, start?: string, end?: string, created?: string): string => {
      for (const candidate of [yr, start, end, created]) {
        const match = candidate ? String(candidate).match(/\b(19\d{2}|20\d{2}|21\d{2})\b/) : null;
        if (match) {
          const n = Number(match[1]);
          if (n >= 1990 && n <= 2100) return String(n);
        }
      }
      return currentYear;
    };
    const saved = readFromStorage<SchoolTermConfig[]>(STORAGE_KEYS.SCHOOL_TERMS, []);
    if (!Array.isArray(saved) || saved.length === 0) return defaults;
    const validSaved = saved.filter((s) => s && typeof s.id === 'string' && s.id.trim().length > 0);
    if (validSaved.length === 0) return defaults;
    return validSaved.map((s) => ({
      startDate: '',
      endDate: '',
      status: s.status || 'planned',
      ...s,
      academicYear: normalizeYear(s.academicYear, s.startDate, s.endDate, s.createdAt),
    }));
  },

  saveSchoolTerms(terms: SchoolTermConfig[]): boolean {
    const currentYear = String(new Date().getFullYear());
    const normalized = terms.map((t) => {
      let canonical = currentYear;
      for (const candidate of [t.academicYear, t.startDate, t.endDate, t.createdAt]) {
        const match = candidate ? String(candidate).match(/\b(19\d{2}|20\d{2}|21\d{2})\b/) : null;
        if (match) {
          const n = Number(match[1]);
          if (n >= 1990 && n <= 2100) {
            canonical = String(n);
            break;
          }
        }
      }
      return {
        ...t,
        academicYear: canonical,
      };
    });
    const ok = writeToStorage(STORAGE_KEYS.SCHOOL_TERMS, normalized);
    if (ok) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_school_terms_changed'));
        window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
      }
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return ok;
  },

  getActiveSchoolTerm(): SchoolTermFilterId {
    const raw = readFromStorage<string>(STORAGE_KEYS.ACTIVE_SCHOOL_TERM, 'all');
    if (!raw || raw === 'all') return 'all';
    const terms = this.getSchoolTerms();
    if (terms.some((t) => t.id === raw)) return raw;
    return 'all';
  },

  setActiveSchoolTerm(termId: SchoolTermFilterId): void {
    writeToStorage(STORAGE_KEYS.ACTIVE_SCHOOL_TERM, termId);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_school_terms_changed'));
    }
  },

  getSchoolTermArchives(): SchoolTermArchive[] {
    const list = readFromStorage<SchoolTermArchive[]>(STORAGE_KEYS.SCHOOL_TERM_ARCHIVES, []);
    return Array.isArray(list) ? list : [];
  },

  saveSchoolTermArchive(archive: SchoolTermArchive): boolean {
    const existing = this.getSchoolTermArchives();
    const idx = existing.findIndex((a) => a.id === archive.id || a.termId === archive.termId);
    const next = idx >= 0
      ? existing.map((a, i) => (i === idx ? archive : a))
      : [archive, ...existing];
    return this.saveSchoolTermArchives(next);
  },

  saveSchoolTermArchives(archives: SchoolTermArchive[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.SCHOOL_TERM_ARCHIVES, archives);
    if (ok) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_school_terms_changed'));
        window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
      }
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return ok;
  },

  deleteSchoolTermArchive(archiveId: string): boolean {
    const next = this.getSchoolTermArchives().filter((a) => a.id !== archiveId);
    return this.saveSchoolTermArchives(next);
  },

  // ==================== QR CODE HOSTED PAGES (DIGITAL MENUS & BUSINESS SHOWCASES) ====================

  getHostedQRPages(): QRCodeHostedPage[] {
    const profile = this.getProfile();
    const createDefault = (): QRCodeHostedPage => ({
      id: `qr-${Date.now().toString(36)}`,
      title: profile.name || '',
      tagline: profile.description || '',
      description: '',
      pageType: 'menu',
      accentColor: '#059669',
      theme: 'emerald',
      phone: profile.phone || '',
      whatsapp: profile.whatsapp || profile.phone || '',
      email: profile.email || '',
      address: profile.address || '',
      googleMapsUrl: '',
      wifiName: '',
      wifiPassword: '',
      openingHours: '',
      currency: profile.currency || 'UGX',
      announcement: '',
      allowWhatsAppOrdering: true,
      socialLinks: {
        instagram: '',
        facebook: '',
        website: profile.website || '',
      },
      photos: [],
      menuCategories: ['All'],
      menuItems: [],
      qrDarkColor: '#000000',
      qrEyeColor: '#000000',
      qrLightColor: '#ffffff',
      qrBoxBgColor: '#ffffff',
      qrBoxBorderColor: '#e2e8f0',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    try {
      const data = localStorage.getItem(resolveBranchScopedKey(STORAGE_KEYS.QR_HOSTED_PAGES));
      if (!data) {
        const initial = createDefault();
        try {
          writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, [initial]);
        } catch {}
        return [initial];
      }

      let parsed: QRCodeHostedPage[] = [];
      try {
        parsed = JSON.parse(data) as QRCodeHostedPage[];
      } catch {
        parsed = [];
      }

      if (!Array.isArray(parsed) || parsed.length === 0) {
        const initial = createDefault();
        try {
          writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, [initial]);
        } catch {}
        return [initial];
      }

      // Business QR Pages only: strictly filter out any event, website, social or hub pages
      const businessPages = parsed.filter(
        (p) =>
          p &&
          typeof p === 'object' &&
          !p.id.startsWith('event-') &&
          !p.id.startsWith('events-hub-') &&
          !p.id.startsWith('room-') &&
          !p.id.startsWith('rooms-hub-') &&
          !p.id.startsWith('test-event-') &&
          !p.id.startsWith('web-') &&
          !p.id.startsWith('social-')
      );

      if (businessPages.length === 0) {
        const initial = createDefault();
        try {
          writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, [initial]);
        } catch {}
        return [initial];
      }

      // Clean out any legacy auto-copied stock inventory products (`prod-...`) from Business QR Digital Items
      let cleanedAnyStockItems = false;
      const cleanedBusinessPages = businessPages.map((p) => {
        if (!Array.isArray(p.menuItems)) return p;
        const filteredMenu = p.menuItems.filter((item) => !String(item?.id || '').startsWith('prod-'));
        if (filteredMenu.length === p.menuItems.length) return p;
        cleanedAnyStockItems = true;
        const cleanedCats = Array.isArray(p.menuCategories)
          ? p.menuCategories.filter((c) => !(c === 'Items' && !filteredMenu.some((m) => m.category === 'Items')))
          : ['All'];
        return {
          ...p,
          menuItems: filteredMenu,
          menuCategories: cleanedCats.length > 0 ? cleanedCats : ['All'],
        };
      });

      if (businessPages.length !== parsed.length || cleanedAnyStockItems) {
        try {
          writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, cleanedBusinessPages);
        } catch {}
      }
      return cleanedBusinessPages;
    } catch {
      const initial = createDefault();
      return [initial];
    }
  },

  getHostedQRPage(id: string): QRCodeHostedPage | undefined {
    const pages = this.getHostedQRPages();
    const cleanId = (id || '').trim();
    const found = pages.find(
      (p) =>
        p.id === cleanId ||
        `business-${p.id}` === cleanId ||
        p.id.replace(/^qr-/, 'business-') === cleanId
    );
    if (found) return found;

    if (
      cleanId.startsWith('business-hub-') ||
      cleanId === 'business-latest' ||
      cleanId === 'default' ||
      cleanId === 'latest'
    ) {
      if (pages.length > 0) return pages[0];
    }

    try {
      const business = this.getProfile();
      // 1. Websites & Apps Hub or Single Website Link
      if (
        id.startsWith('websites-hub') ||
        id.startsWith('web-hub') ||
        id.startsWith('website') ||
        id.startsWith('web-') ||
        id === 'websites' ||
        id === 'websites-hub-all' ||
        id.includes('websites-hub') ||
        id.includes('web-hub')
      ) {
        const websites = this.getWebsitesQrItems();
        return QRHostingService.convertWebsitesHubToHostedPage(websites, business);
      }

      // 2. Socials Hub or Single Social Link
      if (
        id.startsWith('socials-hub') ||
        id.startsWith('social-hub') ||
        id.startsWith('social') ||
        id.startsWith('social-') ||
        id === 'socials' ||
        id === 'socials-hub-all' ||
        id.includes('socials-hub') ||
        id.includes('social-hub')
      ) {
        const socials = this.getSocialsQrItems();
        return QRHostingService.convertSocialsHubToHostedPage(socials, business);
      }

      // 3. Events Hub or Single Event
      const events = this.getEventsQrItems();
      if (
        id.startsWith('events-hub') ||
        id.startsWith('event-hub') ||
        id === 'events' ||
        id === 'events-hub-all' ||
        id.includes('events-hub')
      ) {
        return QRHostingService.convertEventsHubToHostedPage(events, business);
      }
      const foundEvt = events.find((e) => e.id === id);
      if (foundEvt) {
        return QRHostingService.convertEventToHostedPage(foundEvt, business);
      }
      if (id.startsWith('event-')) {
        return QRHostingService.convertEventsHubToHostedPage(events, business);
      }

      // 4. Rooms & Prices Hub or Single Room
      const rooms = this.getRoomsQrItems();
      if (
        id.startsWith('rooms-hub') ||
        id.startsWith('room-hub') ||
        id === 'rooms' ||
        id === 'rooms-hub-all' ||
        id.includes('rooms-hub')
      ) {
        return QRHostingService.convertRoomsHubToHostedPage(rooms, business);
      }
      const foundRoom = rooms.find((r) => r.id === id);
      if (foundRoom) {
        return QRHostingService.convertRoomToHostedPage(foundRoom, business);
      }
      if (id.startsWith('room-')) {
        return QRHostingService.convertRoomsHubToHostedPage(rooms, business);
      }
    } catch {}
    return undefined;
  },

  getAllHostedPagesForSync(): QRCodeHostedPage[] {
    const businessPages = this.getHostedQRPages();
    try {
      const events = this.getEventsQrItems();
      const rooms = this.getRoomsQrItems();
      const websites = this.getWebsitesQrItems();
      const socials = this.getSocialsQrItems();
      const business = this.getProfile();
      const eventPages = events.map((e) => QRHostingService.convertEventToHostedPage(e, business));
      const roomPages = rooms.map((r) => QRHostingService.convertRoomToHostedPage(r, business));
      return [
        ...businessPages,
        ...eventPages,
        ...(events.length > 0 ? [QRHostingService.convertEventsHubToHostedPage(events, business)] : []),
        ...roomPages,
        ...(rooms.length > 0 ? [QRHostingService.convertRoomsHubToHostedPage(rooms, business)] : []),
        ...(websites.length > 0 ? [QRHostingService.convertWebsitesHubToHostedPage(websites, business)] : []),
        ...(socials.length > 0 ? [QRHostingService.convertSocialsHubToHostedPage(socials, business)] : []),
      ];
    } catch {
      return businessPages;
    }
  },

  saveHostedQRPagesLocalOnly(pages: QRCodeHostedPage[]): boolean {
    const businessPages = pages.filter(
      (p) =>
        !p.id.startsWith('event-') &&
        !p.id.startsWith('events-hub-') &&
        !p.id.startsWith('room-') &&
        !p.id.startsWith('rooms-hub-') &&
        !p.id.startsWith('websites-hub-') &&
        !p.id.startsWith('socials-hub-') &&
        !p.id.startsWith('test-event-') &&
        !p.id.startsWith('web-') &&
        !p.id.startsWith('social-')
    );
    return writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, businessPages);
  },

  saveHostedQRPages(pages: QRCodeHostedPage[]): boolean {
    const businessPages = pages.filter(
      (p) =>
        !p.id.startsWith('event-') &&
        !p.id.startsWith('events-hub-') &&
        !p.id.startsWith('room-') &&
        !p.id.startsWith('rooms-hub-') &&
        !p.id.startsWith('websites-hub-') &&
        !p.id.startsWith('socials-hub-') &&
        !p.id.startsWith('test-event-') &&
        !p.id.startsWith('web-') &&
        !p.id.startsWith('social-')
    );
    const success = writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, businessPages);
    if (success) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return success;
  },

  saveHostedQRPage(page: QRCodeHostedPage, options?: { immediate?: boolean }): boolean {
    if (
      page.id.startsWith('event-') ||
      page.id.startsWith('events-hub-') ||
      page.id.startsWith('room-') ||
      page.id.startsWith('rooms-hub-') ||
      page.id.startsWith('websites-hub-') ||
      page.id.startsWith('socials-hub-') ||
      page.id.startsWith('test-event-') ||
      page.id.startsWith('web-') ||
      page.id.startsWith('social-')
    ) {
      // Special QR page - sync directly to Cloudflare
      CloudflareService.saveSingleQrPage(page, undefined, options).catch(() => {});
      return true;
    }
    const pages = this.getHostedQRPages();
    const index = pages.findIndex((p) => p.id === page.id);
    let updatedPage = { ...page, updatedAt: new Date().toISOString() };
    if (index >= 0) {
      pages[index] = updatedPage;
    } else {
      updatedPage.createdAt = updatedPage.createdAt || new Date().toISOString();
      pages.push(updatedPage);
    }
    const success = writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, pages);

    // Clear stale deletion tombstones for any live URLs present on this saved page (e.g. re-uploaded menu_main.webp or logo.webp)
    if (success) {
      if (updatedPage.coverImage) this.unmarkQrAssetDeleted(updatedPage.coverImage);
      if (updatedPage.logo) this.unmarkQrAssetDeleted(updatedPage.logo);
      if (Array.isArray(updatedPage.photos)) {
        updatedPage.photos.forEach((ph) => ph?.url && this.unmarkQrAssetDeleted(ph.url));
      }
      if (Array.isArray(updatedPage.menuImages)) {
        updatedPage.menuImages.forEach((mi) => {
          if (mi?.url) this.unmarkQrAssetDeleted(mi.url);
          if (Array.isArray(mi?.pageUrls)) {
            mi.pageUrls.forEach((pu) => pu && this.unmarkQrAssetDeleted(pu));
          }
        });
      }
      if (Array.isArray(updatedPage.menuItems)) {
        updatedPage.menuItems.forEach((it) => it?.photoUrl && this.unmarkQrAssetDeleted(it.photoUrl));
      }
      if (Array.isArray(updatedPage.customPages)) {
        updatedPage.customPages.forEach((cp) => cp?.imageUrl && this.unmarkQrAssetDeleted(cp.imageUrl));
      }
      if (Array.isArray(updatedPage.staffMembers)) {
        updatedPage.staffMembers.forEach((st) => st?.photoUrl && this.unmarkQrAssetDeleted(st.photoUrl));
      }

      const pageId = updatedPage.id;
      const uploadPromises: Promise<any>[] = [];
      let replacedAnyDataUri = false;

      // 1. Cover Image
      if (updatedPage.coverImage && updatedPage.coverImage.startsWith('data:image/')) {
        const rawData = updatedPage.coverImage;
        const mime = rawData.slice(5, rawData.indexOf(';')) || 'image/jpeg';
        const ext = mime.split('/')[1] || 'jpeg';
        const dedupeKey = `${pageId}::cover::${rawData.length}::${rawData.slice(0, 64)}`;
        uploadPromises.push(
          uploadQrDataUriDeduped(dedupeKey, {
            data: rawData,
            filename: `qr_cover_${pageId}_${Date.now()}.${ext}`,
            mimeType: mime,
            folder: 'photos',
          }).then((url) => {
            if (url) {
              const currentPages = this.getHostedQRPages();
              const pIdx = currentPages.findIndex((p) => p.id === pageId);
              if (pIdx >= 0 && currentPages[pIdx].coverImage === rawData) {
                currentPages[pIdx].coverImage = url;
                writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, currentPages);
                replacedAnyDataUri = true;
              }
            }
          })
        );
      }

      // 2. Business Logo
      if (updatedPage.logo && updatedPage.logo.startsWith('data:image/')) {
        const rawData = updatedPage.logo;
        const mime = rawData.slice(5, rawData.indexOf(';')) || 'image/png';
        const ext = mime.split('/')[1] || 'png';
        const dedupeKey = `${pageId}::logo::${rawData.length}::${rawData.slice(0, 64)}`;
        uploadPromises.push(
          uploadQrDataUriDeduped(dedupeKey, {
            data: rawData,
            filename: `qr_logo_${pageId}_${Date.now()}.${ext}`,
            mimeType: mime,
            folder: 'photos',
          }).then((url) => {
            if (url) {
              const currentPages = this.getHostedQRPages();
              const pIdx = currentPages.findIndex((p) => p.id === pageId);
              if (pIdx >= 0 && currentPages[pIdx].logo === rawData) {
                currentPages[pIdx].logo = url;
                writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, currentPages);
                replacedAnyDataUri = true;
              }
            }
          })
        );
      }

      // 3. Gallery Photos
      if (Array.isArray(updatedPage.photos)) {
        updatedPage.photos.forEach((photo, photoIndex) => {
          if (photo.url && photo.url.startsWith('data:image/')) {
            const rawData = photo.url;
            const photoId = photo.id;
            const mime = rawData.slice(5, rawData.indexOf(';')) || 'image/jpeg';
            const ext = mime.split('/')[1] || 'jpeg';
            const dedupeKey = `${pageId}::photo::${photoId || photoIndex}::${rawData.length}::${rawData.slice(0, 64)}`;
            uploadPromises.push(
              uploadQrDataUriDeduped(dedupeKey, {
                data: rawData,
                filename: `qr_photo_${pageId}_${photoId || photoIndex}_${Date.now()}.${ext}`,
                mimeType: mime,
                folder: 'photos',
              }).then((url) => {
                if (url) {
                  const currentPages = this.getHostedQRPages();
                  const pIdx = currentPages.findIndex((p) => p.id === pageId);
                  const targetIdx = pIdx >= 0 && Array.isArray(currentPages[pIdx].photos)
                    ? currentPages[pIdx].photos.findIndex((p) => (photoId ? p.id === photoId : false) || p.url === rawData)
                    : -1;
                  if (pIdx >= 0 && targetIdx >= 0) {
                    currentPages[pIdx].photos[targetIdx].url = url;
                    writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, currentPages);
                    replacedAnyDataUri = true;
                  }
                }
              })
            );
          }
        });
      }

      // 4. Menu / Catalog Item Photos
      if (Array.isArray(updatedPage.menuItems)) {
        updatedPage.menuItems.forEach((item, itemIndex) => {
          if (item.photoUrl && item.photoUrl.startsWith('data:image/')) {
            const rawData = item.photoUrl;
            const itemId = item.id;
            const mime = rawData.slice(5, rawData.indexOf(';')) || 'image/jpeg';
            const ext = mime.split('/')[1] || 'jpeg';
            const dedupeKey = `${pageId}::item::${itemId || itemIndex}::${rawData.length}::${rawData.slice(0, 64)}`;
            uploadPromises.push(
              uploadQrDataUriDeduped(dedupeKey, {
                data: rawData,
                filename: `qr_item_${pageId}_${itemId || itemIndex}_${Date.now()}.${ext}`,
                mimeType: mime,
                folder: 'photos',
              }).then((url) => {
                if (url) {
                  const currentPages = this.getHostedQRPages();
                  const pIdx = currentPages.findIndex((p) => p.id === pageId);
                  const targetIdx = pIdx >= 0 && Array.isArray(currentPages[pIdx].menuItems)
                    ? currentPages[pIdx].menuItems.findIndex((it) => (itemId ? it.id === itemId : false) || it.photoUrl === rawData)
                    : -1;
                  if (pIdx >= 0 && targetIdx >= 0) {
                    currentPages[pIdx].menuItems[targetIdx].photoUrl = url;
                    writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, currentPages);
                    replacedAnyDataUri = true;
                  }
                }
              })
            );
          }
        });
      }

      // 5. Custom Page Banner Photos
      if (Array.isArray(updatedPage.customPages)) {
        updatedPage.customPages.forEach((cp, cpIndex) => {
          if (cp?.imageUrl && cp.imageUrl.startsWith('data:image/')) {
            const rawData = cp.imageUrl;
            const cpId = cp.id;
            const mime = rawData.slice(5, rawData.indexOf(';')) || 'image/jpeg';
            const ext = mime.split('/')[1] || 'jpeg';
            const dedupeKey = `${pageId}::cpage::${cpId || cpIndex}::${rawData.length}::${rawData.slice(0, 64)}`;
            uploadPromises.push(
              uploadQrDataUriDeduped(dedupeKey, {
                data: rawData,
                filename: `qr_page_${pageId}_${cpId || cpIndex}_${Date.now()}.${ext}`,
                mimeType: mime,
                folder: 'photos',
              }).then((url) => {
                if (url) {
                  const currentPages = this.getHostedQRPages();
                  const pIdx = currentPages.findIndex((p) => p.id === pageId);
                  const targetIdx = pIdx >= 0 && Array.isArray(currentPages[pIdx].customPages)
                    ? currentPages[pIdx].customPages!.findIndex((x) => (cpId ? x.id === cpId : false) || x.imageUrl === rawData)
                    : -1;
                  if (pIdx >= 0 && targetIdx >= 0) {
                    currentPages[pIdx].customPages![targetIdx].imageUrl = url;
                    writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, currentPages);
                    replacedAnyDataUri = true;
                  }
                }
              })
            );
          }
        });
      }

      // 6. Staff Member Photos
      if (Array.isArray(updatedPage.staffMembers)) {
        updatedPage.staffMembers.forEach((st, stIndex) => {
          if (st?.photoUrl && st.photoUrl.startsWith('data:image/')) {
            const rawData = st.photoUrl;
            const stId = st.id;
            const mime = rawData.slice(5, rawData.indexOf(';')) || 'image/jpeg';
            const ext = mime.split('/')[1] || 'jpeg';
            const dedupeKey = `${pageId}::staff::${stId || stIndex}::${rawData.length}::${rawData.slice(0, 64)}`;
            uploadPromises.push(
              uploadQrDataUriDeduped(dedupeKey, {
                data: rawData,
                filename: `qr_staff_${pageId}_${stId || stIndex}_${Date.now()}.${ext}`,
                mimeType: mime,
                folder: 'photos',
              }).then((url) => {
                if (url) {
                  const currentPages = this.getHostedQRPages();
                  const pIdx = currentPages.findIndex((p) => p.id === pageId);
                  const targetIdx = pIdx >= 0 && Array.isArray(currentPages[pIdx].staffMembers)
                    ? currentPages[pIdx].staffMembers!.findIndex((x) => (stId ? x.id === stId : false) || x.photoUrl === rawData)
                    : -1;
                  if (pIdx >= 0 && targetIdx >= 0) {
                    currentPages[pIdx].staffMembers![targetIdx].photoUrl = url;
                    writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, currentPages);
                    replacedAnyDataUri = true;
                  }
                }
              })
            );
          }
        });
      }

      if (uploadPromises.length > 0) {
        Promise.all(uploadPromises).then(() => {
          if (replacedAnyDataUri && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
          }
          const fresh = this.getHostedQRPage(pageId) || updatedPage;
          CloudflareService.saveSingleQrPage(fresh, undefined, { immediate: true }).catch(() => {});
          CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
        }).catch(() => {});
      } else {
        CloudflareService.saveSingleQrPage(updatedPage, undefined, options).catch(() => {});
        CloudflareService.syncAllToCloudflare(undefined, options).catch(() => {});
      }
    }

    return success;
  },

  deleteHostedQRPage(id: string): boolean {
    const pages = this.getHostedQRPages();
    const filtered = pages.filter((p) => p.id !== id);
    const success = writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, filtered);
    if (success) {
      CloudflareService.deleteHostedQrPage(id).catch(() => {});
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return success;
  },

  // --- WEBSITES / APPS QR ITEMS ---
  getDeletedWebsiteIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_WEBSITES_QR, []);
    return Array.isArray(raw) ? raw : [];
  },

  addDeletedWebsiteId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedWebsiteIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      current.push(clean);
      writeToStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, current.slice(-500));
    }
  },

  removeDeletedWebsiteId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const next = this.getDeletedWebsiteIds().filter((x) => String(x).trim().toLowerCase() !== clean);
    writeToStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, next);
  },

  getWebsitesQrItems(): WebsiteAppQrItem[] {
    const raw = readFromStorage<WebsiteAppQrItem[]>(STORAGE_KEYS.WEBSITES_QR, []);
    const deletedSet = new Set(this.getDeletedWebsiteIds().map((x) => String(x).trim().toLowerCase()));
    return (raw || []).filter(
      (item) =>
        item &&
        item.id &&
        !deletedSet.has(String(item.id).trim().toLowerCase()) &&
        item.id !== 'web-default-1' &&
        !item.id.includes('default') &&
        !item.id.includes('sample') &&
        !item.title?.toLowerCase().includes('sample')
    );
  },

  saveWebsitesQrItems(items: WebsiteAppQrItem[]): boolean {
    if (Array.isArray(items) && items.length > 0) {
      const activeIds = new Set(items.map((it) => String(it?.id || '').trim().toLowerCase()).filter(Boolean));
      const remainingDeleted = this.getDeletedWebsiteIds().filter(
        (id) => !activeIds.has(String(id).trim().toLowerCase())
      );
      writeToStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, remainingDeleted);
    }
    const success = writeToStorage(STORAGE_KEYS.WEBSITES_QR, items);
    if (success) {
      try {
        const business = this.getProfile();
        QRHostingService.syncAllWebsitesPages(items, business).catch(() => {});
      } catch {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
    }
    return success;
  },

  // --- SOCIALS QR ITEMS ---
  getSocialsQrItems(): SocialQrItem[] {
    const raw = readFromStorage<SocialQrItem[]>(STORAGE_KEYS.SOCIALS_QR, []);
    return (raw || []).filter(
      (item) =>
        item &&
        item.id !== 'social-wa-1' &&
        item.id !== 'social-ig-1' &&
        !item.id.includes('default') &&
        !item.id.includes('sample') &&
        !item.title?.toLowerCase().includes('sample')
    );
  },

  saveSocialsQrItems(items: SocialQrItem[]): boolean {
    const success = writeToStorage(STORAGE_KEYS.SOCIALS_QR, items);
    if (success) {
      try {
        const business = this.getProfile();
        QRHostingService.syncAllSocialsPages(items, business).catch(() => {});
      } catch {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
    }
    return success;
  },

  // --- DELETED BUSINESS QR ASSETS ---
  getDeletedQrAssetKeys(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_QR_ASSETS, []);
    return Array.isArray(raw) ? raw : [];
  },

  markQrAssetDeleted(urlOrKey?: string): void {
    if (!urlOrKey || typeof urlOrKey !== 'string') return;
    const norm = normalizeQrAssetKey(urlOrKey).toLowerCase();
    if (!norm) return;
    const current = this.getDeletedQrAssetKeys().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(norm)) {
      current.push(norm);
      writeToStorage(STORAGE_KEYS.DELETED_QR_ASSETS, current.slice(-200));
    }
  },

  unmarkQrAssetDeleted(urlOrKey?: string): void {
    if (!urlOrKey || typeof urlOrKey !== 'string') return;
    const norm = normalizeQrAssetKey(urlOrKey).toLowerCase();
    if (!norm) return;
    const current = this.getDeletedQrAssetKeys();
    const filtered = current.filter((x) => {
      const cleanX = normalizeQrAssetKey(String(x || '')).toLowerCase() || String(x || '').trim().toLowerCase();
      return cleanX !== norm;
    });
    if (filtered.length !== current.length) {
      writeToStorage(STORAGE_KEYS.DELETED_QR_ASSETS, filtered);
    }
  },

  // --- EVENTS QR ITEMS ---
  getDeletedEventIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_EVENTS_QR, []);
    return Array.isArray(raw) ? raw : [];
  },

  addDeletedEventId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedEventIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      current.push(clean);
      writeToStorage(STORAGE_KEYS.DELETED_EVENTS_QR, current.slice(-250));
    }
  },

  removeDeletedEventId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const next = this.getDeletedEventIds().filter((x) => String(x).trim().toLowerCase() !== clean);
    writeToStorage(STORAGE_KEYS.DELETED_EVENTS_QR, next);
  },

  getEventsQrItems(): EventQrItem[] {
    const raw = readFromStorage<EventQrItem[]>(STORAGE_KEYS.EVENTS_QR, []);
    const deletedSet = new Set(this.getDeletedEventIds().map((x) => String(x).trim().toLowerCase()));
    return (raw || []).filter(
      (item) =>
        item &&
        item.id &&
        !deletedSet.has(String(item.id).trim().toLowerCase()) &&
        item.id !== 'event-default-1' &&
        !item.id.includes('default') &&
        !item.id.includes('sample') &&
        !item.title?.toLowerCase().includes('sample')
    );
  },

  saveEventsQrItemsLocalOnly(items: EventQrItem[]): boolean {
    return writeToStorage(STORAGE_KEYS.EVENTS_QR, items);
  },

  saveEventsQrItems(items: EventQrItem[]): boolean {
    if (Array.isArray(items) && items.length > 0) {
      const activeIds = new Set(items.map((it) => String(it?.id || '').trim().toLowerCase()).filter(Boolean));
      const remainingDeleted = this.getDeletedEventIds().filter(
        (id) => !activeIds.has(String(id).trim().toLowerCase())
      );
      writeToStorage(STORAGE_KEYS.DELETED_EVENTS_QR, remainingDeleted);
    }
    const success = writeToStorage(STORAGE_KEYS.EVENTS_QR, items);
    if (success) {
      try {
        const business = this.getProfile();
        QRHostingService.syncAllEventsPages(items, business).catch(() => {});
      } catch {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
    }
    return success;
  },

  // --- ROOMS & PRICES QR ITEMS ---
  getDeletedRoomIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_ROOMS, []);
    return Array.isArray(raw) ? raw : [];
  },

  addDeletedRoomIds(ids: string[]): void {
    const cleaned = (ids || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
    if (cleaned.length === 0) return;
    const current = new Set(this.getDeletedRoomIds().map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
    for (const id of cleaned) current.add(id);
    writeToStorage(STORAGE_KEYS.DELETED_ROOMS, Array.from(current).slice(-500));
  },

  removeDeletedRoomIds(ids: string[]): void {
    const toRemove = new Set((ids || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
    if (toRemove.size === 0) return;
    const current = this.getDeletedRoomIds();
    const next = current.filter((x) => !toRemove.has(String(x || '').trim().toLowerCase()));
    if (next.length !== current.length) {
      writeToStorage(STORAGE_KEYS.DELETED_ROOMS, next);
    }
  },

  getRoomsQrItems(): RoomQrItem[] {
    const raw = readFromStorage<RoomQrItem[]>(STORAGE_KEYS.ROOMS_QR, []);
    const deletedSet = new Set(this.getDeletedRoomIds().map((x) => String(x || '').trim().toLowerCase()));
    return (raw || []).filter(
      (item) =>
        item &&
        item.id &&
        !deletedSet.has(String(item.id).trim().toLowerCase()) &&
        !item.id.includes('default') &&
        !item.id.includes('sample')
    );
  },

  saveRoomsQrItemsLocalOnly(items: RoomQrItem[]): boolean {
    if (Array.isArray(items) && items.length > 0) {
      this.removeDeletedRoomIds(items.map((it) => String(it?.id || '')).filter(Boolean));
    }
    return writeToStorage(STORAGE_KEYS.ROOMS_QR, items);
  },

  saveRoomsQrItems(items: RoomQrItem[]): boolean {
    if (Array.isArray(items) && items.length > 0) {
      this.removeDeletedRoomIds(items.map((it) => String(it?.id || '')).filter(Boolean));
    }
    const success = writeToStorage(STORAGE_KEYS.ROOMS_QR, items);
    if (success) {
      try {
        const business = this.getProfile();
        QRHostingService.syncAllRoomsPages(items, business).catch(() => {});
      } catch {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
    }
    return success;
  },

  // --- SECTOR-SPECIFIC WORKSPACE RECORDS ---
  getDeletedSectorRecordIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_SECTOR_RECORDS, []);
    return Array.isArray(raw) ? raw : [];
  },

  recordDeletedSectorRecordId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedSectorRecordIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      writeToStorage(STORAGE_KEYS.DELETED_SECTOR_RECORDS, [...current, clean].slice(-1000));
    }
  },

  unmarkDeletedSectorRecordId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedSectorRecordIds();
    const next = current.filter((x) => String(x).trim().toLowerCase() !== clean);
    if (next.length !== current.length) {
      writeToStorage(STORAGE_KEYS.DELETED_SECTOR_RECORDS, next);
    }
  },

  getSectorRecords(businessType?: BusinessTypeId, sectionKey?: string): SectorRecord[] {
    const all = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];
    const deletedSet = new Set(
      this.getDeletedSectorRecordIds().map((x) => String(x || '').trim().toLowerCase())
    );
    const isWholesaleRetailGroup = (bt?: BusinessTypeId) =>
      bt === 'wholesale-retail' || bt === 'wholesale' || bt === 'retail';
    return this.filterByBranch(all).filter((rec) => {
      if (!rec || !rec.id) return false;
      if (deletedSet.has(String(rec.id).trim().toLowerCase())) return false;
      if (businessType) {
        if (isWholesaleRetailGroup(businessType)) {
          if (!isWholesaleRetailGroup(rec.businessType)) return false;
        } else if (rec.businessType !== businessType) {
          return false;
        }
      }
      if (sectionKey && rec.sectionKey !== sectionKey) return false;
      return true;
    });
  },

  saveSectorRecord(record: SectorRecord): boolean {
    if (record?.id) {
      this.unmarkDeletedSectorRecordId(record.id);
    }
    const stampedRecord = this.stampActiveBranch(record);
    const all = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];
    const idx = all.findIndex((r) => r.id === stampedRecord.id);
    const prev = idx >= 0 ? all[idx] : undefined;
    const next = idx >= 0
      ? all.map((r) => (r.id === stampedRecord.id ? stampedRecord : r))
      : [stampedRecord, ...all];
    const ok = writeToStorage(STORAGE_KEYS.SECTOR_RECORDS, next);
    const targetKey = resolveBranchScopedKey(STORAGE_KEYS.SECTOR_RECORDS);
    const savedInMemory = ok || inMemoryStorageFallback.has(targetKey);
    if (savedInMemory) {
      const SCHOOL_MANAGED_SECTIONS = new Set([
        'lib_books', 'lib_loans', 'tr_vehicles', 'tr_routes', 'tr_assign',
        'bd_dorms', 'bd_rooms', 'bd_alloc', 'ml_plans', 'ml_menu', 'ml_supply',
        'ml_served', 'ml_budget', 'uf_items', 'uf_dist', 'mk_terms', 'mk_scales',
        'mk_entries', 'hl_profiles', 'hl_visits', 'hl_diagnoses', 'hl_medications',
        'hl_emergencies', 'hl_referrals', 'hl_inventory', 'hl_staff', 'hl_settings',
      ]);
      if (!SCHOOL_MANAGED_SECTIONS.has(record.sectionKey)) {
        if (record.sectionKey === 'bodaboda') {
          const prevLogs = Array.isArray(prev?.bodaLogs) ? prev!.bodaLogs : [];
          const prevMap = new Map(prevLogs.map((l) => [l.id, l]));
          const nextLogs = Array.isArray(record.bodaLogs) ? record.bodaLogs : [];
          for (const log of nextLogs) {
            const old = prevMap.get(log.id);
            if (!old) {
              if (log.type === 'payment' && log.amount > 0) {
                this.recordAutoCashRegisterEntry({
                  type: 'cash_in',
                  amount: log.amount,
                  reason: `${record.title} · ${log.title}`,
                  source: 'Boda Boda',
                  sourceRef: `boda:${log.id}`,
                  paymentMethod: record.paymentMethod || 'Cash',
                  partyName: record.partyName || record.title,
                });
              } else if (log.type === 'repair' && log.amount > 0) {
                this.recordAutoCashRegisterEntry({
                  type: 'cash_out',
                  amount: log.amount,
                  reason: `${record.title} Repair · ${log.title}`,
                  source: 'Boda Boda Repairs',
                  sourceRef: `boda:${log.id}`,
                  paymentMethod: 'Cash',
                  partyName: record.partyName || record.title,
                });
              }
            } else if (!old.settled && log.settled && log.amount > 0) {
              this.recordAutoCashRegisterEntry({
                type: 'cash_in',
                amount: log.amount,
                reason: `${record.title} Settled · ${log.title}`,
                source: 'Boda Boda Settlement',
                sourceRef: `boda-settle:${log.id}`,
                paymentMethod: record.paymentMethod || 'Cash',
                partyName: record.partyName || record.title,
              });
            }
          }
        } else {
          const prevPaid = prev ? Number(prev.amountPaid || 0) : 0;
          const nextPaid = Number(record.amountPaid || 0);
          const deltaPaid = roundCurrency(nextPaid - prevPaid);
          if (deltaPaid > 0) {
            const sourceMap: Record<string, string> = {
              students: 'School Fees',
              bulk_orders: 'Bulk Orders',
              preorders: 'Pre-Orders',
              bookings: 'Services & Bookings',
              trips: 'Trips & Fleet',
              tasks: 'Operations',
            };
            const srcLabel = sourceMap[record.sectionKey] || 'Sector Payments';
            this.recordAutoCashRegisterEntry({
              type: 'cash_in',
              amount: deltaPaid,
              reason: `${record.sectionKey === 'students' ? 'Student Fee: ' : ''}${record.title}${record.subtitle ? ` (${record.subtitle})` : ''}`,
              source: srcLabel,
              sourceRef: `sector:${record.id}:${nextPaid}`,
              paymentMethod: record.paymentMethod || 'Cash',
              partyName: record.partyName || record.title,
            });
          }
        }
      }
      if (!ok) {
        emitAutoCloudSyncIfNeeded(STORAGE_KEYS.SECTOR_RECORDS);
      }
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return ok;
  },

  deleteSectorRecord(id: string): boolean {
    this.recordDeletedSectorRecordId(id);
    const all = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];
    const next = all.filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.SECTOR_RECORDS, next);
    const targetKey = resolveBranchScopedKey(STORAGE_KEYS.SECTOR_RECORDS);
    if (ok || inMemoryStorageFallback.has(targetKey)) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    return ok;
  },

  // --- HOSPITALITY GUEST MANAGEMENT (Hotels, Restaurants, Bars) ---
  getDefaultStaffGuestPermissions(): StaffGuestPermissions {
    return {
      registerGuests: true,
      checkInGuests: true,
      checkOutGuests: true,
      assignRooms: true,
      manageRequests: true,
      manageAmenities: true,
      viewGuestRecords: true,
    };
  },

  hasWorkerGuestPermission(
    worker: BusinessWorker | null | undefined,
    permission: GuestPermissionKey
  ): boolean {
    if (!worker) return true; // Business owner / unrestricted active workspace
    if (!worker.guestPermissions) return true; // Backwards-compatible default for legacy workers
    return Boolean(worker.guestPermissions[permission]);
  },

  findExistingGuestByPhoneOrName(name?: string, phone?: string): Customer | undefined {
    const customers = this.getCustomers();
    const normPhone = (val?: string) => (val || '').replace(/\D/g, '').slice(-9);
    const targetDigits = normPhone(phone);
    const cleanName = (name || '').trim().toLowerCase();

    if (targetDigits.length >= 7) {
      const byPhone = customers.find((c) => normPhone(c.contact) === targetDigits);
      if (byPhone) return byPhone;
    }
    if (cleanName) {
      return customers.find((c) => c.name.trim().toLowerCase() === cleanName);
    }
    return undefined;
  },

  getGuestVisits(): GuestVisit[] {
    const visits = readFromStorage<GuestVisit[]>(STORAGE_KEYS.GUEST_VISITS, []);
    return Array.isArray(visits) ? visits : [];
  },

  saveGuestVisit(visit: GuestVisit): boolean {
    const all = this.getGuestVisits();
    const idx = all.findIndex((v) => v.id === visit.id);
    const next = idx >= 0
      ? all.map((v) => (v.id === visit.id ? visit : v))
      : [visit, ...all];
    const ok = writeToStorage(STORAGE_KEYS.GUEST_VISITS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  deleteGuestVisit(visitId: string): boolean {
    const nextVisits = this.getGuestVisits().filter((v) => v.id !== visitId);
    const ok = writeToStorage(STORAGE_KEYS.GUEST_VISITS, nextVisits);
    // Clean up linked room assignments, amenities, and requests for deleted visit
    writeToStorage(
      STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS,
      this.getGuestRoomAssignments().filter((r) => r.visitId !== visitId)
    );
    writeToStorage(
      STORAGE_KEYS.GUEST_AMENITIES,
      this.getGuestAmenities().filter((a) => a.visitId !== visitId)
    );
    writeToStorage(
      STORAGE_KEYS.GUEST_REQUESTS,
      this.getGuestRequests().filter((q) => q.visitId !== visitId)
    );
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  getGuestRoomAssignments(): GuestRoomAssignment[] {
    const rooms = readFromStorage<GuestRoomAssignment[]>(STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS, []);
    return Array.isArray(rooms) ? rooms : [];
  },

  saveGuestRoomAssignment(assignment: GuestRoomAssignment): boolean {
    const all = this.getGuestRoomAssignments();
    const idx = all.findIndex((r) => r.id === assignment.id);
    const next = idx >= 0
      ? all.map((r) => (r.id === assignment.id ? assignment : r))
      : [assignment, ...all];
    const ok = writeToStorage(STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  checkRoomAvailability(
    roomNumber: string,
    checkInDate: string,
    expectedCheckoutDate?: string,
    excludeVisitOrOrderId?: string
  ): {
    available: boolean;
    reason?: string;
    conflictVisitId?: string;
    conflictOrderId?: string;
    conflictGuestName?: string;
  } {
    const cleanRoom = roomNumber.trim().toLowerCase();
    if (!cleanRoom) {
      return { available: true };
    }

    const reqStart = checkInDate || new Date().toISOString().split('T')[0];
    const reqEnd = expectedCheckoutDate && expectedCheckoutDate >= reqStart ? expectedCheckoutDate : reqStart;

    const registeredRooms = this.getBusinessRooms();
    const matchingBizRoom = registeredRooms.find(
      (r) => r.roomNumber.trim().toLowerCase() === cleanRoom || r.id.trim().toLowerCase() === cleanRoom || r.name.trim().toLowerCase() === cleanRoom
    );
    if (matchingBizRoom && matchingBizRoom.isAvailable === false) {
      return {
        available: false,
        reason: `Room ${roomNumber} is currently marked unavailable in Room Management.`,
      };
    }

    const qrRooms = this.getRoomsQrItems();
    const matchingQrRoom = qrRooms.find((r) => r.name.trim().toLowerCase() === cleanRoom);
    if (matchingQrRoom && matchingQrRoom.isAvailable === false) {
      return {
        available: false,
        reason: `Room ${roomNumber} is currently marked unavailable in Rooms Directory.`,
      };
    }

    // Check active Room Orders first using accurate datetime intervals
    const orders = this.getOrders();
    for (const o of orders) {
      if (excludeVisitOrOrderId && o.id === excludeVisitOrOrderId) continue;
      if (o.orderKind !== 'room' && o.orderType !== 'room_booking') continue;
      if (o.status === 'Checked Out' || o.status === 'Cancelled' || o.status === 'No Show') continue;
      const ordRoomNum = (o.roomBooking?.roomNumber || o.roomNumber || '').trim().toLowerCase();
      const ordRoomId = (o.roomBooking?.roomId || '').trim().toLowerCase();
      if (ordRoomNum !== cleanRoom && (!matchingBizRoom || ordRoomId !== matchingBizRoom.id.trim().toLowerCase())) {
        continue;
      }
      const oStart = o.roomBooking?.actualCheckInAt || o.roomBooking?.checkInAt;
      const oEnd = o.roomBooking?.actualCheckoutAt || o.roomBooking?.expectedCheckoutAt;
      if (oStart && oEnd && intervalsOverlap(reqStart, reqEnd, oStart, oEnd)) {
        return {
          available: false,
          conflictOrderId: o.id,
          conflictGuestName: o.customerName || 'Another Guest',
          reason: `Room ${roomNumber} is already ${o.status} for ${o.customerName || 'another guest'} (${o.orderNumber}) during this period.`,
        };
      }
    }

    const assignments = this.getGuestRoomAssignments();
    const visits = this.getGuestVisits();
    const customers = this.getCustomers();

    for (const a of assignments) {
      if (excludeVisitOrOrderId && a.visitId === excludeVisitOrOrderId) continue;
      if (a.status !== 'Reserved' && a.status !== 'Occupied') continue;
      const assignedNum = (a.roomNumber || a.assignedRoom || '').trim().toLowerCase();
      if (!assignedNum || assignedNum !== cleanRoom) continue;

      const visit = visits.find((v) => v.id === a.visitId);
      if (visit && (visit.status === 'Checked Out' || visit.status === 'Cancelled' || visit.status === 'No Show')) {
        continue;
      }

      const aStart = (a.checkInDate || visit?.arrivalDate || reqStart).slice(0, 10);
      const rawEnd = a.expectedCheckoutDate || visit?.expectedDepartureDate || aStart;
      const aEnd = rawEnd >= aStart ? rawEnd.slice(0, 10) : aStart;

      const reqDateStart = reqStart.slice(0, 10);
      const reqDateEnd = reqEnd.slice(0, 10);
      const isSingleDayReq = reqDateStart === reqDateEnd;
      const isSingleDayExisting = aStart === aEnd;
      const overlaps =
        isSingleDayReq && isSingleDayExisting
          ? reqDateStart === aStart
          : reqDateStart < aEnd && reqDateEnd > aStart;

      if (overlaps || (visit?.status === 'Checked In' && reqDateStart <= aEnd)) {
        const guest = customers.find((c) => c.id === a.guestId);
        const guestName = visit?.guestNameSnapshot || guest?.name || 'another guest';
        return {
          available: false,
          conflictVisitId: a.visitId,
          conflictGuestName: guestName,
          reason: `Room ${roomNumber} is already ${a.status === 'Occupied' ? 'occupied' : 'reserved'} by ${guestName} (${aStart} to ${aEnd}).`,
        };
      }
    }

    return { available: true };
  },

  getGuestAmenityCatalog(): GuestAmenityCatalogItem[] {
    const stored = readFromStorage<GuestAmenityCatalogItem[]>(STORAGE_KEYS.GUEST_AMENITY_CATALOG, []);
    return Array.isArray(stored) ? stored : [];
  },

  saveGuestAmenityCatalogItem(item: GuestAmenityCatalogItem): boolean {
    const current = this.getGuestAmenityCatalog();
    const key = item.name.trim().toLowerCase();
    const idx = current.findIndex(
      (c) => c.id === item.id || c.name.trim().toLowerCase() === key
    );
    const next = idx >= 0
      ? current.map((c, i) => (i === idx ? { ...c, ...item } : c))
      : [item, ...current];
    const ok = writeToStorage(STORAGE_KEYS.GUEST_AMENITY_CATALOG, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  getGuestAmenities(): GuestAmenityRequest[] {
    const list = readFromStorage<GuestAmenityRequest[]>(STORAGE_KEYS.GUEST_AMENITIES, []);
    return Array.isArray(list) ? list : [];
  },

  saveGuestAmenity(item: GuestAmenityRequest): boolean {
    const all = this.getGuestAmenities();
    const idx = all.findIndex((a) => a.id === item.id);
    const next = idx >= 0
      ? all.map((a) => (a.id === item.id ? item : a))
      : [item, ...all];
    const ok = writeToStorage(STORAGE_KEYS.GUEST_AMENITIES, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  deleteGuestAmenity(id: string): boolean {
    const next = this.getGuestAmenities().filter((a) => a.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.GUEST_AMENITIES, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  getGuestRequests(): GuestSpecialRequest[] {
    const list = readFromStorage<GuestSpecialRequest[]>(STORAGE_KEYS.GUEST_REQUESTS, []);
    return Array.isArray(list) ? list : [];
  },

  saveGuestRequest(item: GuestSpecialRequest): boolean {
    const all = this.getGuestRequests();
    const idx = all.findIndex((r) => r.id === item.id);
    const next = idx >= 0
      ? all.map((r) => (r.id === item.id ? item : r))
      : [item, ...all];
    const ok = writeToStorage(STORAGE_KEYS.GUEST_REQUESTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  deleteGuestRequest(id: string): boolean {
    const next = this.getGuestRequests().filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.GUEST_REQUESTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  // --- UNIVERSAL HOSPITALITY ORDERS, BRANCHES, DEPARTMENTS, MENU & ROOMS ---
  getDefaultStaffOrderPermissions(): StaffOrderPermissions {
    return { ...DEFAULT_STAFF_ORDER_PERMISSIONS };
  },

  hasWorkerOrderPermission(
    worker: BusinessWorker | null | undefined,
    permission: OrderPermissionKey
  ): boolean {
    if (!worker) return true;
    if (worker.isActive === false) return false;
    const rawPerms = worker.orderPermissions;
    const hasExplicitPerms = Boolean(
      rawPerms && typeof rawPerms === 'object' && Object.keys(rawPerms).length > 0
    );
    if (hasExplicitPerms) {
      const explicitVal = rawPerms![permission];
      if (explicitVal !== undefined) {
        return Boolean(explicitVal);
      }
    }
    const authUser = this.getAuthUser();
    if (
      authUser?.isWorkerSession &&
      authUser.workerId === worker.id &&
      authUser.workerPermissions &&
      typeof authUser.workerPermissions === 'object' &&
      Object.keys(authUser.workerPermissions).length > 0 &&
      authUser.workerPermissions[permission] !== undefined
    ) {
      return Boolean(authUser.workerPermissions[permission]);
    }
    return Boolean(DEFAULT_STAFF_ORDER_PERMISSIONS[permission]);
  },

  getActiveActorContext(): {
    isOwner: boolean;
    isAssignedAdmin?: boolean;
    actorId: string;
    actorName: string;
    actorRole: string;
    branchId?: string;
    branchName?: string;
    departmentIds: string[];
    permissions: StaffOrderPermissions;
    allowedPages: WorkerAllowedPages;
    qrPermissions: StaffQrPermissions;
    worker?: BusinessWorker;
    adminPermissions?: AdminCrudPermissions;
  } {
    const authUser = this.getAuthUser();
    const profile = this.getProfile();
    const adminAccess = this.getActiveAdminAccess();

    if (adminAccess.isAssignedAdmin) {
      const active = adminAccess.adminMember?.isActive !== false;
      const effectivePerms: AdminCrudPermissions = active
        ? adminAccess.permissions
        : { view: false, add: false, edit: false, delete: false };
      return {
        isOwner: false,
        isAssignedAdmin: true,
        actorId:
          adminAccess.adminMember?.staffWorkerId ||
          adminAccess.adminMember?.id ||
          authUser?.workerId ||
          authUser?.id ||
          authUser?.email ||
          'admin',
        actorName:
          adminAccess.adminMember?.name ||
          authUser?.name ||
          authUser?.email ||
          'Admin',
        actorRole:
          adminAccess.adminMember?.adminRoleName ||
          adminAccess.adminRole?.name ||
          authUser?.workerRole ||
          'Admin',
        branchId: authUser?.branchId || 'all',
        branchName: authUser?.branchName,
        departmentIds: authUser?.departmentIds || [],
        permissions: buildAdminOrderPermissions(effectivePerms),
        allowedPages: effectivePerms.view
          ? { ...FULL_OWNER_ALLOWED_PAGES }
          : {
              orders: false,
              services: false,
              sales: false,
              stock: false,
              qrHosting: false,
              receipts: false,
              customers: false,
              expense: false,
              debts: false,
              report: false,
              shoppingList: false,
              workers: false,
              sectorWorkspace: false,
            },
        qrPermissions: buildAdminQrPermissions(effectivePerms),
        adminPermissions: effectivePerms,
      };
    }

    if (authUser?.isWorkerSession && authUser.workerId) {
      const liveWorker = this.getWorkers().find((w) => w.id === authUser.workerId);
      const hasLivePerms = Boolean(
        liveWorker?.orderPermissions &&
          typeof liveWorker.orderPermissions === 'object' &&
          Object.keys(liveWorker.orderPermissions).length > 0
      );
      const hasAuthPerms = Boolean(
        authUser.workerPermissions &&
          typeof authUser.workerPermissions === 'object' &&
          Object.keys(authUser.workerPermissions).length > 0
      );
      const perms: StaffOrderPermissions = hasLivePerms
        ? { ...DEFAULT_STAFF_ORDER_PERMISSIONS, ...liveWorker!.orderPermissions }
        : hasAuthPerms
        ? { ...DEFAULT_STAFF_ORDER_PERMISSIONS, ...authUser.workerPermissions }
        : { ...DEFAULT_STAFF_ORDER_PERMISSIONS };
      const allowedPages = resolveWorkerAllowedPages(liveWorker, authUser, profile?.businessType);
      const qrPermissions = resolveWorkerQrPermissions(liveWorker, authUser);
      return {
        isOwner: false,
        isAssignedAdmin: false,
        actorId: authUser.workerId,
        actorName: liveWorker?.name || authUser.name || authUser.email,
        actorRole: liveWorker?.role || authUser.workerRole || 'Staff',
        branchId: liveWorker?.branchId || authUser.branchId,
        branchName: liveWorker?.branchName || authUser.branchName,
        departmentIds: liveWorker?.departmentIds || authUser.departmentIds || [],
        permissions: perms,
        allowedPages,
        qrPermissions,
        worker: liveWorker,
      };
    }
    return {
      isOwner: true,
      isAssignedAdmin: false,
      actorId: 'owner',
      actorName: authUser?.name || profile?.name || 'Owner / Admin',
      actorRole: 'Owner',
      branchId: 'all',
      departmentIds: [],
      permissions: { ...FULL_OWNER_ORDER_PERMISSIONS },
      allowedPages: { ...FULL_OWNER_ALLOWED_PAGES },
      qrPermissions: { ...FULL_QR_ACCESS_PERMISSIONS },
      adminPermissions: { view: true, add: true, edit: true, delete: true },
    };
  },

  hasCurrentActorPermission(permission: OrderPermissionKey): boolean {
    const ctx = this.getActiveActorContext();
    if (ctx.isOwner) return true;
    if (ctx.isAssignedAdmin) {
      if (permission.startsWith('delete')) {
        return Boolean(ctx.adminPermissions?.delete);
      }
      return Boolean(ctx.permissions[permission]);
    }
    if (ctx.worker && ctx.worker.isActive === false) return false;
    return Boolean(ctx.permissions[permission]);
  },

  canCurrentWorkerAccessPage(page: WorkerPageKey): boolean {
    const ctx = this.getActiveActorContext();
    if (ctx.isOwner) return true;
    if (ctx.isAssignedAdmin) {
      return Boolean(ctx.adminPermissions?.view);
    }
    if (ctx.worker && ctx.worker.isActive === false) return false;
    return Boolean(ctx.allowedPages[page]);
  },

  hasCurrentActorQrPermission(permission: QrPermissionKey): boolean {
    const ctx = this.getActiveActorContext();
    if (ctx.isOwner) return true;
    if (ctx.isAssignedAdmin) {
      return Boolean(ctx.qrPermissions[permission]);
    }
    if (ctx.worker && ctx.worker.isActive === false) return false;
    if (!ctx.allowedPages.qrHosting) return false;
    return Boolean(ctx.qrPermissions[permission]);
  },

  applyWorkerPagesData(pagesData: Record<string, any>): void {
    if (!pagesData || typeof pagesData !== 'object') return;
    let updated = false;
    let sectorUpdated = false;
    if (Array.isArray(pagesData.deletedProductIds)) {
      const merged = Array.from(
        new Set(
          [
            ...this.getDeletedProductIds().map((s) => String(s).trim().toLowerCase()),
            ...pagesData.deletedProductIds.map((s: any) => String(s || '').trim().toLowerCase()),
          ].filter(Boolean)
        )
      ).slice(-500);
      writeRawToStorage(STORAGE_KEYS.DELETED_PRODUCTS, merged);
    }
    if (Array.isArray(pagesData.deletedReceiptIds)) {
      const merged = Array.from(
        new Set(
          [
            ...this.getDeletedReceiptIds().map((s) => String(s).trim().toLowerCase()),
            ...pagesData.deletedReceiptIds.map((s: any) => String(s || '').trim().toLowerCase()),
          ].filter(Boolean)
        )
      ).slice(-500);
      writeRawToStorage(STORAGE_KEYS.DELETED_RECEIPTS, merged);
    }
    if (Array.isArray(pagesData.deletedFacilityIds)) {
      const merged = Array.from(
        new Set(
          [
            ...this.getDeletedFacilityIds().map((s) => String(s).trim().toLowerCase()),
            ...pagesData.deletedFacilityIds.map((s: any) => String(s || '').trim().toLowerCase()),
          ].filter(Boolean)
        )
      ).slice(-500);
      writeRawToStorage(STORAGE_KEYS.DELETED_FACILITIES, merged);
    }
    if (Array.isArray(pagesData.deletedFacilityUsageIds)) {
      const merged = Array.from(
        new Set(
          [
            ...this.getDeletedFacilityUsageIds().map((s) => String(s).trim().toLowerCase()),
            ...pagesData.deletedFacilityUsageIds.map((s: any) => String(s || '').trim().toLowerCase()),
          ].filter(Boolean)
        )
      ).slice(-500);
      writeRawToStorage(STORAGE_KEYS.DELETED_FACILITY_USAGES, merged);
    }

    const delProdSet = new Set(this.getDeletedProductIds().map((x) => String(x || '').trim().toLowerCase()));
    const delRecSet = new Set(this.getDeletedReceiptIds().map((x) => String(x || '').trim().toLowerCase()));
    const delFacSet = new Set(this.getDeletedFacilityIds().map((x) => String(x || '').trim().toLowerCase()));
    const delFacUsageSet = new Set(this.getDeletedFacilityUsageIds().map((x) => String(x || '').trim().toLowerCase()));

    if (Array.isArray(pagesData.inventoryProducts)) {
      writeRawToStorage(
        STORAGE_KEYS.INVENTORY_PRODUCTS,
        pagesData.inventoryProducts.filter((p: any) => p && p.id && !delProdSet.has(String(p.id).trim().toLowerCase()))
      );
      updated = true;
    }
    if (Array.isArray(pagesData.productCategories)) {
      writeRawToStorage(STORAGE_KEYS.PRODUCT_CATEGORIES, pagesData.productCategories);
      updated = true;
    }
    if (Array.isArray(pagesData.suppliers)) {
      writeRawToStorage(STORAGE_KEYS.SUPPLIERS, pagesData.suppliers);
      updated = true;
    }
    if (Array.isArray(pagesData.stockPurchases)) {
      writeRawToStorage(STORAGE_KEYS.STOCK_PURCHASES, pagesData.stockPurchases);
      updated = true;
    }
    if (Array.isArray(pagesData.purchaseFolders)) {
      writeRawToStorage(STORAGE_KEYS.PURCHASE_FOLDERS, pagesData.purchaseFolders);
      updated = true;
    }
    if (Array.isArray(pagesData.stockMovements)) {
      writeRawToStorage(STORAGE_KEYS.STOCK_MOVEMENTS, pagesData.stockMovements);
      updated = true;
    }
    if (Array.isArray(pagesData.inventorySales)) {
      writeRawToStorage(STORAGE_KEYS.INVENTORY_SALES, pagesData.inventorySales);
      updated = true;
    }
    if (Array.isArray(pagesData.inventoryExpenses)) {
      writeRawToStorage(STORAGE_KEYS.INVENTORY_EXPENSES, pagesData.inventoryExpenses);
      updated = true;
    }
    if (Array.isArray(pagesData.inventoryDebts)) {
      writeRawToStorage(STORAGE_KEYS.INVENTORY_DEBTS, pagesData.inventoryDebts);
      updated = true;
    }
    if (Array.isArray(pagesData.shoppingListItems)) {
      writeRawToStorage(STORAGE_KEYS.SHOPPING_LIST, pagesData.shoppingListItems);
      updated = true;
    }
    if (Array.isArray(pagesData.shoppingCategories)) {
      writeRawToStorage(STORAGE_KEYS.SHOPPING_CATEGORIES, pagesData.shoppingCategories);
      updated = true;
    }
    if (Array.isArray(pagesData.shoppingFolders)) {
      writeRawToStorage(STORAGE_KEYS.SHOPPING_FOLDERS, pagesData.shoppingFolders);
      updated = true;
    }
    if (Array.isArray(pagesData.receipts)) {
      writeRawToStorage(
        STORAGE_KEYS.RECEIPTS,
        pagesData.receipts.filter((r: any) => r && r.id && !delRecSet.has(String(r.id).trim().toLowerCase()))
      );
      updated = true;
    }
    if (Array.isArray(pagesData.customers)) {
      writeRawToStorage(STORAGE_KEYS.CUSTOMERS, pagesData.customers);
      updated = true;
    }
    if (Array.isArray(pagesData.customerPayments)) {
      writeRawToStorage(STORAGE_KEYS.CUSTOMER_PAYMENTS, pagesData.customerPayments);
      updated = true;
    }
    if (Array.isArray(pagesData.agents)) {
      writeRawToStorage(STORAGE_KEYS.AGENTS, pagesData.agents);
      updated = true;
    }
    if (Array.isArray(pagesData.agentLedger)) {
      writeRawToStorage(STORAGE_KEYS.AGENT_LEDGER, pagesData.agentLedger);
      updated = true;
    }
    if (Array.isArray(pagesData.deletedSectorRecordIds)) {
      const mergedDelSec = Array.from(
        new Set(
          [
            ...this.getDeletedSectorRecordIds().map((x) => String(x).trim().toLowerCase()),
            ...pagesData.deletedSectorRecordIds.map((x: any) => String(x || '').trim().toLowerCase()),
          ].filter(Boolean)
        )
      ).slice(-1000);
      writeRawToStorage(STORAGE_KEYS.DELETED_SECTOR_RECORDS, mergedDelSec);
    }
    const delSecSet = new Set(
      this.getDeletedSectorRecordIds().map((x) => String(x).trim().toLowerCase())
    );
    if (Array.isArray(pagesData.sectorRecords)) {
      const localSec = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];
      const secMap = new Map<string, SectorRecord>();
      for (const rec of localSec) {
        if (rec?.id && !delSecSet.has(String(rec.id).trim().toLowerCase())) {
          secMap.set(String(rec.id), rec);
        }
      }
      for (const inc of pagesData.sectorRecords) {
        if (!inc?.id || delSecSet.has(String(inc.id).trim().toLowerCase())) continue;
        const sid = String(inc.id);
        const prev = secMap.get(sid);
        if (!prev) {
          secMap.set(sid, inc);
        } else {
          const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime() || 0;
          const incTs = new Date(inc.updatedAt || inc.createdAt || 0).getTime() || 0;
          if (incTs >= prevTs) {
            secMap.set(sid, inc);
          }
        }
      }
      writeRawToStorage(STORAGE_KEYS.SECTOR_RECORDS, Array.from(secMap.values()));
      updated = true;
      sectorUpdated = true;
    } else if (delSecSet.size > 0) {
      const localSec = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];
      const filteredSec = localSec.filter(
        (rec) => rec?.id && !delSecSet.has(String(rec.id).trim().toLowerCase())
      );
      if (filteredSec.length !== localSec.length) {
        writeRawToStorage(STORAGE_KEYS.SECTOR_RECORDS, filteredSec);
        updated = true;
        sectorUpdated = true;
      }
    }
    if (Array.isArray(pagesData.schoolTerms) && pagesData.schoolTerms.length > 0) {
      writeRawToStorage(STORAGE_KEYS.SCHOOL_TERMS, pagesData.schoolTerms);
      updated = true;
    }
    if (Array.isArray(pagesData.schoolTermArchives)) {
      writeRawToStorage(STORAGE_KEYS.SCHOOL_TERM_ARCHIVES, pagesData.schoolTermArchives);
      updated = true;
    }
    if (Array.isArray(pagesData.workers)) {
      this.saveWorkers(pagesData.workers);
      updated = true;
    }
    if (Array.isArray(pagesData.staffAttendance)) {
      writeRawToStorage(STORAGE_KEYS.STAFF_ATTENDANCE, pagesData.staffAttendance);
      updated = true;
    }
    if (Array.isArray(pagesData.staffLosses)) {
      writeRawToStorage(STORAGE_KEYS.STAFF_LOSSES, pagesData.staffLosses);
      updated = true;
    }
    if (Array.isArray(pagesData.staffSales)) {
      writeRawToStorage(STORAGE_KEYS.STAFF_SALES, pagesData.staffSales);
      updated = true;
    }
    if (Array.isArray(pagesData.staffIncidents)) {
      writeRawToStorage(STORAGE_KEYS.STAFF_INCIDENTS, pagesData.staffIncidents);
      updated = true;
    }
    if (Array.isArray(pagesData.staffDuties)) {
      writeRawToStorage(STORAGE_KEYS.STAFF_DUTIES, pagesData.staffDuties);
      updated = true;
    }
    if (Array.isArray(pagesData.staffSalaryPayments)) {
      writeRawToStorage(STORAGE_KEYS.STAFF_SALARY_PAYMENTS, pagesData.staffSalaryPayments);
      updated = true;
    }
    if (Array.isArray(pagesData.guestVisits)) {
      writeRawToStorage(STORAGE_KEYS.GUEST_VISITS, pagesData.guestVisits);
      updated = true;
    }
    if (Array.isArray(pagesData.guestRoomAssignments)) {
      writeRawToStorage(STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS, pagesData.guestRoomAssignments);
      updated = true;
    }
    if (Array.isArray(pagesData.guestAmenities)) {
      writeRawToStorage(STORAGE_KEYS.GUEST_AMENITIES, pagesData.guestAmenities);
      updated = true;
    }
    if (Array.isArray(pagesData.guestRequests)) {
      writeRawToStorage(STORAGE_KEYS.GUEST_REQUESTS, pagesData.guestRequests);
      updated = true;
    }
    if (Array.isArray(pagesData.qrHostedPages)) {
      writeRawToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, pagesData.qrHostedPages);
      updated = true;
    }
    if (Array.isArray(pagesData.eventsQrItems)) {
      writeRawToStorage(STORAGE_KEYS.EVENTS_QR, pagesData.eventsQrItems);
      updated = true;
    }
    if (Array.isArray(pagesData.roomsQrItems)) {
      writeRawToStorage(STORAGE_KEYS.ROOMS_QR, pagesData.roomsQrItems);
      updated = true;
    }
    if (Array.isArray(pagesData.deletedWebsiteIds)) {
      const mergedDelWeb = Array.from(
        new Set([
          ...this.getDeletedWebsiteIds().map((x) => String(x).trim().toLowerCase()),
          ...pagesData.deletedWebsiteIds.map((x: any) => String(x || '').trim().toLowerCase()),
        ].filter(Boolean))
      ).slice(-500);
      writeRawToStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, mergedDelWeb);
    }
    if (Array.isArray(pagesData.websitesQrItems)) {
      const delWebSet = new Set(this.getDeletedWebsiteIds().map((x) => String(x).trim().toLowerCase()));
      writeRawToStorage(
        STORAGE_KEYS.WEBSITES_QR,
        pagesData.websitesQrItems.filter((w: any) => w && w.id && !delWebSet.has(String(w.id).trim().toLowerCase()))
      );
      updated = true;
    }
    if (Array.isArray(pagesData.socialsQrItems)) {
      writeRawToStorage(STORAGE_KEYS.SOCIALS_QR, pagesData.socialsQrItems);
      updated = true;
    }
    if (Array.isArray(pagesData.hotelFacilities)) {
      writeRawToStorage(
        STORAGE_KEYS.HOTEL_FACILITIES,
        pagesData.hotelFacilities.filter((f: any) => f && f.id && !delFacSet.has(String(f.id).trim().toLowerCase()))
      );
      updated = true;
    }
    if (Array.isArray(pagesData.facilityUsages)) {
      writeRawToStorage(
        STORAGE_KEYS.FACILITY_USAGES,
        pagesData.facilityUsages.filter((u: any) => u && u.id && !delFacUsageSet.has(String(u.id).trim().toLowerCase()))
      );
      updated = true;
    }
    if (Array.isArray(pagesData.priceOverrides)) {
      writeRawToStorage(STORAGE_KEYS.PRICE_OVERRIDES, pagesData.priceOverrides);
      updated = true;
    }
    if (Array.isArray(pagesData.businessStores)) {
      writeRawToStorage(STORAGE_KEYS.BUSINESS_STORES, pagesData.businessStores);
      updated = true;
    }
    if (Array.isArray(pagesData.stockTransfers)) {
      writeRawToStorage(STORAGE_KEYS.STOCK_TRANSFERS, pagesData.stockTransfers);
      updated = true;
    }
    if (Array.isArray(pagesData.returnedItems)) {
      writeRawToStorage(STORAGE_KEYS.RETURNED_ITEMS, pagesData.returnedItems);
      updated = true;
    }
    if (Array.isArray(pagesData.cashRegisterSessions)) {
      writeRawToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, pagesData.cashRegisterSessions);
      updated = true;
    }
    if (Array.isArray(pagesData.posDrafts)) {
      writeRawToStorage(STORAGE_KEYS.POS_DRAFTS, pagesData.posDrafts);
      updated = true;
    }
    if (Array.isArray(pagesData.salesLeads)) {
      writeRawToStorage(STORAGE_KEYS.SALES_LEADS, pagesData.salesLeads);
      updated = true;
    }
    if (Array.isArray(pagesData.moneyTransactions)) {
      writeRawToStorage(STORAGE_KEYS.MONEY_TRANSACTIONS, pagesData.moneyTransactions);
      updated = true;
    }
    if (Array.isArray(pagesData.financialYears)) {
      writeRawToStorage(STORAGE_KEYS.FINANCIAL_YEARS, pagesData.financialYears);
      updated = true;
    }
    if (Array.isArray(pagesData.activityLogs)) {
      writeRawToStorage(STORAGE_KEYS.ACTIVITY_LOGS, pagesData.activityLogs);
      updated = true;
    }
    if (Array.isArray(pagesData.deletedAdminRoleIds)) {
      writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_ROLES, pagesData.deletedAdminRoleIds);
    }
    if (Array.isArray(pagesData.deletedAdminMemberIds)) {
      writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_MEMBERS, pagesData.deletedAdminMemberIds);
    }
    if (Array.isArray(pagesData.adminRoles)) {
      const delRoles = new Set(this.getDeletedAdminRoleIds().map((s) => String(s).trim().toLowerCase()));
      writeRawToStorage(
        STORAGE_KEYS.ADMIN_ROLES,
        pagesData.adminRoles.filter((r: any) => r && r.id && !delRoles.has(String(r.id).trim().toLowerCase()))
      );
      updated = true;
    }
    if (Array.isArray(pagesData.adminMembers)) {
      const delMembers = new Set(this.getDeletedAdminMemberIds().map((s) => String(s).trim().toLowerCase()));
      writeRawToStorage(
        STORAGE_KEYS.ADMIN_MEMBERS,
        pagesData.adminMembers
          .filter((m: any) => m && m.id && !delMembers.has(String(m.id).trim().toLowerCase()))
          .map((m: any) => {
            const { pin: _p, password: _pw, pinHash: _ph, passwordHash: _pwh, ...safe } = m;
            return safe;
          })
      );
      updated = true;
    }
    if (updated && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_receipts_changed'));
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
      if (sectorUpdated) {
        window.dispatchEvent(new CustomEvent('brivu_sector_records_changed'));
      }
      if (sectorUpdated || Array.isArray(pagesData.schoolTerms) || Array.isArray(pagesData.schoolTermArchives)) {
        window.dispatchEvent(new CustomEvent('brivu_school_terms_changed'));
      }
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
  },

  buildWorkerPagesSyncPayload(allowedPages: WorkerAllowedPages): Record<string, any> {
    const payload: Record<string, any> = {};
    if (allowedPages.stock || allowedPages.sales || allowedPages.receipts) {
      payload.inventoryProducts = readFromStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, []);
      payload.deletedProductIds = readFromStorage(STORAGE_KEYS.DELETED_PRODUCTS, []);
      payload.productCategories = readFromStorage(STORAGE_KEYS.PRODUCT_CATEGORIES, []);
      payload.stockMovements = readFromStorage(STORAGE_KEYS.STOCK_MOVEMENTS, []);
      payload.priceOverrides = readFromStorage(STORAGE_KEYS.PRICE_OVERRIDES, []);
    }
    if (allowedPages.stock) {
      payload.suppliers = readFromStorage(STORAGE_KEYS.SUPPLIERS, []);
      payload.stockPurchases = readFromStorage(STORAGE_KEYS.STOCK_PURCHASES, []);
      payload.purchaseFolders = readFromStorage(STORAGE_KEYS.PURCHASE_FOLDERS, []);
      payload.businessStores = readFromStorage(STORAGE_KEYS.BUSINESS_STORES, []);
      payload.stockTransfers = readFromStorage(STORAGE_KEYS.STOCK_TRANSFERS, []);
      payload.returnedItems = readFromStorage(STORAGE_KEYS.RETURNED_ITEMS, []);
    }
    if (allowedPages.sales || allowedPages.report) {
      payload.inventorySales = readFromStorage(STORAGE_KEYS.INVENTORY_SALES, []);
      payload.posDrafts = readFromStorage(STORAGE_KEYS.POS_DRAFTS, []);
      payload.cashRegisterSessions = readFromStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
      payload.moneyTransactions = readFromStorage(STORAGE_KEYS.MONEY_TRANSACTIONS, []);
      payload.financialYears = readFromStorage(STORAGE_KEYS.FINANCIAL_YEARS, []);
    }
    if (allowedPages.expense || allowedPages.report) {
      payload.inventoryExpenses = readFromStorage(STORAGE_KEYS.INVENTORY_EXPENSES, []);
    }
    if (allowedPages.debts || allowedPages.report || allowedPages.sectorWorkspace || allowedPages.services) {
      payload.schoolTerms = readFromStorage(STORAGE_KEYS.SCHOOL_TERMS, []);
      payload.schoolTermArchives = readFromStorage(STORAGE_KEYS.SCHOOL_TERM_ARCHIVES, []);
    }
    if (allowedPages.debts || allowedPages.report) {
      payload.inventoryDebts = readFromStorage(STORAGE_KEYS.INVENTORY_DEBTS, []);
    }
    if (allowedPages.shoppingList) {
      payload.shoppingListItems = readFromStorage(STORAGE_KEYS.SHOPPING_LIST, []);
      payload.shoppingCategories = readFromStorage(STORAGE_KEYS.SHOPPING_CATEGORIES, []);
      payload.shoppingFolders = readFromStorage(STORAGE_KEYS.SHOPPING_FOLDERS, []);
    }
    if (allowedPages.receipts) {
      payload.receipts = readFromStorage(STORAGE_KEYS.RECEIPTS, []);
      payload.deletedReceiptIds = readFromStorage(STORAGE_KEYS.DELETED_RECEIPTS, []);
    }
    if (allowedPages.customers || allowedPages.orders) {
      payload.customers = readFromStorage(STORAGE_KEYS.CUSTOMERS, []);
      payload.guestVisits = readFromStorage(STORAGE_KEYS.GUEST_VISITS, []);
      payload.guestRoomAssignments = readFromStorage(STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS, []);
    }
    if (allowedPages.customers) {
      payload.customerPayments = readFromStorage(STORAGE_KEYS.CUSTOMER_PAYMENTS, []);
      payload.salesLeads = readFromStorage(STORAGE_KEYS.SALES_LEADS, []);
      payload.agents = readFromStorage(STORAGE_KEYS.AGENTS, []);
      payload.agentLedger = readFromStorage(STORAGE_KEYS.AGENT_LEDGER, []);
      payload.guestAmenities = readFromStorage(STORAGE_KEYS.GUEST_AMENITIES, []);
      payload.guestRequests = readFromStorage(STORAGE_KEYS.GUEST_REQUESTS, []);
    }
    if (allowedPages.sectorWorkspace || allowedPages.services) {
      payload.sectorRecords = readFromStorage(STORAGE_KEYS.SECTOR_RECORDS, []);
      payload.deletedSectorRecordIds = readFromStorage(STORAGE_KEYS.DELETED_SECTOR_RECORDS, []);
    }
    if (allowedPages.services || allowedPages.orders) {
      payload.hotelFacilities = readFromStorage(STORAGE_KEYS.HOTEL_FACILITIES, []);
      payload.deletedFacilityIds = readFromStorage(STORAGE_KEYS.DELETED_FACILITIES, []);
      payload.facilityUsages = readFromStorage(STORAGE_KEYS.FACILITY_USAGES, []);
      payload.deletedFacilityUsageIds = readFromStorage(STORAGE_KEYS.DELETED_FACILITY_USAGES, []);
    }
    if (allowedPages.workers) {
      payload.workers = readFromStorage(STORAGE_KEYS.WORKERS, []);
      payload.staffAttendance = readFromStorage(STORAGE_KEYS.STAFF_ATTENDANCE, []);
      payload.staffLosses = readFromStorage(STORAGE_KEYS.STAFF_LOSSES, []);
      payload.staffSales = readFromStorage(STORAGE_KEYS.STAFF_SALES, []);
      payload.staffIncidents = readFromStorage(STORAGE_KEYS.STAFF_INCIDENTS, []);
      payload.staffDuties = readFromStorage(STORAGE_KEYS.STAFF_DUTIES, []);
      payload.staffSalaryPayments = readFromStorage(STORAGE_KEYS.STAFF_SALARY_PAYMENTS, []);
      payload.activityLogs = readFromStorage(STORAGE_KEYS.ACTIVITY_LOGS, []);
    }
    if (allowedPages.qrHosting) {
      payload.qrHostedPages = readFromStorage(STORAGE_KEYS.QR_HOSTED_PAGES, []);
      payload.eventsQrItems = readFromStorage(STORAGE_KEYS.EVENTS_QR, []);
      payload.roomsQrItems = readFromStorage(STORAGE_KEYS.ROOMS_QR, []);
      payload.websitesQrItems = readFromStorage(STORAGE_KEYS.WEBSITES_QR, []);
      payload.deletedWebsiteIds = readFromStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, []);
      payload.socialsQrItems = readFromStorage(STORAGE_KEYS.SOCIALS_QR, []);
    }
    if (this.getActiveAdminAccess().isAssignedAdmin) {
      payload.adminRoles = readFromStorage(STORAGE_KEYS.ADMIN_ROLES, []);
      payload.deletedAdminRoleIds = readFromStorage(STORAGE_KEYS.DELETED_ADMIN_ROLES, []);
      payload.adminMembers = readFromStorage(STORAGE_KEYS.ADMIN_MEMBERS, []);
      payload.deletedAdminMemberIds = readFromStorage(STORAGE_KEYS.DELETED_ADMIN_MEMBERS, []);
    }
    return payload;
  },

  getLockedBranchId(): string | null {
    const authUser = this.getAuthUser();
    const session = this.getAuthSession();
    const isBranchAcct = Boolean(authUser?.isBranchAccount || session?.adminMemberId?.startsWith('branch:'));
    const rawBranchId = authUser?.branchId || session?.branchId || '';
    const clean = typeof rawBranchId === 'string' ? rawBranchId.trim() : '';
    if (isBranchAcct && clean && clean !== 'all' && clean !== 'main') {
      return clean;
    }
    if (
      authUser &&
      (authUser.isWorkerSession || authUser.isAssignedAdmin) &&
      clean &&
      clean !== 'all' &&
      clean !== 'main'
    ) {
      return clean;
    }
    return null;
  },

  isBranchLockedAccount(): boolean {
    return Boolean(this.getLockedBranchId());
  },

  getActiveBranchId(): string {
    const locked = this.getLockedBranchId();
    if (locked) return locked;
    return readFromStorage<string>('brivu_active_branch_id_v1', 'main');
  },

  setActiveBranchId(branchId: string): void {
    const locked = this.getLockedBranchId();
    const nextBranch = locked || branchId || 'main';
    writeToStorage('brivu_active_branch_id_v1', nextBranch);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_branch_changed', { detail: { branchId: nextBranch } }));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
      window.dispatchEvent(new CustomEvent('brivu_data_restored'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
      window.dispatchEvent(new CustomEvent('brivu_receipts_changed'));
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
      window.dispatchEvent(new CustomEvent('brivu_google_connections_changed'));
      window.dispatchEvent(new CustomEvent('briivu_sms_store_changed'));
    }
  },

  canUseBranches(): boolean {
    if (this.isBranchLockedAccount()) return false;
    const isAdmin = this.isCurrentUserAdmin();
    if (isAdmin) return true;
    const sub = this.getSubscription();
    const tier = resolveEffectivePlanTier(sub, false);
    return tier === 'growth' || tier === 'enterprise';
  },

  getMaxAllowedBranches(): number {
    if (this.isBranchLockedAccount()) return 0;
    const isAdmin = this.isCurrentUserAdmin();
    if (isAdmin) return 10;
    const sub = this.getSubscription();
    const tier = resolveEffectivePlanTier(sub, false);
    if (tier === 'enterprise') return 10;
    if (tier === 'growth') return 2;
    return 0;
  },

  filterByBranch<T extends { branchId?: string }>(items: T[]): T[] {
    if (!Array.isArray(items)) return [];
    const activeId = this.getActiveBranchId();
    if (!activeId || activeId === 'main' || activeId === 'all') {
      return items.filter((item) => !item.branchId || item.branchId === 'main' || item.branchId === 'all');
    }
    return items.filter((item) => item.branchId === activeId);
  },

  stampActiveBranch<T extends { branchId?: string }>(item: T): T {
    const activeId = this.getActiveBranchId();
    if (!item || typeof item !== 'object') return item;
    if (item.branchId) return item;
    if (activeId && activeId !== 'main' && activeId !== 'all') {
      return { ...item, branchId: activeId };
    }
    return item;
  },

  _getRawInventoryProducts(): InventoryProduct[] {
    const products = readFromStorage<InventoryProduct[]>(STORAGE_KEYS.INVENTORY_PRODUCTS, []);
    const deletedSet = new Set(this.getDeletedProductIds().map((x) => String(x || '').trim().toLowerCase()));
    return deletedSet.size === 0
      ? products
      : (products || []).filter((p) => p && p.id && !deletedSet.has(String(p.id).trim().toLowerCase()));
  },

  _getRawOrders(): BusinessOrder[] {
    const raw = readFromStorage<BusinessOrder[]>(STORAGE_KEYS.ORDERS, []);
    const list = Array.isArray(raw) ? raw : [];
    const deletedSet = new Set(this.getDeletedOrderIds());
    return deletedSet.size > 0 ? list.filter((o) => !deletedSet.has(o.id)) : list;
  },

  _getRawBusinessRooms(): BusinessRoom[] {
    const deletedSet = new Set(this.getDeletedRoomIds().map((x) => String(x || '').trim().toLowerCase()));
    const raw = readFromStorage<BusinessRoom[]>(STORAGE_KEYS.BUSINESS_ROOMS, []);
    if (Array.isArray(raw) && raw.length > 0) {
      const filtered = raw.filter((rm) => {
        if (!rm || !rm.id) return false;
        const ids = [rm.id, rm.linkedQrRoomId, rm.qrRoomId]
          .map((x) => String(x || '').trim().toLowerCase())
          .filter(Boolean);
        return !ids.some((id) => deletedSet.has(id));
      });
      if (filtered.length !== raw.length) {
        writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, filtered);
      }
      return filtered;
    }
    return [];
  },

  _getRawHotelFacilities(): HotelFacility[] {
    const raw = readFromStorage<HotelFacility[]>(STORAGE_KEYS.HOTEL_FACILITIES, []);
    const deletedSet = new Set(this.getDeletedFacilityIds().map((x) => String(x || '').trim().toLowerCase()));
    if (!Array.isArray(raw)) return [];
    if (deletedSet.size === 0) return raw;
    return raw.filter((f) => f && f.id && !deletedSet.has(String(f.id).trim().toLowerCase()));
  },

  _getRawFacilityUsages(): FacilityUsageRecord[] {
    const raw = readFromStorage<FacilityUsageRecord[]>(STORAGE_KEYS.FACILITY_USAGES, []);
    const deletedSet = new Set(this.getDeletedFacilityUsageIds().map((x) => String(x || '').trim().toLowerCase()));
    if (!Array.isArray(raw)) return [];
    if (deletedSet.size === 0) return raw;
    return raw.filter((u) => u && u.id && !deletedSet.has(String(u.id).trim().toLowerCase()));
  },

  getBranches(): BusinessBranch[] {
    const raw = readFromStorage<BusinessBranch[]>(STORAGE_KEYS.BRANCHES, []);
    const list = Array.isArray(raw) ? raw : [];
    const locked = this.getLockedBranchId();
    if (locked) {
      return list.filter((b) => b && b.id === locked);
    }
    return list;
  },

  saveBranch(branch: BusinessBranch): boolean {
    if (this.isBranchLockedAccount()) return false;
    const raw = readFromStorage<BusinessBranch[]>(STORAGE_KEYS.BRANCHES, []);
    const list = Array.isArray(raw) ? raw : [];
    const cleanEmail = branch.email ? branch.email.trim().toLowerCase() : undefined;
    const sanitized: BusinessBranch = {
      ...branch,
      email: cleanEmail || undefined,
    };
    const idx = list.findIndex((b) => b.id === sanitized.id);
    const next = idx >= 0 ? list.map((b) => (b.id === sanitized.id ? sanitized : b)) : [sanitized, ...list];
    const ok = writeToStorage(STORAGE_KEYS.BRANCHES, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  saveBranches(branches: BusinessBranch[]): boolean {
    const locked = this.getLockedBranchId();
    if (locked) {
      return writeToStorage(
        STORAGE_KEYS.BRANCHES,
        (Array.isArray(branches) ? branches : []).filter((b) => b && b.id === locked)
      );
    }
    return writeToStorage(STORAGE_KEYS.BRANCHES, branches);
  },

  deleteBranch(id: string): boolean {
    if (this.isBranchLockedAccount()) return false;
    const raw = readFromStorage<BusinessBranch[]>(STORAGE_KEYS.BRANCHES, []);
    const list = Array.isArray(raw) ? raw : [];
    const ok = writeToStorage(STORAGE_KEYS.BRANCHES, list.filter((b) => b.id !== id));
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  getDepartments(): BusinessDepartment[] {
    const INIT_KEY = branchScopedRawKey('brivu_departments_initialized_v1');
    const stored = readFromStorage<BusinessDepartment[]>(STORAGE_KEYS.DEPARTMENTS, []);
    if (Array.isArray(stored) && stored.length > 0) {
      if (typeof window !== 'undefined') {
        try { localStorage.setItem(INIT_KEY, '1'); } catch {}
      }
      return stored;
    }
    if (typeof window !== 'undefined') {
      try {
        if (localStorage.getItem(INIT_KEY) === '1' && Array.isArray(stored)) {
          return stored;
        }
      } catch {}
    }
    const now = new Date().toISOString();
    const defaults: BusinessDepartment[] = [
      { id: 'dept-kitchen', name: 'Kitchen', code: 'kitchen', isActive: true, createdAt: now, updatedAt: now },
      { id: 'dept-bar', name: 'Bar', code: 'bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'dept-counter', name: 'Restaurant Counter', code: 'counter', defaultFallback: true, isActive: true, createdAt: now, updatedAt: now },
      { id: 'dept-reception', name: 'Hotel Reception', code: 'reception', isActive: true, createdAt: now, updatedAt: now },
      { id: 'dept-room-service', name: 'Room Service', code: 'room_service', isActive: true, createdAt: now, updatedAt: now },
    ];
    writeToStorage(STORAGE_KEYS.DEPARTMENTS, defaults);
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(INIT_KEY, '1'); } catch {}
    }
    return defaults;
  },

  saveDepartment(dept: BusinessDepartment): boolean {
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(branchScopedRawKey('brivu_departments_initialized_v1'), '1'); } catch {}
    }
    const list = this.getDepartments();
    const cleanedList = dept.defaultFallback
      ? list.map((d) => (d.id !== dept.id ? { ...d, defaultFallback: false } : d))
      : list;
    const idx = cleanedList.findIndex((d) => d.id === dept.id);
    const next = idx >= 0 ? cleanedList.map((d) => (d.id === dept.id ? dept : d)) : [dept, ...cleanedList];
    const ok = writeToStorage(STORAGE_KEYS.DEPARTMENTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  saveDepartments(departments: BusinessDepartment[]): boolean {
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(branchScopedRawKey('brivu_departments_initialized_v1'), '1'); } catch {}
    }
    return writeToStorage(STORAGE_KEYS.DEPARTMENTS, departments);
  },

  deleteDepartment(id: string): boolean {
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(branchScopedRawKey('brivu_departments_initialized_v1'), '1'); } catch {}
    }
    const ok = writeToStorage(STORAGE_KEYS.DEPARTMENTS, this.getDepartments().filter((d) => d.id !== id));
    if (ok) {
      const cats = this.getMenuCategories();
      let catsChanged = false;
      const updatedCats = cats.map((c) => {
        if (c.defaultDepartmentId === id) {
          catsChanged = true;
          return { ...c, defaultDepartmentId: '', updatedAt: new Date().toISOString() };
        }
        return c;
      });
      if (catsChanged) {
        writeToStorage(STORAGE_KEYS.MENU_CATEGORIES, updatedCats);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
      }
    }
    return ok;
  },

  getMenuCategories(): MenuCategory[] {
    const now = new Date().toISOString();
    const defaultSeeds: MenuCategory[] = [
      { id: 'mcat-meals', name: 'Meals & Food', kind: 'food', sortOrder: 1, defaultDepartmentId: 'dept-kitchen', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-soft-drinks', name: 'Drinks', kind: 'non_alcoholic_drink', sortOrder: 2, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-alcohol', name: 'Beer & Cider', kind: 'alcoholic_drink', sortOrder: 3, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-wines-liquors', name: 'Wines & Liquors', kind: 'alcoholic_drink', sortOrder: 4, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-cocktails', name: 'Cocktails & Mocktails', kind: 'alcoholic_drink', sortOrder: 5, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-snacks', name: 'Desserts & Sweets', kind: 'snack', sortOrder: 6, defaultDepartmentId: 'dept-kitchen', isActive: true, createdAt: now, updatedAt: now },
    ];
    let deletedDefaultIds = new Set<string>();
    if (typeof window !== 'undefined') {
      try {
        const rawDeleted = window.localStorage.getItem(branchScopedRawKey('brivu_menu_cats_deleted_ids_v1'));
        if (rawDeleted) {
          const parsed = JSON.parse(rawDeleted);
          if (Array.isArray(parsed)) deletedDefaultIds = new Set(parsed.map((id) => String(id)));
        }
      } catch {}
    }

    const stored = readFromStorage<MenuCategory[]>(STORAGE_KEYS.MENU_CATEGORIES, [])
      .filter((c: any) => c && !c._seededMarker);
    if (Array.isArray(stored) && stored.length > 0) {
      const legacyRenameMap: Record<string, { legacyNames: string[]; nextName: string; sortOrder: number }> = {
        'mcat-soft-drinks': { legacyNames: ['soda, water & juice'], nextName: 'Drinks', sortOrder: 2 },
        'mcat-alcohol': { legacyNames: ['beer, wine & spirits'], nextName: 'Beer & Cider', sortOrder: 3 },
        'mcat-snacks': { legacyNames: ['snacks & breakfast'], nextName: 'Desserts & Sweets', sortOrder: 6 },
      };
      let changed = false;
      const migrated = stored.map((c) => {
        const rule = legacyRenameMap[c.id];
        if (rule && rule.legacyNames.includes(String(c.name || '').trim().toLowerCase())) {
          changed = true;
          return { ...c, name: rule.nextName, sortOrder: rule.sortOrder, updatedAt: now };
        }
        return c;
      });
      const existingIds = new Set(migrated.map((c) => c.id));
      for (const seed of defaultSeeds) {
        if (!existingIds.has(seed.id) && !deletedDefaultIds.has(seed.id)) {
          migrated.push(seed);
          changed = true;
        }
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(branchScopedRawKey('brivu_menu_cats_v2_migrated'), '1');
        } catch {}
      }
      if (changed) {
        migrated.sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
        writeToStorage(STORAGE_KEYS.MENU_CATEGORIES, migrated);
      }
      return migrated;
    }
    const initialSeeds = defaultSeeds.filter((s) => !deletedDefaultIds.has(s.id));
    writeToStorage(STORAGE_KEYS.MENU_CATEGORIES, initialSeeds);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(branchScopedRawKey('brivu_menu_cats_v2_migrated'), '1');
      } catch {}
    }
    return initialSeeds;
  },

  saveMenuCategory(cat: MenuCategory): boolean {
    if (typeof window !== 'undefined') {
      try {
        const deletedKey = branchScopedRawKey('brivu_menu_cats_deleted_ids_v1');
        const rawDeleted = window.localStorage.getItem(deletedKey);
        if (rawDeleted) {
          const parsed = JSON.parse(rawDeleted);
          if (Array.isArray(parsed) && parsed.includes(cat.id)) {
            window.localStorage.setItem(
              deletedKey,
              JSON.stringify(parsed.filter((id) => id !== cat.id))
            );
          }
        }
      } catch {}
    }
    const list = this.getMenuCategories();
    const idx = list.findIndex((c) => c.id === cat.id);
    const next = idx >= 0 ? list.map((c) => (c.id === cat.id ? cat : c)) : [...list, cat];
    const ok = writeToStorage(STORAGE_KEYS.MENU_CATEGORIES, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  saveMenuCategories(categories: MenuCategory[]): boolean {
    const cleanIncoming = (Array.isArray(categories) ? categories : []).filter((c: any) => c && !c._seededMarker);
    let deletedDefaultIds = new Set<string>();
    if (typeof window !== 'undefined') {
      try {
        const rawDeleted = window.localStorage.getItem(branchScopedRawKey('brivu_menu_cats_deleted_ids_v1'));
        if (rawDeleted) {
          const parsed = JSON.parse(rawDeleted);
          if (Array.isArray(parsed)) deletedDefaultIds = new Set(parsed.map((id) => String(id)));
        }
      } catch {}
    }
    const now = new Date().toISOString();
    const defaultSeeds: MenuCategory[] = [
      { id: 'mcat-meals', name: 'Meals & Food', kind: 'food', sortOrder: 1, defaultDepartmentId: 'dept-kitchen', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-soft-drinks', name: 'Drinks', kind: 'non_alcoholic_drink', sortOrder: 2, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-alcohol', name: 'Beer & Cider', kind: 'alcoholic_drink', sortOrder: 3, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-wines-liquors', name: 'Wines & Liquors', kind: 'alcoholic_drink', sortOrder: 4, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-cocktails', name: 'Cocktails & Mocktails', kind: 'alcoholic_drink', sortOrder: 5, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: now, updatedAt: now },
      { id: 'mcat-snacks', name: 'Desserts & Sweets', kind: 'snack', sortOrder: 6, defaultDepartmentId: 'dept-kitchen', isActive: true, createdAt: now, updatedAt: now },
    ];
    const merged = [...cleanIncoming];
    const ids = new Set(merged.map((c) => c.id));
    for (const seed of defaultSeeds) {
      if (!ids.has(seed.id) && !deletedDefaultIds.has(seed.id)) {
        merged.push(seed);
      }
    }
    merged.sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
    return writeToStorage(STORAGE_KEYS.MENU_CATEGORIES, merged);
  },

  getDeletedMenuCategoryIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_MENU_CATEGORIES, []);
    return Array.isArray(raw) ? raw : [];
  },

  deleteMenuCategory(id: string): boolean {
    const current = this.getDeletedMenuCategoryIds();
    const nextSet = new Set(current.map((x) => String(x || '').trim()));
    if (id) nextSet.add(String(id).trim());
    writeToStorage(STORAGE_KEYS.DELETED_MENU_CATEGORIES, Array.from(nextSet).slice(-500));
    const existing = this.getMenuCategories();
    const target = existing.find((c) => c.id === id);
    const fallbackParent = target?.parentCategoryId;
    const nextList = existing
      .filter((c) => c.id !== id)
      .map((c) =>
        c.parentCategoryId === id
          ? { ...c, parentCategoryId: fallbackParent || undefined }
          : c
      );
    const ok = writeToStorage(STORAGE_KEYS.MENU_CATEGORIES, nextList);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  getDeletedMenuItemIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_MENU_ITEMS, []);
    return Array.isArray(raw) ? raw : [];
  },

  recordDeletedMenuItemId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedMenuItemIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      writeToStorage(STORAGE_KEYS.DELETED_MENU_ITEMS, [...current, clean].slice(-500));
    }
  },

  unmarkDeletedMenuItemId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedMenuItemIds();
    const next = current.filter((x) => String(x).trim().toLowerCase() !== clean);
    if (next.length !== current.length) {
      writeToStorage(STORAGE_KEYS.DELETED_MENU_ITEMS, next);
    }
  },

  getMenuItems(): MenuItem[] {
    const raw = readFromStorage<MenuItem[]>(STORAGE_KEYS.MENU_ITEMS, []);
    const deletedSet = new Set(this.getDeletedMenuItemIds().map((x) => String(x || '').trim().toLowerCase()));
    if (!Array.isArray(raw)) return [];
    const activeItems = deletedSet.size === 0
      ? raw
      : raw.filter((m) => m && m.id && !deletedSet.has(String(m.id).trim().toLowerCase()));
    return this.filterByBranch(activeItems);
  },

  saveMenuItem(item: MenuItem): boolean {
    if (item?.id) this.unmarkDeletedMenuItemId(item.id);
    const stamped = this.stampActiveBranch(item);
    const raw = readFromStorage<MenuItem[]>(STORAGE_KEYS.MENU_ITEMS, []);
    const list = Array.isArray(raw) ? raw : [];
    const idx = list.findIndex((m) => m.id === stamped.id);
    const next = idx >= 0 ? list.map((m) => (m.id === stamped.id ? stamped : m)) : [stamped, ...list];
    const ok = writeToStorage(STORAGE_KEYS.MENU_ITEMS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  saveMenuItems(items: MenuItem[]): boolean {
    const deletedSet = new Set(this.getDeletedMenuItemIds().map((x) => String(x || '').trim().toLowerCase()));
    const filtered = (Array.isArray(items) ? items : [])
      .filter((m) => m && m.id && !deletedSet.has(String(m.id).trim().toLowerCase()))
      .map((m) => this.stampActiveBranch(m));
    return writeToStorage(STORAGE_KEYS.MENU_ITEMS, filtered);
  },

  deleteMenuItem(id: string): boolean {
    this.recordDeletedMenuItemId(id);
    const raw = readFromStorage<MenuItem[]>(STORAGE_KEYS.MENU_ITEMS, []);
    const ok = writeToStorage(STORAGE_KEYS.MENU_ITEMS, (raw || []).filter((m) => m.id !== id));
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  getBusinessRooms(): BusinessRoom[] {
    const deletedSet = new Set(this.getDeletedRoomIds().map((x) => String(x || '').trim().toLowerCase()));
    const raw = readFromStorage<BusinessRoom[]>(STORAGE_KEYS.BUSINESS_ROOMS, []);
    if (Array.isArray(raw) && raw.length > 0) {
      const filtered = raw.filter((rm) => {
        if (!rm || !rm.id) return false;
        const ids = [rm.id, rm.linkedQrRoomId, rm.qrRoomId]
          .map((x) => String(x || '').trim().toLowerCase())
          .filter(Boolean);
        return !ids.some((id) => deletedSet.has(id));
      });
      if (filtered.length !== raw.length) {
        writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, filtered);
      }
      return this.filterByBranch(filtered);
    }
    // Bootstrap seamlessly from any existing Rooms QR items if user already configured rooms
    const qrRooms = this.getRoomsQrItems();
    if (qrRooms.length > 0) {
      const now = new Date().toISOString();
      const mapped: BusinessRoom[] = qrRooms.map((qr) => {
        const nightly = Number((qr as any).pricePerNight ?? (qr as any).price ?? 0) || 0;
        return {
          id: qr.id,
          roomNumber: qr.name.replace(/^room\s+/i, '').trim() || qr.name,
          name: qr.name,
          roomType: qr.bedType || 'Standard',
          overnightPrice: nightly,
          shortStayPrice: Math.round(nightly * 0.5),
          shortStayDurationHours: 4,
          occupancy: qr.occupancy || '2 Guests',
          bedType: qr.bedType,
          amenities: Array.isArray(qr.amenities) ? qr.amenities : [],
          photos: Array.isArray(qr.photos) ? qr.photos.filter(Boolean) : [],
          description: qr.description,
          isAvailable: qr.isAvailable !== false,
          qrRoomId: qr.id,
          linkedQrRoomId: qr.id,
          createdAt: qr.createdAt || now,
          updatedAt: now,
        };
      });
      writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, mapped);
      return this.filterByBranch(mapped);
    }
    return [];
  },

  mergeIncomingBusinessRoomsFromD1(incomingRooms: BusinessRoom[]): BusinessRoom[] {
    const deletedSet = new Set(this.getDeletedRoomIds().map((x) => String(x || '').trim().toLowerCase()));
    const local = this._getRawBusinessRooms();
    const byId = new Map<string, BusinessRoom>();
    for (const rm of local) {
      if (rm?.id) byId.set(rm.id, rm);
    }

    for (const inc of incomingRooms || []) {
      if (!inc || !inc.id) continue;
      const incIds = [inc.id, inc.linkedQrRoomId, inc.qrRoomId]
        .map((x) => String(x || '').trim().toLowerCase())
        .filter(Boolean);
      if (incIds.some((id) => deletedSet.has(id))) continue;

      const prev = byId.get(inc.id);
      if (!prev) {
        byId.set(inc.id, inc);
      } else {
        const prevTs = prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
        const incTs = inc.updatedAt ? new Date(inc.updatedAt).getTime() : 0;
        const prevPhotos = Array.isArray(prev.photos) ? prev.photos.filter(Boolean) : [];
        const incPhotos = Array.isArray(inc.photos) ? inc.photos.filter(Boolean) : [];
        if (prevTs > incTs) {
          byId.set(inc.id, {
            ...inc,
            ...prev,
            photos: prevPhotos.length > 0 ? prevPhotos : incPhotos,
            overnightPrice: prev.overnightPrice > 0 ? prev.overnightPrice : Number(inc.overnightPrice || 0),
          });
        } else {
          byId.set(inc.id, {
            ...prev,
            ...inc,
            photos: incPhotos.length > 0 ? incPhotos : prevPhotos,
            overnightPrice: Number(inc.overnightPrice || 0) > 0 ? Number(inc.overnightPrice || 0) : prev.overnightPrice,
            shortStayPrice: Number(inc.shortStayPrice || 0) > 0 ? Number(inc.shortStayPrice || 0) : prev.shortStayPrice,
          });
        }
      }
    }

    const merged = Array.from(byId.values());
    writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, merged);
    return merged;
  },

  syncQrRoomToBusinessRooms(qr: RoomQrItem): BusinessRoom {
    const raw = readFromStorage<BusinessRoom[]>(STORAGE_KEYS.BUSINESS_ROOMS, []);
    const list = Array.isArray(raw) ? [...raw] : [];
    const qrNameNorm = String(qr.name || '').trim().toLowerCase();
    const qrNumNorm = qrNameNorm.replace(/^room\s+/i, '').trim();
    const nightly = Number((qr as any).pricePerNight ?? (qr as any).price ?? 0) || 0;
    const now = new Date().toISOString();

    const idx = list.findIndex(
      (r) =>
        r.id === qr.id ||
        r.linkedQrRoomId === qr.id ||
        r.qrRoomId === qr.id ||
        (qrNameNorm && r.name.trim().toLowerCase() === qrNameNorm) ||
        (qrNumNorm && r.roomNumber.replace(/^room\s+/i, '').trim().toLowerCase() === qrNumNorm)
    );

    const existing = idx >= 0 ? list[idx] : undefined;
    this.removeDeletedRoomIds(
      [qr.id, existing?.id || '', existing?.linkedQrRoomId || '', existing?.qrRoomId || ''].filter(Boolean)
    );

    const synced: BusinessRoom = {
      id: existing?.id || qr.id,
      roomNumber: existing?.roomNumber || (qr.name.replace(/^room\s+/i, '').trim() || qr.name),
      name: qr.name || existing?.name || 'Room',
      roomType: qr.bedType || existing?.roomType || 'Standard',
      branchId: existing?.branchId,
      branchName: existing?.branchName,
      description: qr.description ?? existing?.description,
      photos: Array.isArray(qr.photos) ? qr.photos.filter(Boolean) : (existing?.photos || []),
      overnightPrice: nightly > 0 ? nightly : (existing?.overnightPrice || 0),
      shortStayPrice:
        existing && existing.shortStayPrice > 0
          ? existing.shortStayPrice
          : Math.round((nightly > 0 ? nightly : existing?.overnightPrice || 0) * 0.5),
      shortStayDurationHours: existing?.shortStayDurationHours || 4,
      hourlyPrice: existing?.hourlyPrice,
      occupancy: qr.occupancy || existing?.occupancy || '2 Guests',
      bedType: qr.bedType || existing?.bedType,
      amenities: Array.isArray(qr.amenities) ? qr.amenities : (existing?.amenities || []),
      isAvailable: qr.isAvailable !== false,
      qrRoomId: qr.id,
      linkedQrRoomId: qr.id,
      createdAt: existing?.createdAt || qr.createdAt || now,
      updatedAt: now,
    };

    const next = idx >= 0 ? list.map((r, i) => (i === idx ? synced : r)) : [synced, ...list];
    writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return synced;
  },

  syncBusinessRoomToQrRooms(room: BusinessRoom): RoomQrItem[] {
    const profile = this.getProfile();
    const list = [...this.getRoomsQrItems()];
    const rmNameNorm = String(room.name || '').trim().toLowerCase();
    const rmNumNorm = String(room.roomNumber || '').replace(/^room\s+/i, '').trim().toLowerCase();

    const idx = list.findIndex(
      (qr) =>
        qr.id === room.linkedQrRoomId ||
        qr.id === room.qrRoomId ||
        qr.id === room.id ||
        (rmNameNorm && qr.name.trim().toLowerCase() === rmNameNorm) ||
        (rmNumNorm && qr.name.replace(/^room\s+/i, '').trim().toLowerCase() === rmNumNorm)
    );

    const existing = idx >= 0 ? list[idx] : undefined;
    const syncedQr: RoomQrItem = {
      id: existing?.id || room.linkedQrRoomId || room.qrRoomId || room.id,
      name: room.name || `Room ${room.roomNumber}`,
      pricePerNight: Number(room.overnightPrice || existing?.pricePerNight || 0),
      currency: existing?.currency || profile.currency || 'UGX',
      occupancy: room.occupancy || existing?.occupancy || '2 Guests',
      bedType: room.bedType || (room.roomType !== 'Standard' ? room.roomType : existing?.bedType),
      amenities: Array.isArray(room.amenities) ? room.amenities : (existing?.amenities || []),
      description: room.description ?? existing?.description,
      photos: Array.isArray(room.photos) ? room.photos.filter(Boolean) : (existing?.photos || []),
      isAvailable: room.isAvailable !== false,
      whatsappPhone: existing?.whatsappPhone || (profile.whatsapp || profile.phone || undefined),
      ctaText: existing?.ctaText || 'Book',
      darkColor: existing?.darkColor || '#059669',
      lightColor: existing?.lightColor || '#ffffff',
      eyeColor: existing?.eyeColor || '#047857',
      boxBgColor: existing?.boxBgColor,
      boxBorderColor: existing?.boxBorderColor,
      createdAt: existing?.createdAt || room.createdAt || new Date().toISOString(),
    };

    this.removeDeletedRoomIds(
      [room.id, room.linkedQrRoomId || '', room.qrRoomId || '', syncedQr.id].filter(Boolean)
    );

    const next = idx >= 0 ? list.map((q, i) => (i === idx ? syncedQr : q)) : [syncedQr, ...list];
    writeToStorage(STORAGE_KEYS.ROOMS_QR, next);

    // Ensure BusinessRoom holds linkedQrRoomId
    if (room.linkedQrRoomId !== syncedQr.id || room.qrRoomId !== syncedQr.id) {
      const bizRooms = readFromStorage<BusinessRoom[]>(STORAGE_KEYS.BUSINESS_ROOMS, []);
      if (Array.isArray(bizRooms)) {
        const updatedBiz = bizRooms.map((b) =>
          b.id === room.id ? { ...b, qrRoomId: syncedQr.id, linkedQrRoomId: syncedQr.id } : b
        );
        writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, updatedBiz);
      }
    }
    return next;
  },

  removeSyncedQrAndBusinessRoom(targetId: string): {
    remainingQrRooms: RoomQrItem[];
    remainingBusinessRooms: BusinessRoom[];
    deletedIds: string[];
  } {
    const cleanTarget = String(targetId || '').trim();
    const cleanTargetLower = cleanTarget.toLowerCase();
    const qrList = readFromStorage<RoomQrItem[]>(STORAGE_KEYS.ROOMS_QR, []) || [];
    const bizList = readFromStorage<BusinessRoom[]>(STORAGE_KEYS.BUSINESS_ROOMS, []) || [];

    const matchedBiz = bizList.find((b) => {
      const ids = [b.id, b.linkedQrRoomId, b.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
      return ids.includes(cleanTargetLower);
    });
    const matchedQr = qrList.find((q) => {
      const qIdLower = String(q.id || '').trim().toLowerCase();
      if (qIdLower === cleanTargetLower) return true;
      if (matchedBiz) {
        const bizIds = [matchedBiz.id, matchedBiz.linkedQrRoomId, matchedBiz.qrRoomId]
          .map((x) => String(x || '').trim().toLowerCase())
          .filter(Boolean);
        if (bizIds.includes(qIdLower)) return true;
        const bName = String(matchedBiz.name || '').trim().toLowerCase();
        const bNum = String(matchedBiz.roomNumber || '').replace(/^room\s+/i, '').trim().toLowerCase();
        const qName = String(q.name || '').trim().toLowerCase();
        const qNum = qName.replace(/^room\s+/i, '').trim();
        if ((bName && qName === bName) || (bNum && qNum === bNum)) return true;
      }
      return false;
    });

    const idsToRemove = new Set<string>();
    const addId = (val?: string) => {
      const clean = String(val || '').trim();
      if (clean) idsToRemove.add(clean);
    };
    addId(cleanTarget);
    if (matchedBiz) {
      addId(matchedBiz.id);
      addId(matchedBiz.linkedQrRoomId);
      addId(matchedBiz.qrRoomId);
    }
    if (matchedQr) {
      addId(matchedQr.id);
      const qName = String(matchedQr.name || '').trim().toLowerCase();
      const qNum = qName.replace(/^room\s+/i, '').trim();
      for (const b of bizList) {
        const bIds = [b.id, b.linkedQrRoomId, b.qrRoomId].map((x) => String(x || '').trim());
        const bName = String(b.name || '').trim().toLowerCase();
        const bNum = String(b.roomNumber || '').replace(/^room\s+/i, '').trim().toLowerCase();
        if (
          bIds.includes(matchedQr.id) ||
          (qName && bName === qName) ||
          (qNum && bNum === qNum)
        ) {
          addId(b.id);
          addId(b.linkedQrRoomId);
          addId(b.qrRoomId);
        }
      }
    }

    const deletedIds = Array.from(idsToRemove);
    const idsToRemoveLower = new Set(deletedIds.map((x) => x.toLowerCase()));
    this.addDeletedRoomIds(deletedIds);

    const remainingQrRooms = qrList.filter(
      (q) => q && q.id && !idsToRemoveLower.has(String(q.id).trim().toLowerCase())
    );
    const remainingBusinessRooms = bizList.filter((b) => {
      if (!b || !b.id) return false;
      const bIds = [b.id, b.linkedQrRoomId, b.qrRoomId]
        .map((x) => String(x || '').trim().toLowerCase())
        .filter(Boolean);
      return !bIds.some((id) => idsToRemoveLower.has(id));
    });

    writeToStorage(STORAGE_KEYS.ROOMS_QR, remainingQrRooms);
    writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, remainingBusinessRooms);

    // Also scrub deleted rooms from any locally cached QR hosted pages
    try {
      const hosted = this.getHostedQRPages();
      let hostedChanged = false;
      const scrubbedHosted = hosted.map((p) => {
        if (!Array.isArray(p?.roomsQrItems)) return p;
        const nextItems = p.roomsQrItems.filter(
          (rm) => rm && rm.id && !idsToRemoveLower.has(String(rm.id).trim().toLowerCase())
        );
        if (nextItems.length !== p.roomsQrItems.length) {
          hostedChanged = true;
          return { ...p, roomsQrItems: nextItems };
        }
        return p;
      });
      if (hostedChanged) {
        writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, scrubbedHosted);
      }
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return { remainingQrRooms, remainingBusinessRooms, deletedIds };
  },

  reconcileRoomsBidirectional(): { businessRooms: BusinessRoom[]; qrRooms: RoomQrItem[] } {
    const qrRooms = this.getRoomsQrItems();
    const bizRooms = this._getRawBusinessRooms();

    // Sync any QR room missing from BusinessRooms into BusinessRooms
    let bizChanged = false;
    let qrChanged = false;
    const nextBiz = [...bizRooms];
    const nextQr = [...qrRooms];

    for (const qr of nextQr) {
      const qrNameNorm = String(qr.name || '').trim().toLowerCase();
      const qrNumNorm = qrNameNorm.replace(/^room\s+/i, '').trim();
      const matchIdx = nextBiz.findIndex(
        (b) =>
          b.id === qr.id ||
          b.linkedQrRoomId === qr.id ||
          b.qrRoomId === qr.id ||
          (qrNameNorm && b.name.trim().toLowerCase() === qrNameNorm) ||
          (qrNumNorm && b.roomNumber.replace(/^room\s+/i, '').trim().toLowerCase() === qrNumNorm)
      );
      if (matchIdx === -1) {
        this.syncQrRoomToBusinessRooms(qr);
        bizChanged = true;
      } else {
        const existingBiz = nextBiz[matchIdx];
        const bizPhotos = Array.isArray(existingBiz.photos) ? existingBiz.photos.filter(Boolean) : [];
        const qrPhotos = Array.isArray(qr.photos) ? qr.photos.filter(Boolean) : [];
        const qrNightly = Number((qr as any).pricePerNight ?? (qr as any).price ?? 0) || 0;
        let patchedBiz = existingBiz;
        let touched = false;

        if (bizPhotos.length === 0 && qrPhotos.length > 0) {
          patchedBiz = { ...patchedBiz, photos: qrPhotos };
          touched = true;
        }
        if ((patchedBiz.overnightPrice || 0) <= 0 && qrNightly > 0) {
          patchedBiz = {
            ...patchedBiz,
            overnightPrice: qrNightly,
            shortStayPrice:
              (patchedBiz.shortStayPrice || 0) > 0 ? patchedBiz.shortStayPrice : Math.round(qrNightly * 0.5),
          };
          touched = true;
        }
        if (!patchedBiz.linkedQrRoomId || !patchedBiz.qrRoomId) {
          patchedBiz = { ...patchedBiz, linkedQrRoomId: qr.id, qrRoomId: qr.id };
          touched = true;
        }
        if (touched) {
          nextBiz[matchIdx] = patchedBiz;
          bizChanged = true;
        }
      }
    }

    if (bizChanged) {
      writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, nextBiz);
    }

    const latestBiz = bizChanged ? this._getRawBusinessRooms() : nextBiz;
    for (const b of latestBiz) {
      const bNameNorm = String(b.name || '').trim().toLowerCase();
      const bNumNorm = String(b.roomNumber || '').replace(/^room\s+/i, '').trim().toLowerCase();
      const qrMatchIdx = nextQr.findIndex(
        (q) =>
          q.id === b.linkedQrRoomId ||
          q.id === b.qrRoomId ||
          q.id === b.id ||
          (bNameNorm && q.name.trim().toLowerCase() === bNameNorm) ||
          (bNumNorm && q.name.replace(/^room\s+/i, '').trim().toLowerCase() === bNumNorm)
      );
      if (qrMatchIdx === -1) {
        this.syncBusinessRoomToQrRooms(b);
      } else {
        const existingQr = nextQr[qrMatchIdx];
        const qrPhotos = Array.isArray(existingQr.photos) ? existingQr.photos.filter(Boolean) : [];
        const bizPhotos = Array.isArray(b.photos) ? b.photos.filter(Boolean) : [];
        let patchedQr = existingQr;
        let touchedQr = false;

        if (qrPhotos.length === 0 && bizPhotos.length > 0) {
          patchedQr = { ...patchedQr, photos: bizPhotos };
          touchedQr = true;
        }
        if (Number(patchedQr.pricePerNight || 0) <= 0 && Number(b.overnightPrice || 0) > 0) {
          patchedQr = { ...patchedQr, pricePerNight: Number(b.overnightPrice || 0) };
          touchedQr = true;
        }
        if (touchedQr) {
          nextQr[qrMatchIdx] = patchedQr;
          qrChanged = true;
        }
      }
    }

    if (qrChanged) {
      writeToStorage(STORAGE_KEYS.ROOMS_QR, nextQr);
    }

    return {
      businessRooms: this.getBusinessRooms(),
      qrRooms: this.getRoomsQrItems(),
    };
  },

  saveBusinessRoom(room: BusinessRoom): boolean {
    this.removeDeletedRoomIds([room.id, room.linkedQrRoomId || '', room.qrRoomId || ''].filter(Boolean));
    const list = this._getRawBusinessRooms();
    const stamped = this.stampActiveBranch(room);
    const idx = list.findIndex((r) => r.id === stamped.id);
    const next = idx >= 0 ? list.map((r) => (r.id === stamped.id ? stamped : r)) : [stamped, ...list];
    const ok = writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  saveBusinessRooms(rooms: BusinessRoom[]): boolean {
    return writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, rooms);
  },

  deleteBusinessRoom(id: string): boolean {
    this.addDeletedRoomIds([id]);
    const ok = writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, this._getRawBusinessRooms().filter((r) => r.id !== id));
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  getOrderNotifications(): OrderNotificationItem[] {
    const raw = readFromStorage<OrderNotificationItem[]>(STORAGE_KEYS.ORDER_NOTIFICATIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    const now = new Date();
    const byKey = new Map<string, OrderNotificationItem>();
    let prunedOrDeduped = false;

    for (const item of list) {
      if (!item || !item.orderId) {
        prunedOrDeduped = true;
        continue;
      }
      if (!isNotificationInCurrentKampalaMonth(item, now)) {
        prunedOrDeduped = true;
        continue;
      }
      const recipKey = item.recipientId || (item.targetOwner ? 'owner' : 'staff');
      const dedupeKey = `${item.orderId}::${recipKey}`;
      const prev = byKey.get(dedupeKey);
      if (!prev) {
        byKey.set(dedupeKey, item);
      } else {
        prunedOrDeduped = true;
        const prevTs = String(prev.updatedAt || prev.createdAt || '');
        const itemTs = String(item.updatedAt || item.createdAt || '');
        if (itemTs >= prevTs) {
          byKey.set(dedupeKey, {
            ...item,
            createdAt: prev.createdAt && prev.createdAt < item.createdAt ? prev.createdAt : item.createdAt,
          });
        }
      }
    }

    const result = Array.from(byKey.values()).sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    );

    if (prunedOrDeduped) {
      writeToStorage(STORAGE_KEYS.ORDER_NOTIFICATIONS, result.slice(0, 150));
    }
    return result;
  },

  upsertOrderNotification(notif: OrderNotificationItem, options?: { silent?: boolean }): OrderNotificationItem {
    const list = this.getOrderNotifications();
    const recipKey = notif.recipientId || (notif.targetOwner ? 'owner' : 'staff');
    const existingIdx = list.findIndex(
      (n) =>
        n.id === notif.id ||
        (n.orderId === notif.orderId && (n.recipientId || (n.targetOwner ? 'owner' : 'staff')) === recipKey)
    );

    const existing = existingIdx >= 0 ? list[existingIdx] : undefined;
    const nowIso = new Date().toISOString();
    const merged: OrderNotificationItem = existing
      ? {
          ...existing,
          ...notif,
          id: existing.id || notif.id,
          createdAt: existing.createdAt || notif.createdAt || nowIso,
          updatedAt: notif.updatedAt || nowIso,
        }
      : {
          ...notif,
          createdAt: notif.createdAt || nowIso,
          updatedAt: notif.updatedAt || notif.createdAt || nowIso,
        };

    const next = [merged, ...list.filter((_, idx) => idx !== existingIdx)]
      .filter((item) => isNotificationInCurrentKampalaMonth(item))
      .sort((a, b) =>
        String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
      )
      .slice(0, 150);

    writeToStorage(STORAGE_KEYS.ORDER_NOTIFICATIONS, next);
    if (!options?.silent && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_order_notification', { detail: merged }));
    }
    return merged;
  },

  addOrderNotification(notif: OrderNotificationItem): void {
    this.upsertOrderNotification(notif);
  },

  saveOrderNotifications(list: OrderNotificationItem[]): void {
    const now = new Date();
    const byKey = new Map<string, OrderNotificationItem>();
    for (const item of Array.isArray(list) ? list : []) {
      if (!item || !item.orderId || !isNotificationInCurrentKampalaMonth(item, now)) continue;
      const recipKey = item.recipientId || (item.targetOwner ? 'owner' : 'staff');
      const dedupeKey = `${item.orderId}::${recipKey}`;
      const prev = byKey.get(dedupeKey);
      if (!prev || String(item.updatedAt || item.createdAt || '') >= String(prev.updatedAt || prev.createdAt || '')) {
        byKey.set(dedupeKey, {
          ...item,
          createdAt: prev?.createdAt && prev.createdAt < item.createdAt ? prev.createdAt : item.createdAt,
        });
      }
    }
    const clean = Array.from(byKey.values())
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
      .slice(0, 150);
    writeToStorage(STORAGE_KEYS.ORDER_NOTIFICATIONS, clean);
  },

  markOrderNotificationsRead(ids: string[], actorId: string): void {
    const set = new Set(ids);
    const nowIso = new Date().toISOString();
    const next = this.getOrderNotifications().map((n) => {
      if (!set.has(n.id)) return n;
      const readers = new Set(n.readByActorIds || []);
      readers.add(actorId);
      const isRecipientReading = !n.recipientId || n.recipientId === actorId || actorId === 'owner';
      return {
        ...n,
        isRead: isRecipientReading ? true : n.isRead,
        readAt: isRecipientReading ? n.readAt || nowIso : n.readAt,
        readByActorIds: Array.from(readers),
      };
    });
    writeToStorage(STORAGE_KEYS.ORDER_NOTIFICATIONS, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_order_notification'));
    }
  },

  getOfflineOrderQueue(): OfflineOrderMutation[] {
    const raw = readFromStorage<OfflineOrderMutation[]>(STORAGE_KEYS.OFFLINE_ORDER_QUEUE, []);
    return Array.isArray(raw) ? raw : [];
  },

  enqueueOfflineOrderMutation(item: OfflineOrderMutation): void {
    const list = this.getOfflineOrderQueue();
    const next = [...list.filter((q) => q.clientRequestId !== item.clientRequestId), item];
    writeToStorage(STORAGE_KEYS.OFFLINE_ORDER_QUEUE, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_offline_queue_changed', { detail: next.length }));
    }
  },

  removeOfflineOrderMutation(id: string): void {
    const next = this.getOfflineOrderQueue().filter((q) => q.id !== id && q.clientRequestId !== id);
    writeToStorage(STORAGE_KEYS.OFFLINE_ORDER_QUEUE, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_offline_queue_changed', { detail: next.length }));
    }
  },

  updateOfflineOrderQueue(queue: OfflineOrderMutation[]): void {
    writeToStorage(STORAGE_KEYS.OFFLINE_ORDER_QUEUE, queue);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_offline_queue_changed', { detail: queue.length }));
    }
  },

  getOrders(): BusinessOrder[] {
    const raw = readFromStorage<BusinessOrder[]>(STORAGE_KEYS.ORDERS, []);
    const list = Array.isArray(raw) ? raw : [];
    const deletedSet = new Set(this.getDeletedOrderIds());
    return this.filterByBranch(deletedSet.size > 0 ? list.filter((o) => !deletedSet.has(o.id)) : list);
  },

  getDeletedOrderIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_ORDERS, []);
    return Array.isArray(raw) ? raw : [];
  },

  saveOrder(order: BusinessOrder): boolean {
    const all = this._getRawOrders();
    const stamped = this.stampActiveBranch(order);
    const idx = all.findIndex((o) => o.id === stamped.id);
    const prevOrder = idx >= 0 ? all[idx] : undefined;
    const next = idx >= 0
      ? all.map((o) => (o.id === stamped.id ? stamped : o))
      : [stamped, ...all];
    const ok = writeToStorage(STORAGE_KEYS.ORDERS, next);
    if (ok && stamped.paymentStatus === 'paid') {
      const prevPaid =
        prevOrder && prevOrder.paymentStatus === 'paid'
          ? Number(prevOrder.amountPaid || prevOrder.totalAmount || 0)
          : 0;
      const newPaid = Number(stamped.amountPaid || stamped.totalAmount || 0);
      const delta = roundCurrency(newPaid - prevPaid);
      if (delta > 0) {
        this.recordAutoCashRegisterEntry({
          type: 'cash_in',
          amount: delta,
          reason: `Order #${stamped.orderNumber || stamped.id.slice(-4)}${stamped.customerName ? ` · ${stamped.customerName}` : ''}`,
          source: 'Orders',
          sourceRef: `order:${stamped.id}`,
          paymentMethod: stamped.paymentMethod || 'Cash',
          partyName: stamped.customerName,
          branchId: stamped.branchId,
        });
      }
    }
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  saveOrders(orders: BusinessOrder[]): boolean {
    const deletedSet = new Set(this.getDeletedOrderIds());
    const cleaned = deletedSet.size > 0 ? orders.filter((o) => !deletedSet.has(o.id)) : orders;
    const ok = writeToStorage(STORAGE_KEYS.ORDERS, cleaned);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
    }
    return ok;
  },

  deleteOrder(id: string, options?: { forceOwner?: boolean }): boolean {
    const all = this._getRawOrders();
    const existing = all.find((o) => o.id === id);
    const actorCtx = this.getActiveActorContext();
    const isOwner = Boolean(options?.forceOwner ?? actorCtx.isOwner);
    if (!isOwner) {
      if (!this.hasCurrentActorPermission('deleteOrders')) {
        return false;
      }
      if (
        existing &&
        (existing.status === 'Completed' ||
          existing.status === 'Checked Out' ||
          existing.salesRecorded ||
          isOrderPreparingOrLater(existing.status))
      ) {
        return false;
      }
    }
    const next = all.filter((o) => o.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.ORDERS, next);
    if (ok) {
      const deleted = this.getDeletedOrderIds();
      if (!deleted.includes(id)) {
        writeToStorage(STORAGE_KEYS.DELETED_ORDERS, [...deleted, id].slice(-500));
      }
      const nextNotifs = this.getOrderNotifications().filter((n) => n.orderId !== id);
      writeToStorage(STORAGE_KEYS.ORDER_NOTIFICATIONS, nextNotifs);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
        window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
      }
    }
    return ok;
  },

  getDeletedFacilityIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_FACILITIES, []);
    return Array.isArray(raw) ? raw : [];
  },

  recordDeletedFacilityId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedFacilityIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      writeToStorage(STORAGE_KEYS.DELETED_FACILITIES, [...current, clean].slice(-500));
    }
  },

  unmarkDeletedFacilityId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedFacilityIds();
    const next = current.filter((x) => String(x).trim().toLowerCase() !== clean);
    if (next.length !== current.length) {
      writeToStorage(STORAGE_KEYS.DELETED_FACILITIES, next);
    }
  },

  getHotelFacilities(): HotelFacility[] {
    const raw = readFromStorage<HotelFacility[]>(STORAGE_KEYS.HOTEL_FACILITIES, []);
    const deletedSet = new Set(this.getDeletedFacilityIds().map((x) => String(x || '').trim().toLowerCase()));
    if (!Array.isArray(raw)) return [];
    const base = deletedSet.size === 0 ? raw : raw.filter((f) => f && f.id && !deletedSet.has(String(f.id).trim().toLowerCase()));
    return this.filterByBranch(base);
  },

  saveHotelFacilities(facilities: HotelFacility[]): boolean {
    const deletedSet = new Set(this.getDeletedFacilityIds().map((x) => String(x || '').trim().toLowerCase()));
    const filtered = (Array.isArray(facilities) ? facilities : []).filter(
      (f) => f && f.id && !deletedSet.has(String(f.id).trim().toLowerCase())
    );
    const ok = writeToStorage(STORAGE_KEYS.HOTEL_FACILITIES, filtered);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  saveHotelFacility(facility: HotelFacility): boolean {
    if (facility?.id) this.unmarkDeletedFacilityId(facility.id);
    const all = this._getRawHotelFacilities();
    const stamped = this.stampActiveBranch(facility);
    const idx = all.findIndex((f) => f.id === stamped.id);
    const next = idx >= 0
      ? all.map((f) => (f.id === stamped.id ? stamped : f))
      : [stamped, ...all];
    return this.saveHotelFacilities(next);
  },

  deleteHotelFacility(id: string): boolean {
    this.recordDeletedFacilityId(id);
    const raw = readFromStorage<HotelFacility[]>(STORAGE_KEYS.HOTEL_FACILITIES, []);
    const next = (raw || []).filter((f) => f.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.HOTEL_FACILITIES, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  getDeletedFacilityUsageIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_FACILITY_USAGES, []);
    return Array.isArray(raw) ? raw : [];
  },

  recordDeletedFacilityUsageId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedFacilityUsageIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      writeToStorage(STORAGE_KEYS.DELETED_FACILITY_USAGES, [...current, clean].slice(-500));
    }
  },

  unmarkDeletedFacilityUsageId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedFacilityUsageIds();
    const next = current.filter((x) => String(x).trim().toLowerCase() !== clean);
    if (next.length !== current.length) {
      writeToStorage(STORAGE_KEYS.DELETED_FACILITY_USAGES, next);
    }
  },

  getFacilityUsages(): FacilityUsageRecord[] {
    const raw = readFromStorage<FacilityUsageRecord[]>(STORAGE_KEYS.FACILITY_USAGES, []);
    const deletedSet = new Set(this.getDeletedFacilityUsageIds().map((x) => String(x || '').trim().toLowerCase()));
    if (!Array.isArray(raw)) return [];
    const base = deletedSet.size === 0 ? raw : raw.filter((u) => u && u.id && !deletedSet.has(String(u.id).trim().toLowerCase()));
    return this.filterByBranch(base);
  },

  saveFacilityUsages(usages: FacilityUsageRecord[]): boolean {
    const deletedSet = new Set(this.getDeletedFacilityUsageIds().map((x) => String(x || '').trim().toLowerCase()));
    const sorted = (Array.isArray(usages) ? usages : [])
      .filter((u) => u && u.id && !deletedSet.has(String(u.id).trim().toLowerCase()))
      .sort(
        (a, b) => new Date(b.usedAt || b.createdAt || 0).getTime() - new Date(a.usedAt || a.createdAt || 0).getTime()
      );
    const ok = writeToStorage(STORAGE_KEYS.FACILITY_USAGES, sorted);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  saveFacilityUsage(usage: FacilityUsageRecord): boolean {
    if (usage?.id) this.unmarkDeletedFacilityUsageId(usage.id);
    const all = this._getRawFacilityUsages();
    const stamped = this.stampActiveBranch(usage);
    const idx = all.findIndex((u) => u.id === stamped.id);
    const prev = idx >= 0 ? all[idx] : undefined;
    const next = idx >= 0
      ? all.map((u) => (u.id === stamped.id ? stamped : u))
      : [stamped, ...all];
    const ok = this.saveFacilityUsages(next);
    if (ok && !stamped.salesTransactionId) {
      const prevPaid = prev ? Number(prev.amountPaid || 0) : 0;
      const newPaid = Number(stamped.amountPaid || 0);
      const delta = roundCurrency(newPaid - prevPaid);
      if (delta > 0) {
        this.recordAutoCashRegisterEntry({
          type: 'cash_in',
          amount: delta,
          reason: `${stamped.facilityName} · ${stamped.customerName}`,
          source: 'Facilities',
          sourceRef: `facility-usage:${stamped.id}:${newPaid}`,
          paymentMethod: 'Cash',
          partyName: stamped.customerName,
          branchId: stamped.branchId,
        });
      }
    }
    return ok;
  },

  deleteFacilityUsage(id: string): boolean {
    this.recordDeletedFacilityUsageId(id);
    const raw = readFromStorage<FacilityUsageRecord[]>(STORAGE_KEYS.FACILITY_USAGES, []);
    const next = (raw || []).filter((u) => u.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.FACILITY_USAGES, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  isAdminEmail(email?: string | null): boolean {
    return isAdminLifetimeEmail(email);
  },

  isCurrentUserAdmin(): boolean {
    try {
      const authUser = this.getAuthUser();
      if (isAdminLifetimeEmail(authUser?.email)) return true;
      if (isAdminLifetimeEmail(authUser?.businessOwnerEmail)) return true;

      const authSession = this.getAuthSession();
      if (isAdminLifetimeEmail(authSession?.userEmail)) return true;

      const profile = readFromStorage<BusinessProfile | null>(STORAGE_KEYS.PROFILE, null);
      if (isAdminLifetimeEmail(profile?.email)) return true;

      const cfConfig = readFromStorage<CloudflareConfig | null>(STORAGE_KEYS.CLOUDFLARE, null);
      if (isAdminLifetimeEmail(cfConfig?.apiKey)) return true;

      const driveRaw = localStorage.getItem('brivu_google_drive_account');
      if (driveRaw) {
        const driveAccount = JSON.parse(driveRaw);
        if (isAdminLifetimeEmail(driveAccount?.email)) return true;
      }
    } catch {}
    return false;
  },

  getSubscription(): UserSubscription | null {
    const sub = readFromStorage<UserSubscription | null>(STORAGE_KEYS.SUBSCRIPTION, null);
    const normalizeSubDisplay = (item: UserSubscription): UserSubscription => {
      const rawName = String(item.planName || '').trim();
      let planName = rawName;
      if (rawName === 'Lifetime Admin Pro') {
        planName = 'Enterprise (Lifetime Admin)';
      } else if (/^Brii?vu Pro\b/i.test(rawName)) {
        const suffix = rawName.replace(/^Brii?vu Pro\s*/i, '').trim();
        planName = suffix ? `Basic - ${suffix}` : 'Briivu Basic';
      }
      return {
        ...item,
        tierId: normalizeSubscriptionTier(item.tierId || planName),
        planName,
      };
    };

    if (this.isCurrentUserAdmin()) {
      if (sub && sub.status === 'active') {
        const normalized = normalizeSubDisplay(sub);
        return {
          ...normalized,
          tierId: 'enterprise',
        };
      }
      return {
        tierId: 'enterprise',
        planId: '1-year',
        planName: 'Enterprise (Lifetime Admin)',
        status: 'active',
        price: 0,
        formattedPrice: '$0',
        startDate: new Date(0).toISOString(),
        expiresAt: '2099-12-31T23:59:59.000Z',
      };
    }
    if (!sub) return null;
    // Check if expired
    if (sub.status === 'active' && sub.expiresAt) {
      if (new Date(sub.expiresAt).getTime() < Date.now()) {
        const expiredSub: UserSubscription = normalizeSubDisplay({ ...sub, status: 'expired' });
        writeToStorage(STORAGE_KEYS.SUBSCRIPTION, expiredSub);
        return expiredSub;
      }
    }
    return normalizeSubDisplay(sub);
  },

  getEntitlements(): PlanEntitlements {
    const isAdmin = this.isCurrentUserAdmin();
    const sub = this.getSubscription();
    const tier = resolveEffectivePlanTier(sub, isAdmin);
    return getPlanEntitlements(tier, isAdmin);
  },

  saveSubscription(subscription: UserSubscription): boolean {
    const saved = writeToStorage(STORAGE_KEYS.SUBSCRIPTION, subscription);
    if (saved) {
      if (subscription?.status === 'active') {
        try {
          localStorage.removeItem('quickreceipt_cloud_wiped_v1');
          localStorage.removeItem('quickreceipt_grace_purged_notice_shown_v1');
        } catch {}
        const tier = normalizeSubscriptionTier(subscription.tierId || subscription.planName);
        if (tier === 'growth' || tier === 'enterprise') {
          const cf = readFromStorage<CloudflareConfig | null>(STORAGE_KEYS.CLOUDFLARE, null);
          if (cf && (cf.autoSaveFiles === false || cf.autoSyncData === false)) {
            writeToStorage(STORAGE_KEYS.CLOUDFLARE, {
              ...cf,
              autoSaveFiles: true,
              autoSyncData: true,
            });
          }
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_subscription_changed', { detail: subscription }));
        window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
      }
    }
    return saved;
  },

  clearSubscription(): boolean {
    const cleared = writeToStorage(STORAGE_KEYS.SUBSCRIPTION, null);
    if (cleared && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_subscription_changed', { detail: null }));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    return cleared;
  },

  applyOwnerSubscriptionForWorker(ownerSubscription?: any, ownerTrialInfo?: any): void {
    try {
      if (ownerTrialInfo?.trialStartedAt && typeof ownerTrialInfo.trialStartedAt === 'string') {
        localStorage.setItem(STORAGE_KEYS.INSTALL_DATE, ownerTrialInfo.trialStartedAt);
      }
      if (this.isCurrentUserAdmin()) {
        const existingSub = readFromStorage<UserSubscription | null>(STORAGE_KEYS.SUBSCRIPTION, null);
        const existingExpMs = existingSub?.expiresAt ? Date.parse(existingSub.expiresAt) : NaN;
        if (
          existingSub?.status === 'active' &&
          Number.isFinite(existingExpMs) &&
          existingExpMs > Date.now() &&
          existingExpMs < Date.UTC(2050, 0, 1)
        ) {
          return;
        }
        const adminSub: UserSubscription = {
          tierId: 'enterprise',
          planId: '1-year',
          planName: 'Enterprise (Lifetime Admin)',
          status: 'active',
          price: 0,
          formattedPrice: '$0',
          startDate: new Date(0).toISOString(),
          expiresAt: '2099-12-31T23:59:59.000Z',
        };
        this.saveSubscription(adminSub);
        return;
      }
      const subData = ownerSubscription && typeof ownerSubscription === 'object' ? ownerSubscription : null;
      const tier = normalizeSubscriptionTier(
        subData?.tierId || subData?.tier || subData?.planName || ownerTrialInfo?.subscriptionTier
      );
      const isSubscribed = Boolean(
        (subData && (subData.status === 'active' || subData.isSubscribed === true)) ||
        ownerTrialInfo?.isSubscribed
      );
      if (isSubscribed && tier !== ('free' as any)) {
        const expiresAt =
          subData?.expiresAt ||
          subData?.expires_at ||
          ownerTrialInfo?.subscriptionExpiresAt ||
          new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
        const notExpired = new Date(expiresAt).getTime() > Date.now();
        if (notExpired) {
          const normalizedSub: UserSubscription = {
            tierId: tier,
            planId: subData?.planId || subData?.plan_id || '1-month',
            planName:
              subData?.planName ||
              subData?.plan_name ||
              (tier === 'enterprise' ? 'Briivu Enterprise' : tier === 'growth' ? 'Briivu Growth' : 'Briivu Basic'),
            status: 'active',
            price: Number(subData?.price || 0),
            formattedPrice: String(subData?.formattedPrice || subData?.formatted_price || '$0'),
            startDate: subData?.startDate || subData?.start_date || new Date().toISOString(),
            expiresAt,
          };
          this.saveSubscription(normalizedSub);
          return;
        }
      }
      this.clearSubscription();
    } catch {}
  },

  // --- APP LOCK & INTRUDER SECURITY ---
  getAppLockConfig(): AppLockConfig | null {
    return readFromStorage<AppLockConfig | null>(STORAGE_KEYS.APP_LOCK, null);
  },

  saveAppLockConfig(config: AppLockConfig | null): boolean {
    return writeToStorage(STORAGE_KEYS.APP_LOCK, config);
  },

  isAppLocked(): boolean {
    const config = this.getAppLockConfig();
    if (!config || !config.isEnabled || !config.pin) {
      return false;
    }
    // If auto-lock on app open/reload is enabled (autoLockOnExit !== false, default is true):
    // ALWAYS require the passcode whenever the app is opened, launched, or reloaded
    if (config.autoLockOnExit !== false) {
      return true;
    }
    // If auto-lock on open was explicitly turned off by the user, only lock if explicitly locked
    const lockedState = readFromStorage<boolean | null>(STORAGE_KEYS.APP_LOCKED_STATE, null);
    return lockedState === true;
  },

  setAppLocked(locked: boolean): boolean {
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem('brivu_session_unlocked');
      } catch {
        // Safe fallback
      }
    }
    return writeToStorage(STORAGE_KEYS.APP_LOCKED_STATE, locked);
  },

  getAuthenticatedEmail(): string {
    const user = this.getAuthUser();
    if (user && user.email && user.email.includes('@')) {
      return user.email.toLowerCase().trim();
    }
    const profile = this.getProfile();
    if (profile && profile.email && profile.email.includes('@')) {
      return profile.email.toLowerCase().trim();
    }
    return '';
  },

  getBrivuUserId(): string {
    return this.getAuthenticatedEmail();
  },

  getCloudflareConfig(): CloudflareConfig {
    const defaultVal: CloudflareConfig = {
      workerUrl: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_CLOUDFLARE_WORKER_URL) || 'https://briivu.com',
      apiKey: '',
      autoSaveFiles: true,
      autoSyncData: true,
      lastStatus: 'untested',
      filesFolder: 'photos',
    };
    const loaded = readFromStorage<CloudflareConfig>(STORAGE_KEYS.CLOUDFLARE, defaultVal);
    let dirty = false;
    if (
      !loaded.workerUrl ||
      loaded.workerUrl.trim() === '' ||
      loaded.workerUrl.includes('localhost') ||
      loaded.workerUrl.includes('127.0.0.1') ||
      loaded.workerUrl.includes('brivu.shapesmm.com') ||
      loaded.workerUrl.includes('brivu.shapesmm7.workers.dev')
    ) {
      loaded.workerUrl = defaultVal.workerUrl;
      dirty = true;
    }
    const lowerFolder = String(loaded.filesFolder || '').toLowerCase().trim();
    if (!lowerFolder || ['receipts', 'documents', 'invoices', 'quotations', 'reports'].includes(lowerFolder)) {
      loaded.filesFolder = 'photos';
      dirty = true;
    }
    const authEmail = this.getAuthenticatedEmail();
    if (authEmail && (!loaded.apiKey || loaded.apiKey.trim() === '')) {
      loaded.apiKey = authEmail;
      dirty = true;
    }
    const rawSub = readFromStorage<UserSubscription | null>(STORAGE_KEYS.SUBSCRIPTION, null);
    const activeTier = rawSub && rawSub.status === 'active'
      ? normalizeSubscriptionTier(rawSub.tierId || rawSub.planName)
      : null;
    if (this.isCurrentUserAdmin() || activeTier === 'growth' || activeTier === 'enterprise') {
      if (loaded.autoSaveFiles === false) {
        loaded.autoSaveFiles = true;
        dirty = true;
      }
      if (loaded.autoSyncData === false) {
        loaded.autoSyncData = true;
        dirty = true;
      }
    }
    if (dirty) {
      writeToStorage(STORAGE_KEYS.CLOUDFLARE, loaded);
    }
    return loaded;
  },

  saveCloudflareConfig(config: CloudflareConfig): CloudflareConfig {
    writeToStorage(STORAGE_KEYS.CLOUDFLARE, config);
    return config;
  },

  syncReceiptToCloudflare(receipt: Receipt): void {
    CloudflareService.saveSingleReceipt(receipt).catch(() => {});
  },

  // --- FREE TRIAL, GRACE PERIOD, AND PURGE LIFE CYCLE ---
  getInstallDate(): string {
    let date = localStorage.getItem(STORAGE_KEYS.INSTALL_DATE);
    if (!date) {
      date = new Date().toISOString();
      localStorage.setItem(STORAGE_KEYS.INSTALL_DATE, date);
    }
    return date;
  },

  getDaysSinceInstall(): number {
    const installDate = this.getInstallDate();
    const diffTime = Date.now() - new Date(installDate).getTime();
    return Math.floor(diffTime / (1000 * 60 * 60 * 24));
  },

  isSubscribed(): boolean {
    if (this.isCurrentUserAdmin()) {
      return true;
    }
    const sub = this.getSubscription();
    return Boolean(sub && sub.status === 'active');
  },

  getTrialStatus() {
    const daysSinceInstall = this.getDaysSinceInstall();
    const subscribed = this.isSubscribed();

    // Free trial lasts for exactly 7 days and only applies when NOT actively subscribed
    const isFreeTrial = !subscribed && daysSinceInstall <= 7;
    // Grace period lasts for exactly 7 days after free trial (day 8 to 14)
    const isGracePeriod = !subscribed && !isFreeTrial && daysSinceInstall <= 14;
    // Expired without subscription (above 7 days since install and not subscribed)
    const isExpired = daysSinceInstall > 7 && !subscribed;
    // Grace period expired without subscription (above 14 days)
    const isGracePeriodExpired = daysSinceInstall > 14 && !subscribed;

    const remainingTrialDays = subscribed ? 0 : Math.max(0, 7 - daysSinceInstall);
    const remainingGraceDays = subscribed ? 0 : Math.max(0, 14 - daysSinceInstall);

    return {
      daysSinceInstall,
      isFreeTrial,
      isGracePeriod,
      isExpired,
      isGracePeriodExpired,
      remainingTrialDays,
      remainingGraceDays,
      subscribed,
    };
  },

  syncServerInstallDate(serverIso?: string | null): void {
    if (!serverIso || typeof serverIso !== 'string') return;
    const serverMs = Date.parse(serverIso);
    if (!Number.isFinite(serverMs) || serverMs > Date.now() + 60_000) return;
    try {
      const localIso = localStorage.getItem(STORAGE_KEYS.INSTALL_DATE);
      const localMs = localIso ? Date.parse(localIso) : NaN;
      if (!Number.isFinite(localMs) || serverMs < localMs) {
        localStorage.setItem(STORAGE_KEYS.INSTALL_DATE, new Date(serverMs).toISOString());
      }
    } catch {}
  },

  hasLocalQrAssets(): boolean {
    try {
      if (this.getWebsitesQrItems().length > 0) return true;
      if (this.getSocialsQrItems().length > 0) return true;
      if (this.getEventsQrItems().length > 0) return true;
      if (this.getRoomsQrItems().length > 0) return true;
      const pages = this.getHostedQRPages();
      return pages.some(
        (p) =>
          Boolean(
            (Array.isArray(p.photos) && p.photos.length > 0) ||
              (Array.isArray(p.menuImages) && p.menuImages.length > 0) ||
              (Array.isArray(p.menuItems) && p.menuItems.length > 0) ||
              (Array.isArray(p.customSocialLinks) && p.customSocialLinks.length > 0) ||
              p.coverImage ||
              p.wifiName ||
              p.wifiPassword ||
              p.phone ||
              p.whatsapp ||
              p.address ||
              p.announcement ||
              p.openingHours ||
              p.googleMapsUrl
          )
      );
    } catch {
      return false;
    }
  },

  clearLocalQrData(): void {
    try {
      const profile = this.getProfile();
      const nowIso = new Date().toISOString();
      const cleanPage: QRCodeHostedPage = {
        id: `qr-${Date.now().toString(36)}`,
        title: '',
        tagline: '',
        description: '',
        pageType: 'menu',
        accentColor: '#059669',
        theme: 'emerald',
        phone: '',
        whatsapp: '',
        email: profile.email || '',
        address: '',
        googleMapsUrl: '',
        wifiName: '',
        wifiPassword: '',
        openingHours: '',
        currency: profile.currency || 'UGX',
        announcement: '',
        allowWhatsAppOrdering: true,
        socialLinks: {
          instagram: '',
          facebook: '',
          website: '',
        },
        customSocialLinks: [],
        photos: [],
        menuImages: [],
        menuCategories: ['All'],
        menuItems: [],
        websitesQrItems: [],
        socialsQrItems: [],
        eventsQrItems: [],
        roomsQrItems: [],
        qrDarkColor: '#000000',
        qrEyeColor: '#000000',
        qrLightColor: '#ffffff',
        qrBoxBgColor: '#ffffff',
        qrBoxBorderColor: '#e2e8f0',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, [cleanPage]);
      writeToStorage(STORAGE_KEYS.WEBSITES_QR, []);
      writeToStorage(STORAGE_KEYS.SOCIALS_QR, []);
      writeToStorage(STORAGE_KEYS.EVENTS_QR, []);
      writeToStorage(STORAGE_KEYS.ROOMS_QR, []);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
        window.dispatchEvent(new CustomEvent('brivu_data_restored'));
      }
    } catch (err) {
      console.warn('Error clearing local QR data:', err);
    }
  },

  async purgeAllCloudData(): Promise<{ success: boolean; skipped?: boolean; message: string }> {
    let purgedCloud = false;
    try {
      // Fail-safe 1: Never delete data for a subscribed or lifetime admin user
      if (this.isCurrentUserAdmin() || this.isSubscribed()) {
        return {
          success: false,
          skipped: true,
          message: 'Active subscription detected. QR data and cloud files were kept safe.',
        };
      }

      // Fail-safe 2: Never wipe QR data offline without verifying subscription status online
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          success: false,
          skipped: true,
          message: 'Device is offline. Waiting for online subscription verification before any deletion.',
        };
      }

      const localPages = this.getHostedQRPages();
      const localEvents = this.getEventsQrItems();
      const localRooms = this.getRoomsQrItems();

      // Collect direct QR R2 file URLs before clearing local state (never touch business logo.webp / signature.webp)
      const qrFileUrls = new Set<string>();
      const collectQrUrl = (raw?: string) => {
        if (!raw || typeof raw !== 'string') return;
        const lower = raw.toLowerCase();
        if (!lower.includes('/api/files/')) return;
        if (lower.includes('logo.webp') || lower.includes('signature.webp')) return;
        qrFileUrls.add(raw);
      };

      const pageIds = new Set<string>(['events-hub-all', 'rooms-hub-all', 'websites-hub-all', 'socials-hub-all']);
      for (const p of localPages) {
        if (p?.id) pageIds.add(p.id);
        collectQrUrl(p?.coverImage);
        if (p?.logo && p.logo.toLowerCase().includes('qr_logo')) collectQrUrl(p.logo);
        if (Array.isArray(p?.photos)) p.photos.forEach((ph) => collectQrUrl(ph?.url));
        if (Array.isArray(p?.menuImages)) {
          p.menuImages.forEach((mi) => {
            collectQrUrl(mi?.url);
            if (Array.isArray(mi?.pageUrls)) {
              mi.pageUrls.forEach((pu) => collectQrUrl(pu));
            }
          });
        }
        if (Array.isArray(p?.menuItems)) p.menuItems.forEach((it) => collectQrUrl(it?.photoUrl));
      }
      for (const ev of localEvents) {
        if (ev?.id) pageIds.add(ev.id);
        if (Array.isArray(ev?.photos)) ev.photos.forEach((u) => collectQrUrl(u));
      }
      for (const rm of localRooms) {
        if (rm?.id) pageIds.add(rm.id);
        if (Array.isArray(rm?.photos)) rm.photos.forEach((u) => collectQrUrl(u));
      }

      const config = this.getCloudflareConfig();
      const userEmail = this.getAuthenticatedEmail();
      if (userEmail && config.workerUrl) {
        const cleanUrl = config.workerUrl.replace(/\/$/, '');
        const headers = CloudflareService.getAuthHeaders();

        // 1. Verify status & run server-side atomic purge; abort immediately if server says subscribed or skipped
        const purgeRes = await fetch(`${cleanUrl}/api/qr/purge-user`, {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            userEmail,
            installDate: this.getInstallDate(),
            reason: 'grace_period_expired',
            pageIds: Array.from(pageIds),
          }),
        });

        const purgeJson: any = await purgeRes.json().catch(() => null);
        if (!purgeRes.ok || !purgeJson || purgeJson.isSubscribed || purgeJson.skipped || !purgeJson.ok) {
          if (purgeJson?.isSubscribed && !this.isSubscribed()) {
            this.saveSubscription({
              tierId: 'basic',
              planId: '1-month',
              planName: 'Briivu Basic',
              status: 'active',
              startedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString(),
              amountPaid: 0,
              currency: 'USD',
              isGooglePlay: true,
            } as any);
          }
          return {
            success: false,
            skipped: true,
            message: purgeJson?.error || purgeJson?.message || 'Skipped deletion: could not confirm unsubscribed grace expiry.',
          };
        }
        purgedCloud = true;

        // 2. Delete any public/anonymous menu-public R2 objects directly
        for (const fileUrl of qrFileUrls) {
          if (fileUrl.includes('menu-public/')) {
            await CloudflareService.deleteFile(fileUrl).catch(() => {});
          }
        }
      } else if (!userEmail) {
        const latestTrial = this.getTrialStatus();
        if (!latestTrial.isGracePeriodExpired || latestTrial.subscribed) {
          return {
            success: false,
            skipped: true,
            message: 'Trial or grace period is still active.',
          };
        }
        for (const fileUrl of qrFileUrls) {
          await CloudflareService.deleteFile(fileUrl).catch(() => {});
        }
      }

      // Final re-check before deleting local QR storage
      if (this.isSubscribed()) {
        return {
          success: false,
          skipped: true,
          message: 'Active subscription verified. Local QR data was kept safe.',
        };
      }

      // 3. Delete all QR code info and QR media from local App storage (keep receipts, invoices, inventory intact)
      this.clearLocalQrData();

      try {
        localStorage.setItem('quickreceipt_cloud_wiped_v1', 'true');
      } catch {}

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('brivu_grace_expired_purged', {
            detail: { purgedCloud, purgedLocal: true },
          })
        );
      }

      return {
        success: true,
        message: 'All QR code info and cloud QR files have been permanently deleted from the app and from cloud.',
      };
    } catch (err: any) {
      console.warn('Grace period QR purge aborted safely:', err);
      // Never delete local data on network/unexpected error
      return { success: false, skipped: true, message: err?.message || 'Purge deferred until connection succeeds.' };
    }
  },

  cleanupLegacyAuthArtifacts(): void {
    try {
      const legacyKeys = [
        'quickreceipt_workos_user_v1',
        'workos_pkce_verifier',
        'workos_session_id',
        'workos_web_return_url',
      ];
      for (const k of legacyKeys) {
        try {
          localStorage.removeItem(k);
        } catch {}
        try {
          sessionStorage.removeItem(k);
        } catch {}
      }
    } catch {}
  },

  getAuthUser(): BrivuUser | null {
    try {
      const session = this.getAuthSession();
      if (session && session.expiresAt && Date.now() > session.expiresAt) {
        return null;
      }
      const data = localStorage.getItem(STORAGE_KEYS.AUTH_USER);
      return data ? (JSON.parse(data) as BrivuUser) : null;
    } catch {
      return null;
    }
  },

  saveAuthUser(user: BrivuUser | null): void {
    try {
      this.cleanupLegacyAuthArtifacts();
      if (!user) {
        localStorage.removeItem(STORAGE_KEYS.AUTH_USER);
      } else {
        const cleanEmail = (user.email || '').toLowerCase().trim();
        const { sessionToken: _st, idToken: _it, tokenHash: _th, ...safeUser } = user as any;
        const updatedUser: BrivuUser = {
          ...safeUser,
          id: user.id || cleanEmail,
          email: cleanEmail,
          provider: user.provider || 'google',
        };
        localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(updatedUser));
        if (cleanEmail) {
          writeToStorage(STORAGE_KEYS.BRIVU_USER_ID, cleanEmail);
        }
      }
    } catch (err) {
      console.warn('Failed to save Brivu user to localStorage:', err);
    }
  },

  getAuthSession(): BrivuAuthSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as BrivuAuthSession;
      if (!parsed || !parsed.sessionToken) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  saveAuthSession(session: BrivuAuthSession | null): void {
    try {
      if (!session || !session.sessionToken) {
        localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      } else {
        localStorage.setItem(
          STORAGE_KEYS.AUTH_SESSION,
          JSON.stringify({
            sessionToken: session.sessionToken,
            expiresAt: Number(session.expiresAt) || Date.now() + 7 * 24 * 60 * 60 * 1000,
            userEmail: (session.userEmail || '').toLowerCase().trim(),
            ...(session.sessionId ? { sessionId: session.sessionId } : {}),
          })
        );
      }
    } catch (err) {
      console.warn('Failed to save Brivu session:', err);
    }
  },

  clearAuthSession(): void {
    this.cleanupLegacyAuthArtifacts();
    try {
      localStorage.removeItem(STORAGE_KEYS.AUTH_USER);
      localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
    } catch {}
  },

  /**
   * Resets all business and operational records from the active workspace.
   * Ensures that when a user logs out or switches accounts, no private receipts or customer data remain.
   */
  clearActiveUserData(): void {
    writeToStorage(STORAGE_KEYS.RECEIPTS, []);
    try {
      localStorage.removeItem(STORAGE_KEYS.DRAFT);
    } catch {}
    writeToStorage(STORAGE_KEYS.PROFILE, { ...DEFAULT_BUSINESS_PROFILE });
    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, []);
    writeToStorage(STORAGE_KEYS.INVENTORY_SALES, []);
    writeToStorage(STORAGE_KEYS.INVENTORY_EXPENSES, []);
    writeToStorage(STORAGE_KEYS.INVENTORY_DEBTS, []);
    writeToStorage(STORAGE_KEYS.SUPPLIERS, []);
    writeToStorage(STORAGE_KEYS.SUPPLIER_PAYMENTS, []);
    writeToStorage(STORAGE_KEYS.STOCK_PURCHASES, []);
    writeToStorage(STORAGE_KEYS.PURCHASE_FOLDERS, []);
    writeToStorage(STORAGE_KEYS.STOCK_MOVEMENTS, []);
    writeToStorage(STORAGE_KEYS.PRICE_OVERRIDES, []);
    writeToStorage(STORAGE_KEYS.SHOPPING_LIST, []);
    writeToStorage(STORAGE_KEYS.SHOPPING_CATEGORIES, []);
    writeToStorage(STORAGE_KEYS.SHOPPING_FOLDERS, []);
    writeToStorage(STORAGE_KEYS.PRODUCT_CATEGORIES, []);
    writeToStorage(STORAGE_KEYS.CUSTOMERS, []);
    writeToStorage(STORAGE_KEYS.CUSTOMER_PAYMENTS, []);
    writeToStorage(STORAGE_KEYS.AGENTS, []);
    writeToStorage(STORAGE_KEYS.AGENT_LEDGER, []);
    writeToStorage(STORAGE_KEYS.WORKERS, []);
    writeToStorage(STORAGE_KEYS.STAFF_ATTENDANCE, []);
    writeToStorage(STORAGE_KEYS.STAFF_LOSSES, []);
    writeToStorage(STORAGE_KEYS.STAFF_SALES, []);
    writeToStorage(STORAGE_KEYS.STAFF_INCIDENTS, []);
    writeToStorage(STORAGE_KEYS.STAFF_DUTIES, []);
    writeToStorage(STORAGE_KEYS.STAFF_SALARY_PAYMENTS, []);
    writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, []);
    writeToStorage(STORAGE_KEYS.WEBSITES_QR, []);
    writeToStorage(STORAGE_KEYS.SOCIALS_QR, []);
    writeToStorage(STORAGE_KEYS.EVENTS_QR, []);
    writeToStorage(STORAGE_KEYS.ROOMS_QR, []);
    writeToStorage(STORAGE_KEYS.DELETED_RECEIPTS, []);
    writeToStorage(STORAGE_KEYS.DELETED_PRODUCTS, []);
    writeToStorage(STORAGE_KEYS.DELETED_EVENTS_QR, []);
    writeToStorage(STORAGE_KEYS.DELETED_WEBSITES_QR, []);
    writeToStorage(STORAGE_KEYS.DELETED_ROOMS, []);
    writeToStorage(STORAGE_KEYS.GUEST_VISITS, []);
    writeToStorage(STORAGE_KEYS.GUEST_ROOM_ASSIGNMENTS, []);
    writeToStorage(STORAGE_KEYS.GUEST_AMENITIES, []);
    writeToStorage(STORAGE_KEYS.GUEST_AMENITY_CATALOG, []);
    writeToStorage(STORAGE_KEYS.GUEST_REQUESTS, []);
    writeToStorage(STORAGE_KEYS.ORDERS, []);
    writeToStorage(STORAGE_KEYS.DELETED_ORDERS, []);
    writeToStorage(STORAGE_KEYS.BRANCHES, []);
    writeToStorage(STORAGE_KEYS.DEPARTMENTS, []);
    writeToStorage(STORAGE_KEYS.MENU_CATEGORIES, []);
    writeToStorage(STORAGE_KEYS.DELETED_MENU_CATEGORIES, []);
    writeToStorage(STORAGE_KEYS.MENU_ITEMS, []);
    writeToStorage(STORAGE_KEYS.DELETED_MENU_ITEMS, []);
    writeToStorage(STORAGE_KEYS.BUSINESS_ROOMS, []);
    writeToStorage(STORAGE_KEYS.ORDER_NOTIFICATIONS, []);
    writeToStorage(STORAGE_KEYS.OFFLINE_ORDER_QUEUE, []);
    writeToStorage(STORAGE_KEYS.HOTEL_FACILITIES, []);
    writeToStorage(STORAGE_KEYS.DELETED_FACILITIES, []);
    writeToStorage(STORAGE_KEYS.FACILITY_USAGES, []);
    writeToStorage(STORAGE_KEYS.DELETED_FACILITY_USAGES, []);
    writeToStorage(STORAGE_KEYS.SCHOOL_TERMS, []);
    writeToStorage(STORAGE_KEYS.SCHOOL_TERM_ARCHIVES, []);
    writeToStorage(STORAGE_KEYS.SECTOR_RECORDS, []);
    writeToStorage(STORAGE_KEYS.DELETED_SECTOR_RECORDS, []);
    writeToStorage(STORAGE_KEYS.BUSINESS_STORES, []);
    writeToStorage(STORAGE_KEYS.STOCK_TRANSFERS, []);
    writeToStorage(STORAGE_KEYS.RETURNED_ITEMS, []);
    writeToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    writeToStorage(STORAGE_KEYS.POS_DRAFTS, []);
    writeToStorage(STORAGE_KEYS.SALES_LEADS, []);
    writeToStorage(STORAGE_KEYS.MONEY_TRANSACTIONS, []);
    writeToStorage(STORAGE_KEYS.FINANCIAL_YEARS, []);
    writeToStorage(STORAGE_KEYS.ADMIN_ROLES, []);
    writeToStorage(STORAGE_KEYS.DELETED_ADMIN_ROLES, []);
    writeToStorage(STORAGE_KEYS.ADMIN_MEMBERS, []);
    writeToStorage(STORAGE_KEYS.DELETED_ADMIN_MEMBERS, []);
    writeToStorage(STORAGE_KEYS.ACTIVITY_LOGS, []);
  },

  /**
   * Switches auth session without clearing localStorage business data:
   * All receipts, invoices, quotations, inventory records, photos, and local files remain in localStorage
   * whether the user is logged in or logged out (they only disappear if deleted or app is uninstalled).
   */
  switchUserSession(newUserEmail: string | null): void {
    const cleanNewEmail = (newUserEmail || '').toLowerCase().trim();

    if (!cleanNewEmail) {
      // User signed out: clear auth session credentials and clear signed-in Business QR showcase items/photos/logo/cover
      // while keeping receipts, invoices, quotations, inventory, Menu QR images, WiFi, Contacts, Location, Websites, Socials, Events & Rooms intact.
      try {
        this.clearAuthSession();
        localStorage.removeItem(STORAGE_KEYS.BRIVU_USER_ID);
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_WORKSPACE_USER);
        const cf = readFromStorage<CloudflareConfig>(STORAGE_KEYS.CLOUDFLARE, null as any);
        if (cf) {
          cf.apiKey = '';
          writeToStorage(STORAGE_KEYS.CLOUDFLARE, cf);
        }
        const rawQrPages = readFromStorage<QRCodeHostedPage[]>(STORAGE_KEYS.QR_HOSTED_PAGES, []);
        if (Array.isArray(rawQrPages) && rawQrPages.length > 0) {
          const clearedBizShowcase = rawQrPages.map((p) => ({
            ...p,
            userEmail: '',
            logo: undefined,
            coverImage: undefined,
            photos: [],
            menuItems: [],
            customSocialLinks: [],
            description: '',
            openingHours: '',
            announcement: '',
            updatedAt: new Date(0).toISOString(),
          }));
          writeToStorage(STORAGE_KEYS.QR_HOSTED_PAGES, clearedBizShowcase);
        }
      } catch {}
      return;
    }

    // User signed in: update active auth metadata while preserving ALL localStorage receipts/invoices/quotations/inventory
    localStorage.setItem(STORAGE_KEYS.ACTIVE_WORKSPACE_USER, cleanNewEmail);
    writeToStorage(STORAGE_KEYS.BRIVU_USER_ID, cleanNewEmail);

    const cf = this.getCloudflareConfig();
    cf.apiKey = cleanNewEmail;
    this.saveCloudflareConfig(cf);

    const prof = this.getProfile();
    if (!prof.email || prof.email !== cleanNewEmail) {
      writeToStorage(STORAGE_KEYS.PROFILE, {
        ...prof,
        email: cleanNewEmail,
      });
    }
  },

  clearAuthUser(): void {
    this.switchUserSession(null);
  },

  /**
   * Exports full app backup with remote R2/HTTP product, client, agent, staff, and profile photos
   * embedded as compact WebP data URLs (`imageBackupData`, `profilePicBackupData`, etc.) so backups
   * remain 100% self-contained even if products or R2 files are deleted before restoring.
   */
  async exportBackupWithEmbeddedPhotos(): Promise<AppBackupData & { brivuUserId?: string }> {
    const backup = this.exportBackup();
    const rawWorkerUrl = this.getCloudflareConfig().workerUrl || 'https://briivu.com';
    const workerBase = rawWorkerUrl
      .replace(/https?:\/\/brivu\.shapesmm7\.workers\.dev/gi, 'https://briivu.com')
      .replace(/https?:\/\/brivu\.shapesmm\.com/gi, 'https://briivu.com')
      .replace(/\/+$/, '');
    const resolveImageUrl = (raw?: string): string => {
      if (!raw) return '';
      const trimmed = raw.trim();
      if (trimmed.startsWith('/api/files/')) return `${workerBase}${trimmed}`;
      return trimmed
        .replace(/https?:\/\/brivu\.shapesmm7\.workers\.dev/gi, workerBase)
        .replace(/https?:\/\/brivu\.shapesmm\.com/gi, workerBase);
    };

    const { compressImageToWebP } = await import('../utils/imageCompressor');

    const embedPhotoDataUri = async (rawSrc?: string, maxDim = 320, quality = 0.68): Promise<string | undefined> => {
      if (!rawSrc) return undefined;
      const src = resolveImageUrl(rawSrc);
      if (src.startsWith('data:image/')) {
        if (src.length <= 110000) return src;
        try {
          const compressed = await compressImageToWebP(src, {
            maxWidth: maxDim,
            maxHeight: maxDim,
            quality,
            mimeType: 'image/webp',
          });
          return compressed.dataUri;
        } catch {
          return src;
        }
      }
      if (!src.startsWith('http://') && !src.startsWith('https://')) {
        return undefined;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(src, { signal: controller.signal });
        if (!res.ok) return undefined;
        const cType = (res.headers.get('content-type') || '').toLowerCase();
        const blob = await res.blob();
        const blobType = (blob.type || cType || '').toLowerCase();
        if (!blob || blob.size === 0) return undefined;
        if (blobType.includes('text/html') || blobType.includes('application/json')) return undefined;
        if (!blobType.startsWith('image/') && !cType.startsWith('image/')) return undefined;

        try {
          const compressed = await compressImageToWebP(blob, {
            maxWidth: maxDim,
            maxHeight: maxDim,
            quality,
            mimeType: 'image/webp',
          });
          return compressed.dataUri;
        } catch {
          return await new Promise<string | undefined>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === 'string' && reader.result.startsWith('data:image/') ? reader.result : undefined);
            reader.onerror = () => resolve(undefined);
            reader.readAsDataURL(blob);
          });
        }
      } catch {
        return undefined;
      } finally {
        clearTimeout(timer);
      }
    };

    const mapConcurrent = async <T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
      const results: R[] = new Array(items.length);
      let nextIdx = 0;
      const runWorker = async () => {
        while (nextIdx < items.length) {
          const idx = nextIdx++;
          results[idx] = await fn(items[idx]);
        }
      };
      const workers = Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, () => runWorker());
      await Promise.all(workers);
      return results;
    };

    if (Array.isArray(backup.inventoryProducts) && backup.inventoryProducts.length > 0) {
      backup.inventoryProducts = await mapConcurrent(backup.inventoryProducts, 4, async (prod: any) => {
        // Local product photos are already data:image/ URIs: compact cleanly in-place without duplicating bytes
        if (typeof prod?.image === 'string' && prod.image.trim().startsWith('data:image/')) {
          const compacted = await embedPhotoDataUri(prod.image, 320, 0.68);
          return compacted ? { ...prod, image: compacted } : prod;
        }
        const existingEmbedded = typeof prod?.imageBackupData === 'string' && prod.imageBackupData.startsWith('data:image/')
          ? prod.imageBackupData
          : undefined;
        const embedded = existingEmbedded || (await embedPhotoDataUri(prod?.image, 320, 0.68));
        return embedded ? { ...prod, imageBackupData: embedded } : prod;
      });
    }

    if (Array.isArray(backup.customers) && backup.customers.length > 0) {
      backup.customers = await mapConcurrent(backup.customers, 4, async (cust: any) => {
        if (typeof cust?.profilePic === 'string' && cust.profilePic.trim().startsWith('data:image/')) {
          const compacted = await embedPhotoDataUri(cust.profilePic, 300, 0.7);
          return compacted ? { ...cust, profilePic: compacted } : cust;
        }
        const embedded = await embedPhotoDataUri(cust?.profilePic, 300, 0.7);
        return embedded ? { ...cust, profilePicBackupData: embedded } : cust;
      });
    }

    if (Array.isArray(backup.agents) && backup.agents.length > 0) {
      backup.agents = await mapConcurrent(backup.agents, 4, async (agent: any) => {
        if (typeof agent?.profilePic === 'string' && agent.profilePic.trim().startsWith('data:image/')) {
          const compacted = await embedPhotoDataUri(agent.profilePic, 300, 0.7);
          return compacted ? { ...agent, profilePic: compacted } : agent;
        }
        const embedded = await embedPhotoDataUri(agent?.profilePic, 300, 0.7);
        return embedded ? { ...agent, profilePicBackupData: embedded } : agent;
      });
    }

    if (Array.isArray(backup.workers) && backup.workers.length > 0) {
      backup.workers = await mapConcurrent(backup.workers, 4, async (worker: any) => {
        if (typeof worker?.profilePic === 'string' && worker.profilePic.trim().startsWith('data:image/')) {
          const compacted = await embedPhotoDataUri(worker.profilePic, 300, 0.7);
          return compacted ? { ...worker, profilePic: compacted } : worker;
        }
        const embedded = await embedPhotoDataUri(worker?.profilePic, 300, 0.7);
        return embedded ? { ...worker, profilePicBackupData: embedded } : worker;
      });
    }

    if (backup.profile) {
      const logoEmbedded = await embedPhotoDataUri(backup.profile.logo, 400, 0.78);
      const sigEmbedded = await embedPhotoDataUri(backup.profile.signature, 500, 0.78);
      (backup.profile as any) = {
        ...backup.profile,
        ...(logoEmbedded ? { logoBackupData: logoEmbedded } : {}),
        ...(sigEmbedded ? { signatureBackupData: sigEmbedded } : {}),
      };
    }

    return backup;
  },

  /**
   * Verifies restored product, customer, agent, staff, and profile photos.
   * If a restored remote image URL fails to load or is offline/broken while an embedded `*BackupData`
   * data URL exists, immediately restores the embedded data URL locally so photos always render cleanly.
   */
  async recoverRestoredProductPhotos(backupData?: any): Promise<void> {
    if (typeof window === 'undefined') return;
    const rawWorkerUrl = this.getCloudflareConfig().workerUrl || 'https://briivu.com';
    const workerBase = rawWorkerUrl
      .replace(/https?:\/\/brivu\.shapesmm7\.workers\.dev/gi, 'https://briivu.com')
      .replace(/https?:\/\/brivu\.shapesmm\.com/gi, 'https://briivu.com')
      .replace(/\/+$/, '');
    const normalizeImgUrl = (raw?: string): string => {
      if (!raw) return '';
      const trimmed = raw.trim();
      if (trimmed.startsWith('/api/files/')) return `${workerBase}${trimmed}`;
      return trimmed
        .replace(/https?:\/\/brivu\.shapesmm7\.workers\.dev/gi, workerBase)
        .replace(/https?:\/\/brivu\.shapesmm\.com/gi, workerBase);
    };

    const verifyRemoteImage = async (rawUrl?: string): Promise<boolean> => {
      const target = normalizeImgUrl(rawUrl);
      if (!target || (!target.startsWith('http://') && !target.startsWith('https://'))) {
        return false;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return false;
      }
      // Verify actual image decodability using <img> probe (matches UI rendering & catches broken/404/QUIC URLs without CORS false failures)
      if (typeof Image !== 'undefined') {
        const imgOk = await new Promise<boolean>((resolve) => {
          let settled = false;
          const img = new Image();
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve(false);
            }
          }, 3500);
          img.onload = () => {
            clearTimeout(timer);
            if (!settled) {
              settled = true;
              resolve((img.naturalWidth || 0) > 0);
            }
          };
          img.onerror = () => {
            clearTimeout(timer);
            if (!settled) {
              settled = true;
              resolve(false);
            }
          };
          img.src = target;
        });
        if (imgOk) return true;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(target, { cache: 'no-store', signal: controller.signal });
        if (!res.ok) return false;
        const cType = (res.headers.get('content-type') || '').toLowerCase();
        if (cType.includes('text/html') || cType.includes('application/json')) return false;
        return cType.startsWith('image/');
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
      }
    };

    const emitRefresh = () => {
      window.dispatchEvent(new CustomEvent('brivu_data_restored'));
      window.dispatchEvent(new Event('storage_updated'));
      window.dispatchEvent(new Event('storage'));
    };

    const rawIncomingProducts = [
      ...(Array.isArray(backupData?.inventoryProducts) ? backupData.inventoryProducts : []),
      ...(Array.isArray(backupData?.products) ? backupData.products : []),
      ...(Array.isArray(backupData?.items) ? backupData.items : []),
      ...(Array.isArray(backupData?.stock) ? backupData.stock : []),
      ...(Array.isArray(backupData?.inventory) ? backupData.inventory : []),
    ];
    const prodBackupMap = new Map<string, string>();
    rawIncomingProducts.forEach((rp: any, idx: number) => {
      if (!rp || typeof rp !== 'object') return;
      const pid = String(rp.id || rp.productId || (rp.itemId ? `prod-${rp.itemId}` : `prod-restored-${idx}`));
      const fallback = rp.imageBackupData || (typeof rp.image === 'string' && rp.image.startsWith('data:image/') ? rp.image : '');
      if (fallback && fallback.startsWith('data:image/')) {
        prodBackupMap.set(pid, fallback);
      }
    });

    let inventoryChanged = false;
    const products = this.getInventoryProducts();
    const productVerifyIndices: number[] = [];
    for (let i = 0; i < products.length; i++) {
      const prod = products[i];
      const backupImg = prodBackupMap.get(prod.id);
      if (!prod.image && backupImg) {
        products[i] = { ...prod, image: backupImg };
        inventoryChanged = true;
      } else if (backupImg && prod.image && !prod.image.startsWith('data:image/')) {
        productVerifyIndices.push(i);
      } else if (typeof prod.image === 'string' && (prod.image.includes('brivu.shapesmm7.workers.dev') || prod.image.includes('brivu.shapesmm.com'))) {
        products[i] = { ...prod, image: prod.image.replace(/https?:\/\/brivu\.shapesmm7\.workers\.dev/gi, workerBase).replace(/https?:\/\/brivu\.shapesmm\.com/gi, workerBase) };
        inventoryChanged = true;
      }
    }
    for (let b = 0; b < productVerifyIndices.length; b += 4) {
      const batch = productVerifyIndices.slice(b, b + 4);
      await Promise.all(
        batch.map(async (idx) => {
          const prod = products[idx];
          const backupImg = prodBackupMap.get(prod.id);
          if (backupImg && !(await verifyRemoteImage(prod.image))) {
            products[idx] = { ...prod, image: backupImg };
            inventoryChanged = true;
          }
        })
      );
    }

    if (inventoryChanged) {
      writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
      emitRefresh();
    }

    const recoverPersonPhotos = async (
      list: any[],
      rawIncoming: any[],
      storageKey: string
    ) => {
      const bMap = new Map<string, string>();
      for (const item of rawIncoming) {
        if (!item?.id) continue;
        const fb = item.profilePicBackupData || (typeof item.profilePic === 'string' && item.profilePic.startsWith('data:image/') ? item.profilePic : '');
        if (fb && fb.startsWith('data:image/')) bMap.set(String(item.id), fb);
      }
      let changed = false;
      const verifyIndices: number[] = [];
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const fb = bMap.get(item.id);
        if (!item.profilePic && fb) {
          list[i] = { ...item, profilePic: fb };
          changed = true;
        } else if (fb && item.profilePic && !item.profilePic.startsWith('data:image/')) {
          verifyIndices.push(i);
        }
      }
      for (let b = 0; b < verifyIndices.length; b += 4) {
        const batch = verifyIndices.slice(b, b + 4);
        await Promise.all(
          batch.map(async (idx) => {
            const item = list[idx];
            const fb = bMap.get(item.id);
            if (fb && !(await verifyRemoteImage(item.profilePic))) {
              list[idx] = { ...item, profilePic: fb };
              changed = true;
            }
          })
        );
      }
      if (changed) {
        writeToStorage(storageKey, list);
        emitRefresh();
      }
    };

    await recoverPersonPhotos(
      this.getCustomers(),
      Array.isArray(backupData?.customers) ? backupData.customers : [],
      STORAGE_KEYS.CUSTOMERS
    );
    await recoverPersonPhotos(
      this.getAgents(),
      Array.isArray(backupData?.agents) ? backupData.agents : [],
      STORAGE_KEYS.AGENTS
    );
    await recoverPersonPhotos(
      this.getWorkers(),
      Array.isArray(backupData?.workers) ? backupData.workers : [],
      STORAGE_KEYS.WORKERS
    );

    if (backupData?.profile) {
      const prof = this.getProfile();
      let profChanged = false;
      const logoFb = backupData.profile.logoBackupData;
      const sigFb = backupData.profile.signatureBackupData;
      if (logoFb && (!prof.logo || (!prof.logo.startsWith('data:image/') && !(await verifyRemoteImage(prof.logo))))) {
        prof.logo = logoFb;
        profChanged = true;
      }
      if (sigFb && (!prof.signature || (!prof.signature.startsWith('data:image/') && !(await verifyRemoteImage(prof.signature))))) {
        prof.signature = sigFb;
        profChanged = true;
      }
      if (profChanged) {
        this.saveProfile(prof);
        emitRefresh();
      }
    }
  },

  getDefaultStartPage(): DefaultStartPageConfig | null {
    try {
      const raw = localStorage.getItem('brivu_default_start_page_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DefaultStartPageConfig;
      const allowedScreens: ActiveScreen[] = [
        'home',
        'receipts-invoices',
        'create-receipt',
        'create-invoice',
        'create-quotation',
        'receipts',
        'invoices',
        'quotations',
        'inventory',
        'qr-hosting',
        'hotel-menu',
        'sector-workspace',
        'more-features',
        'profile',
        'templates',
        'settings',
        'cloud-backup',
        'google-drive-sync',
        'integrations',
        'bulk-sms',
        'app-lock-setup',
        'upgrade',
      ];
      if (!parsed || !parsed.screen || !allowedScreens.includes(parsed.screen)) {
        return null;
      }
      const prof = this.getProfile();
      if (
        parsed.screen === 'hotel-menu' &&
        prof.businessType &&
        prof.businessType !== 'hotels-restaurant'
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },

  setDefaultStartPage(config: DefaultStartPageConfig | null): void {
    try {
      if (!config || config.screen === 'home') {
        localStorage.removeItem('brivu_default_start_page_v1');
      } else {
        localStorage.setItem('brivu_default_start_page_v1', JSON.stringify(config));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('brivu_default_page_changed', { detail: config })
        );
      }
    } catch {}
  },

  updateProductBatch(
    productId: string,
    batchId: string,
    updates: Partial<Pick<StockBatch, 'batchNumber' | 'manufacturingDate' | 'expiryDate' | 'remainingQuantityBase' | 'purchaseUnitCost' | 'unitCost' | 'supplierName' | 'notes' | 'needsReview'>>
  ): boolean {
    const products = this.getInventoryProducts();
    const prod = products.find((p) => p.id === productId);
    if (!prod || !Array.isArray(prod.batches)) return false;
    const idx = prod.batches.findIndex((b) => b.id === batchId);
    if (idx === -1) return false;

    const prevBatch = prod.batches[idx];
    const nowIso = new Date().toISOString();
    const nextRemaining =
      updates.remainingQuantityBase !== undefined
        ? Math.max(0, roundStockQty(updates.remainingQuantityBase))
        : prevBatch.remainingQuantityBase;

    prod.batches[idx] = {
      ...prevBatch,
      ...updates,
      batchNumber: updates.batchNumber !== undefined ? (updates.batchNumber.trim() || prevBatch.batchNumber) : prevBatch.batchNumber,
      expiryDate: updates.expiryDate !== undefined ? (updates.expiryDate.trim() || undefined) : prevBatch.expiryDate,
      manufacturingDate: updates.manufacturingDate !== undefined ? (updates.manufacturingDate.trim() || undefined) : prevBatch.manufacturingDate,
      remainingQuantityBase: nextRemaining,
      updatedAt: nowIso,
    };

    const prevTotal = roundStockQty(prod.quantity || 0);
    prod.quantity = roundStockQty(prod.batches.reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0));
    prod.updatedAt = nowIso;
    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);

    const delta = roundStockQty(prod.quantity - prevTotal);
    if (Math.abs(delta) > 1e-6) {
      this.addStockMovement({
        productId: prod.id,
        productName: prod.name,
        type: 'adjustment',
        unitName: getProductBaseUnit(prod),
        unitQuantity: Math.abs(delta),
        conversionToBase: 1,
        baseDelta: delta,
        stockBeforeBase: prevTotal,
        stockAfterBase: prod.quantity,
        unitCostPerBase: prod.batches[idx].unitCost ?? getCostPerBaseUnit(prod),
        totalValue: roundCurrency(Math.abs(delta) * (prod.batches[idx].unitCost ?? getCostPerBaseUnit(prod))),
        referenceId: batchId,
        reason: `Batch ${prod.batches[idx].batchNumber} updated`,
        date: nowIso.slice(0, 10),
      });
    }

    this.checkAndNotifyBatchExpiries([prod]);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return true;
  },

  writeOffExpiredBatch(productId: string, batchId: string, reason?: string): { success: boolean; removedBase: number } {
    const products = this.getInventoryProducts();
    const prod = products.find((p) => p.id === productId);
    if (!prod || !Array.isArray(prod.batches)) return { success: false, removedBase: 0 };
    const batch = prod.batches.find((b) => b.id === batchId);
    if (!batch || (batch.remainingQuantityBase || 0) <= 0) return { success: false, removedBase: 0 };

    const removedBase = roundStockQty(batch.remainingQuantityBase || 0);
    const stockBefore = roundStockQty(prod.quantity || 0);
    const nowIso = new Date().toISOString();

    batch.remainingQuantityBase = 0;
    batch.writtenOffAt = nowIso;
    batch.notes = reason?.trim() || batch.notes || 'Expired stock written off';
    batch.updatedAt = nowIso;

    prod.quantity = roundStockQty(prod.batches.reduce((sum, b) => sum + Number(b.remainingQuantityBase || 0), 0));
    prod.updatedAt = nowIso;
    writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);

    const unitCost = Number(batch.unitCost ?? getCostPerBaseUnit(prod));
    this.addStockMovement({
      productId: prod.id,
      productName: prod.name,
      type: 'loss',
      unitName: getProductBaseUnit(prod),
      unitQuantity: removedBase,
      conversionToBase: 1,
      baseDelta: -removedBase,
      stockBeforeBase: stockBefore,
      stockAfterBase: prod.quantity,
      unitCostPerBase: unitCost,
      totalValue: roundCurrency(removedBase * unitCost),
      referenceId: batch.id,
      reason: reason?.trim() || `Write-off expired ${batch.batchNumber ? `batch ${batch.batchNumber}` : 'unnumbered batch'}${batch.expiryDate ? ` (Exp ${batch.expiryDate})` : ''}`,
      date: nowIso.slice(0, 10),
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return { success: true, removedBase };
  },

  migrateLegacyPharmacyExpiryRecords(): { migratedCount: number; needsReviewCount: number } {
    const flagKey = branchScopedRawKey('brivu_pharmacy_batches_migrated_v1');
    const sectorRecords = this.getSectorRecords('pharmacy-drug-shop', 'batches');
    if (sectorRecords.length === 0) {
      try { localStorage.setItem(flagKey, '1'); } catch {}
      return { migratedCount: 0, needsReviewCount: 0 };
    }

    const products = this.getInventoryProducts();
    let migratedCount = 0;
    let needsReviewCount = 0;
    let productsChanged = false;
    let sectorChanged = false;
    const allSector = readFromStorage<SectorRecord[]>(STORAGE_KEYS.SECTOR_RECORDS, []) || [];

    for (const rec of sectorRecords) {
      if (rec.notes?.includes('[Migrated to Stock Batches]')) continue;
      const titleClean = (rec.title || '').trim().toLowerCase();
      const matched = products.find(
        (p) =>
          p.name.trim().toLowerCase() === titleClean ||
          (rec.codeOrRef && (p.itemId.toLowerCase() === rec.codeOrRef.trim().toLowerCase() || (p.barcode || '').toLowerCase() === rec.codeOrRef.trim().toLowerCase()))
      );
      if (matched) {
        const existingBatches = Array.isArray(matched.batches) ? matched.batches : [];
        const batchNum = (rec.codeOrRef || `LEG-${rec.id.slice(-4)}`).trim();
        const alreadyHas = existingBatches.some(
          (b) => b.batchNumber.toLowerCase() === batchNum.toLowerCase() && (b.expiryDate || '') === (rec.dueOrExpiryDate || '')
        );
        if (!alreadyHas) {
          const nowIso = new Date().toISOString();
          const qty = Math.max(0, roundStockQty(Number(rec.quantity ?? 0)));
          const unitCost = getCostPerBaseUnit(matched);
          const legacyBatch: StockBatch = {
            id: `batch-leg-${rec.id}`,
            batchNumber: batchNum,
            expiryDate: rec.dueOrExpiryDate || undefined,
            originalQuantityBase: qty,
            remainingQuantityBase: qty,
            purchaseUnitCost: unitCost,
            unitCost,
            supplierName: rec.partyName || undefined,
            purchaseDate: rec.date || nowIso.slice(0, 10),
            notes: rec.notes || 'Migrated from Expiry & Rx',
            needsReview: !rec.dueOrExpiryDate || qty === 0,
            createdAt: rec.createdAt || nowIso,
            updatedAt: nowIso,
          };
          matched.batches = [...existingBatches, legacyBatch];
          matched.quantity = roundStockQty(matched.batches.reduce((s, b) => s + (b.remainingQuantityBase || 0), 0));
          matched.updatedAt = nowIso;
          productsChanged = true;
          migratedCount++;
        }
        const sIdx = allSector.findIndex((sr) => sr.id === rec.id);
        if (sIdx >= 0) {
          allSector[sIdx] = {
            ...allSector[sIdx],
            notes: `${allSector[sIdx].notes ? `${allSector[sIdx].notes} ` : ''}[Migrated to Stock Batches]`,
            updatedAt: new Date().toISOString(),
          };
          sectorChanged = true;
        }
      } else {
        needsReviewCount++;
      }
    }

    if (productsChanged) writeToStorage(STORAGE_KEYS.INVENTORY_PRODUCTS, products);
    if (sectorChanged) writeToStorage(STORAGE_KEYS.SECTOR_RECORDS, allSector);
    try { localStorage.setItem(flagKey, '1'); } catch {}
    return { migratedCount, needsReviewCount };
  },

  getPriceOverrides(): PriceOverrideRecord[] {
    return readFromStorage<PriceOverrideRecord[]>(STORAGE_KEYS.PRICE_OVERRIDES, []);
  },

  recordPriceOverride(entry: Omit<PriceOverrideRecord, 'id' | 'createdAt' | 'actorName'> & { actorName?: string }): PriceOverrideRecord {
    const all = this.getPriceOverrides();
    const actorCtx = this.getActiveActorContext();
    const created: PriceOverrideRecord = {
      ...entry,
      id: `povr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      actorId: entry.actorId || actorCtx.actorId,
      actorName: entry.actorName || actorCtx.actorName,
      actorRole: entry.actorRole || actorCtx.actorRole,
      isOwner: entry.isOwner ?? actorCtx.isOwner,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...all].slice(0, 1500);
    writeToStorage(STORAGE_KEYS.PRICE_OVERRIDES, next);
    return created;
  },

  validateReceiptPrices(receipt: Partial<Receipt>): {
    ok: boolean;
    errors: string[];
    validatedItems: ReceiptItem[];
  } {
    const actorCtx = this.getActiveActorContext();
    const canOverride = actorCtx.isOwner || this.hasCurrentActorPermission('overridePrices');
    const products = this.getInventoryProducts();
    const profile = this.getProfile();
    const currency = receipt.businessSnapshot?.currency || profile?.currency || 'UGX';
    const defaultTier: SalePriceTier = profile?.businessType === 'wholesale' ? 'wholesale' : 'retail';
    const errors: string[] = [];
    const nowIso = new Date().toISOString();

    const validatedItems = (receipt.items || []).map((item) => {
      if (!item.inventoryProductId) return item;
      const prod = products.find((p) => p.id === item.inventoryProductId);
      if (!prod) return item;
      const priceTier: SalePriceTier = item.priceTier || defaultTier;
      const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
      const unitName = item.unitName || getProductBaseUnit(prod);
      const check = validateProductSellingPrice({
        product: prod,
        enteredUnitPrice: Number(item.unitPrice) || 0,
        priceTier,
        conversionToBase: conv,
        canOverride,
        currency,
        unitName,
      });
      if (!check.ok && check.error) {
        errors.push(check.error);
        return item;
      }
      if (check.isOverride) {
        return {
          ...item,
          priceTier,
          priceOverride: {
            overridden: true,
            priceTier,
            minAllowed: check.min,
            maxAllowed: check.max,
            officialPrice: item.priceOverride?.officialPrice,
            overriddenById: item.priceOverride?.overriddenById || actorCtx.actorId,
            overriddenByName: item.priceOverride?.overriddenByName || actorCtx.actorName,
            isOwner: item.priceOverride?.isOwner ?? actorCtx.isOwner,
            overriddenAt: item.priceOverride?.overriddenAt || nowIso,
            reason: item.priceOverride?.reason,
          },
        };
      }
      if (item.priceOverride) {
        const { priceOverride: _removed, ...rest } = item;
        return { ...rest, priceTier };
      }
      return { ...item, priceTier };
    });

    return { ok: errors.length === 0, errors, validatedItems };
  },

  triggerLowStockMonitor(product: InventoryProduct): void {
    try {
      const settings = this.getSettings();
      const warnDays = settings.expiryWarningDays ?? 90;
      const critDays = settings.expiryCriticalDays ?? 30;
      const hasBatches = Array.isArray(product.batches) && product.batches.length > 0;
      const availableBase = hasBatches
        ? getUnexpiredAvailableStockBase(product, warnDays, critDays)
        : roundStockQty(product.quantity || 0);
      if (!shouldTriggerLowStockAlert(product, availableBase)) return;
      const threshold = getProductLowStockThreshold(product);
      const label = formatInventoryStockLabel(product, 'both', availableBase);
      PushNotificationService.triggerBusinessAlert({
        title: `⚠️ Low Stock Warning: ${product.name}`,
        body: `Only ${label} left (alert level: ${threshold} ${getProductBaseUnit(product)})!`,
        type: 'low_stock',
        tag: `low_stock_${product.id}`,
      }).catch(() => {});
      this.notifyLowStockEmail(product);
    } catch {}
  },

  notifyLowStockEmail(product: InventoryProduct): void {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const todayKey = new Date().toISOString().slice(0, 10);
      const storageKey = 'brivu_brevo_sent_keys_v1';
      const sentMap = readFromStorage<Record<string, string>>(storageKey, {}) || {};
      const itemKey = `low_${product.id}_${todayKey}`;
      if (sentMap[itemKey]) return;
      sentMap[itemKey] = new Date().toISOString();
      // Keep map compact
      const keys = Object.keys(sentMap);
      if (keys.length > 250) {
        for (const k of keys.slice(0, keys.length - 200)) delete sentMap[k];
      }
      writeToStorage(storageKey, sentMap);

      const label = formatInventoryStockLabel(product, 'both');
      CloudflareService.triggerBrevoAlert({
        type: 'low_stock_alert',
        title: `Low Stock Warning: ${product.name}`,
        message: `${product.name} is running low (${label} remaining). Consider reordering soon.`,
        itemKey,
        meta: {
          productId: product.id,
          productName: product.name,
          quantity: product.quantity,
        },
      }).catch(() => {});
    } catch {}
  },

  checkAndNotifyBatchExpiries(subset?: InventoryProduct[]): void {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const settings = this.getSettings();
      const warnDays = settings.expiryWarningDays ?? 90;
      const critDays = settings.expiryCriticalDays ?? 30;
      const products = subset || this.getInventoryProducts();
      const todayKey = new Date().toISOString().slice(0, 10);
      const storageKey = 'brivu_brevo_sent_keys_v1';
      const sentMap = readFromStorage<Record<string, string>>(storageKey, {}) || {};
      let mapChanged = false;
      let sentThisPass = 0;

      for (const prod of products) {
        if (!Array.isArray(prod.batches) || sentThisPass >= 3) continue;
        for (const batch of prod.batches) {
          if (sentThisPass >= 3) break;
          if (!batch.expiryDate || (batch.remainingQuantityBase || 0) <= 0) continue;
          const status = calculateBatchExpiryStatus(batch.expiryDate, warnDays, critDays);
          if (status !== 'Critical' && status !== 'Expired') continue;

          const daysLeft = getDaysUntilExpiry(batch.expiryDate);
          const itemKey = `exp_${prod.id}_${batch.id}_${status}_${todayKey}`;
          if (sentMap[itemKey]) continue;

          sentMap[itemKey] = new Date().toISOString();
          mapChanged = true;
          sentThisPass++;

          const stockLabel = formatInventoryStockLabel(prod, 'both', batch.remainingQuantityBase);
          const timingText =
            daysLeft === null
              ? ''
              : daysLeft < 0
              ? `expired ${Math.abs(daysLeft)} day(s) ago on ${batch.expiryDate}`
              : daysLeft === 0
              ? `expires TODAY (${batch.expiryDate})`
              : `expires in ${daysLeft} day(s) on ${batch.expiryDate}`;

          CloudflareService.triggerBrevoAlert({
            type: 'expiry_warning',
            title: `${status === 'Expired' ? 'Expired Drug Batch' : 'Critical Expiry Warning'}: ${prod.name}`,
            message: `${prod.name} (${batch.batchNumber ? `Batch ${batch.batchNumber}` : 'Unnumbered Batch'}) ${timingText}. Remaining stock: ${stockLabel}.`,
            itemKey,
            meta: {
              productId: prod.id,
              batchId: batch.id,
              batchNumber: batch.batchNumber,
              expiryDate: batch.expiryDate,
              status,
            },
          }).catch(() => {});
        }
      }

      if (mapChanged) {
        const keys = Object.keys(sentMap);
        if (keys.length > 250) {
          for (const k of keys.slice(0, keys.length - 200)) delete sentMap[k];
        }
        writeToStorage(storageKey, sentMap);
      }
    } catch {}
  },

  // --- MORE FEATURES: STORES, TRANSFERS, RETURNS, CASH, LEADS, FINANCE, ADMIN ROLES & ACTIVITY LOGS ---

  getActivityLogs(): ActivityLogEntry[] {
    const raw = readFromStorage<ActivityLogEntry[]>(STORAGE_KEYS.ACTIVITY_LOGS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  logActivity(input: {
    module: string;
    action: ActivityLogAction;
    summary: string;
    actorName?: string;
    actorEmail?: string;
    actorRole?: string;
  }): ActivityLogEntry {
    const auth = this.getAuthUser();
    const actor = this.getActiveActorContext();
    const adminAccess = this.getActiveAdminAccess();
    const entry: ActivityLogEntry = this.stampActiveBranch({
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      module: input.module,
      action: input.action,
      summary: input.summary,
      actorName: input.actorName || adminAccess.adminMember?.name || actor.actorName || auth?.name || 'Owner',
      actorEmail: input.actorEmail || auth?.email || adminAccess.adminMember?.email,
      actorRole: input.actorRole || adminAccess.adminRole?.name || actor.actorRole || 'Owner',
      timestamp: new Date().toISOString(),
    });
    const raw = readFromStorage<ActivityLogEntry[]>(STORAGE_KEYS.ACTIVITY_LOGS, []);
    const next = [entry, ...(Array.isArray(raw) ? raw : [])].slice(0, 1000);
    writeToStorage(STORAGE_KEYS.ACTIVITY_LOGS, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return entry;
  },

  clearActivityLogs(): boolean {
    const activeIds = new Set(this.getActivityLogs().map((l) => l.id));
    const raw = readFromStorage<ActivityLogEntry[]>(STORAGE_KEYS.ACTIVITY_LOGS, []);
    const remaining = Array.isArray(raw) ? raw.filter((l) => !activeIds.has(l.id)) : [];
    const ok = writeToStorage(STORAGE_KEYS.ACTIVITY_LOGS, remaining);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  // Stores / Warehouses
  getStores(): BusinessStore[] {
    const INIT_KEY = branchScopedRawKey('brivu_stores_initialized_v1');
    const raw = readFromStorage<BusinessStore[]>(STORAGE_KEYS.BUSINESS_STORES, []);
    if (Array.isArray(raw) && raw.length > 0) {
      return this.filterByBranch(raw);
    }
    if (typeof window !== 'undefined') {
      try {
        if (localStorage.getItem(INIT_KEY) === '1' && Array.isArray(raw)) return this.filterByBranch(raw);
      } catch {}
    }
    const now = new Date().toISOString();
    const activeBranchId = this.getActiveBranchId();
    const activeBranch =
      activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all'
        ? this.getBranches().find((b) => b.id === activeBranchId)
        : this.getBranches().find((b) => b.isDefault || b.id === 'main');
    const defaults: BusinessStore[] = [
      {
        id: 'store-main',
        name: 'Main Store',
        code: 'MAIN',
        branchId: activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all' ? activeBranchId : undefined,
        branchName: activeBranch?.name || 'Main Branch',
        isDefault: true,
        isActive: true,
        stockByProduct: {},
        createdAt: now,
        updatedAt: now,
      },
    ];
    writeToStorage(STORAGE_KEYS.BUSINESS_STORES, defaults);
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(INIT_KEY, '1'); } catch {}
    }
    return this.filterByBranch(defaults);
  },

  saveStore(input: Omit<BusinessStore, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): BusinessStore {
    const now = new Date().toISOString();
    const raw = readFromStorage<BusinessStore[]>(STORAGE_KEYS.BUSINESS_STORES, []);
    const list = Array.isArray(raw) ? raw : [];
    let saved: BusinessStore;
    if (input.id && list.some((s) => s.id === input.id)) {
      saved = {
        ...list.find((s) => s.id === input.id)!,
        ...input,
        id: input.id,
        updatedAt: now,
      };
      const next = list.map((s) => {
        if (s.id === saved.id) return saved;
        return saved.isDefault && (s.branchId || '') === (saved.branchId || '') ? { ...s, isDefault: false } : s;
      });
      writeToStorage(STORAGE_KEYS.BUSINESS_STORES, next);
      this.logActivity({ module: 'Stores', action: 'edited', summary: `Updated store "${saved.name}"` });
    } else {
      const activeBranchId = this.getActiveBranchId();
      const effectiveBranchId =
        input.branchId && input.branchId !== 'all'
          ? input.branchId
          : activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all'
          ? activeBranchId
          : undefined;
      const resolvedBranch = effectiveBranchId
        ? this.getBranches().find((b) => b.id === effectiveBranchId)
        : undefined;
      saved = {
        ...input,
        branchId: effectiveBranchId,
        branchName: input.branchName || resolvedBranch?.name || (effectiveBranchId ? undefined : 'Main Branch'),
        id: input.id || `store-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        stockByProduct: input.stockByProduct || {},
        createdAt: now,
        updatedAt: now,
      };
      const next = [
        saved,
        ...list.map((s) => (saved.isDefault && (s.branchId || '') === (saved.branchId || '') ? { ...s, isDefault: false } : s)),
      ];
      writeToStorage(STORAGE_KEYS.BUSINESS_STORES, next);
      this.logActivity({ module: 'Stores', action: 'added', summary: `Created store "${saved.name}"` });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return saved;
  },

  deleteStore(id: string): boolean {
    const raw = readFromStorage<BusinessStore[]>(STORAGE_KEYS.BUSINESS_STORES, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((s) => s.id === id);
    const next = list.filter((s) => s.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.BUSINESS_STORES, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Stores', action: 'deleted', summary: `Deleted store "${target.name}"` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  // Stock Transfers
  getStockTransfers(): StockTransferRecord[] {
    const raw = readFromStorage<StockTransferRecord[]>(STORAGE_KEYS.STOCK_TRANSFERS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  createStockTransfer(input: {
    productId: string;
    unitName: string;
    quantityInUnit: number;
    conversionToBase: number;
    fromBranchId?: string;
    fromBranchName?: string;
    toBranchId?: string;
    toBranchName?: string;
    fromStoreId?: string;
    fromStoreName: string;
    toStoreId?: string;
    toStoreName: string;
    status?: StockTransferStatus;
    date?: string;
    notes?: string;
  }): { success: boolean; transfer?: StockTransferRecord; error?: string } {
    const products = this.getInventoryProducts();
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) return { success: false, error: 'Product not found.' };
    const qty = Number(input.quantityInUnit);
    const conv = Math.max(0.0001, Number(input.conversionToBase) || 1);
    if (!Number.isFinite(qty) || qty <= 0) return { success: false, error: 'Transfer quantity must be greater than 0.' };
    const status: StockTransferStatus = input.status || 'Completed';
    const sameStore = input.fromStoreName.trim().toLowerCase() === input.toStoreName.trim().toLowerCase();
    const sameBranch =
      (input.fromBranchName || '').trim().toLowerCase() === (input.toBranchName || '').trim().toLowerCase();
    if (status !== 'Draft' && sameStore && sameBranch) {
      return { success: false, error: 'Source and destination branch/store must be different.' };
    }

    const baseUnitsTransferred = toBaseUnits(qty, conv);
    const now = new Date().toISOString();
    const actor = this.getActiveActorContext();

    const transfer: StockTransferRecord = this.stampActiveBranch({
      id: `trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      referenceNumber: `TRF-${String(Date.now()).slice(-6)}`,
      productId: prod.id,
      productName: prod.name,
      unitName: input.unitName,
      quantityInUnit: qty,
      conversionToBase: conv,
      baseUnitsTransferred,
      fromBranchId: input.fromBranchId || undefined,
      fromBranchName: input.fromBranchName?.trim() || undefined,
      toBranchId: input.toBranchId || undefined,
      toBranchName: input.toBranchName?.trim() || undefined,
      fromStoreId: input.fromStoreId,
      fromStoreName: input.fromStoreName.trim(),
      toStoreId: input.toStoreId,
      toStoreName: input.toStoreName.trim(),
      status,
      date: input.date || now.slice(0, 10),
      notes: input.notes?.trim() || undefined,
      createdByName: actor.actorName,
      createdAt: now,
      updatedAt: now,
    });

    if (status === 'Completed') {
      this.applyTransferToStores(transfer);
    }

    const raw = readFromStorage<StockTransferRecord[]>(STORAGE_KEYS.STOCK_TRANSFERS, []);
    const next = [transfer, ...(Array.isArray(raw) ? raw : [])];
    writeToStorage(STORAGE_KEYS.STOCK_TRANSFERS, next);
    this.logActivity({
      module: 'Stock Transfers',
      action: status === 'Draft' ? 'added' : 'transferred',
      summary: `${qty} ${input.unitName} of ${prod.name} (${transfer.fromBranchName ? `${transfer.fromBranchName} / ` : ''}${transfer.fromStoreName} -> ${transfer.toBranchName ? `${transfer.toBranchName} / ` : ''}${transfer.toStoreName}) [${status}]`,
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return { success: true, transfer };
  },

  updateStockTransfer(
    id: string,
    input: {
      productId: string;
      unitName: string;
      quantityInUnit: number;
      conversionToBase: number;
      fromBranchId?: string;
      fromBranchName?: string;
      toBranchId?: string;
      toBranchName?: string;
      fromStoreId?: string;
      fromStoreName: string;
      toStoreId?: string;
      toStoreName: string;
      status?: StockTransferStatus;
      date?: string;
      notes?: string;
    }
  ): { success: boolean; transfer?: StockTransferRecord; error?: string } {
    const raw = readFromStorage<StockTransferRecord[]>(STORAGE_KEYS.STOCK_TRANSFERS, []);
    const list = Array.isArray(raw) ? raw : [];
    const existing = list.find((t) => t.id === id);
    if (!existing) return { success: false, error: 'Transfer not found.' };
    const prod = this.getInventoryProducts().find((p) => p.id === input.productId);
    if (!prod) return { success: false, error: 'Product not found.' };
    const qty = Number(input.quantityInUnit);
    const conv = Math.max(0.0001, Number(input.conversionToBase) || 1);
    if (!Number.isFinite(qty) || qty <= 0) return { success: false, error: 'Transfer quantity must be greater than 0.' };
    const status: StockTransferStatus = input.status || existing.status;
    const sameStore = input.fromStoreName.trim().toLowerCase() === input.toStoreName.trim().toLowerCase();
    const sameBranch =
      (input.fromBranchName || '').trim().toLowerCase() === (input.toBranchName || '').trim().toLowerCase();
    if (status !== 'Draft' && sameStore && sameBranch) {
      return { success: false, error: 'Source and destination branch/store must be different.' };
    }

    const updated: StockTransferRecord = {
      ...existing,
      productId: prod.id,
      productName: prod.name,
      unitName: input.unitName,
      quantityInUnit: qty,
      conversionToBase: conv,
      baseUnitsTransferred: toBaseUnits(qty, conv),
      fromBranchId: input.fromBranchId || undefined,
      fromBranchName: input.fromBranchName?.trim() || undefined,
      toBranchId: input.toBranchId || undefined,
      toBranchName: input.toBranchName?.trim() || undefined,
      fromStoreId: input.fromStoreId,
      fromStoreName: input.fromStoreName.trim(),
      toStoreId: input.toStoreId,
      toStoreName: input.toStoreName.trim(),
      status,
      date: input.date || existing.date,
      notes: input.notes?.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    if (existing.status !== 'Completed' && updated.status === 'Completed') {
      this.applyTransferToStores(updated);
    }

    const next = list.map((t) => (t.id === id ? updated : t));
    writeToStorage(STORAGE_KEYS.STOCK_TRANSFERS, next);
    this.logActivity({
      module: 'Stock Transfers',
      action: 'edited',
      summary: `Updated transfer ${updated.referenceNumber} [${updated.status}]`,
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return { success: true, transfer: updated };
  },

  applyTransferToStores(transfer: StockTransferRecord): void {
    const rawStores = readFromStorage<BusinessStore[]>(STORAGE_KEYS.BUSINESS_STORES, []);
    const stores = Array.isArray(rawStores) ? rawStores : [];
    const products = this._getRawInventoryProducts();
    const prod = products.find((p) => p.id === transfer.productId);
    let touched = false;
    const updatedStores = stores.map((st) => {
      const map = { ...(st.stockByProduct || {}) };
      if (transfer.fromStoreId && st.id === transfer.fromStoreId) {
        const current = Number(map[transfer.productId] ?? (st.isDefault ? prod?.quantity || 0 : 0));
        map[transfer.productId] = roundStockQty(Math.max(0, current - transfer.baseUnitsTransferred));
        touched = true;
        return { ...st, stockByProduct: map, updatedAt: new Date().toISOString() };
      }
      if (transfer.toStoreId && st.id === transfer.toStoreId) {
        const current = Number(map[transfer.productId] ?? 0);
        map[transfer.productId] = roundStockQty(current + transfer.baseUnitsTransferred);
        touched = true;
        return { ...st, stockByProduct: map, updatedAt: new Date().toISOString() };
      }
      return st;
    });
    if (touched) {
      writeToStorage(STORAGE_KEYS.BUSINESS_STORES, updatedStores);
    }
    if (prod) {
      this.addStockMovement({
        productId: prod.id,
        productName: prod.name,
        type: 'adjustment',
        unitName: transfer.unitName,
        unitQuantity: transfer.quantityInUnit,
        conversionToBase: transfer.conversionToBase,
        baseDelta: 0,
        stockBeforeBase: roundStockQty(prod.quantity || 0),
        stockAfterBase: roundStockQty(prod.quantity || 0),
        partyName: `${transfer.fromStoreName} -> ${transfer.toStoreName}`,
        referenceId: transfer.id,
        reason: `Store transfer ${transfer.referenceNumber}`,
        date: transfer.date,
      });
    }
  },

  updateStockTransferStatus(id: string, status: StockTransferStatus): boolean {
    const raw = readFromStorage<StockTransferRecord[]>(STORAGE_KEYS.STOCK_TRANSFERS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((t) => t.id === id);
    if (!target) return false;
    const wasCompleted = target.status === 'Completed';
    if (!wasCompleted && status === 'Completed') {
      this.applyTransferToStores({ ...target, status });
    }
    const next = list.map((t) => (t.id === id ? { ...t, status, updatedAt: new Date().toISOString() } : t));
    const ok = writeToStorage(STORAGE_KEYS.STOCK_TRANSFERS, next);
    if (ok) {
      this.logActivity({
        module: 'Stock Transfers',
        action: 'edited',
        summary: `Transfer ${target.referenceNumber} marked ${status}`,
      });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  deleteStockTransfer(id: string): boolean {
    const raw = readFromStorage<StockTransferRecord[]>(STORAGE_KEYS.STOCK_TRANSFERS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((t) => t.id === id);
    const next = list.filter((t) => t.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.STOCK_TRANSFERS, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Stock Transfers', action: 'deleted', summary: `Deleted transfer ${target.referenceNumber}` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  // Returned Items
  getReturnedItems(): ReturnedItemRecord[] {
    const raw = readFromStorage<ReturnedItemRecord[]>(STORAGE_KEYS.RETURNED_ITEMS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  recordReturnedItem(input: {
    returnType: 'customer_return' | 'supplier_return';
    productId: string;
    unitName: string;
    quantityInUnit: number;
    conversionToBase: number;
    partyName?: string;
    refundAmount?: number;
    restockInventory: boolean;
    condition: 'good' | 'damaged' | 'expired';
    reason?: string;
    date?: string;
  }): { success: boolean; record?: ReturnedItemRecord; error?: string } {
    const prod = this.getInventoryProducts().find((p) => p.id === input.productId);
    if (!prod) return { success: false, error: 'Product not found.' };
    const qty = Number(input.quantityInUnit);
    const conv = Math.max(0.0001, Number(input.conversionToBase) || 1);
    if (!Number.isFinite(qty) || qty <= 0) return { success: false, error: 'Quantity must be greater than 0.' };

    const dateStr = input.date || new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();
    const baseUnitsAffected = toBaseUnits(qty, conv);

    if (input.returnType === 'customer_return') {
      if (input.restockInventory && input.condition === 'good') {
        const res = this.recordStockAdjustment({
          productId: prod.id,
          type: 'return',
          direction: 'add',
          unitName: input.unitName,
          unitQuantity: qty,
          conversionToBase: conv,
          partyName: input.partyName,
          reason: input.reason || 'Customer return (restocked)',
          date: dateStr,
        });
        if (!res.success) return { success: false, error: res.error };
      } else {
        this.addStockMovement({
          productId: prod.id,
          productName: prod.name,
          type: input.condition === 'damaged' ? 'damage' : 'return',
          unitName: input.unitName,
          unitQuantity: qty,
          conversionToBase: conv,
          baseDelta: 0,
          stockBeforeBase: roundStockQty(prod.quantity || 0),
          stockAfterBase: roundStockQty(prod.quantity || 0),
          partyName: input.partyName,
          reason: input.reason || `Customer return (${input.condition}, not restocked)`,
          date: dateStr,
        });
      }
    } else {
      // Supplier return deducts from inventory if item came out of stock
      const res = this.recordStockAdjustment({
        productId: prod.id,
        type: 'return',
        direction: 'deduct',
        unitName: input.unitName,
        unitQuantity: qty,
        conversionToBase: conv,
        partyName: input.partyName,
        reason: input.reason || 'Returned to supplier',
        date: dateStr,
      });
      if (!res.success) return { success: false, error: res.error };
    }

    const record: ReturnedItemRecord = this.stampActiveBranch({
      id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      returnType: input.returnType,
      productId: prod.id,
      productName: prod.name,
      unitName: input.unitName,
      quantityInUnit: qty,
      conversionToBase: conv,
      baseUnitsAffected,
      partyName: input.partyName?.trim() || undefined,
      refundAmount: input.refundAmount ? roundCurrency(Math.max(0, input.refundAmount)) : undefined,
      restockInventory: input.restockInventory,
      condition: input.condition,
      reason: input.reason?.trim() || undefined,
      date: dateStr,
      createdByName: this.getActiveActorContext().actorName,
      createdAt: now,
    });

    const raw = readFromStorage<ReturnedItemRecord[]>(STORAGE_KEYS.RETURNED_ITEMS, []);
    const next = [record, ...(Array.isArray(raw) ? raw : [])];
    writeToStorage(STORAGE_KEYS.RETURNED_ITEMS, next);
    if (record.refundAmount && record.refundAmount > 0) {
      this.recordAutoCashRegisterEntry({
        type: record.returnType === 'customer_return' ? 'cash_out' : 'cash_in',
        amount: record.refundAmount,
        reason: `${record.returnType === 'customer_return' ? 'Customer Refund' : 'Supplier Refund'}: ${record.productName}`,
        source: 'Returns & Refunds',
        sourceRef: `ret:${record.id}`,
        paymentMethod: 'Cash',
        partyName: record.partyName,
        branchId: record.branchId,
      });
    }
    this.logActivity({
      module: 'Returned Items',
      action: 'added',
      summary: `${input.returnType === 'customer_return' ? 'Customer' : 'Supplier'} return: ${qty} ${input.unitName} of ${prod.name}`,
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return { success: true, record };
  },

  deleteReturnedItem(id: string): boolean {
    const raw = readFromStorage<ReturnedItemRecord[]>(STORAGE_KEYS.RETURNED_ITEMS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((r) => r.id === id);
    const next = list.filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.RETURNED_ITEMS, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Returned Items', action: 'deleted', summary: `Deleted return record for ${target.productName}` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  // Register Cash (Cash Drawer Sessions)
  getCashRegisterSessions(): CashRegisterSession[] {
    const raw = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  computeCashSalesBetween(
    openedAtIso: string,
    closedAtIso?: string,
    capturedMovements: CashRegisterMovement[] = []
  ): number {
    const openedMs = new Date(openedAtIso).getTime();
    const closedMs = closedAtIso ? new Date(closedAtIso).getTime() : Number.POSITIVE_INFINITY;
    const inWindow = (iso?: string) => {
      if (!iso) return false;
      const ms = new Date(iso).getTime();
      return Number.isFinite(ms) && ms >= openedMs && ms <= closedMs;
    };

    const capturedRefs = new Set<string>();
    const capturedReceiptIds = new Set<string>();
    const capturedSaleIds = new Set<string>();
    const capturedOrderIds = new Set<string>();
    for (const m of capturedMovements) {
      if (!m?.isAuto || !m.sourceRef) continue;
      capturedRefs.add(m.sourceRef);
      if (m.sourceRef.startsWith('receipt:')) {
        const parts = m.sourceRef.split(':');
        if (parts[1]) capturedReceiptIds.add(parts[1]);
      } else if (m.sourceRef.startsWith('sale:')) {
        const parts = m.sourceRef.split(':');
        if (parts[1]) capturedSaleIds.add(parts[1]);
      } else if (m.sourceRef.startsWith('order:')) {
        const parts = m.sourceRef.split(':');
        if (parts[1]) capturedOrderIds.add(parts[1]);
      }
    }

    const sales = this.getInventorySales();
    const receipts = this.getReceipts();
    const orders = this.getOrders();
    const existingReceiptIdSet = new Set(receipts.map((r) => r.id));

    const salesSum = sales
      .filter(
        (s) =>
          inWindow(s.createdAt || s.date) &&
          !s.sourceOrderId &&
          !s.sourceFacilityUsageId &&
          !capturedSaleIds.has(s.id) &&
          !(s.receiptId && (capturedReceiptIds.has(s.receiptId) || existingReceiptIdSet.has(s.receiptId))) &&
          (!s.paymentMethod || s.paymentMethod === 'Cash')
      )
      .reduce((sum, s) => sum + Number(s.totalPrice || 0), 0);

    const receiptCashSum = receipts
      .filter(
        (r) =>
          r.documentType !== 'quotation' &&
          r.paymentMethod === 'Cash' &&
          inWindow(r.createdAt) &&
          !capturedReceiptIds.has(r.id) &&
          Number(r.amountPaid || 0) > 0
      )
      .reduce((sum, r) => sum + (r.total > 0 ? Math.min(r.total, Number(r.amountPaid || 0)) : Number(r.amountPaid || 0)), 0);

    const orderCashSum = orders
      .filter(
        (o) =>
          o.paymentStatus === 'paid' &&
          (o.paymentMethod || 'Cash') === 'Cash' &&
          !capturedOrderIds.has(o.id) &&
          inWindow(o.paymentVerifiedAt || o.completedAt || o.updatedAt || o.createdAt)
      )
      .reduce((sum, o) => sum + Number(o.amountPaid || o.totalAmount || 0), 0);

    return roundCurrency(salesSum + receiptCashSum + orderCashSum);
  },

  recordAutoCashRegisterEntry(input: {
    type: 'cash_in' | 'cash_out';
    amount: number;
    reason: string;
    source: string;
    sourceRef?: string;
    paymentMethod?: PaymentMethod;
    partyName?: string;
    actorName?: string;
    branchId?: string;
  }): boolean {
    const amt = roundCurrency(Math.max(0, Number(input.amount) || 0));
    if (amt <= 0) return false;
    const raw = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    const openSessions = list.filter((s) => s && s.status === 'open');
    if (openSessions.length === 0) return false;

    if (input.sourceRef) {
      const alreadyCaptured = list.some(
        (s) => Array.isArray(s.movements) && s.movements.some((m) => m.sourceRef === input.sourceRef)
      );
      if (alreadyCaptured) return false;
    }

    const activeBranchId = input.branchId || this.getActiveBranchId();
    let candidates = openSessions;
    if (activeBranchId && activeBranchId !== 'all') {
      const exactBranch = openSessions.filter((s) => s.branchId === activeBranchId);
      const branchless = openSessions.filter((s) => !s.branchId);
      candidates = exactBranch.length > 0 ? exactBranch : branchless;
      if (candidates.length === 0) return false;
    }

    const actor = this.getActiveActorContext();
    const target =
      candidates.find((s) => s.assignedWorkerId && actor.actorId && s.assignedWorkerId === actor.actorId) ||
      candidates.find(
        (s) =>
          s.openedByName &&
          actor.actorName &&
          s.openedByName.trim().toLowerCase() === actor.actorName.trim().toLowerCase()
      ) ||
      candidates[0];

    if (!target) return false;

    const entry: CashRegisterMovement = {
      id: `cmov-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: input.type,
      amount: amt,
      reason: input.reason.trim() || input.source,
      actorName: input.actorName || actor.actorName,
      at: new Date().toISOString(),
      isAuto: true,
      source: input.source,
      sourceRef: input.sourceRef,
      paymentMethod: input.paymentMethod || 'Cash',
      partyName: input.partyName?.trim() || undefined,
    };

    const next = list.map((s) =>
      s.id === target.id ? { ...s, movements: [entry, ...(s.movements || [])] } : s
    );
    const ok = writeToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  getCashRegisterSessionMetrics(session: CashRegisterSession): CashRegisterSessionMetrics {
    const movements = Array.isArray(session.movements) ? session.movements : [];
    const autoMovements = movements.filter((m) => Boolean(m.isAuto));
    const manualMovements = movements.filter((m) => !m.isAuto);

    const isCashMethod = (method?: PaymentMethod) => !method || method === 'Cash';

    const autoCashIn = roundCurrency(
      autoMovements
        .filter((m) => m.type === 'cash_in' && isCashMethod(m.paymentMethod))
        .reduce((sum, m) => sum + Number(m.amount || 0), 0)
    );
    const nonCashIn = roundCurrency(
      autoMovements
        .filter((m) => m.type === 'cash_in' && !isCashMethod(m.paymentMethod))
        .reduce((sum, m) => sum + Number(m.amount || 0), 0)
    );
    const autoCashOut = roundCurrency(
      autoMovements
        .filter((m) => m.type === 'cash_out' && isCashMethod(m.paymentMethod))
        .reduce((sum, m) => sum + Number(m.amount || 0), 0)
    );
    const nonCashOut = roundCurrency(
      autoMovements
        .filter((m) => m.type === 'cash_out' && !isCashMethod(m.paymentMethod))
        .reduce((sum, m) => sum + Number(m.amount || 0), 0)
    );

    const manualCashIn = roundCurrency(
      manualMovements
        .filter((m) => m.type === 'cash_in')
        .reduce((sum, m) => sum + Number(m.amount || 0), 0)
    );
    const manualCashOut = roundCurrency(
      manualMovements
        .filter((m) => m.type === 'cash_out')
        .reduce((sum, m) => sum + Number(m.amount || 0), 0)
    );
    const cashDrops = roundCurrency(
      movements
        .filter((m) => m.type === 'cash_drop')
        .reduce((sum, m) => sum + Number(m.amount || 0), 0)
    );

    const legacyCashSalesFallback =
      session.status === 'closed' && session.totalCashSales !== undefined && autoMovements.length === 0
        ? roundCurrency(Number(session.totalCashSales || 0))
        : this.computeCashSalesBetween(
            session.openedAt,
            session.status === 'closed' ? session.closedAt : undefined,
            movements
          );

    const cashSalesAndInflows = roundCurrency(autoCashIn + legacyCashSalesFallback);
    const expectedDrawerCash =
      session.status === 'closed' && session.expectedClosingCash !== undefined && autoMovements.length === 0
        ? roundCurrency(Number(session.expectedClosingCash || 0))
        : roundCurrency(
            Number(session.openingFloat || 0) +
              cashSalesAndInflows +
              manualCashIn -
              autoCashOut -
              manualCashOut -
              cashDrops
          );

    const totalMoneyInAllMethods = roundCurrency(cashSalesAndInflows + manualCashIn + nonCashIn);
    const totalMoneyOutAllMethods = roundCurrency(autoCashOut + nonCashOut + manualCashOut);
    const netFlowAllMethods = roundCurrency(totalMoneyInAllMethods - totalMoneyOutAllMethods);

    const methodMap = new Map<string, CashRegisterBreakdownItem>();
    const sourceMap = new Map<string, CashRegisterBreakdownItem>();

    const addAgg = (
      map: Map<string, CashRegisterBreakdownItem>,
      label: string,
      dir: 'in' | 'out',
      amt: number
    ) => {
      const cur = map.get(label) || { label, inAmount: 0, outAmount: 0, count: 0 };
      if (dir === 'in') cur.inAmount = roundCurrency(cur.inAmount + amt);
      else cur.outAmount = roundCurrency(cur.outAmount + amt);
      cur.count += 1;
      map.set(label, cur);
    };

    if (legacyCashSalesFallback > 0) {
      addAgg(methodMap, 'Cash', 'in', legacyCashSalesFallback);
      addAgg(sourceMap, 'Sales & Receipts', 'in', legacyCashSalesFallback);
    }

    for (const m of movements) {
      if (m.type === 'cash_drop') {
        addAgg(sourceMap, 'Cash Drops', 'out', Number(m.amount || 0));
        continue;
      }
      const dir: 'in' | 'out' = m.type === 'cash_in' ? 'in' : 'out';
      const methodLabel = m.paymentMethod || 'Cash';
      const sourceLabel = m.source || (m.isAuto ? 'App Entry' : 'Manual Till');
      addAgg(methodMap, methodLabel, dir, Number(m.amount || 0));
      addAgg(sourceMap, sourceLabel, dir, Number(m.amount || 0));
    }

    const byPaymentMethod = Array.from(methodMap.values()).sort(
      (a, b) => b.inAmount + b.outAmount - (a.inAmount + a.outAmount)
    );
    const bySource = Array.from(sourceMap.values()).sort(
      (a, b) => b.inAmount + b.outAmount - (a.inAmount + a.outAmount)
    );

    return {
      openingFloat: roundCurrency(Number(session.openingFloat || 0)),
      autoCashIn,
      legacyCashSalesFallback,
      cashSalesAndInflows,
      manualCashIn,
      autoCashOut,
      manualCashOut,
      cashDrops,
      expectedDrawerCash,
      nonCashIn,
      nonCashOut,
      totalMoneyInAllMethods,
      totalMoneyOutAllMethods,
      netFlowAllMethods,
      autoCapturedCount: autoMovements.length,
      byPaymentMethod,
      bySource,
    };
  },

  openCashRegister(input: {
    registerName: string;
    openingFloat: number;
    openedByName?: string;
    assignedWorkerId?: string;
    scheduledStartTime?: string;
    scheduledEndTime?: string;
    scheduledEndAt?: string;
    autoOpened?: boolean;
    branchId?: string;
    branchName?: string;
    notes?: string;
  }): CashRegisterSession {
    const now = new Date().toISOString();
    const actor = this.getActiveActorContext();
    const activeBranchId = this.getActiveBranchId();
    const activeBranch = this.getBranches().find((b) => b.id === activeBranchId);
    const session: CashRegisterSession = this.stampActiveBranch({
      id: `reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      registerName: input.registerName.trim() || 'Main Till',
      branchId: input.branchId || activeBranchId || undefined,
      branchName: input.branchName || activeBranch?.name || undefined,
      status: 'open',
      openingFloat: roundCurrency(Math.max(0, Number(input.openingFloat) || 0)),
      openedAt: now,
      openedByName: input.openedByName?.trim() || actor.actorName,
      assignedWorkerId: input.assignedWorkerId || undefined,
      scheduledStartTime: input.scheduledStartTime || undefined,
      scheduledEndTime: input.scheduledEndTime || undefined,
      scheduledEndAt: input.scheduledEndAt || undefined,
      autoOpened: input.autoOpened || undefined,
      movements: [],
      notes: input.notes?.trim() || undefined,
    });
    const raw = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    const next = [session, ...(Array.isArray(raw) ? raw : [])];
    writeToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, next);
    this.logActivity({
      module: 'Register Cash',
      action: 'added',
      summary: `${session.autoOpened ? 'Auto-opened' : 'Opened'} register "${session.registerName}" by ${session.openedByName} with float ${session.openingFloat}`,
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return session;
  },

  addCashRegisterMovement(
    sessionId: string,
    movement: { type: 'cash_in' | 'cash_out' | 'cash_drop'; amount: number; reason: string }
  ): boolean {
    const raw = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((s) => s.id === sessionId && s.status === 'open');
    if (!target) return false;
    const amt = roundCurrency(Math.max(0, Number(movement.amount) || 0));
    if (amt <= 0) return false;
    const defaultReason =
      movement.type === 'cash_in'
        ? 'Cash added'
        : movement.type === 'cash_drop'
        ? 'Cash drop to safe'
        : 'Cash payout / out';
    const entry: CashRegisterMovement = {
      id: `cmov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: movement.type,
      amount: amt,
      reason: movement.reason.trim() || defaultReason,
      actorName: this.getActiveActorContext().actorName,
      at: new Date().toISOString(),
    };
    const next = list.map((s) => (s.id === sessionId ? { ...s, movements: [entry, ...(s.movements || [])] } : s));
    const ok = writeToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, next);
    if (ok) {
      const label = movement.type === 'cash_in' ? 'Cash In' : movement.type === 'cash_drop' ? 'Cash Drop' : 'Cash Out';
      this.logActivity({
        module: 'Register Cash',
        action: 'adjusted',
        summary: `${label} (${amt}) in "${target.registerName}": ${entry.reason}`,
      });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  updateCashRegisterClosingTime(
    sessionId: string,
    newScheduledEndTime: string,
    newScheduledEndAt?: string
  ): boolean {
    const raw = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((s) => s.id === sessionId && s.status === 'open');
    if (!target) return false;

    let computedEndAt = newScheduledEndAt;
    if (!computedEndAt && /^\d{2}:\d{2}$/.test(newScheduledEndTime)) {
      const [hh, mm] = newScheduledEndTime.split(':').map(Number);
      const base = new Date(target.openedAt);
      const endDt = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hh, mm, 0, 0);
      if (endDt.getTime() <= base.getTime()) {
        endDt.setDate(endDt.getDate() + 1);
      }
      computedEndAt = endDt.toISOString();
    }

    const next = list.map((s) =>
      s.id === sessionId
        ? {
            ...s,
            scheduledEndTime: newScheduledEndTime || undefined,
            scheduledEndAt: computedEndAt || undefined,
          }
        : s
    );
    const ok = writeToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, next);
    if (ok) {
      this.logActivity({
        module: 'Register Cash',
        action: 'edited',
        summary: `Updated closing time for "${target.registerName}" to ${newScheduledEndTime}`,
      });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  closeCashRegister(
    sessionId: string,
    input: {
      expectedClosingCash: number;
      actualCountedCash: number;
      totalCashSales?: number;
      totalCashIn?: number;
      totalCashOut?: number;
      totalCashDrops?: number;
      totalAllMethodsIn?: number;
      totalNonCashIn?: number;
      totalAllMethodsOut?: number;
      autoClosed?: boolean;
      closedByName?: string;
      closedAt?: string;
      notes?: string;
    }
  ): boolean {
    const raw = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((s) => s.id === sessionId && s.status === 'open');
    if (!target) return false;
    const expected = roundCurrency(Number(input.expectedClosingCash) || 0);
    const actual = roundCurrency(Math.max(0, Number(input.actualCountedCash) || 0));
    const variance = roundCurrency(actual - expected);
    const closedAt = input.closedAt || new Date().toISOString();
    const metrics = this.getCashRegisterSessionMetrics(target);
    const cashIn = input.totalCashIn ?? metrics.manualCashIn;
    const cashOut = input.totalCashOut ?? roundCurrency(metrics.autoCashOut + metrics.manualCashOut);
    const cashDrops = input.totalCashDrops ?? metrics.cashDrops;
    const cashSales = input.totalCashSales ?? metrics.cashSalesAndInflows;
    const totalAllIn = input.totalAllMethodsIn ?? metrics.totalMoneyInAllMethods;
    const totalNonCash = input.totalNonCashIn ?? metrics.nonCashIn;
    const totalAllOut = input.totalAllMethodsOut ?? metrics.totalMoneyOutAllMethods;

    const next = list.map((s) =>
      s.id === sessionId
        ? {
            ...s,
            status: 'closed' as const,
            closedAt,
            closedByName: input.closedByName || this.getActiveActorContext().actorName,
            autoClosed: input.autoClosed || undefined,
            totalCashSales: roundCurrency(cashSales),
            totalCashIn: roundCurrency(cashIn),
            totalCashOut: roundCurrency(cashOut),
            totalCashDrops: roundCurrency(cashDrops),
            totalAllMethodsIn: roundCurrency(totalAllIn),
            totalNonCashIn: roundCurrency(totalNonCash),
            totalAllMethodsOut: roundCurrency(totalAllOut),
            expectedClosingCash: expected,
            actualCountedCash: actual,
            variance,
            notes: input.notes?.trim() || s.notes,
          }
        : s
    );
    const ok = writeToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, next);
    if (ok) {
      this.logActivity({
        module: 'Register Cash',
        action: 'edited',
        summary: `${input.autoClosed ? 'Auto-closed' : 'Closed'} register "${target.registerName}" (Sales/Cash: ${cashSales}, All Methods: ${totalAllIn}, Expected: ${expected}, Counted: ${actual}, Variance: ${variance})`,
      });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  processAutoCashRegisters(settingsOverride?: AppSettings): { openedCount: number; closedCount: number } {
    const settings = settingsOverride || this.getSettings();
    const now = new Date();
    const nowMs = now.getTime();
    let closedCount = 0;
    let openedCount = 0;

    // 1. Auto-close any open registers whose scheduledEndAt has been reached
    const rawSessions = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    const sessions = Array.isArray(rawSessions) ? rawSessions : [];
    for (const s of sessions) {
      if (s.status !== 'open' || !s.scheduledEndAt) continue;
      const endMs = new Date(s.scheduledEndAt).getTime();
      if (Number.isFinite(endMs) && nowMs >= endMs) {
        const metrics = this.getCashRegisterSessionMetrics(s);
        const ok = this.closeCashRegister(s.id, {
          expectedClosingCash: metrics.expectedDrawerCash,
          actualCountedCash: metrics.expectedDrawerCash,
          totalCashSales: metrics.cashSalesAndInflows,
          totalCashIn: metrics.manualCashIn,
          totalCashOut: roundCurrency(metrics.autoCashOut + metrics.manualCashOut),
          totalCashDrops: metrics.cashDrops,
          totalAllMethodsIn: metrics.totalMoneyInAllMethods,
          totalNonCashIn: metrics.nonCashIn,
          totalAllMethodsOut: metrics.totalMoneyOutAllMethods,
          autoClosed: true,
          closedByName: 'Auto-Close (Shift End)',
          closedAt: s.scheduledEndAt,
          notes: s.notes
            ? `${s.notes} · Automatically closed at shift end (${s.scheduledEndTime || ''})`
            : `Automatically closed at shift end (${s.scheduledEndTime || ''})`,
        });
        if (ok) closedCount += 1;
      }
    }

    // 2. Auto-open registers for enabled staff shift schedules if autoCashRegisterEnabled is ON
    if (settings.autoCashRegisterEnabled && Array.isArray(settings.staffShiftSchedules)) {
      const latestSessions = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
      const allSessions = Array.isArray(latestSessions) ? latestSessions : [];

      for (const sch of settings.staffShiftSchedules) {
        if (!sch.enabled || !sch.staffName?.trim()) continue;
        if (!/^\d{2}:\d{2}$/.test(sch.startTime) || !/^\d{2}:\d{2}$/.test(sch.endTime)) continue;

        const [sh, sm] = sch.startTime.split(':').map(Number);
        const [eh, em] = sch.endTime.split(':').map(Number);
        const startDt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm, 0, 0);
        const endDt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), eh, em, 0, 0);
        if (endDt.getTime() <= startDt.getTime()) {
          endDt.setDate(endDt.getDate() + 1);
        }

        if (nowMs >= startDt.getTime() && nowMs < endDt.getTime()) {
          const alreadyExists = allSessions.some((s) => {
            const matchWorker = sch.workerId
              ? s.assignedWorkerId === sch.workerId
              : s.openedByName.trim().toLowerCase() === sch.staffName.trim().toLowerCase();
            if (!matchWorker) return false;
            const openedMs = new Date(s.openedAt).getTime();
            return openedMs >= startDt.getTime() - 60000 && openedMs <= endDt.getTime();
          });

          if (!alreadyExists) {
            this.openCashRegister({
              registerName: sch.registerName?.trim() || `${sch.staffName.trim()}'s Till`,
              openingFloat: Math.max(0, Number(sch.defaultFloat) || 0),
              openedByName: sch.staffName.trim(),
              assignedWorkerId: sch.workerId,
              scheduledStartTime: sch.startTime,
              scheduledEndTime: sch.endTime,
              scheduledEndAt: endDt.toISOString(),
              autoOpened: true,
              branchId: sch.branchId,
              branchName: sch.branchName,
              notes: `Auto-opened for scheduled shift (${sch.startTime} - ${sch.endTime})`,
            });
            openedCount += 1;
          }
        }
      }
    }

    return { openedCount, closedCount };
  },

  deleteCashRegisterSession(id: string): boolean {
    const raw = readFromStorage<CashRegisterSession[]>(STORAGE_KEYS.CASH_REGISTER_SESSIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((s) => s.id === id);
    const next = list.filter((s) => s.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.CASH_REGISTER_SESSIONS, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Register Cash', action: 'deleted', summary: `Deleted register shift "${target.registerName}"` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  // Sales Leads
  getSalesLeads(): SalesLead[] {
    const raw = readFromStorage<SalesLead[]>(STORAGE_KEYS.SALES_LEADS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  saveSalesLead(input: Omit<SalesLead, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): SalesLead {
    const now = new Date().toISOString();
    const raw = readFromStorage<SalesLead[]>(STORAGE_KEYS.SALES_LEADS, []);
    const list = Array.isArray(raw) ? raw : [];
    let saved: SalesLead;
    if (input.id && list.some((l) => l.id === input.id)) {
      saved = {
        ...list.find((l) => l.id === input.id)!,
        ...input,
        id: input.id,
        expectedValue: roundCurrency(Math.max(0, Number(input.expectedValue) || 0)),
        updatedAt: now,
      };
      writeToStorage(STORAGE_KEYS.SALES_LEADS, list.map((l) => (l.id === saved.id ? saved : l)));
      this.logActivity({ module: 'Sales Leads', action: 'edited', summary: `Updated lead "${saved.name}" (${saved.stage})` });
    } else {
      saved = this.stampActiveBranch({
        ...input,
        id: input.id || `lead-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        expectedValue: roundCurrency(Math.max(0, Number(input.expectedValue) || 0)),
        createdAt: now,
        updatedAt: now,
      });
      writeToStorage(STORAGE_KEYS.SALES_LEADS, [saved, ...list]);
      this.logActivity({ module: 'Sales Leads', action: 'added', summary: `Added sales lead "${saved.name}"` });
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return saved;
  },

  deleteSalesLead(id: string): boolean {
    const raw = readFromStorage<SalesLead[]>(STORAGE_KEYS.SALES_LEADS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((l) => l.id === id);
    const next = list.filter((l) => l.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.SALES_LEADS, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Sales Leads', action: 'deleted', summary: `Deleted sales lead "${target.name}"` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  convertSalesLeadToCustomer(leadId: string): { customer?: Customer; alreadyConverted?: boolean } {
    const raw = readFromStorage<SalesLead[]>(STORAGE_KEYS.SALES_LEADS, []);
    const leads = Array.isArray(raw) ? raw : [];
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return {};
    if (lead.convertedCustomerId) return { alreadyConverted: true };
    const created = this.addCustomer({
      name: lead.company ? `${lead.name} (${lead.company})` : lead.name,
      contact: lead.phone,
      email: lead.email,
      notes: lead.notes ? `Converted from lead: ${lead.notes}` : 'Converted from sales lead',
    });
    const next = leads.map((l) =>
      l.id === leadId
        ? { ...l, stage: 'Won' as const, convertedCustomerId: created.id, updatedAt: new Date().toISOString() }
        : l
    );
    writeToStorage(STORAGE_KEYS.SALES_LEADS, next);
    this.logActivity({ module: 'Sales Leads', action: 'edited', summary: `Converted lead "${lead.name}" to Client` });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return { customer: created };
  },

  // Money Transactions
  getMoneyTransactions(): MoneyTransaction[] {
    const raw = readFromStorage<MoneyTransaction[]>(STORAGE_KEYS.MONEY_TRANSACTIONS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  saveMoneyTransaction(input: Omit<MoneyTransaction, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; skipCashRegister?: boolean }): MoneyTransaction {
    const { skipCashRegister, ...cleanInput } = input;
    const now = new Date().toISOString();
    const raw = readFromStorage<MoneyTransaction[]>(STORAGE_KEYS.MONEY_TRANSACTIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    let saved: MoneyTransaction;
    const isEdit = Boolean(cleanInput.id && list.some((t) => t.id === cleanInput.id));
    if (isEdit) {
      saved = {
        ...list.find((t) => t.id === cleanInput.id)!,
        ...cleanInput,
        id: cleanInput.id!,
        amount: roundCurrency(Math.max(0, Number(cleanInput.amount) || 0)),
        updatedAt: now,
      };
      writeToStorage(STORAGE_KEYS.MONEY_TRANSACTIONS, list.map((t) => (t.id === saved.id ? saved : t)));
      this.logActivity({ module: 'Money Transactions', action: 'edited', summary: `Updated transaction "${saved.title}" (${saved.amount})` });
    } else {
      saved = this.stampActiveBranch({
        ...cleanInput,
        id: cleanInput.id || `mtx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        amount: roundCurrency(Math.max(0, Number(cleanInput.amount) || 0)),
        createdByName: cleanInput.createdByName || this.getActiveActorContext().actorName,
        createdAt: now,
        updatedAt: now,
      });
      writeToStorage(STORAGE_KEYS.MONEY_TRANSACTIONS, [saved, ...list]);
      this.logActivity({
        module: 'Money Transactions',
        action: 'added',
        summary: `${saved.type === 'money_in' ? 'Money In' : 'Money Out'}: ${saved.title} (${saved.amount})`,
      });
      if (!skipCashRegister && saved.amount > 0) {
        this.recordAutoCashRegisterEntry({
          type: saved.type === 'money_in' ? 'cash_in' : 'cash_out',
          amount: saved.amount,
          reason: saved.title,
          source: saved.category || (saved.type === 'money_in' ? 'Money In' : 'Money Out'),
          sourceRef: `mtx:${saved.id}`,
          paymentMethod: saved.paymentMethod || 'Cash',
          partyName: saved.partyName,
          branchId: saved.branchId,
        });
      }
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return saved;
  },

  deleteMoneyTransaction(id: string): boolean {
    const raw = readFromStorage<MoneyTransaction[]>(STORAGE_KEYS.MONEY_TRANSACTIONS, []);
    const list = Array.isArray(raw) ? raw : [];
    const target = list.find((t) => t.id === id);
    const next = list.filter((t) => t.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.MONEY_TRANSACTIONS, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Money Transactions', action: 'deleted', summary: `Deleted transaction "${target.title}"` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  // Financial Years
  getFinancialYears(): FinancialYearConfig[] {
    const INIT_KEY = branchScopedRawKey('brivu_financial_years_initialized_v1');
    const raw = readFromStorage<FinancialYearConfig[]>(STORAGE_KEYS.FINANCIAL_YEARS, []);
    if (Array.isArray(raw) && raw.length > 0) return raw;
    if (typeof window !== 'undefined') {
      try {
        if (localStorage.getItem(INIT_KEY) === '1' && Array.isArray(raw)) return raw;
      } catch {}
    }
    const year = new Date().getFullYear();
    const now = new Date().toISOString();
    const defaults: FinancialYearConfig[] = [
      {
        id: `fy-${year}`,
        label: `FY ${year}`,
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        status: 'Active',
        openingBalance: 0,
        createdAt: now,
        updatedAt: now,
      },
    ];
    writeToStorage(STORAGE_KEYS.FINANCIAL_YEARS, defaults);
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(INIT_KEY, '1'); } catch {}
    }
    return defaults;
  },

  saveFinancialYear(input: Omit<FinancialYearConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): FinancialYearConfig {
    const now = new Date().toISOString();
    const list = this.getFinancialYears();
    let saved: FinancialYearConfig;
    if (input.id && list.some((y) => y.id === input.id)) {
      saved = {
        ...list.find((y) => y.id === input.id)!,
        ...input,
        id: input.id,
        updatedAt: now,
      };
      const next = list.map((y) => {
        if (y.id === saved.id) return saved;
        return saved.status === 'Active' && y.status === 'Active' ? { ...y, status: 'Closed' as const, closedAt: y.closedAt || now } : y;
      });
      writeToStorage(STORAGE_KEYS.FINANCIAL_YEARS, next);
      this.logActivity({ module: 'Financial Year', action: 'edited', summary: `Updated "${saved.label}" (${saved.status})` });
    } else {
      saved = {
        ...input,
        id: input.id || `fy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      const next = [
        saved,
        ...list.map((y) =>
          saved.status === 'Active' && y.status === 'Active' ? { ...y, status: 'Closed' as const, closedAt: y.closedAt || now } : y
        ),
      ];
      writeToStorage(STORAGE_KEYS.FINANCIAL_YEARS, next);
      this.logActivity({ module: 'Financial Year', action: 'added', summary: `Added financial year "${saved.label}"` });
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return saved;
  },

  setActiveFinancialYear(id: string): boolean {
    const now = new Date().toISOString();
    const list = this.getFinancialYears();
    const target = list.find((y) => y.id === id);
    if (!target) return false;
    const next = list.map((y) =>
      y.id === id
        ? { ...y, status: 'Active' as const, updatedAt: now }
        : y.status === 'Active'
        ? { ...y, status: 'Closed' as const, closedAt: y.closedAt || now, updatedAt: now }
        : y
    );
    const ok = writeToStorage(STORAGE_KEYS.FINANCIAL_YEARS, next);
    if (ok) {
      this.logActivity({ module: 'Financial Year', action: 'edited', summary: `Activated financial year "${target.label}"` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  deleteFinancialYear(id: string): boolean {
    const target = this.getFinancialYears().find((y) => y.id === id);
    const next = this.getFinancialYears().filter((y) => y.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.FINANCIAL_YEARS, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Financial Year', action: 'deleted', summary: `Deleted financial year "${target.label}"` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  // Management: Distinct Admin Roles & Admins Directory (Separate from Staff Operational Roles)
  getAdminRoles(): AdminRole[] {
    const INIT_KEY = branchScopedRawKey('brivu_admin_roles_initialized_v1');
    const raw = readFromStorage<AdminRole[]>(STORAGE_KEYS.ADMIN_ROLES, []);
    if (Array.isArray(raw) && raw.length > 0) return raw;
    if (typeof window !== 'undefined') {
      try {
        if (localStorage.getItem(INIT_KEY) === '1' && Array.isArray(raw)) return raw;
      } catch {}
    }
    const now = new Date().toISOString();
    const defaults: AdminRole[] = [
      {
        id: 'admin-role-super',
        name: 'Super Admin',
        description: 'Full View, Add, Edit & Delete access across management and all features',
        permissions: { view: true, add: true, edit: true, delete: true },
        isSystemDefault: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'admin-role-ops',
        name: 'Operations Admin',
        description: 'Can view, add, and edit business operations without deleting records',
        permissions: { view: true, add: true, edit: true, delete: false },
        isSystemDefault: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'admin-role-finance',
        name: 'Finance & Cash Admin',
        description: 'Can view and record cash register, cash flow, and money transactions',
        permissions: { view: true, add: true, edit: false, delete: false },
        isSystemDefault: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'admin-role-viewer',
        name: 'Audit / View-Only Admin',
        description: 'Read-only administrative oversight (View permission only)',
        permissions: { view: true, add: false, edit: false, delete: false },
        isSystemDefault: true,
        createdAt: now,
        updatedAt: now,
      },
    ];
    writeToStorage(STORAGE_KEYS.ADMIN_ROLES, defaults);
    if (typeof window !== 'undefined') {
      try { localStorage.setItem(INIT_KEY, '1'); } catch {}
    }
    return defaults;
  },

  saveAdminRole(input: Omit<AdminRole, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): AdminRole {
    const now = new Date().toISOString();
    const list = this.getAdminRoles();
    let saved: AdminRole;
    if (input.id && list.some((r) => r.id === input.id)) {
      saved = {
        ...list.find((r) => r.id === input.id)!,
        ...input,
        id: input.id,
        updatedAt: now,
      };
      writeToStorage(STORAGE_KEYS.ADMIN_ROLES, list.map((r) => (r.id === saved.id ? saved : r)));
      // Keep matching admin members' role name synced
      const members = this.getAdminMembers();
      if (members.some((m) => m.adminRoleId === saved.id)) {
        writeToStorage(
          STORAGE_KEYS.ADMIN_MEMBERS,
          members.map((m) => (m.adminRoleId === saved.id ? { ...m, adminRoleName: saved.name, updatedAt: now } : m))
        );
      }
      this.logActivity({ module: 'Management (Admin Roles)', action: 'edited', summary: `Updated admin role "${saved.name}"` });
    } else {
      saved = {
        ...input,
        id: input.id || `arole-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      writeToStorage(STORAGE_KEYS.ADMIN_ROLES, [saved, ...list]);
      this.logActivity({ module: 'Management (Admin Roles)', action: 'added', summary: `Created admin role "${saved.name}"` });
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return saved;
  },

  getDeletedAdminRoleIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_ADMIN_ROLES, []);
    return Array.isArray(raw) ? raw : [];
  },

  recordDeletedAdminRoleId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedAdminRoleIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_ROLES, [...current, clean].slice(-500));
    }
  },

  getDeletedAdminMemberIds(): string[] {
    const raw = readFromStorage<string[]>(STORAGE_KEYS.DELETED_ADMIN_MEMBERS, []);
    return Array.isArray(raw) ? raw : [];
  },

  recordDeletedAdminMemberId(id: string): void {
    const clean = String(id || '').trim().toLowerCase();
    if (!clean) return;
    const current = this.getDeletedAdminMemberIds().map((x) => String(x).trim().toLowerCase());
    if (!current.includes(clean)) {
      writeRawToStorage(STORAGE_KEYS.DELETED_ADMIN_MEMBERS, [...current, clean].slice(-500));
    }
  },

  deleteAdminRole(id: string): boolean {
    const target = this.getAdminRoles().find((r) => r.id === id);
    this.recordDeletedAdminRoleId(id);
    const next = this.getAdminRoles().filter((r) => r.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.ADMIN_ROLES, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Management (Admin Roles)', action: 'deleted', summary: `Deleted admin role "${target.name}"` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  getAdminMembers(): BusinessAdminMember[] {
    const raw = readFromStorage<BusinessAdminMember[]>(STORAGE_KEYS.ADMIN_MEMBERS, []);
    return Array.isArray(raw) ? raw : [];
  },

  saveAdminMember(input: Omit<BusinessAdminMember, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): BusinessAdminMember {
    const now = new Date().toISOString();
    const list = this.getAdminMembers();
    const cleanEmail = String(input.email || '').trim().toLowerCase();
    const {
      pin: _pin,
      password: _pw,
      pinHash: _pinHash,
      passwordHash: _pwHash,
      ...safeInput
    } = input as any;
    let saved: BusinessAdminMember;
    const existingById = safeInput.id ? list.find((m) => m.id === safeInput.id) : undefined;
    const existingByEmail = !existingById && cleanEmail
      ? list.find((m) => String(m.email || '').trim().toLowerCase() === cleanEmail)
      : undefined;
    const existingTarget = existingById || existingByEmail;

    if (existingTarget) {
      saved = {
        ...existingTarget,
        ...safeInput,
        id: existingTarget.id,
        email: cleanEmail,
        updatedAt: now,
      };
      writeToStorage(STORAGE_KEYS.ADMIN_MEMBERS, list.map((m) => (m.id === saved.id ? saved : m)));
      this.logActivity({
        module: 'Management (Admins)',
        action: 'edited',
        summary: `Updated admin "${saved.name}" (${saved.email}) -> Role: ${saved.adminRoleName}`,
      });
    } else {
      saved = {
        ...safeInput,
        id: safeInput.id || `admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        email: cleanEmail,
        assignedBy: safeInput.assignedBy || this.getActiveActorContext().actorName,
        createdAt: now,
        updatedAt: now,
      };
      writeToStorage(STORAGE_KEYS.ADMIN_MEMBERS, [saved, ...list]);
      this.logActivity({
        module: 'Management (Admins)',
        action: 'added',
        summary: `Assigned admin "${saved.name}" (${saved.email}) -> Role: ${saved.adminRoleName}`,
      });
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    return saved;
  },

  deleteAdminMember(id: string): boolean {
    const target = this.getAdminMembers().find((m) => m.id === id);
    this.recordDeletedAdminMemberId(id);
    const next = this.getAdminMembers().filter((m) => m.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.ADMIN_MEMBERS, next);
    if (ok) {
      if (target) this.logActivity({ module: 'Management (Admins)', action: 'deleted', summary: `Removed admin "${target.name}" (${target.email})` });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return ok;
  },

  getActiveAdminAccess(): {
    isOwner: boolean;
    isAssignedAdmin: boolean;
    adminMember?: BusinessAdminMember;
    adminRole?: AdminRole;
    permissions: AdminCrudPermissions;
  } {
    const authUser = this.getAuthUser();
    const members = this.getAdminMembers();
    const roles = this.getAdminRoles();
    const userEmail = String(authUser?.email || '').trim().toLowerCase();
    const ownerEmail = String(authUser?.businessOwnerEmail || '').trim().toLowerCase();
    const isSharedWorkspace = Boolean(
      authUser?.isAssignedAdmin ||
        authUser?.isWorkerSession ||
        (ownerEmail && userEmail && ownerEmail !== userEmail)
    );

    if (!isSharedWorkspace) {
      return {
        isOwner: true,
        isAssignedAdmin: false,
        permissions: { view: true, add: true, edit: true, delete: true },
      };
    }

    const matched = members.find(
      (m) =>
        (authUser?.adminMember?.id && m.id === authUser.adminMember.id) ||
        (authUser?.workerId && m.staffWorkerId === authUser.workerId) ||
        (userEmail && String(m.email || '').trim().toLowerCase() === userEmail)
    );

    if (matched) {
      if (matched.isActive === false) {
        return {
          isOwner: false,
          isAssignedAdmin: true,
          adminMember: matched,
          permissions: { view: false, add: false, edit: false, delete: false },
        };
      }
      const role = roles.find((r) => r.id === matched.adminRoleId) || authUser?.adminRole;
      const permissions: AdminCrudPermissions = matched.customPermissions
        ? { ...matched.customPermissions }
        : role?.permissions
        ? { ...role.permissions }
        : authUser?.adminPermissions
        ? { ...authUser.adminPermissions }
        : { view: true, add: false, edit: false, delete: false };

      return {
        isOwner: false,
        isAssignedAdmin: true,
        adminMember: matched,
        adminRole: role,
        permissions,
      };
    }

    if (authUser?.isAssignedAdmin) {
      const serverMember = authUser.adminMember;
      if (serverMember && serverMember.isActive === false) {
        return {
          isOwner: false,
          isAssignedAdmin: true,
          adminMember: serverMember,
          adminRole: authUser.adminRole,
          permissions: { view: false, add: false, edit: false, delete: false },
        };
      }
      const permissions: AdminCrudPermissions = authUser.adminPermissions
        ? { ...authUser.adminPermissions }
        : serverMember?.customPermissions
        ? { ...serverMember.customPermissions }
        : authUser.adminRole?.permissions
        ? { ...authUser.adminRole.permissions }
        : { view: true, add: false, edit: false, delete: false };
      return {
        isOwner: false,
        isAssignedAdmin: true,
        adminMember: serverMember,
        adminRole: authUser.adminRole,
        permissions,
      };
    }

    return {
      isOwner: false,
      isAssignedAdmin: false,
      permissions: { view: false, add: false, edit: false, delete: false },
    };
  },

  canAdminView(): boolean {
    const access = this.getActiveAdminAccess();
    if (access.isOwner) return true;
    if (access.isAssignedAdmin) return Boolean(access.permissions.view);
    return false;
  },

  canAdminAdd(): boolean {
    const access = this.getActiveAdminAccess();
    if (access.isOwner) return true;
    if (access.isAssignedAdmin) return Boolean(access.permissions.add);
    return false;
  },

  canAdminEdit(): boolean {
    const access = this.getActiveAdminAccess();
    if (access.isOwner) return true;
    if (access.isAssignedAdmin) return Boolean(access.permissions.edit);
    return false;
  },

  canAdminDelete(): boolean {
    const access = this.getActiveAdminAccess();
    if (access.isOwner) return true;
    if (access.isAssignedAdmin) return Boolean(access.permissions.delete);
    return false;
  },

  canDeleteRecord(workerPermKey?: OrderPermissionKey): boolean {
    const access = this.getActiveAdminAccess();
    if (access.isAssignedAdmin) return Boolean(access.permissions.delete);
    if (access.isOwner) return true;
    if (workerPermKey) return this.hasCurrentActorPermission(workerPermKey);
    return false;
  },

  // Customer Payments & Balances
  getCustomerPayments(customerId?: string): CustomerPaymentRecord[] {
    const raw = readFromStorage<CustomerPaymentRecord[]>(STORAGE_KEYS.CUSTOMER_PAYMENTS, []);
    const list = this.filterByBranch(Array.isArray(raw) ? raw : []);
    if (!customerId) return list;
    return list.filter((p) => p.customerId === customerId);
  },

  recordCustomerPayment(input: {
    customerId: string;
    customerName: string;
    customerPhone?: string;
    productId?: string;
    productName?: string;
    unitName?: string;
    quantity?: number;
    unitPrice?: number;
    totalAmount?: number;
    amountPaid: number;
    paymentMethod?: PaymentMethod;
    debtId?: string;
    createDebtForBalance?: boolean;
    date?: string;
    notes?: string;
  }): { success: boolean; payment?: CustomerPaymentRecord; debt?: InventoryDebt; error?: string } {
    const amountPaidNum = roundCurrency(Math.max(0, Number(input.amountPaid) || 0));
    const totalNum =
      input.totalAmount !== undefined && Number(input.totalAmount) > 0
        ? roundCurrency(Number(input.totalAmount))
        : amountPaidNum;
    const balanceRemaining = roundCurrency(Math.max(0, totalNum - amountPaidNum));

    if (amountPaidNum <= 0 && !(input.createDebtForBalance && totalNum > 0)) {
      return { success: false, error: 'Please enter a valid payment amount greater than 0.' };
    }

    const nowIso = new Date().toISOString();
    const dateStr = (input.date || nowIso.slice(0, 10)).slice(0, 10);
    const actor = this.getActiveActorContext();

    let linkedDebtId = input.debtId;
    let updatedOrCreatedDebt: InventoryDebt | undefined;

    if (linkedDebtId && amountPaidNum > 0) {
      const debts = this.getInventoryDebts();
      const targetDebt = debts.find((d) => d.id === linkedDebtId);
      if (targetDebt) {
        const nextPaid = roundCurrency((Number(targetDebt.paidAmount) || 0) + amountPaidNum);
        const totalDebt = roundCurrency(Number(targetDebt.amount) || 0);
        const isPaid = nextPaid >= totalDebt - 0.001;
        const nextPayments = [
          ...(Array.isArray(targetDebt.payments) ? targetDebt.payments : []),
          { amount: amountPaidNum, date: nowIso },
        ];
        const nextStatus: 'paid' | 'partial' | 'unpaid' = isPaid
          ? 'paid'
          : nextPaid > 0
          ? 'partial'
          : 'unpaid';
        this.updateInventoryDebt(
          targetDebt.id,
          {
            paidAmount: isPaid ? totalDebt : nextPaid,
            status: nextStatus,
            payments: nextPayments,
            settledAt: isPaid ? nowIso : undefined,
          },
          false,
          true
        );
        updatedOrCreatedDebt = {
          ...targetDebt,
          paidAmount: isPaid ? totalDebt : nextPaid,
          status: nextStatus,
          payments: nextPayments,
        };
      }
    } else if (!linkedDebtId && input.createDebtForBalance && balanceRemaining > 0) {
      const createdDebt = this.recordInventoryDebt({
        customerName: input.customerName.trim(),
        phone: input.customerPhone?.trim() || 'N/A',
        productTaken:
          input.productName?.trim() || input.notes?.trim() || 'Client Account Balance',
        quantity: input.quantity && input.quantity > 0 ? input.quantity : 1,
        unitName: input.unitName?.trim() || undefined,
        amount: totalNum,
        paidAmount: amountPaidNum,
        status: amountPaidNum > 0 ? 'partial' : 'unpaid',
        payments: amountPaidNum > 0 ? [{ amount: amountPaidNum, date: nowIso }] : [],
        description: input.notes?.trim() || `Balance recorded from client management for ${input.customerName}`,
        date: dateStr,
        skipCashRegister: true,
      });
      linkedDebtId = createdDebt.id;
      updatedOrCreatedDebt = createdDebt;
    }

    const payment: CustomerPaymentRecord = this.stampActiveBranch({
      id: `cpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      customerId: input.customerId,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone?.trim() || undefined,
      productId: input.productId || undefined,
      productName: input.productName?.trim() || undefined,
      unitName: input.unitName?.trim() || undefined,
      quantity: input.quantity && input.quantity > 0 ? input.quantity : undefined,
      unitPrice: input.unitPrice && input.unitPrice > 0 ? roundCurrency(input.unitPrice) : undefined,
      totalAmount: totalNum,
      amountPaid: amountPaidNum,
      balanceRemaining: balanceRemaining > 0 ? balanceRemaining : 0,
      paymentMethod: input.paymentMethod || 'Cash',
      debtId: linkedDebtId,
      date: dateStr,
      notes: input.notes?.trim() || undefined,
      createdByName: actor.actorName,
      createdAt: nowIso,
    });

    const raw = readFromStorage<CustomerPaymentRecord[]>(STORAGE_KEYS.CUSTOMER_PAYMENTS, []);
    const nextList = [payment, ...(Array.isArray(raw) ? raw : [])];
    writeToStorage(STORAGE_KEYS.CUSTOMER_PAYMENTS, nextList);
    if (amountPaidNum > 0) {
      this.recordAutoCashRegisterEntry({
        type: 'cash_in',
        amount: amountPaidNum,
        reason: `Client Payment · ${payment.customerName}${payment.productName ? ` (${payment.productName})` : ''}`,
        source: 'Client Payments',
        sourceRef: `cpay:${payment.id}`,
        paymentMethod: payment.paymentMethod || 'Cash',
        partyName: payment.customerName,
        branchId: payment.branchId,
      });
    }
    this.logActivity({
      module: 'Clients',
      action: 'added',
      summary: `Recorded payment of ${amountPaidNum.toLocaleString()} from ${payment.customerName}${payment.productName ? ` (${payment.productName})` : ''}`,
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    }
    return { success: true, payment, debt: updatedOrCreatedDebt };
  },

  deleteCustomerPayment(id: string): boolean {
    const raw = readFromStorage<CustomerPaymentRecord[]>(STORAGE_KEYS.CUSTOMER_PAYMENTS, []);
    const existing = Array.isArray(raw) ? raw : [];
    const target = existing.find((p) => p.id === id);
    const next = existing.filter((p) => p.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.CUSTOMER_PAYMENTS, next);
    if (ok) {
      if (target) {
        this.logActivity({
          module: 'Clients',
          action: 'deleted',
          summary: `Deleted payment record (${target.amountPaid.toLocaleString()}) for ${target.customerName}`,
        });
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
        window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
      }
    }
    return ok;
  },

  getPosDrafts(): PosDraftOrder[] {
    const raw = readFromStorage<PosDraftOrder[]>(STORAGE_KEYS.POS_DRAFTS, []);
    return this.filterByBranch(Array.isArray(raw) ? raw : []);
  },

  savePosDraft(draft: PosDraftOrder): boolean {
    const raw = readFromStorage<PosDraftOrder[]>(STORAGE_KEYS.POS_DRAFTS, []);
    const list = Array.isArray(raw) ? raw : [];
    const stamped = this.stampActiveBranch(draft);
    const idx = list.findIndex((d) => d.id === stamped.id);
    const next = idx >= 0
      ? list.map((d, i) => (i === idx ? stamped : d))
      : [stamped, ...list];
    const ok = writeToStorage(STORAGE_KEYS.POS_DRAFTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  deletePosDraft(id: string): boolean {
    const raw = readFromStorage<PosDraftOrder[]>(STORAGE_KEYS.POS_DRAFTS, []);
    const list = Array.isArray(raw) ? raw : [];
    const next = list.filter((d) => d.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.POS_DRAFTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    }
    return ok;
  },

  // =========================================================================
  // INTEGRATIONS: TAX (VAT & UGANDA URA EFRIS) + SOCIAL MEDIA HUB
  // =========================================================================
  getVatSettings(): VatSettings {
    const prof = this.getProfile();
    const settings = this.getSettings();
    return readFromStorage<VatSettings>(STORAGE_KEYS.VAT_SETTINGS, {
      vatRegistered: Boolean(prof.taxNumber && prof.taxNumber.trim().length > 0),
      tin: prof.taxNumber || '',
      vatNumber: prof.taxNumber || '',
      defaultVatRate: Number(settings.defaultTaxRate) > 0 ? Number(settings.defaultTaxRate) : 18,
      pricingMode: 'inclusive',
      defaultTaxCategory: 'STANDARD',
      filingPeriod: 'monthly',
      autoApplyToNewProducts: false,
      updatedAt: new Date().toISOString(),
    });
  },

  saveVatSettings(cfg: VatSettings): boolean {
    const updated: VatSettings = { ...cfg, updatedAt: new Date().toISOString() };
    const ok = writeToStorage(STORAGE_KEYS.VAT_SETTINGS, updated);
    if (ok) {
      const settings = this.getSettings();
      if (settings.defaultTaxRate !== updated.defaultVatRate) {
        this.saveSettings({ ...settings, defaultTaxRate: updated.defaultVatRate });
      }
      if (updated.tin) {
        const prof = this.getProfile();
        if (prof.taxNumber !== updated.tin) {
          this.saveProfile({ ...prof, taxNumber: updated.tin });
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
      }
    }
    return ok;
  },

  getEfrisConfig(): EfrisAccountConfig {
    const prof = this.getProfile();
    const stored = readFromStorage<EfrisAccountConfig>(STORAGE_KEYS.EFRIS_CONFIG, {
      connected: false,
      environment: 'sandbox',
      tin: prof.taxNumber || '',
      deviceNo: '',
      legalName: prof.name || '',
      branchName: 'Main Branch',
      endpointUrl: 'https://efristest.ura.go.ug/efrisws/ws/taapp/getInformation',
      integrationMode: 'system_to_system',
      vatRegistered: true,
      autoSyncProducts: true,
      autoFiscalizeReceipts: true,
      hasApiSecret: false,
      hasRsaPrivateKey: false,
      updatedAt: new Date().toISOString(),
    });
    const raw = stored as unknown as Record<string, unknown>;
    const {
      rsaPrivateKeyPem: _rsa,
      privateKey: _pk,
      apiSecret: _sec,
      apiKey: _ak,
      aesKey: _aes,
      ...safe
    } = raw;
    return safe as unknown as EfrisAccountConfig;
  },

  saveEfrisConfig(cfg: EfrisAccountConfig): boolean {
    const raw = cfg as unknown as Record<string, unknown>;
    const {
      rsaPrivateKeyPem: _rsa,
      privateKey: _pk,
      apiSecret: _sec,
      apiKey: _ak,
      aesKey: _aes,
      ...clean
    } = raw;
    const safeCfg: EfrisAccountConfig = {
      ...(clean as unknown as EfrisAccountConfig),
      updatedAt: new Date().toISOString(),
    };
    const ok = writeToStorage(STORAGE_KEYS.EFRIS_CONFIG, safeCfg);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },

  getEfrisProductMappings(): EfrisProductMapping[] {
    const raw = readFromStorage<EfrisProductMapping[]>(STORAGE_KEYS.EFRIS_MAPPINGS, []);
    return Array.isArray(raw) ? raw : [];
  },

  saveEfrisProductMappings(mappings: EfrisProductMapping[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.EFRIS_MAPPINGS, mappings);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },

  saveEfrisProductMapping(mapping: EfrisProductMapping): boolean {
    const list = this.getEfrisProductMappings();
    const idx = list.findIndex((m) => m.productId === mapping.productId);
    const next = idx >= 0
      ? list.map((m, i) => (i === idx ? mapping : m))
      : [mapping, ...list];
    return this.saveEfrisProductMappings(next);
  },

  getEfrisFiscalLogs(): EfrisFiscalLog[] {
    const raw = readFromStorage<EfrisFiscalLog[]>(STORAGE_KEYS.EFRIS_LOGS, []);
    return Array.isArray(raw) ? raw : [];
  },

  addEfrisFiscalLog(entry: Omit<EfrisFiscalLog, 'id' | 'createdAt'>): EfrisFiscalLog {
    const logItem: EfrisFiscalLog = {
      ...entry,
      id: `efris-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    const next = [logItem, ...this.getEfrisFiscalLogs()].slice(0, 200);
    writeToStorage(STORAGE_KEYS.EFRIS_LOGS, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return logItem;
  },

  getEfrisInvoices(): EfrisInvoiceRecord[] {
    const raw = readFromStorage<EfrisInvoiceRecord[]>(STORAGE_KEYS.EFRIS_INVOICES, []);
    return Array.isArray(raw) ? raw : [];
  },

  saveEfrisInvoices(invoices: EfrisInvoiceRecord[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.EFRIS_INVOICES, invoices.slice(0, 200));
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },

  saveEfrisInvoice(invoice: EfrisInvoiceRecord): boolean {
    const list = this.getEfrisInvoices();
    const idx = list.findIndex((x) => x.id === invoice.id || x.referenceNo === invoice.referenceNo);
    const next = idx >= 0
      ? list.map((x, i) => (i === idx ? invoice : x))
      : [invoice, ...list];
    next.sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
    return this.saveEfrisInvoices(next);
  },

  getEfrisDictionaries(): EfrisDictionaryData | null {
    const raw = readFromStorage<EfrisDictionaryData | null>(STORAGE_KEYS.EFRIS_DICTIONARIES, null);
    return raw && typeof raw === 'object' ? raw : null;
  },

  saveEfrisDictionaries(dict: EfrisDictionaryData | null): boolean {
    const ok = writeToStorage(STORAGE_KEYS.EFRIS_DICTIONARIES, dict);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },

  getSocialConnections(): SocialAccountConnection[] {
    const raw = readFromStorage<SocialAccountConnection[]>(STORAGE_KEYS.SOCIAL_CONNECTIONS, []);
    return Array.isArray(raw) ? raw : [];
  },

  saveSocialConnections(list: SocialAccountConnection[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.SOCIAL_CONNECTIONS, list);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },

  saveSocialConnection(conn: SocialAccountConnection): boolean {
    const list = this.getSocialConnections();
    const idx = list.findIndex((c) => c.platform === conn.platform);
    const next = idx >= 0
      ? list.map((c, i) => (i === idx ? conn : c))
      : [...list, conn];
    return this.saveSocialConnections(next);
  },

  removeSocialConnection(platform: SocialPlatformId): boolean {
    const list = this.getSocialConnections().filter((c) => c.platform !== platform);
    return this.saveSocialConnections(list);
  },

  getSocialPosts(): SocialScheduledPost[] {
    const raw = readFromStorage<SocialScheduledPost[]>(STORAGE_KEYS.SOCIAL_POSTS, []);
    return Array.isArray(raw)
      ? [...raw].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      : [];
  },

  saveSocialPosts(posts: SocialScheduledPost[]): boolean {
    const ok = writeToStorage(STORAGE_KEYS.SOCIAL_POSTS, posts);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },

  saveSocialPost(post: SocialScheduledPost): boolean {
    const raw = readFromStorage<SocialScheduledPost[]>(STORAGE_KEYS.SOCIAL_POSTS, []);
    const list = Array.isArray(raw) ? raw : [];
    const idx = list.findIndex((p) => p.id === post.id);
    const stamped: SocialScheduledPost = {
      ...post,
      updatedAt: new Date().toISOString(),
    };
    const next = idx >= 0
      ? list.map((p, i) => (i === idx ? stamped : p))
      : [stamped, ...list];
    const ok = writeToStorage(STORAGE_KEYS.SOCIAL_POSTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },

  getDeletedSocialPostIds(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(branchScopedRawKey('brivu_deleted_social_post_ids_v1'));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },

  markSocialPostDeleted(id: string): void {
    if (typeof window === 'undefined' || !id) return;
    try {
      const existing = this.getDeletedSocialPostIds().filter((x) => x !== id);
      const next = [id, ...existing].slice(0, 120);
      window.localStorage.setItem(branchScopedRawKey('brivu_deleted_social_post_ids_v1'), JSON.stringify(next));
    } catch {}
  },

  unmarkSocialPostDeleted(id: string): void {
    if (typeof window === 'undefined' || !id) return;
    try {
      const next = this.getDeletedSocialPostIds().filter((x) => x !== id);
      window.localStorage.setItem(branchScopedRawKey('brivu_deleted_social_post_ids_v1'), JSON.stringify(next));
    } catch {}
  },

  deleteSocialPost(id: string): boolean {
    this.markSocialPostDeleted(id);
    const raw = readFromStorage<SocialScheduledPost[]>(STORAGE_KEYS.SOCIAL_POSTS, []);
    const next = (Array.isArray(raw) ? raw : []).filter((p) => p.id !== id);
    const ok = writeToStorage(STORAGE_KEYS.SOCIAL_POSTS, next);
    if (ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
    }
    return ok;
  },
};

