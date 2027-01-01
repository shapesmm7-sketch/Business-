import {
  AdminCrudPermissions,
  AdminRole,
  BusinessAdminMember,
  BusinessBranch,
  BusinessDepartment,
  BusinessOrder,
  BusinessRoom,
  BusinessWorker,
  Customer,
  FacilityActivityEntry,
  FacilityAdditionalFee,
  FacilityPaymentStatus,
  FacilityPricingMethod,
  FacilitySelectedAdditionalFee,
  FacilityUsageRecord,
  GuestPermissionKey,
  GuestRoomAssignment,
  GuestVisit,
  GuestVisitStatus,
  HotelFacility,
  MenuCategory,
  MenuItem,
  OrderActivityEntry,
  OrderDepartmentTask,
  OrderForwardingEntry,
  OrderItem,
  OrderNotificationItem,
  OrderPaymentEntry,
  OrderPermissionKey,
  OrderRefundEntry,
  PublicCustomerMenuItem,
  PublicCustomerOrderStatusView,
  PublicCustomerRoom,
  PublicCustomerService,
  RoomStayType,
  StaffOrderPermissions,
  StaffQrPermissions,
  WorkerAllowedPages,
} from '../types';
import {
  DEFAULT_STAFF_ORDER_PERMISSIONS,
  DEFAULT_WORKER_ALLOWED_PAGES,
  FULL_OWNER_ALLOWED_PAGES,
  FULL_OWNER_ORDER_PERMISSIONS,
  FULL_QR_ACCESS_PERMISSIONS,
  calculateOrderTotals,
  calculateRoomBookingCharge,
  canTransitionOrderStatus,
  generateUniqueOrderNumber,
  getRolePresetPermissions,
  intervalsOverlap,
  isOrderPreparingOrLater,
  resolveItemDepartment,
  resolveWorkerAllowedPages,
  resolveWorkerQrPermissions,
} from '../utils/orderHelpers';
import { roundCurrency } from '../utils/unitConversion';
import {
  buildDeterministicOrderNotificationId,
  buildLiveOrderNotificationPayload,
  getKampalaDateRangeUtcBounds,
  getKampalaMonthStartUtcIso,
  getKampalaYearMonth,
  getOrderNotificationTag,
  isImportantOrderStatusEvent,
} from '../utils/notificationHelpers';
import { getCategoryPathNames, normalizeParentId } from '../utils/categoryTree';

export interface HospitalitySharedDeps {
  corsHeaders: Record<string, string>;
  sha256Hex: (v: string) => Promise<string>;
  hashPasswordPBKDF2: (pw: string, salt?: string) => Promise<{ hashHex: string; saltHex: string }>;
  verifyPasswordPBKDF2: (pw: string, hash: string, salt: string) => Promise<boolean>;
  executeD1Batch: (db: any, stmts: any[], chunkSize?: number) => Promise<void>;
  extractBrivuSessionToken: (req: Request) => string;
  generateSecureToken: (bytes?: number) => string;
  parseDeviceLabel: (ua?: string | null) => string;
  sessionInactivityMs: number;
  sessionMaxAgeMs: number;
  sendPushNotifications?: (params: {
    db: any;
    ownerEmail: string;
    recipientIds: string[];
    title: string;
    body: string;
    order: BusinessOrder;
    statusLabel: string;
    tag: string;
  }) => Promise<void>;
  resolveQrContext?: (
    pageId: string,
    emailHint?: string
  ) => Promise<{
    ownerEmail: string;
    page?: any;
    expired?: boolean;
  } | null>;
  r2Bucket?: any;
  getOwnerSubscription?: (ownerEmail: string) => Promise<{ ownerSubscription: any; ownerTrialInfo: any } | null>;
}

export interface ActorContext {
  ok: true;
  sessionId: string;
  ownerEmail: string;
  isOwner: boolean;
  isAssignedAdmin?: boolean;
  isBranchAccount?: boolean;
  adminMember?: BusinessAdminMember;
  adminRole?: AdminRole;
  adminPermissions?: AdminCrudPermissions;
  actorId: string;
  actorName: string;
  actorRole: string;
  branchId: string; // 'all' for owners or unrestricted managers
  branchName?: string;
  departmentIds: string[];
  permissions: StaffOrderPermissions;
  allowedPages: WorkerAllowedPages;
  qrPermissions: StaffQrPermissions;
  worker?: BusinessWorker;
}

export interface ActorErrorResult {
  ok: false;
  status: number;
  error: string;
  expired?: boolean;
}

function isActorError(res: ActorContext | ActorErrorResult): res is ActorErrorResult {
  return res.ok === false;
}

let hospitalitySchemaReady = false;
let hospitalitySchemaPromise: Promise<void> | null = null;

export function resetHospitalitySchemaCacheForTests(): void {
  hospitalitySchemaReady = false;
  hospitalitySchemaPromise = null;
}

export async function ensureHospitalityD1Tables(db: any, executeD1Batch: HospitalitySharedDeps['executeD1Batch']): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return;
  if (hospitalitySchemaReady) return;
  if (hospitalitySchemaPromise) return hospitalitySchemaPromise;

  hospitalitySchemaPromise = (async () => {
    try {
      const statements = [
        db.prepare(`
          CREATE TABLE IF NOT EXISTS branches (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            name TEXT NOT NULL,
            code TEXT,
            address TEXT,
            phone TEXT,
            is_default INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1,
            branch_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_branches_user ON branches(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS departments (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            name TEXT NOT NULL,
            code TEXT NOT NULL,
            branch_id TEXT,
            default_fallback INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1,
            department_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_departments_user ON departments(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS menu_categories (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            name TEXT NOT NULL,
            kind TEXT DEFAULT 'food',
            sort_order INTEGER DEFAULT 0,
            default_department_id TEXT,
            is_active INTEGER DEFAULT 1,
            category_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_menu_cats_user ON menu_categories(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS menu_items (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            category_id TEXT NOT NULL,
            category_name TEXT,
            name TEXT NOT NULL,
            price REAL NOT NULL DEFAULT 0,
            department_id TEXT,
            branch_id TEXT,
            is_available INTEGER DEFAULT 1,
            item_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_menu_items_user ON menu_items(user_email)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_menu_items_cat ON menu_items(user_email, category_id)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS business_rooms (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            room_number TEXT NOT NULL,
            name TEXT NOT NULL,
            room_type TEXT,
            branch_id TEXT,
            overnight_price REAL NOT NULL DEFAULT 0,
            short_stay_price REAL NOT NULL DEFAULT 0,
            short_stay_hours INTEGER DEFAULT 4,
            hourly_price REAL DEFAULT 0,
            is_available INTEGER DEFAULT 1,
            room_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_business_rooms_user ON business_rooms(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS order_department_tasks (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            order_number TEXT NOT NULL,
            user_email TEXT NOT NULL,
            department_id TEXT NOT NULL,
            department_name TEXT NOT NULL,
            branch_id TEXT,
            status TEXT NOT NULL DEFAULT 'Pending',
            claimed_by_worker_id TEXT,
            claimed_by_worker_name TEXT,
            claimed_at TEXT,
            task_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_dept_tasks_order ON order_department_tasks(order_id)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_dept_tasks_user_dept ON order_department_tasks(user_email, department_id)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS order_payments (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            user_email TEXT NOT NULL,
            amount REAL NOT NULL,
            method TEXT NOT NULL,
            reference TEXT,
            received_by_id TEXT,
            received_by_name TEXT,
            verified_by_id TEXT,
            verified_by_name TEXT,
            verified_at TEXT,
            paid_at TEXT NOT NULL,
            payment_json TEXT
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_payments_order ON order_payments(order_id)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS order_activity_logs (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            user_email TEXT NOT NULL,
            action TEXT NOT NULL,
            summary TEXT NOT NULL,
            actor_id TEXT,
            actor_name TEXT,
            actor_role TEXT,
            details_json TEXT,
            created_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_logs_order ON order_activity_logs(order_id)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_logs_user_created ON order_activity_logs(user_email, created_at)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS order_notifications (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            order_id TEXT NOT NULL,
            order_number TEXT NOT NULL,
            event_type TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            branch_id TEXT,
            notification_json TEXT,
            created_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_notif_user_created ON order_notifications(user_email, created_at)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS push_device_tokens (
            device_id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            actor_id TEXT NOT NULL,
            branch_id TEXT,
            token TEXT NOT NULL,
            platform TEXT NOT NULL,
            device_label TEXT,
            enabled INTEGER DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_push_tokens_owner_actor ON push_device_tokens(user_email, actor_id, enabled)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS hotel_facilities (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            name TEXT NOT NULL,
            preset_key TEXT DEFAULT 'custom',
            pricing_method TEXT NOT NULL DEFAULT 'per_person',
            price REAL NOT NULL DEFAULT 0,
            is_available INTEGER DEFAULT 1,
            branch_id TEXT,
            facility_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_hotel_facilities_user ON hotel_facilities(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS facility_usages (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            facility_id TEXT NOT NULL,
            facility_name TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            customer_type TEXT NOT NULL DEFAULT 'external',
            payment_status TEXT NOT NULL DEFAULT 'paid',
            total_amount REAL NOT NULL DEFAULT 0,
            amount_paid REAL NOT NULL DEFAULT 0,
            usage_date TEXT NOT NULL,
            used_at TEXT NOT NULL,
            assigned_worker_id TEXT,
            registered_by_worker_id TEXT,
            branch_id TEXT,
            usage_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_facility_usages_user_date ON facility_usages(user_email, usage_date)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_facility_usages_fac ON facility_usages(user_email, facility_id)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS admin_members (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            email TEXT NOT NULL,
            name TEXT,
            source TEXT DEFAULT 'email',
            staff_worker_id TEXT,
            admin_role_id TEXT,
            admin_role_name TEXT,
            custom_permissions_json TEXT,
            branch_id TEXT,
            branch_name TEXT,
            password_hash TEXT,
            password_salt TEXT,
            pin_hash TEXT,
            pin_salt TEXT,
            is_active INTEGER DEFAULT 1,
            admin_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_admin_members_owner ON admin_members(user_email)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_admin_members_email ON admin_members(email)`),
      ];

      await executeD1Batch(db, statements, 25);

      const alterStatements = [
        `ALTER TABLE branches ADD COLUMN email TEXT`,
        `ALTER TABLE branches ADD COLUMN password_hash TEXT`,
        `ALTER TABLE branches ADD COLUMN password_salt TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN worker_id TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN business_owner_email TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN branch_id TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN is_worker_session INTEGER DEFAULT 0`,
        `ALTER TABLE brivu_sessions ADD COLUMN is_assigned_admin INTEGER DEFAULT 0`,
        `ALTER TABLE brivu_sessions ADD COLUMN admin_member_id TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN password_hash TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN password_salt TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN pin_hash TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN pin_salt TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN is_active INTEGER DEFAULT 1`,
        `ALTER TABLE staff_directory ADD COLUMN branch_id TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN branch_name TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN department_ids_json TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN default_attendant_id TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN default_attendant_name TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN order_permissions_json TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN guest_permissions_json TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN is_attendant INTEGER DEFAULT 0`,
        `ALTER TABLE staff_directory ADD COLUMN invite_status TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN last_login_at TEXT`,
        `ALTER TABLE staff_directory ADD COLUMN worker_json TEXT`,
        `ALTER TABLE orders ADD COLUMN client_request_id TEXT`,
        `ALTER TABLE orders ADD COLUMN order_kind TEXT DEFAULT 'menu'`,
        `ALTER TABLE orders ADD COLUMN branch_id TEXT`,
        `ALTER TABLE orders ADD COLUMN branch_name TEXT`,
        `ALTER TABLE orders ADD COLUMN assignment_mode TEXT DEFAULT 'individual'`,
        `ALTER TABLE orders ADD COLUMN assigned_attendant_id TEXT`,
        `ALTER TABLE orders ADD COLUMN assigned_attendant_name TEXT`,
        `ALTER TABLE orders ADD COLUMN room_status TEXT`,
        `ALTER TABLE orders ADD COLUMN version INTEGER DEFAULT 1`,
        `ALTER TABLE order_items ADD COLUMN department_id TEXT`,
        `ALTER TABLE order_items ADD COLUMN department_name TEXT`,
        `ALTER TABLE order_items ADD COLUMN category_id TEXT`,
        `ALTER TABLE order_items ADD COLUMN category_name TEXT`,
        `ALTER TABLE order_items ADD COLUMN official_unit_price REAL`,
        `ALTER TABLE order_items ADD COLUMN is_room_charge INTEGER DEFAULT 0`,
        `ALTER TABLE order_activity_logs ADD COLUMN previous_status TEXT`,
        `ALTER TABLE order_activity_logs ADD COLUMN new_status TEXT`,
        `ALTER TABLE order_activity_logs ADD COLUMN branch_id TEXT`,
        `ALTER TABLE order_activity_logs ADD COLUMN idempotency_key TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN recipient_id TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN recipient_name TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN recipient_role TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN order_status TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN previous_status TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN branch_name TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN is_read INTEGER DEFAULT 0`,
        `ALTER TABLE order_notifications ADD COLUMN read_at TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN last_event_key TEXT`,
        `ALTER TABLE order_notifications ADD COLUMN updated_at TEXT`,
      ];

      for (const sql of alterStatements) {
        try {
          await db.prepare(sql).run();
        } catch {
          // Column already exists
        }
      }

      // Safely deduplicate legacy pre-upgrade order_notifications rows before applying unique index
      try {
        const legacyRowsRes: any = await db
          .prepare(`SELECT id, user_email, order_id, created_at FROM order_notifications WHERE recipient_id IS NULL ORDER BY created_at DESC`)
          .all()
          .catch(() => ({ results: [] }));
        const seenLegacy = new Set<string>();
        const deleteIds: string[] = [];
        for (const lr of legacyRowsRes?.results || []) {
          const key = `${String(lr.user_email || '').toLowerCase()}::${String(lr.order_id || '')}`;
          if (seenLegacy.has(key)) {
            deleteIds.push(String(lr.id));
          } else {
            seenLegacy.add(key);
            await db
              .prepare(`UPDATE order_notifications SET recipient_id = 'owner', updated_at = COALESCE(updated_at, created_at) WHERE id = ?`)
              .bind(lr.id)
              .run()
              .catch(() => {});
          }
        }
        for (const did of deleteIds) {
          await db.prepare(`DELETE FROM order_notifications WHERE id = ?`).bind(did).run().catch(() => {});
        }
      } catch {
        // Ignore legacy migration note
      }

      try {
        await db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_client_req ON orders(user_email, client_request_id)`).run();
        await db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_branch ON orders(user_email, branch_id, updated_at)`).run();
        await db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_notif_user_updated ON order_notifications(user_email, updated_at)`).run();
        await db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_notif_updated_at ON order_notifications(updated_at)`).run();
        await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_order_notif_unique_recipient ON order_notifications(user_email, order_id, recipient_id) WHERE recipient_id IS NOT NULL`).run();
        await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_order_logs_idempotency ON order_activity_logs(user_email, order_id, idempotency_key) WHERE idempotency_key IS NOT NULL`).run();
      } catch {
        // Ignore index note
      }

      hospitalitySchemaReady = true;
    } catch {
      hospitalitySchemaPromise = null;
    }
  })();

  return hospitalitySchemaPromise;
}

function jsonResp(body: any, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function safeParseJson<T = any>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function extractR2KeyVariantsFromUrl(rawUrl: unknown): string[] {
  if (typeof rawUrl !== 'string') return [];
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.includes('/api/files/')) return [];
  const tail = trimmed.split('/api/files/')[1]?.split('?')[0]?.split('#')[0] || '';
  if (!tail) return [];
  const keys = new Set<string>([tail]);
  try {
    keys.add(decodeURIComponent(tail));
  } catch {}
  for (const item of Array.from(keys)) {
    if (item.includes('%40')) keys.add(item.replace(/%40/gi, '@'));
    if (item.includes('@')) keys.add(item.replace(/@/g, '%40'));
  }
  return Array.from(keys).filter((k) => Boolean(k) && !k.includes('..'));
}

async function cleanupDeletedR2Media(db: any, r2Bucket: any, urls: unknown[]): Promise<void> {
  const keys = Array.from(new Set(urls.flatMap((u) => extractR2KeyVariantsFromUrl(u))));
  if (keys.length === 0) return;
  for (const key of keys) {
    if (r2Bucket && typeof r2Bucket.delete === 'function') {
      await r2Bucket.delete(key).catch(() => {});
    }
    if (db) {
      await db
        .prepare('DELETE FROM files WHERE id = ? OR r2_key = ?')
        .bind(key, key)
        .run()
        .catch(() => {});
    }
  }
}

async function appendOwnerBackupTombstones(
  db: any,
  ownerEmail: string,
  opts: {
    arrayKey: string;
    tombstoneKey: string;
    deletedIds: string[];
    matchPredicate?: (item: any, delSet: Set<string>) => boolean;
    extraPrune?: (backup: Record<string, any>, delSet: Set<string>) => void;
  }
): Promise<void> {
  if (!db || !ownerEmail || opts.deletedIds.length === 0) return;
  const cleanOwner = ownerEmail.toLowerCase().trim();
  const delSet = new Set(opts.deletedIds.map((id) => String(id || '').trim().toLowerCase()).filter(Boolean));
  if (delSet.size === 0) return;
  try {
    const bRow: any = await db
      .prepare('SELECT id, backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
      .bind(`user_${cleanOwner}`, cleanOwner)
      .first()
      .catch(() => null);
    const backup = safeParseJson<Record<string, any> | null>(bRow?.backup_data, null);
    if (!bRow?.id || !backup || typeof backup !== 'object') return;

    const existingTombs = Array.isArray(backup[opts.tombstoneKey])
      ? backup[opts.tombstoneKey].map((x: any) => String(x || '').trim().toLowerCase()).filter(Boolean)
      : [];
    backup[opts.tombstoneKey] = Array.from(new Set([...existingTombs, ...Array.from(delSet)])).slice(-500);

    if (Array.isArray(backup[opts.arrayKey])) {
      backup[opts.arrayKey] = backup[opts.arrayKey].filter((item: any) => {
        if (!item) return false;
        if (opts.matchPredicate) return !opts.matchPredicate(item, delSet);
        const itemId = String(item.id || '').trim().toLowerCase();
        return !itemId || !delSet.has(itemId);
      });
    }

    if (opts.extraPrune) {
      opts.extraPrune(backup, delSet);
    }

    await db
      .prepare('UPDATE backups SET backup_data = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(backup), new Date().toISOString(), bRow.id)
      .run()
      .catch(() => {});
  } catch {}
}

function normalizePhoneTailForGuest(phone?: string): string {
  return String(phone || '').replace(/\D/g, '').slice(-9);
}

async function syncHotelOrderIntoOwnerBackup(
  db: any,
  ownerEmail: string,
  order: BusinessOrder
): Promise<void> {
  if (!db || !ownerEmail || !order?.id) return;
  const cleanOwner = ownerEmail.toLowerCase().trim();
  const isRoomOrder =
    order.orderKind === 'room' ||
    order.orderType === 'room_booking' ||
    Boolean(order.roomBooking);

  try {
    const bRow: any = await db
      .prepare('SELECT id, backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
      .bind(`user_${cleanOwner}`, cleanOwner)
      .first()
      .catch(() => null);
    const backup = safeParseJson<Record<string, any> | null>(bRow?.backup_data, null);
    if (!bRow?.id || !backup || typeof backup !== 'object') return;

    const bizType = String(backup?.profile?.businessType || '').toLowerCase();
    const isHotelBiz =
      order.venueType === 'hotel' ||
      order.venueType === 'lodge' ||
      bizType === 'hotels-restaurant';
    if (!isHotelBiz) return;

    const nowIso = new Date().toISOString();
    const customers: Customer[] = Array.isArray(backup.customers) ? [...backup.customers] : [];
    const visits: GuestVisit[] = Array.isArray(backup.guestVisits) ? [...backup.guestVisits] : [];
    const assignments: GuestRoomAssignment[] = Array.isArray(backup.guestRoomAssignments)
      ? [...backup.guestRoomAssignments]
      : [];

    const rawName = String(order.customerName || '').trim();
    const cleanName = rawName.toLowerCase() === 'walk-in guest' ? '' : rawName;
    const cleanPhone = String(order.customerPhone || '').trim();
    const rawRoom = String(order.roomBooking?.roomNumber || order.roomNumber || '').trim();
    const cleanRoomNum = rawRoom.replace(/^room\s+/i, '').trim();

    const findCustomer = (detId?: string): Customer | undefined => {
      if (detId) {
        const byDet = customers.find((c) => c.id === detId);
        if (byDet) return byDet;
      }
      if (order.customerId) {
        const byId = customers.find((c) => c.id === order.customerId);
        if (byId) return byId;
      }
      const tail = normalizePhoneTailForGuest(cleanPhone);
      if (tail.length >= 7) {
        const byPhone = customers.find((c) => normalizePhoneTailForGuest(c.contact) === tail);
        if (byPhone) return byPhone;
      }
      const lcName = cleanName.toLowerCase();
      if (lcName) {
        const byName = customers.find((c) => String(c.name || '').trim().toLowerCase() === lcName);
        if (byName) return byName;
      }
      return undefined;
    };

    const existingVisitIdx = visits.findIndex(
      (v) =>
        v.sourceOrderId === order.id ||
        v.id === `visit-ord-${order.id}` ||
        (order.orderNumber && v.reservationNumber === order.orderNumber)
    );
    const existingOrderVisit = existingVisitIdx >= 0 ? visits[existingVisitIdx] : undefined;
    let changed = false;

    if (!isRoomOrder) {
      const matchedCust = findCustomer(`cust-ord-${order.id}`);
      const effectivePhone = cleanPhone || String(matchedCust?.contact || '').trim();
      const effectiveName = cleanName || String(matchedCust?.name || '').trim();
      if (!effectiveName || !effectivePhone) {
        if (!existingOrderVisit) return;
      }

      let customer = matchedCust;
      if (!customer) {
        const displayName = effectiveName || effectivePhone;
        if (!displayName) return;
        customer = {
          id: `cust-ord-${order.id}`,
          name: displayName,
          contact: effectivePhone,
          createdAt: nowIso,
        };
        customers.unshift(customer);
        changed = true;
      } else if (effectivePhone && !String(customer.contact || '').trim()) {
        customer = { ...customer, contact: effectivePhone };
        const cIdx = customers.findIndex((c) => c.id === customer!.id);
        if (cIdx >= 0) customers[cIdx] = customer;
        changed = true;
      }

      const hasOtherActiveStay = visits.some(
        (v) =>
          v.guestId === customer!.id &&
          v.id !== existingOrderVisit?.id &&
          (v.status === 'Checked In' || v.status === 'Expected')
      );
      if (hasOtherActiveStay && !existingOrderVisit) return;

      const st = order.status;
      const mappedStatus: GuestVisitStatus =
        st === 'Checked In'
          ? 'Checked In'
          : st === 'Checked Out' || st === 'Completed'
          ? 'Checked Out'
          : st === 'Cancelled'
          ? 'Cancelled'
          : st === 'No Show'
          ? 'No Show'
          : st === 'Reserved'
          ? 'Expected'
          : order.orderType === 'dine_in' ||
            order.orderType === 'room_service' ||
            order.orderType === 'bar_counter' ||
            Boolean(order.tableNumber || order.roomNumber)
          ? 'Checked In'
          : 'Expected';

      const visitId = existingOrderVisit?.id || `visit-ord-${order.id}`;
      const nextVisit: GuestVisit = {
        id: visitId,
        guestId: customer.id,
        guestNameSnapshot: cleanName || existingOrderVisit?.guestNameSnapshot || customer.name,
        guestPhoneSnapshot: cleanPhone || existingOrderVisit?.guestPhoneSnapshot || customer.contact || '',
        reservationNumber: order.orderNumber || existingOrderVisit?.reservationNumber || '',
        venueType: order.venueType || 'hotel',
        isGroupBooking: existingOrderVisit?.isGroupBooking || false,
        adultsCount: existingOrderVisit?.adultsCount || 1,
        childrenCount: existingOrderVisit?.childrenCount || 0,
        accompanyingCount: existingOrderVisit?.accompanyingCount || 0,
        visitType:
          existingOrderVisit?.visitType ||
          (order.orderType === 'room_service'
            ? 'Room Service'
            : order.orderType === 'dine_in'
            ? 'Walk-in'
            : 'Order'),
        arrivalDate: existingOrderVisit?.arrivalDate || (order.createdAt || nowIso).slice(0, 10),
        expectedDepartureDate: existingOrderVisit?.expectedDepartureDate,
        expectedCheckOutAt: existingOrderVisit?.expectedCheckOutAt,
        actualCheckInAt:
          mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
            ? existingOrderVisit?.actualCheckInAt || order.createdAt || nowIso
            : existingOrderVisit?.actualCheckInAt,
        actualCheckOutAt:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.actualCheckOutAt || order.completedAt || order.updatedAt || nowIso
            : existingOrderVisit?.actualCheckOutAt,
        status: mappedStatus,
        tablePreference: order.tableNumber || existingOrderVisit?.tablePreference,
        specialNotes: order.notes || existingOrderVisit?.specialNotes,
        checkedInByWorkerId:
          existingOrderVisit?.checkedInByWorkerId || order.createdByWorkerId || order.staffId,
        checkedInByName:
          existingOrderVisit?.checkedInByName || order.createdByWorkerName || order.staffName,
        checkedOutByWorkerId:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedOutByWorkerId || order.paymentVerifiedById
            : existingOrderVisit?.checkedOutByWorkerId,
        checkedOutByName:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedOutByName || order.paymentVerifiedByName
            : existingOrderVisit?.checkedOutByName,
        createdByWorkerId:
          existingOrderVisit?.createdByWorkerId || order.createdByWorkerId || order.staffId,
        createdByName:
          existingOrderVisit?.createdByName || order.createdByWorkerName || order.staffName,
        sourceOrderId: order.id,
        createdAt: existingOrderVisit?.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso,
      };

      if (existingVisitIdx >= 0) visits[existingVisitIdx] = nextVisit;
      else visits.unshift(nextVisit);
      changed = true;
    } else {
      if (!cleanName && !cleanPhone && !cleanRoomNum && !existingOrderVisit) return;
      const st = order.status;
      const rmSt = order.roomStatus;
      const mappedStatus: GuestVisitStatus =
        st === 'Checked In' || (rmSt === 'Checked In' && !['Checked Out', 'Cancelled', 'No Show', 'Completed'].includes(st))
          ? 'Checked In'
          : st === 'Checked Out' || rmSt === 'Checked Out' || st === 'Completed'
          ? 'Checked Out'
          : st === 'Cancelled' || rmSt === 'Cancelled'
          ? 'Cancelled'
          : st === 'No Show' || rmSt === 'No Show'
          ? 'No Show'
          : 'Expected';

      const detCustId = !cleanName && !cleanPhone ? `cust-ord-${order.id}` : undefined;
      let customer = findCustomer(detCustId);
      if (!customer) {
        const displayName =
          cleanName || cleanPhone || (cleanRoomNum ? `Room ${cleanRoomNum} Guest` : 'Hotel Guest');
        customer = {
          id: `cust-ord-${order.id}`,
          name: displayName,
          contact: cleanPhone,
          createdAt: nowIso,
        };
        customers.unshift(customer);
        changed = true;
      } else if (cleanPhone && !String(customer.contact || '').trim()) {
        customer = { ...customer, contact: cleanPhone };
        const cIdx = customers.findIndex((c) => c.id === customer!.id);
        if (cIdx >= 0) customers[cIdx] = customer;
        changed = true;
      }

      const expectedOutIso = order.roomBooking?.expectedCheckoutAt || existingOrderVisit?.expectedCheckOutAt;
      const expectedDepDate = expectedOutIso
        ? expectedOutIso.slice(0, 10)
        : existingOrderVisit?.expectedDepartureDate;
      const arrivalDate = (
        order.roomBooking?.actualCheckInAt ||
        order.roomBooking?.checkInAt ||
        order.createdAt ||
        nowIso
      ).slice(0, 10);
      const visitId = existingOrderVisit?.id || `visit-ord-${order.id}`;

      const nextVisit: GuestVisit = {
        id: visitId,
        guestId: customer.id,
        guestNameSnapshot: cleanName || existingOrderVisit?.guestNameSnapshot || customer.name,
        guestPhoneSnapshot: cleanPhone || existingOrderVisit?.guestPhoneSnapshot || customer.contact || '',
        reservationNumber: order.orderNumber || existingOrderVisit?.reservationNumber || '',
        venueType: order.venueType || 'hotel',
        isGroupBooking: existingOrderVisit?.isGroupBooking || false,
        adultsCount:
          existingOrderVisit?.adultsCount || Math.max(1, Number(order.roomBooking?.guestsCount) || 1),
        childrenCount: existingOrderVisit?.childrenCount || 0,
        accompanyingCount: existingOrderVisit?.accompanyingCount || 0,
        visitType: existingOrderVisit?.visitType || 'Reservation',
        arrivalDate,
        expectedDepartureDate: expectedDepDate,
        expectedCheckOutAt: expectedOutIso,
        actualCheckInAt:
          mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
            ? order.roomBooking?.actualCheckInAt || existingOrderVisit?.actualCheckInAt || order.updatedAt || nowIso
            : existingOrderVisit?.actualCheckInAt,
        actualCheckOutAt:
          mappedStatus === 'Checked Out'
            ? order.roomBooking?.actualCheckoutAt || existingOrderVisit?.actualCheckOutAt || order.updatedAt || nowIso
            : existingOrderVisit?.actualCheckOutAt,
        status: mappedStatus,
        specialNotes: order.notes || existingOrderVisit?.specialNotes,
        checkedInByWorkerId:
          mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedInByWorkerId || order.createdByWorkerId || order.staffId
            : existingOrderVisit?.checkedInByWorkerId,
        checkedInByName:
          mappedStatus === 'Checked In' || mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedInByName || order.createdByWorkerName || order.staffName
            : existingOrderVisit?.checkedInByName,
        checkedOutByWorkerId:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedOutByWorkerId || order.staffId
            : existingOrderVisit?.checkedOutByWorkerId,
        checkedOutByName:
          mappedStatus === 'Checked Out'
            ? existingOrderVisit?.checkedOutByName || order.staffName
            : existingOrderVisit?.checkedOutByName,
        createdByWorkerId:
          existingOrderVisit?.createdByWorkerId || order.createdByWorkerId || order.staffId,
        createdByName:
          existingOrderVisit?.createdByName || order.createdByWorkerName || order.staffName,
        sourceOrderId: order.id,
        createdAt: existingOrderVisit?.createdAt || order.createdAt || nowIso,
        updatedAt: nowIso,
      };

      if (existingVisitIdx >= 0) visits[existingVisitIdx] = nextVisit;
      else visits.unshift(nextVisit);
      changed = true;

      if (cleanRoomNum) {
        const assignIdx = assignments.findIndex(
          (a) => a.visitId === visitId || a.id === `groom-ord-${order.id}`
        );
        const existingAssign = assignIdx >= 0 ? assignments[assignIdx] : undefined;
        const nextAssignStatus: GuestRoomAssignment['status'] =
          mappedStatus === 'Checked In'
            ? 'Occupied'
            : mappedStatus === 'Checked Out'
            ? 'Released'
            : mappedStatus === 'Cancelled' || mappedStatus === 'No Show'
            ? 'Cancelled'
            : 'Reserved';
        const nextAssign: GuestRoomAssignment = {
          id: existingAssign?.id || `groom-ord-${order.id}`,
          visitId,
          guestId: customer.id,
          roomNumber: cleanRoomNum,
          roomType: order.roomBooking?.roomType || existingAssign?.roomType || 'Standard',
          assignedRoom: cleanRoomNum,
          roomsBooked: existingAssign?.roomsBooked || 1,
          occupantsCount:
            existingAssign?.occupantsCount || Math.max(1, Number(order.roomBooking?.guestsCount) || 1),
          bedPreference: existingAssign?.bedPreference,
          bedPreferenceRequired: existingAssign?.bedPreferenceRequired || 'optional',
          checkInDate: arrivalDate,
          expectedCheckoutDate: expectedDepDate,
          status: nextAssignStatus,
          assignedByWorkerId:
            existingAssign?.assignedByWorkerId || order.createdByWorkerId || order.staffId,
          assignedByName:
            existingAssign?.assignedByName || order.createdByWorkerName || order.staffName,
          createdAt: existingAssign?.createdAt || order.createdAt || nowIso,
          updatedAt: nowIso,
        };
        if (assignIdx >= 0) assignments[assignIdx] = nextAssign;
        else assignments.unshift(nextAssign);
      }
    }

    if (changed) {
      backup.customers = customers;
      backup.guestVisits = visits;
      backup.guestRoomAssignments = assignments;
      await db
        .prepare('UPDATE backups SET backup_data = ?, updated_at = ? WHERE id = ?')
        .bind(JSON.stringify(backup), nowIso, bRow.id)
        .run()
        .catch(() => {});
    }
  } catch {}
}

export function buildAdminOrderPermissions(perms: AdminCrudPermissions): StaffOrderPermissions {
  const canView = Boolean(perms.view);
  const canAdd = Boolean(perms.add);
  const canEdit = Boolean(perms.edit);
  const canAddOrEdit = canAdd || canEdit;
  const canDel = Boolean(perms.delete);
  return {
    createOrders: canAddOrEdit,
    viewOrders: canView,
    viewAllOrders: canView,
    acceptOrders: canAddOrEdit,
    updateOrderStatus: canAddOrEdit,
    recordPayments: canAddOrEdit,
    completePayments: canAddOrEdit,
    confirmPaymentVerification: canEdit,
    overridePrices: canEdit,
    cancelOrders: canAddOrEdit,
    printTicketsAndReceipts: canView,
    deleteOrders: canDel,
    createReceipts: canAdd,
    editReceipts: canEdit,
    deleteReceipts: canDel,
    createSales: canAdd,
    editSales: canEdit,
    deleteSales: canDel,
    manageStock: canAddOrEdit,
    deleteStock: canDel,
    manageMenus: canAddOrEdit,
    manageRooms: canAddOrEdit,
    manageDepartments: canAddOrEdit,
    manageWorkers: canAddOrEdit,
    manageCustomers: canAddOrEdit,
    deleteGuests: canDel,
    viewReports: canView,
    manageExpenses: canAddOrEdit,
    deleteExpenses: canDel,
    manageDebts: canAddOrEdit,
    deleteDebts: canDel,
    manageShoppingList: canAddOrEdit,
    deleteShoppingList: canDel,
    viewFacilities: canView,
    recordFacilityUsage: canAddOrEdit,
    manageFacilities: canAddOrEdit,
    editFacilityPayments: canEdit,
    deleteFacilities: canDel,
    manageSectorRecords: canAddOrEdit,
    deleteSectorRecords: canDel,
    deleteStaff: canDel,
  };
}

export function buildAdminAllowedPages(perms: AdminCrudPermissions): WorkerAllowedPages {
  if (!perms.view) {
    return { ...DEFAULT_WORKER_ALLOWED_PAGES, orders: false, receipts: false };
  }
  return { ...FULL_OWNER_ALLOWED_PAGES };
}

export function buildAdminQrPermissions(perms: AdminCrudPermissions): StaffQrPermissions {
  return {
    viewQrSection: Boolean(perms.view),
    uploadQrPhotosAndItems: Boolean(perms.add),
    editQrPhotosAndItems: Boolean(perms.edit),
    deleteQrPhotosAndItems: Boolean(perms.delete),
  };
}

export function parseAdminMemberRow(row: any): BusinessAdminMember {
  const embedded = safeParseJson<Partial<BusinessAdminMember>>(row?.admin_json, {});
  const customPerms = safeParseJson<AdminCrudPermissions | undefined>(row?.custom_permissions_json, embedded.customPermissions);
  const isActive =
    row?.is_active !== undefined && row?.is_active !== null
      ? Number(row.is_active) !== 0
      : embedded.isActive !== false;
  return {
    ...embedded,
    id: String(row?.id || embedded.id || ''),
    name: String(row?.name || embedded.name || 'Admin'),
    email: String(row?.email || embedded.email || '').toLowerCase().trim(),
    source: (row?.source === 'staff' || embedded.source === 'staff') ? 'staff' : 'email',
    staffWorkerId: row?.staff_worker_id || embedded.staffWorkerId || undefined,
    staffRoleSnapshot: embedded.staffRoleSnapshot || undefined,
    adminRoleId: String(row?.admin_role_id || embedded.adminRoleId || ''),
    adminRoleName: String(row?.admin_role_name || embedded.adminRoleName || 'Admin'),
    customPermissions: customPerms
      ? {
          view: Boolean(customPerms.view),
          add: Boolean(customPerms.add),
          edit: Boolean(customPerms.edit),
          delete: Boolean(customPerms.delete),
        }
      : undefined,
    branchId: row?.branch_id || embedded.branchId || undefined,
    branchName: row?.branch_name || embedded.branchName || undefined,
    hasPinConfigured: Boolean(row?.pin_hash || embedded.hasPinConfigured),
    passwordConfigured: Boolean(row?.password_hash || embedded.passwordConfigured),
    isActive,
    notes: embedded.notes || undefined,
    assignedBy: embedded.assignedBy || undefined,
    createdAt: String(row?.created_at || embedded.createdAt || new Date().toISOString()),
    updatedAt: String(row?.updated_at || embedded.updatedAt || new Date().toISOString()),
  };
}

export async function resolveAdminAssignmentForOwner(
  db: any,
  ownerEmail: string,
  actorEmail: string,
  staffWorkerId?: string
): Promise<{
  found: boolean;
  deactivated?: boolean;
  member?: BusinessAdminMember;
  role?: AdminRole;
  permissions?: AdminCrudPermissions;
}> {
  const cleanOwner = String(ownerEmail || '').toLowerCase().trim();
  const cleanActor = String(actorEmail || '').toLowerCase().trim();
  if (!db || !cleanOwner || (!cleanActor && !staffWorkerId)) return { found: false };

  let matchedMember: BusinessAdminMember | null = null;
  const rowsRes: any = await db
    .prepare('SELECT * FROM admin_members WHERE LOWER(user_email) = ? ORDER BY updated_at DESC')
    .bind(cleanOwner)
    .all()
    .catch(() => ({ results: [] }));
  const parsedRows = (rowsRes?.results || []).map((r: any) => parseAdminMemberRow(r));
  matchedMember =
    parsedRows.find(
      (m: BusinessAdminMember) =>
        (staffWorkerId && m.staffWorkerId === staffWorkerId) ||
        (cleanActor && m.email === cleanActor)
    ) || null;

  const backupRow: any = await db
    .prepare('SELECT backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
    .bind(`user_${cleanOwner}`, cleanOwner)
    .first()
    .catch(() => null);
  const backup = safeParseJson<Record<string, any>>(backupRow?.backup_data, {});
  const backupRoles = Array.isArray(backup.adminRoles) ? (backup.adminRoles as AdminRole[]) : [];
  const backupMembers = Array.isArray(backup.adminMembers) ? (backup.adminMembers as BusinessAdminMember[]) : [];

  if (!matchedMember) {
    matchedMember =
      backupMembers.find(
        (m) =>
          m &&
          ((staffWorkerId && m.staffWorkerId === staffWorkerId) ||
            (cleanActor && String(m.email || '').toLowerCase().trim() === cleanActor))
      ) || null;
  }

  if (!matchedMember) return { found: false };
  if (matchedMember.isActive === false) {
    return { found: true, deactivated: true, member: matchedMember };
  }

  const matchedRole = backupRoles.find((r) => r && r.id === matchedMember!.adminRoleId);
  const rawPerms = matchedMember.customPermissions || matchedRole?.permissions;
  const permissions: AdminCrudPermissions = rawPerms
    ? {
        view: Boolean(rawPerms.view),
        add: Boolean(rawPerms.add),
        edit: Boolean(rawPerms.edit),
        delete: Boolean(rawPerms.delete),
      }
    : { view: true, add: false, edit: false, delete: false };

  return {
    found: true,
    deactivated: false,
    member: matchedMember,
    role: matchedRole,
    permissions,
  };
}

export function hasActorPerm(actor: ActorContext, key: OrderPermissionKey): boolean {
  if (actor.isOwner) return true;
  if (actor.isAssignedAdmin && actor.adminPermissions) {
    const deleteKeys = new Set<OrderPermissionKey>([
      'deleteOrders',
      'deleteReceipts',
      'deleteSales',
      'deleteStock',
      'deleteGuests',
      'deleteExpenses',
      'deleteDebts',
      'deleteShoppingList',
      'deleteFacilities',
      'deleteSectorRecords',
      'deleteStaff',
    ]);
    if (deleteKeys.has(key)) {
      return Boolean(actor.adminPermissions.delete);
    }
  }
  if (key === 'viewOrders') {
    return Boolean(actor.permissions.viewOrders || actor.permissions.viewAllOrders);
  }
  return Boolean(actor.permissions[key]);
}

export function hasActorGuestPerm(actor: ActorContext, key: GuestPermissionKey): boolean {
  if (actor.isOwner) return true;
  if (actor.isAssignedAdmin && actor.adminPermissions) {
    if (key === 'viewGuestRecords') return Boolean(actor.adminPermissions.view);
    if (key === 'registerGuests' || key === 'manageAmenities' || key === 'manageRequests') {
      return Boolean(actor.adminPermissions.add || actor.adminPermissions.edit);
    }
    return Boolean(actor.adminPermissions.edit || actor.adminPermissions.add);
  }
  if (!actor.worker?.guestPermissions) return true;
  return Boolean(actor.worker.guestPermissions[key]);
}

export function canActorAccessBranch(actor: ActorContext, targetBranchId?: string | null): boolean {
  if (actor.isOwner || !actor.branchId || actor.branchId === 'all') return true;
  const target = String(targetBranchId || '').trim();
  if (!target) return true;
  return target === actor.branchId;
}

export function parseWorkerRow(row: any, businessType?: any): BusinessWorker {
  const embedded = safeParseJson<Partial<BusinessWorker>>(row?.worker_json, {});
  const rawOrderPerms = safeParseJson<Record<string, any> | null>(row?.order_permissions_json, null);
  const orderPermissions: StaffOrderPermissions =
    rawOrderPerms && typeof rawOrderPerms === 'object' && Object.keys(rawOrderPerms).length > 0
      ? (rawOrderPerms as StaffOrderPermissions)
      : embedded.orderPermissions && typeof embedded.orderPermissions === 'object' && Object.keys(embedded.orderPermissions).length > 0
      ? embedded.orderPermissions
      : getRolePresetPermissions(row?.role || embedded.role);
  const rawGuestPerms = safeParseJson<Record<string, any> | null>(row?.guest_permissions_json, null);
  const guestPermissions: BusinessWorker['guestPermissions'] =
    rawGuestPerms && typeof rawGuestPerms === 'object' && Object.keys(rawGuestPerms).length > 0
      ? (rawGuestPerms as BusinessWorker['guestPermissions'])
      : embedded.guestPermissions;
  const departmentIds = safeParseJson<string[]>(
    row?.department_ids_json,
    Array.isArray(embedded.departmentIds) ? embedded.departmentIds : []
  );
  const isActive =
    row?.is_active !== undefined && row?.is_active !== null
      ? Number(row.is_active) !== 0
      : embedded.isActive !== false;

  const resolvedPages = resolveWorkerAllowedPages({ allowedPages: embedded.allowedPages }, null, businessType);
  return {
    ...embedded,
    id: String(row?.id || embedded.id || ''),
    name: String(row?.name || embedded.name || 'Worker'),
    role: row?.role ?? embedded.role ?? 'Waiter',
    phone: String(row?.phone ?? embedded.phone ?? ''),
    email: row?.email ?? embedded.email ?? undefined,
    salary: Number(embedded.salary ?? row?.hourly_rate ?? 0),
    notes: row?.notes ?? embedded.notes ?? undefined,
    isActive,
    branchId: row?.branch_id ?? embedded.branchId ?? undefined,
    branchName: row?.branch_name ?? embedded.branchName ?? undefined,
    departmentIds,
    defaultAttendantId: row?.default_attendant_id ?? embedded.defaultAttendantId ?? undefined,
    defaultAttendantName: row?.default_attendant_name ?? embedded.defaultAttendantName ?? undefined,
    isAttendant:
      row?.is_attendant !== undefined && row?.is_attendant !== null
        ? Number(row.is_attendant) === 1
        : Boolean(embedded.isAttendant),
    passwordConfigured: Boolean(row?.password_hash || embedded.passwordConfigured),
    hasPinConfigured: Boolean(row?.pin_hash || embedded.hasPinConfigured),
    inviteStatus: (row?.invite_status || embedded.inviteStatus || (isActive ? 'active' : 'deactivated')) as any,
    lastLoginAt: row?.last_login_at ?? embedded.lastLoginAt ?? undefined,
    orderPermissions,
    guestPermissions,
    allowedPages: resolvedPages,
    qrPermissions: resolveWorkerQrPermissions({ allowedPages: resolvedPages, qrPermissions: embedded.qrPermissions }),
    createdAt: embedded.createdAt || String(row?.updated_at || new Date().toISOString()),
    updatedAt: String(row?.updated_at || embedded.updatedAt || new Date().toISOString()),
  };
}

const BRANCH_ACCOUNT_CRUD_PERMS: AdminCrudPermissions = {
  view: true,
  add: true,
  edit: true,
  delete: true,
};

export function sanitizeBranchDoc(raw: any): BusinessBranch | null {
  if (!raw || typeof raw !== 'object') return null;
  const clean: any = { ...raw };
  const hadPassword = Boolean(clean.hasPassword || clean.password_hash || clean.passwordHash);
  delete clean.password;
  delete clean.passwordHash;
  delete clean.passwordSalt;
  delete clean.password_hash;
  delete clean.password_salt;
  if (typeof clean.email === 'string') {
    const em = clean.email.trim().toLowerCase();
    clean.email = em || undefined;
  }
  clean.hasPassword = hadPassword;
  return clean as BusinessBranch;
}

export async function resolveBranchAssignmentForOwner(
  db: any,
  ownerEmail: string,
  sessionUserEmail: string,
  branchId?: string | null
): Promise<{
  found: boolean;
  deactivated?: boolean;
  branch?: BusinessBranch;
  permissions?: AdminCrudPermissions;
}> {
  const cleanOwner = String(ownerEmail || '').toLowerCase().trim();
  const cleanEmail = String(sessionUserEmail || '').toLowerCase().trim();
  const cleanBranchId = String(branchId || '').trim().replace(/^branch:/, '');
  if (!db || !cleanOwner || !cleanEmail || cleanOwner === cleanEmail) {
    return { found: false };
  }
  try {
    let row: any = null;
    if (cleanBranchId) {
      row = await db
        .prepare(`SELECT id, name, email, is_active, password_hash, branch_json FROM branches WHERE id = ? AND LOWER(user_email) = ? LIMIT 1`)
        .bind(cleanBranchId, cleanOwner)
        .first()
        .catch(() => null);
    }
    if (!row) {
      row = await db
        .prepare(`SELECT id, name, email, is_active, password_hash, branch_json FROM branches WHERE LOWER(user_email) = ? AND LOWER(email) = ? LIMIT 1`)
        .bind(cleanOwner, cleanEmail)
        .first()
        .catch(() => null);
    }
    if (row) {
      const parsed = safeParseJson<any>(row.branch_json, {}) || {};
      const rowEmail = String(row.email || parsed.email || '').toLowerCase().trim();
      if (rowEmail !== cleanEmail) {
        return { found: false, deactivated: true };
      }
      if (Number(row.is_active) === 0 || parsed.isActive === false) {
        return { found: true, deactivated: true };
      }
      const doc = sanitizeBranchDoc({
        ...parsed,
        id: String(row.id || parsed.id),
        name: String(row.name || parsed.name || 'Branch'),
        email: rowEmail,
        isActive: true,
        hasPassword: Boolean(row.password_hash || parsed.hasPassword),
      });
      if (!doc) return { found: false };
      return { found: true, branch: doc, permissions: BRANCH_ACCOUNT_CRUD_PERMS };
    }
    // Fallback to cloud backup snapshot if branch has not yet synced into D1 branches table
    const backupRow: any = await db
      .prepare('SELECT backup_data FROM backups WHERE LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
      .bind(cleanOwner)
      .first()
      .catch(() => null);
    if (backupRow?.backup_data) {
      const bParsed = safeParseJson<any>(backupRow.backup_data, {});
      const list: any[] = Array.isArray(bParsed?.branches)
        ? bParsed.branches
        : Array.isArray(bParsed?.backupData?.branches)
        ? bParsed.backupData.branches
        : [];
      const found = list.find((item: any) => {
        if (!item) return false;
        const em = String(item.email || '').toLowerCase().trim();
        if (em !== cleanEmail) return false;
        if (cleanBranchId && String(item.id || '') !== cleanBranchId) return false;
        return true;
      });
      if (found) {
        if (found.isActive === false) return { found: true, deactivated: true };
        const doc = sanitizeBranchDoc({ ...found, email: cleanEmail });
        if (doc) return { found: true, branch: doc, permissions: BRANCH_ACCOUNT_CRUD_PERMS };
      }
    }
  } catch {}
  return { found: false };
}

export async function resolveActorContext(
  request: Request,
  db: any,
  deps: HospitalitySharedDeps,
  ctx?: any
): Promise<ActorContext | ActorErrorResult> {
  if (!db) {
    return { ok: false, status: 503, error: 'Database not bound on server.' };
  }
  await ensureHospitalityD1Tables(db, deps.executeD1Batch);
  const rawToken = deps.extractBrivuSessionToken(request);
  if (!rawToken) {
    return { ok: false, status: 401, expired: true, error: 'Authentication required.' };
  }
  const tokenHash = await deps.sha256Hex(rawToken);
  const sess: any = await db
    .prepare(
      `SELECT id, user_id, user_email, worker_id, business_owner_email, branch_id, is_worker_session, is_assigned_admin, admin_member_id, created_at, expires_at, last_seen_at, revoked_at
       FROM brivu_sessions WHERE token_hash = ? LIMIT 1`
    )
    .bind(tokenHash)
    .first()
    .catch(() => null);

  if (!sess) {
    return { ok: false, status: 401, expired: true, error: 'Session not found or expired.' };
  }

  const nowMs = Date.now();
  const createdAt = Number(sess.created_at) || nowMs;
  const expiresAt = Number(sess.expires_at) || 0;
  const sessionUserEmail = String(sess.user_email || sess.user_id || '').toLowerCase().trim();
  const sessionOwnerEmail = String(sess.business_owner_email || '').toLowerCase().trim();
  const isWorkerSession = Number(sess.is_worker_session) === 1 || Boolean(sess.worker_id);
  const isAssignedAdminSession =
    Number(sess.is_assigned_admin) === 1 ||
    Boolean(sess.admin_member_id) ||
    Boolean(sessionOwnerEmail && sessionOwnerEmail.includes('@') && sessionOwnerEmail !== sessionUserEmail);

  if (isWorkerSession) {
    const ownerEmail = sessionOwnerEmail;
    const workerId = String(sess.worker_id || '').trim();
    if (!ownerEmail || !workerId) {
      return { ok: false, status: 401, expired: true, error: 'Invalid worker session context.' };
    }
    const staffRow: any = await db
      .prepare('SELECT * FROM staff_directory WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
      .bind(workerId, ownerEmail)
      .first()
      .catch(() => null);
    if (!staffRow) {
      return { ok: false, status: 403, error: 'Worker account no longer exists.' };
    }
    const bizTypeRow: any = await db
      .prepare('SELECT business_type FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    const worker = parseWorkerRow(staffRow, bizTypeRow?.business_type);
    if (worker.isActive === false) {
      return {
        ok: false,
        status: 403,
        error: 'Your worker account is deactivated. Contact your administrator.',
      };
    }

    if (sess.revoked_at || expiresAt <= nowMs || nowMs >= createdAt + deps.sessionMaxAgeMs) {
      return { ok: false, status: 401, expired: true, error: 'Session expired. Please sign in again.' };
    }

    const adminRes = await resolveAdminAssignmentForOwner(db, ownerEmail, sessionUserEmail, worker.id);
    if (isAssignedAdminSession && (!adminRes.found || adminRes.deactivated)) {
      return {
        ok: false,
        status: 403,
        error: 'Your admin access has been deactivated or removed by the business owner.',
      };
    }

    const touch = db
      .prepare('UPDATE brivu_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?')
      .bind(nowMs, Math.min(nowMs + deps.sessionInactivityMs, createdAt + deps.sessionMaxAgeMs), sess.id)
      .run()
      .catch(() => {});
    if (ctx?.waitUntil) ctx.waitUntil(touch);

    if (adminRes.found && !adminRes.deactivated && adminRes.permissions) {
      return {
        ok: true,
        sessionId: String(sess.id),
        ownerEmail,
        isOwner: false,
        isAssignedAdmin: true,
        adminMember: adminRes.member,
        adminRole: adminRes.role,
        adminPermissions: adminRes.permissions,
        actorId: worker.id,
        actorName: worker.name,
        actorRole: adminRes.member?.adminRoleName || worker.role || 'Admin',
        branchId: adminRes.member?.branchId || 'all',
        branchName: adminRes.member?.branchName || worker.branchName,
        departmentIds: Array.isArray(worker.departmentIds) ? worker.departmentIds : [],
        permissions: buildAdminOrderPermissions(adminRes.permissions),
        allowedPages: buildAdminAllowedPages(adminRes.permissions),
        qrPermissions: buildAdminQrPermissions(adminRes.permissions),
        worker,
      };
    }

    return {
      ok: true,
      sessionId: String(sess.id),
      ownerEmail,
      isOwner: false,
      actorId: worker.id,
      actorName: worker.name,
      actorRole: worker.role || 'Worker',
      branchId: worker.branchId || String(sess.branch_id || ''),
      branchName: worker.branchName,
      departmentIds: Array.isArray(worker.departmentIds) ? worker.departmentIds : [],
      permissions: worker.orderPermissions || getRolePresetPermissions(worker.role),
      allowedPages: resolveWorkerAllowedPages(worker, null, bizTypeRow?.business_type),
      qrPermissions: resolveWorkerQrPermissions(worker),
      worker,
    };
  }

  if (sess.revoked_at || expiresAt <= nowMs || nowMs >= createdAt + deps.sessionMaxAgeMs) {
    return { ok: false, status: 401, expired: true, error: 'Session expired. Please sign in again.' };
  }

  if (isAssignedAdminSession && sessionOwnerEmail) {
    const rawAdminMemberId = String(sess.admin_member_id || '').trim();
    if (rawAdminMemberId.startsWith('branch:')) {
      const branchRes = await resolveBranchAssignmentForOwner(
        db,
        sessionOwnerEmail,
        sessionUserEmail,
        rawAdminMemberId.slice('branch:'.length) || sess.branch_id
      );
      if (!branchRes.found || branchRes.deactivated || !branchRes.branch || !branchRes.permissions) {
        return {
          ok: false,
          status: 403,
          error: 'Your branch access has been deactivated or removed by the business owner.',
        };
      }
      const touch = db
        .prepare('UPDATE brivu_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?')
        .bind(nowMs, Math.min(nowMs + deps.sessionInactivityMs, createdAt + deps.sessionMaxAgeMs), sess.id)
        .run()
        .catch(() => {});
      if (ctx?.waitUntil) ctx.waitUntil(touch);

      return {
        ok: true,
        sessionId: String(sess.id),
        ownerEmail: sessionOwnerEmail,
        isOwner: false,
        isAssignedAdmin: true,
        isBranchAccount: true,
        adminPermissions: branchRes.permissions,
        actorId: rawAdminMemberId,
        actorName: branchRes.branch.name || sessionUserEmail,
        actorRole: 'Branch Manager',
        branchId: branchRes.branch.id,
        branchName: branchRes.branch.name,
        departmentIds: [],
        permissions: buildAdminOrderPermissions(branchRes.permissions),
        allowedPages: buildAdminAllowedPages(branchRes.permissions),
        qrPermissions: buildAdminQrPermissions(branchRes.permissions),
      };
    }

    const adminRes = await resolveAdminAssignmentForOwner(db, sessionOwnerEmail, sessionUserEmail);
    if (!adminRes.found || adminRes.deactivated || !adminRes.permissions || !adminRes.member) {
      return {
        ok: false,
        status: 403,
        error: 'Your admin access has been deactivated or removed by the business owner.',
      };
    }
    const touch = db
      .prepare('UPDATE brivu_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?')
      .bind(nowMs, Math.min(nowMs + deps.sessionInactivityMs, createdAt + deps.sessionMaxAgeMs), sess.id)
      .run()
      .catch(() => {});
    if (ctx?.waitUntil) ctx.waitUntil(touch);

    return {
      ok: true,
      sessionId: String(sess.id),
      ownerEmail: sessionOwnerEmail,
      isOwner: false,
      isAssignedAdmin: true,
      adminMember: adminRes.member,
      adminRole: adminRes.role,
      adminPermissions: adminRes.permissions,
      actorId: adminRes.member.id,
      actorName: adminRes.member.name,
      actorRole: adminRes.member.adminRoleName || 'Admin',
      branchId: adminRes.member.branchId || 'all',
      branchName: adminRes.member.branchName,
      departmentIds: [],
      permissions: buildAdminOrderPermissions(adminRes.permissions),
      allowedPages: buildAdminAllowedPages(adminRes.permissions),
      qrPermissions: buildAdminQrPermissions(adminRes.permissions),
    };
  }

  const touch = db
    .prepare('UPDATE brivu_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?')
    .bind(nowMs, Math.min(nowMs + deps.sessionInactivityMs, createdAt + deps.sessionMaxAgeMs), sess.id)
    .run()
    .catch(() => {});
  if (ctx?.waitUntil) ctx.waitUntil(touch);

  const ownerEmail = sessionUserEmail;
  const userRow: any = await db
    .prepare('SELECT name, email FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
    .bind(ownerEmail, sess.user_id)
    .first()
    .catch(() => null);

  return {
    ok: true,
    sessionId: String(sess.id),
    ownerEmail,
    isOwner: true,
    actorId: 'owner',
    actorName: String(userRow?.name || ownerEmail.split('@')[0] || 'Owner'),
    actorRole: 'Owner',
    branchId: 'all',
    departmentIds: [],
    permissions: FULL_OWNER_ORDER_PERMISSIONS,
    allowedPages: FULL_OWNER_ALLOWED_PAGES,
    qrPermissions: FULL_QR_ACCESS_PERMISSIONS,
  };
}

function getDefaultDepartments(ownerNow: string): BusinessDepartment[] {
  return [
    {
      id: 'dept-kitchen',
      name: 'Kitchen',
      code: 'kitchen',
      defaultFallback: false,
      workerIds: [],
      categoryMappings: ['Meals', 'Food', 'Meals & Food', 'Breakfast', 'Snacks', 'Desserts', 'Sweets', 'Desserts & Sweets'],
      isActive: true,
      createdAt: ownerNow,
      updatedAt: ownerNow,
    },
    {
      id: 'dept-bar',
      name: 'Bar',
      code: 'bar',
      defaultFallback: false,
      workerIds: [],
      categoryMappings: ['Beer', 'Cider', 'Beer & Cider', 'Wine', 'Wines', 'Liquors', 'Wines & Liquors', 'Spirits', 'Cocktails', 'Mocktails', 'Cocktails & Mocktails', 'Soda', 'Water', 'Juice', 'Drinks'],
      isActive: true,
      createdAt: ownerNow,
      updatedAt: ownerNow,
    },
    {
      id: 'dept-counter',
      name: 'Restaurant Counter',
      code: 'counter',
      defaultFallback: true,
      workerIds: [],
      categoryMappings: [],
      isActive: true,
      createdAt: ownerNow,
      updatedAt: ownerNow,
    },
    {
      id: 'dept-reception',
      name: 'Hotel Reception',
      code: 'reception',
      defaultFallback: false,
      workerIds: [],
      categoryMappings: ['Rooms', 'Accommodation'],
      isActive: true,
      createdAt: ownerNow,
      updatedAt: ownerNow,
    },
    {
      id: 'dept-room-service',
      name: 'Room Service',
      code: 'room_service',
      defaultFallback: false,
      workerIds: [],
      categoryMappings: ['Room Service'],
      isActive: true,
      createdAt: ownerNow,
      updatedAt: ownerNow,
    },
  ];
}

export function getDefaultMenuCategories(nowIso: string): MenuCategory[] {
  return [
    { id: 'mcat-meals', name: 'Meals & Food', kind: 'food', sortOrder: 1, defaultDepartmentId: 'dept-kitchen', isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'mcat-soft-drinks', name: 'Drinks', kind: 'non_alcoholic_drink', sortOrder: 2, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'mcat-alcohol', name: 'Beer & Cider', kind: 'alcoholic_drink', sortOrder: 3, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'mcat-wines-liquors', name: 'Wines & Liquors', kind: 'alcoholic_drink', sortOrder: 4, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'mcat-cocktails', name: 'Cocktails & Mocktails', kind: 'alcoholic_drink', sortOrder: 5, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'mcat-snacks', name: 'Desserts & Sweets', kind: 'snack', sortOrder: 6, defaultDepartmentId: 'dept-kitchen', isActive: true, createdAt: nowIso, updatedAt: nowIso },
  ];
}

export async function loadBusinessConfig(db: any, ownerEmail: string): Promise<{
  branches: BusinessBranch[];
  departments: BusinessDepartment[];
  menuCategories: MenuCategory[];
  menuItems: MenuItem[];
  rooms: BusinessRoom[];
  workers: BusinessWorker[];
}> {
  const [branchRows, deptRows, catRows, itemRows, roomRows, workerRows] = await Promise.all([
    db.prepare('SELECT branch_json FROM branches WHERE LOWER(user_email) = ?').bind(ownerEmail).all().catch(() => ({ results: [] })),
    db.prepare('SELECT department_json FROM departments WHERE LOWER(user_email) = ?').bind(ownerEmail).all().catch(() => ({ results: [] })),
    db.prepare('SELECT category_json FROM menu_categories WHERE LOWER(user_email) = ? ORDER BY sort_order ASC').bind(ownerEmail).all().catch(() => ({ results: [] })),
    db.prepare('SELECT item_json FROM menu_items WHERE LOWER(user_email) = ?').bind(ownerEmail).all().catch(() => ({ results: [] })),
    db.prepare('SELECT room_json FROM business_rooms WHERE LOWER(user_email) = ?').bind(ownerEmail).all().catch(() => ({ results: [] })),
    db.prepare('SELECT * FROM staff_directory WHERE LOWER(user_email) = ?').bind(ownerEmail).all().catch(() => ({ results: [] })),
  ]);

  const branches = (branchRows?.results || []).map((r: any) => safeParseJson(r.branch_json, null)).filter(Boolean);
  const rawDeptRows = deptRows?.results || [];
  let departments = rawDeptRows
    .map((r: any) => safeParseJson(r.department_json, null))
    .filter((d: any) => d && !d._seededMarker);
  if (rawDeptRows.length === 0) {
    departments = getDefaultDepartments(new Date().toISOString());
  }
  const nowIso = new Date().toISOString();
  const rawCatRows = catRows?.results || [];
  const hasMenuSeededMarker = rawCatRows.some((r: any) => safeParseJson<any>(r.category_json, null)?._seededMarker);
  let menuCategories: MenuCategory[] = rawCatRows
    .map((r: any) => safeParseJson<any>(r.category_json, null))
    .filter((c: any) => c && !c._seededMarker);
  if (menuCategories.length > 0) {
    const legacyRename: Record<string, { legacyNames: string[]; nextName: string; sortOrder: number }> = {
      'mcat-soft-drinks': { legacyNames: ['soda, water & juice'], nextName: 'Drinks', sortOrder: 2 },
      'mcat-alcohol': { legacyNames: ['beer, wine & spirits'], nextName: 'Beer & Cider', sortOrder: 3 },
      'mcat-snacks': { legacyNames: ['snacks & breakfast'], nextName: 'Desserts & Sweets', sortOrder: 6 },
    };
    menuCategories = menuCategories.map((c) => {
      const rule = legacyRename[c.id];
      if (rule && rule.legacyNames.includes(String(c.name || '').trim().toLowerCase())) {
        return { ...c, name: rule.nextName, sortOrder: rule.sortOrder };
      }
      return c;
    });
  }
  if (!hasMenuSeededMarker) {
    const existingIds = new Set(menuCategories.map((c) => c.id));
    for (const defCat of getDefaultMenuCategories(nowIso)) {
      if (!existingIds.has(defCat.id)) {
        menuCategories.push(defCat);
      }
    }
    menuCategories.sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
  }
  const menuItems = (itemRows?.results || []).map((r: any) => safeParseJson(r.item_json, null)).filter(Boolean);
  const rooms = (roomRows?.results || []).map((r: any) => safeParseJson(r.room_json, null)).filter(Boolean);
  const workers = (workerRows?.results || []).map((r: any) => parseWorkerRow(r));

  return { branches, departments, menuCategories, menuItems, rooms, workers };
}

export async function upsertOrderToD1(db: any, executeD1Batch: HospitalitySharedDeps['executeD1Batch'], ownerEmail: string, ord: BusinessOrder): Promise<void> {
  const now = new Date().toISOString();
  const oid = String(ord.id || '').trim();
  if (!oid) return;
  const orderJson = JSON.stringify(ord);
  await db
    .prepare(`
      INSERT INTO orders (
        id, user_email, order_number, client_request_id, order_kind,
        venue_type, order_type, status, room_status, branch_id, branch_name,
        assignment_mode, assigned_attendant_id, assigned_attendant_name,
        customer_id, customer_name, customer_phone, table_number, room_number, delivery_address,
        staff_id, staff_name, subtotal, discount_amount, additional_charges, delivery_fee,
        total_amount, amount_paid, balance_due, payment_method, payment_status,
        stock_deducted, sales_recorded, receipt_id, cancellation_reason, notes,
        version, order_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        order_number = excluded.order_number,
        client_request_id = excluded.client_request_id,
        order_kind = excluded.order_kind,
        venue_type = excluded.venue_type,
        order_type = excluded.order_type,
        status = excluded.status,
        room_status = excluded.room_status,
        branch_id = excluded.branch_id,
        branch_name = excluded.branch_name,
        assignment_mode = excluded.assignment_mode,
        assigned_attendant_id = excluded.assigned_attendant_id,
        assigned_attendant_name = excluded.assigned_attendant_name,
        customer_id = excluded.customer_id,
        customer_name = excluded.customer_name,
        customer_phone = excluded.customer_phone,
        table_number = excluded.table_number,
        room_number = excluded.room_number,
        delivery_address = excluded.delivery_address,
        staff_id = excluded.staff_id,
        staff_name = excluded.staff_name,
        subtotal = excluded.subtotal,
        discount_amount = excluded.discount_amount,
        additional_charges = excluded.additional_charges,
        delivery_fee = excluded.delivery_fee,
        total_amount = excluded.total_amount,
        amount_paid = excluded.amount_paid,
        balance_due = excluded.balance_due,
        payment_method = excluded.payment_method,
        payment_status = excluded.payment_status,
        stock_deducted = excluded.stock_deducted,
        sales_recorded = excluded.sales_recorded,
        receipt_id = excluded.receipt_id,
        cancellation_reason = excluded.cancellation_reason,
        notes = excluded.notes,
        version = excluded.version,
        order_json = excluded.order_json,
        updated_at = excluded.updated_at
    `)
    .bind(
      oid,
      ownerEmail,
      String(ord.orderNumber || oid),
      ord.clientRequestId || null,
      String(ord.orderKind || (ord.orderType === 'room_booking' ? 'room' : 'menu')),
      String(ord.venueType || 'hotel'),
      String(ord.orderType || 'dine_in'),
      String(ord.status || 'New'),
      ord.roomStatus || null,
      ord.branchId || null,
      ord.branchName || null,
      String(ord.assignmentMode || 'individual'),
      ord.assignedAttendantId || null,
      ord.assignedAttendantName || null,
      ord.customerId || null,
      ord.customerName || null,
      ord.customerPhone || null,
      ord.tableNumber || null,
      ord.roomNumber || null,
      ord.deliveryAddress || null,
      ord.staffId || null,
      ord.staffName || null,
      Number(ord.subtotal || 0),
      Number(ord.discountAmount || 0),
      Number(ord.additionalCharges || 0),
      Number(ord.deliveryFee || 0),
      Number(ord.totalAmount || 0),
      Number(ord.amountPaid || 0),
      Number(ord.balanceDue || 0),
      ord.paymentMethod || null,
      String(ord.paymentStatus || 'unpaid'),
      ord.stockDeducted ? 1 : 0,
      ord.salesRecorded ? 1 : 0,
      ord.receiptId || null,
      ord.cancellationReason || null,
      ord.notes || null,
      Number(ord.version || 1),
      orderJson,
      String(ord.createdAt || now),
      String(ord.updatedAt || now)
    )
    .run();

  await db.prepare('DELETE FROM order_items WHERE order_id = ? AND LOWER(user_email) = ?').bind(oid, ownerEmail).run();
  const items = Array.isArray(ord.items) ? ord.items : [];
  if (items.length > 0) {
    const itemStmts = items.map((it: any, idx: number) =>
      db
        .prepare(`
          INSERT INTO order_items (
            id, order_id, user_email, product_id, menu_item_id, item_name,
            quantity, unit_id, unit_name, conversion_to_base, unit_price, cost_per_base,
            variant, special_instructions, subtotal, is_custom, stock_deducted, base_units_deducted,
            department_id, department_name, category_id, category_name, official_unit_price, is_room_charge
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          String(it.id || `${oid}_item_${idx}`),
          oid,
          ownerEmail,
          it.productId || null,
          it.menuItemId || null,
          String(it.itemName || 'Item'),
          Number(it.quantity || 1),
          it.unitId || null,
          it.unitName || null,
          Number(it.conversionToBase || 1),
          Number(it.unitPrice || 0),
          Number(it.costPerBase || 0),
          it.variant || null,
          it.specialInstructions || null,
          Number(it.subtotal || 0),
          it.isCustom ? 1 : 0,
          it.stockDeducted ? 1 : 0,
          Number(it.baseUnitsDeducted || 0),
          it.departmentId || null,
          it.departmentName || null,
          it.categoryId || null,
          it.categoryName || null,
          it.officialUnitPrice !== undefined ? Number(it.officialUnitPrice) : Number(it.unitPrice || 0),
          it.isRoomCharge ? 1 : 0
        )
    );
    await executeD1Batch(db, itemStmts, 35);
  }

  // Upsert department tasks without wiping existing claims unless recreating
  if (Array.isArray(ord.departmentTasks)) {
    for (const task of ord.departmentTasks) {
      await db
        .prepare(`
          INSERT INTO order_department_tasks (
            id, order_id, order_number, user_email, department_id, department_name, branch_id,
            status, claimed_by_worker_id, claimed_by_worker_name, claimed_at, task_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            department_id = excluded.department_id,
            department_name = excluded.department_name,
            branch_id = excluded.branch_id,
            status = excluded.status,
            claimed_by_worker_id = excluded.claimed_by_worker_id,
            claimed_by_worker_name = excluded.claimed_by_worker_name,
            claimed_at = excluded.claimed_at,
            task_json = excluded.task_json,
            updated_at = excluded.updated_at
        `)
        .bind(
          task.id,
          oid,
          ord.orderNumber,
          ownerEmail,
          task.departmentId,
          task.departmentName,
          ord.branchId || null,
          task.status,
          task.claimedByWorkerId || null,
          task.claimedByWorkerName || null,
          task.claimedAt || null,
          JSON.stringify(task),
          task.createdAt || now,
          task.updatedAt || now
        )
        .run();
    }
  }
}

async function appendOrderActivity(
  db: any,
  ownerEmail: string,
  order: BusinessOrder,
  actor: ActorContext,
  action: string,
  summary: string,
  details?: Record<string, any>,
  opts?: {
    previousStatus?: string;
    newStatus?: string;
    idempotencyKey?: string;
  }
): Promise<OrderActivityEntry> {
  const newStatus = opts?.newStatus ?? order.status;
  const previousStatus = opts?.previousStatus;
  const idempotencyKey = opts?.idempotencyKey;

  if (idempotencyKey) {
    const existingLocal = (order.activityHistory || []).find((a) => a.idempotencyKey === idempotencyKey);
    if (existingLocal) {
      return existingLocal;
    }
    const existingRow: any = await db
      .prepare(`SELECT id, created_at FROM order_activity_logs WHERE LOWER(user_email) = ? AND order_id = ? AND idempotency_key = ? LIMIT 1`)
      .bind(ownerEmail, order.id, idempotencyKey)
      .first()
      .catch(() => null);
    if (existingRow?.id) {
      return {
        id: String(existingRow.id),
        at: String(existingRow.created_at || new Date().toISOString()),
        action,
        summary,
        actorId: actor.actorId,
        actorName: actor.actorName,
        actorRole: actor.actorRole,
        previousStatus,
        newStatus,
        branchId: order.branchId,
        idempotencyKey,
        details: { ...(details || {}), previousStatus, newStatus },
      };
    }
  }

  const entry: OrderActivityEntry = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    action,
    summary,
    actorId: actor.actorId,
    actorName: actor.actorName,
    actorRole: actor.actorRole,
    previousStatus,
    newStatus,
    branchId: order.branchId,
    idempotencyKey,
    details: { ...(details || {}), previousStatus, newStatus },
  };
  order.activityHistory = [...(order.activityHistory || []), entry];
  await db
    .prepare(
      `INSERT INTO order_activity_logs (
         id, order_id, user_email, action, summary, actor_id, actor_name, actor_role,
         previous_status, new_status, branch_id, idempotency_key, details_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      entry.id,
      order.id,
      ownerEmail,
      action,
      summary,
      actor.actorId,
      actor.actorName,
      actor.actorRole,
      previousStatus || null,
      newStatus || null,
      order.branchId || null,
      idempotencyKey || null,
      entry.details ? JSON.stringify(entry.details) : null,
      entry.at
    )
    .run()
    .catch(() => {});
  return entry;
}

interface ResolvedNotificationRecipient {
  recipientId: string;
  recipientName: string;
  recipientRole: string;
}

function resolveAuthorizedOrderRecipients(params: {
  workers: BusinessWorker[];
  ownerName: string;
  order: BusinessOrder;
  extraWorkerIds?: string[];
  extraDepartmentIds?: string[];
  includeVerifiers?: boolean;
}): ResolvedNotificationRecipient[] {
  const { workers, ownerName, order, extraWorkerIds = [], extraDepartmentIds = [], includeVerifiers = false } = params;
  const map = new Map<string, ResolvedNotificationRecipient>();

  map.set('owner', {
    recipientId: 'owner',
    recipientName: ownerName || 'Owner / Admin',
    recipientRole: 'Owner',
  });

  const targetDeptSet = new Set<string>([
    ...((order.departmentTasks || []).map((t) => t.departmentId).filter(Boolean)),
    ...extraDepartmentIds.filter(Boolean),
  ]);

  const directWorkerSet = new Set<string>(
    [
      order.createdByWorkerId,
      order.staffId,
      order.assignedAttendantId,
      order.claimedByWorkerId,
      ...(order.departmentTasks || []).map((t) => t.claimedByWorkerId),
      ...extraWorkerIds,
    ].filter((id): id is string => Boolean(id && id !== 'owner'))
  );

  for (const w of workers || []) {
    if (!w || !w.id || w.isActive === false) continue;
    // Branch restriction check
    if (order.branchId && w.branchId && w.branchId !== 'all' && w.branchId !== order.branchId) {
      continue;
    }

    const perms = w.orderPermissions || getRolePresetPermissions(w.role);
    const isDirect = directWorkerSet.has(w.id);
    const inTargetDept =
      Array.isArray(w.departmentIds) &&
      w.departmentIds.some((d) => targetDeptSet.has(d)) &&
      Boolean(perms.viewDepartmentOrders || perms.viewOrders || perms.viewAllOrders || perms.acceptOrders || perms.prepareItems);
    const isVerifier =
      includeVerifiers && Boolean(perms.confirmPaymentVerification || perms.completePayments);
    const isBranchManager = Boolean(perms.viewAllOrders);

    if (isDirect || inTargetDept || isVerifier || isBranchManager) {
      map.set(w.id, {
        recipientId: w.id,
        recipientName: w.name || 'Staff',
        recipientRole: w.role || 'Staff',
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Maintains ONE updatable in-app notification per (ownerEmail, orderId, recipientId).
 * Reuses & updates the existing record across status transitions without creating duplicate rows.
 */
async function upsertOrderNotificationsForOrder(
  db: any,
  ownerEmail: string,
  actor: ActorContext,
  order: BusinessOrder,
  eventType: OrderNotificationItem['eventType'],
  options?: {
    previousStatus?: string;
    reason?: string;
    departmentName?: string;
    forwardTargetName?: string;
    extraWorkerIds?: string[];
    extraDepartmentIds?: string[];
    includeVerifiers?: boolean;
    unresolvedRouting?: boolean;
    cfg?: { workers: BusinessWorker[]; branches: BusinessBranch[] };
    ctx?: any;
    deps?: HospitalitySharedDeps;
  }
): Promise<OrderNotificationItem[]> {
  const nowIso = new Date().toISOString();
  const cfg = options?.cfg || (await loadBusinessConfig(db, ownerEmail));
  const bizRow: any = await db
    .prepare('SELECT business_name, owner_name FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
    .bind(ownerEmail)
    .first()
    .catch(() => null);
  const businessName = String(bizRow?.business_name || 'Briivu Business').trim();
  const ownerName = String(bizRow?.owner_name || ownerEmail.split('@')[0] || 'Owner / Admin').trim();
  const branchObj = order.branchId ? cfg.branches.find((b) => b.id === order.branchId) : undefined;
  const branchName = order.branchName || branchObj?.name || undefined;

  const payload = buildLiveOrderNotificationPayload({
    order,
    eventType,
    actorName: actor.actorName,
    actorId: actor.actorId,
    reason: options?.reason,
    departmentName: options?.departmentName,
    forwardTargetName: options?.forwardTargetName,
    previousStatus: options?.previousStatus,
  });

  if (options?.unresolvedRouting) {
    payload.message = `${payload.message} · Review routing rules`;
  }

  const includeVerifiers =
    options?.includeVerifiers ||
    order.status === 'Awaiting Payment Confirmation' ||
    order.status === 'Served' ||
    order.status === 'Completed';

  const recipients = resolveAuthorizedOrderRecipients({
    workers: cfg.workers,
    ownerName,
    order,
    extraWorkerIds: options?.extraWorkerIds,
    extraDepartmentIds: options?.extraDepartmentIds,
    includeVerifiers,
  });

  const targetTag = getOrderNotificationTag(order.id);
  const importantStatus = isImportantOrderStatusEvent(eventType, order.status);
  const targetWorkerIds = recipients.filter((r) => r.recipientId !== 'owner').map((r) => r.recipientId);
  const targetDepartmentIds = (order.departmentTasks || []).map((t) => t.departmentId).filter(Boolean);
  const upserted: OrderNotificationItem[] = [];
  const pushRecipientIds: string[] = [];

  for (const recipient of recipients) {
    const detId = buildDeterministicOrderNotificationId(ownerEmail, order.id, recipient.recipientId);
    const existingRow: any = await db
      .prepare(
        `SELECT id, created_at, is_read, read_at, last_event_key, notification_json
         FROM order_notifications
         WHERE id = ? OR (LOWER(user_email) = ? AND order_id = ? AND recipient_id = ?)
         LIMIT 1`
      )
      .bind(detId, ownerEmail, order.id, recipient.recipientId)
      .first()
      .catch(() => null);

    const existingJson = existingRow?.notification_json
      ? safeParseJson<OrderNotificationItem | null>(existingRow.notification_json, null)
      : null;
    const existingCreatedAt = String(existingRow?.created_at || existingJson?.createdAt || nowIso);
    const prevEventKey = String(existingRow?.last_event_key || existingJson?.lastEventKey || '');
    const statusOrEventAdvanced = prevEventKey !== payload.eventKey;

    let nextIsRead = false;
    let nextReadAt: string | undefined = undefined;
    let nextReadByActorIds: string[] = [];

    if (existingRow) {
      const wasRead = Number(existingRow.is_read) === 1 || Boolean(existingJson?.isRead) || (existingJson?.readByActorIds || []).includes(recipient.recipientId);
      if (importantStatus && statusOrEventAdvanced && recipient.recipientId !== actor.actorId) {
        // Meaningful status progression alerts other recipients while updating the same single row
        nextIsRead = false;
        nextReadAt = undefined;
        nextReadByActorIds = [];
      } else {
        // Idempotent retry, same-status edit, or actor's own action preserves existing read/unread state
        nextIsRead = wasRead;
        nextReadAt = wasRead ? (existingRow.read_at || existingJson?.readAt || nowIso) : undefined;
        nextReadByActorIds = wasRead ? [recipient.recipientId] : [];
      }
    } else {
      // First creation for this (order, recipient): mark unread so recipient receives initial order alert
      nextIsRead = false;
      nextReadByActorIds = [];
    }

    const item: OrderNotificationItem = {
      id: existingRow?.id ? String(existingRow.id) : detId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      eventType,
      orderStatus: payload.orderStatus,
      previousStatus: options?.previousStatus,
      title: payload.title,
      message: payload.message,
      recipientId: recipient.recipientId,
      recipientName: recipient.recipientName,
      recipientRole: recipient.recipientRole,
      targetWorkerIds,
      targetDepartmentIds,
      targetOwner: true,
      branchId: order.branchId,
      branchName,
      businessName,
      isRead: nextIsRead,
      readAt: nextReadAt,
      readByActorIds: nextReadByActorIds,
      lastActionById: actor.actorId,
      lastActionByName: actor.actorName,
      lastEventKey: payload.eventKey,
      notificationTag: targetTag,
      createdAt: existingCreatedAt,
      updatedAt: nowIso,
    };

    await db
      .prepare(
        `INSERT INTO order_notifications (
           id, user_email, order_id, order_number, event_type, title, message,
           branch_id, branch_name, recipient_id, recipient_name, recipient_role,
           order_status, previous_status, is_read, read_at, last_event_key,
           notification_json, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           order_number = excluded.order_number,
           event_type = excluded.event_type,
           title = excluded.title,
           message = excluded.message,
           branch_id = excluded.branch_id,
           branch_name = excluded.branch_name,
           recipient_id = excluded.recipient_id,
           recipient_name = excluded.recipient_name,
           recipient_role = excluded.recipient_role,
           order_status = excluded.order_status,
           previous_status = excluded.previous_status,
           is_read = excluded.is_read,
           read_at = excluded.read_at,
           last_event_key = excluded.last_event_key,
           notification_json = excluded.notification_json,
           updated_at = excluded.updated_at`
      )
      .bind(
        item.id,
        ownerEmail,
        order.id,
        order.orderNumber,
        eventType,
        item.title,
        item.message,
        order.branchId || null,
        branchName || null,
        recipient.recipientId,
        recipient.recipientName,
        recipient.recipientRole,
        payload.orderStatus,
        options?.previousStatus || null,
        nextIsRead ? 1 : 0,
        nextReadAt || null,
        payload.eventKey,
        JSON.stringify(item),
        existingCreatedAt,
        nowIso
      )
      .run()
      .catch(() => {});

    upserted.push(item);
    if (!nextIsRead && recipient.recipientId !== actor.actorId && statusOrEventAdvanced) {
      pushRecipientIds.push(recipient.recipientId);
    }
  }

  if (importantStatus && pushRecipientIds.length > 0 && options?.deps?.sendPushNotifications) {
    const pushPromise = options.deps
      .sendPushNotifications({
        db,
        ownerEmail,
        recipientIds: pushRecipientIds,
        title: payload.title,
        body: payload.message,
        order,
        statusLabel: payload.statusLabel,
        tag: targetTag,
      })
      .catch(() => {});
    if (options?.ctx?.waitUntil) {
      options.ctx.waitUntil(pushPromise);
    }
  }

  return upserted;
}

/**
 * Automatic Monthly Notification Cleanup in East Africa Time (Africa/Kampala).
 * Deletes ONLY in-app notification records from strictly prior Kampala calendar months.
 * NEVER touches order_activity_logs, orders, order_payments, receipts, or financial records.
 */
export async function cleanupMonthlyOrderNotifications(
  db: any,
  referenceDate: Date = new Date()
): Promise<{ deletedCount: number; monthKey: string; cutoffUtcIso: string }> {
  const { monthKey } = getKampalaYearMonth(referenceDate);
  const cutoffUtcIso = getKampalaMonthStartUtcIso(referenceDate);
  if (!db || typeof db.prepare !== 'function') {
    return { deletedCount: 0, monthKey, cutoffUtcIso };
  }
  const res: any = await db
    .prepare(
      `DELETE FROM order_notifications
       WHERE COALESCE(NULLIF(updated_at, ''), created_at) < ?`
    )
    .bind(cutoffUtcIso)
    .run()
    .catch(() => ({ meta: { changes: 0 } }));

  return {
    deletedCount: Number(res?.meta?.changes || 0),
    monthKey,
    cutoffUtcIso,
  };
}

function canActorSeeOrder(actor: ActorContext, ord: BusinessOrder): boolean {
  if (actor.isOwner) return true;
  if (!canActorAccessBranch(actor, ord.branchId)) return false;
  if (hasActorPerm(actor, 'viewOrders') || actor.permissions.viewAllOrders) return true;

  const isCreator =
    ord.createdByWorkerId === actor.actorId || ord.staffId === actor.actorId;
  if (actor.permissions.viewOwnOrders && isCreator) return true;

  const isAssigned =
    ord.assignedAttendantId === actor.actorId ||
    ord.claimedByWorkerId === actor.actorId ||
    (ord.departmentTasks || []).some((t) => t.claimedByWorkerId === actor.actorId);
  if (actor.permissions.viewAssignedOrders && isAssigned) return true;

  if (actor.permissions.viewDepartmentOrders && actor.departmentIds.length > 0) {
    const hasDeptTask = (ord.departmentTasks || []).some((t) =>
      actor.departmentIds.includes(t.departmentId)
    );
    if (hasDeptTask) return true;
  }

  return false;
}

async function deductD1InventoryForCompletedOrder(
  db: any,
  ownerEmail: string,
  order: BusinessOrder
): Promise<void> {
  if (order.stockDeducted) return;
  const agg = new Map<string, number>();

  for (const item of order.items || []) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    if (qty <= 0) continue;

    if (Array.isArray(item.recipeIngredients) && item.recipeIngredients.length > 0) {
      for (const ing of item.recipeIngredients) {
        if (!ing.productId) continue;
        const conv = Number(ing.conversionToBase) > 0 ? Number(ing.conversionToBase) : 1;
        const baseAmt = Number(ing.quantityInUnit || 0) * conv * qty;
        if (baseAmt > 0) {
          agg.set(ing.productId, (agg.get(ing.productId) || 0) + baseAmt);
        }
      }
    } else if (item.productId) {
      const conv = Number(item.conversionToBase) > 0 ? Number(item.conversionToBase) : 1;
      const baseAmt = qty * conv;
      agg.set(item.productId, (agg.get(item.productId) || 0) + baseAmt);
    }
  }

  const now = new Date().toISOString();
  for (const [productId, delta] of agg.entries()) {
    await db
      .prepare(
        `UPDATE products SET stock_quantity = MAX(0, COALESCE(stock_quantity, 0) - ?), updated_at = ?
         WHERE id = ? AND LOWER(shop_id) = ?`
      )
      .bind(delta, now, productId, ownerEmail)
      .run()
      .catch(() => {});
  }
  order.stockDeducted = true;
}

function constantTimeEqualStr(a?: string | null, b?: string | null): boolean {
  const sA = String(a || '');
  const sB = String(b || '');
  if (!sA || !sB || sA.length !== sB.length) return false;
  let diff = 0;
  for (let i = 0; i < sA.length; i++) {
    diff |= sA.charCodeAt(i) ^ sB.charCodeAt(i);
  }
  return diff === 0;
}

function isQrItemPromoActiveNow(item: any): boolean {
  if (!item?.hasPromo || !(Number(item?.promoPrice) > 0)) return false;
  const today = new Date().toISOString().split('T')[0];
  if (item.promoStartDate && today < String(item.promoStartDate)) return false;
  if (item.promoEndDate && today > String(item.promoEndDate)) return false;
  return true;
}

function normalizeVenueTypeFromProfile(rawType?: string): 'hotel' | 'bar' | 'restaurant' | 'lodge' | 'cafeteria' {
  const clean = String(rawType || '').toLowerCase().trim();
  if (clean.includes('bar') || clean.includes('pub') || clean.includes('lounge') || clean.includes('club')) return 'bar';
  if (clean.includes('lodge') || clean.includes('resort')) return 'lodge';
  if (clean.includes('cafeteria') || clean.includes('cafe') || clean.includes('coffee')) return 'cafeteria';
  if (clean.includes('restaurant') || clean.includes('food') || clean.includes('eatery')) return 'restaurant';
  return 'hotel';
}

function buildPublicCustomerOrderStatusView(
  order: BusinessOrder,
  currency?: string
): PublicCustomerOrderStatusView {
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    trackingToken: String(order.customerTrackingToken || ''),
    orderKind: order.orderKind || (order.orderType === 'room_booking' ? 'room' : 'menu'),
    orderType: order.orderType,
    orderSource: 'customer_qr',
    status: order.status,
    paymentStatus: order.paymentStatus || 'unpaid',
    totalAmount: Number(order.totalAmount || 0),
    amountPaid: Number(order.amountPaid || 0),
    balanceDue: Number(order.balanceDue ?? order.totalAmount ?? 0),
    currency: currency || undefined,
    tableNumber: order.tableNumber || undefined,
    roomNumber: order.roomNumber || undefined,
    deliveryAddress: order.deliveryAddress || undefined,
    customerName: order.customerName || undefined,
    notes: order.notes || undefined,
    items: (order.items || []).map((it) => ({
      id: it.id,
      itemName: it.itemName,
      quantity: Number(it.quantity || 1),
      unitPrice: Number(it.unitPrice || 0),
      subtotal: Number(it.subtotal || 0),
      variant: it.variant || undefined,
      unitName: it.unitName || undefined,
      isRoomCharge: Boolean(it.isRoomCharge),
      departmentName: it.departmentName || undefined,
      specialInstructions: it.specialInstructions || undefined,
      photoUrl: it.photoUrl || undefined,
    })),
    roomBooking: order.roomBooking
      ? {
          roomNumber: order.roomBooking.roomNumber,
          roomName: order.roomBooking.roomName,
          stayType: order.roomBooking.stayType,
          checkInAt: order.roomBooking.checkInAt,
          expectedCheckoutAt: order.roomBooking.expectedCheckoutAt,
          unitsCount: Number(order.roomBooking.unitsCount || 1),
          totalStayPrice: Number(order.roomBooking.totalStayPrice || 0),
          pricingRuleApplied: order.roomBooking.pricingRuleApplied,
        }
      : undefined,
    departmentStages: (order.departmentTasks || []).map((t) => ({
      departmentName: t.departmentName,
      status: t.status,
    })),
    statusHistory: (order.statusHistory || []).map((h) => ({
      status: h.status,
      at: h.at,
    })),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

async function mergeQrPagesForPublicCatalog(
  db: any,
  ownerEmail: string,
  basePage: any
): Promise<any> {
  const email = ownerEmail.toLowerCase().trim();
  const base = basePage ? { ...basePage } : {};
  if (!db || !email) return base;

  const ids = [
    `user_${email}_customer_orders`,
    `user_${email}_business`,
    `user_${email}_rooms`,
  ];

  const rowsRes: any = await db
    .prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?, ?)')
    .bind(ids[0], ids[1], ids[2])
    .all()
    .catch(() => ({ results: [] }));

  const pageMap = new Map<string, any>();
  for (const r of rowsRes?.results || []) {
    const parsed = safeParseJson<any>(r?.page_json || r?.data, null);
    if (parsed && r?.id) pageMap.set(String(r.id), parsed);
  }

  const backupRow: any = await db
    .prepare('SELECT backup_json FROM backups WHERE LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
    .bind(email)
    .first()
    .catch(() => null);
  const backup = safeParseJson<any>(backupRow?.backup_json, null);
  const deletedRoomIdSet = new Set<string>(
    Array.isArray(backup?.deletedRoomIds)
      ? backup.deletedRoomIds.map((x: any) => String(x || '').trim().toLowerCase()).filter(Boolean)
      : []
  );

  const bizPage = pageMap.get(ids[1]) || {};
  const roomsPage = pageMap.get(ids[2]) || {};
  const custPage = pageMap.get(ids[0]) || {};

  const menuById = new Map<string, any>();
  for (const src of [custPage.menuItems, base.menuItems, bizPage.menuItems]) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      if (!item || !item.name) continue;
      const key = String(item.id || item.name).trim();
      if (!menuById.has(key)) menuById.set(key, item);
    }
  }

  const roomByKey = new Map<string, any>();
  for (const src of [base.roomsQrItems, roomsPage.roomsQrItems, bizPage.roomsQrItems, custPage.roomsQrItems]) {
    if (!Array.isArray(src)) continue;
    for (const rm of src) {
      if (!rm) continue;
      const key = String(rm.id || rm.name || '').trim();
      if (!key || deletedRoomIdSet.has(key.toLowerCase())) continue;
      if (!roomByKey.has(key)) {
        roomByKey.set(key, rm);
      } else {
        const prev = roomByKey.get(key);
        const mergedPhotos = Array.from(
          new Set([...(Array.isArray(prev?.photos) ? prev.photos : []), ...(Array.isArray(rm.photos) ? rm.photos : [])].filter(Boolean))
        );
        roomByKey.set(key, { ...prev, ...rm, photos: mergedPhotos });
      }
    }
  }

  // Fallback to backups table if QR rooms or menu items are still empty
  if ((roomByKey.size === 0 || menuById.size === 0) && backup) {
    if (roomByKey.size === 0 && Array.isArray(backup.roomsQrItems)) {
      for (const rm of backup.roomsQrItems) {
        if (!rm) continue;
        const key = String(rm.id || rm.name || '').trim();
        if (key && !deletedRoomIdSet.has(key.toLowerCase()) && !roomByKey.has(key)) roomByKey.set(key, rm);
      }
    }
    if (menuById.size === 0 && Array.isArray(backup.qrHostedPages)) {
      const bPage = backup.qrHostedPages.find((p: any) => String(p?.id || '').includes('_business'));
      if (Array.isArray(bPage?.menuItems)) {
        for (const item of bPage.menuItems) {
          if (!item || !item.name) continue;
          const key = String(item.id || item.name).trim();
          if (!menuById.has(key)) menuById.set(key, item);
        }
      }
    }
  }

  return {
    ...bizPage,
    ...base,
    title: base.title || bizPage.title || custPage.title || roomsPage.title,
    currency: base.currency || bizPage.currency || custPage.currency || roomsPage.currency,
    allowCustomerOrdering:
      custPage.allowCustomerOrdering === false || bizPage.allowCustomerOrdering === false
        ? false
        : base.allowCustomerOrdering !== false,
    menuItems: Array.from(menuById.values()),
    roomsQrItems: Array.from(roomByKey.values()),
  };
}

function buildPublicCatalogSnapshot(params: {
  cfg: {
    departments: BusinessDepartment[];
    menuCategories: MenuCategory[];
    menuItems: MenuItem[];
    rooms: BusinessRoom[];
  };
  facilities?: HotelFacility[];
  qrPage: any;
  activeRoomOrders: BusinessOrder[];
}): {
  menuCategories: Array<{ id: string; name: string; kind?: string; sortOrder: number; parentCategoryId?: string }>;
  menuItems: PublicCustomerMenuItem[];
  rooms: PublicCustomerRoom[];
  services: PublicCustomerService[];
} {
  const { cfg, qrPage, activeRoomOrders } = params;
  const deptById = new Map((cfg.departments || []).map((d) => [d.id, d.name]));
  const activeCategories = (cfg.menuCategories || []).filter((c) => c && c.isActive !== false);
  const catById = new Map(activeCategories.map((c) => [c.id, c]));

  const qrMenuItemsRaw: any[] = Array.isArray(qrPage?.menuItems)
    ? qrPage.menuItems.filter((it: any) => {
        if (!it || !it.name) return false;
        const sid = String(it.id || '');
        if (
          sid.startsWith('prod-') ||
          sid.startsWith('rsvp-') ||
          sid.startsWith('web-') ||
          sid.startsWith('soc-') ||
          sid.startsWith('room-item-')
        ) {
          return false;
        }
        return true;
      })
    : [];

  const qrItemById = new Map<string, any>(qrMenuItemsRaw.map((it) => [String(it.id), it]));
  const qrItemByName = new Map<string, any>(
    qrMenuItemsRaw.map((it) => [String(it.name || '').trim().toLowerCase(), it])
  );

  const menuItems: PublicCustomerMenuItem[] = [];
  const coveredNames = new Set<string>();
  const extraCatNames = new Set<string>();

  for (const m of cfg.menuItems || []) {
    if (!m || m.isAvailable === false) continue;
    const catObj = catById.get(m.categoryId);
    const catName = String(m.categoryName || catObj?.name || 'Menu').trim();
    const catPath = getCategoryPathNames(m.categoryId, activeCategories);
    const finalCatPath = catPath.length > 0 ? catPath : catName ? [catName] : ['Menu'];
    const normName = String(m.name || '').trim().toLowerCase();
    const matchedQr = (m.qrMenuItemId && qrItemById.get(m.qrMenuItemId)) || qrItemByName.get(normName);
    const activePromo = matchedQr && isQrItemPromoActiveNow(matchedQr);
    coveredNames.add(normName);

    menuItems.push({
      id: m.id,
      source: 'menu_item',
      menuItemId: m.id,
      categoryId: m.categoryId || undefined,
      categoryName: catName,
      categoryPath: finalCatPath,
      name: m.name,
      description: m.description || matchedQr?.description || undefined,
      price: Number(m.price || 0),
      priceLabel: m.priceLabel ? String(m.priceLabel).trim() : undefined,
      hasPromo: activePromo ? true : undefined,
      promoPrice: activePromo ? Number(matchedQr.promoPrice) : undefined,
      promoDescription: activePromo ? matchedQr.promoDescription : undefined,
      variants: Array.isArray(m.variants)
        ? m.variants
            .filter((v) => v && v.isAvailable !== false)
            .map((v) => ({
              id: v.id,
              name: v.name,
              price: Number(v.price || 0),
              isAvailable: true,
              linkedProductId: v.linkedProductId || undefined,
            }))
        : undefined,
      photoUrl: m.photoUrl || matchedQr?.photoUrl || undefined,
      departmentName: m.departmentName || (m.departmentId ? deptById.get(m.departmentId) : undefined),
      isAvailable: true,
      linkedProductId: m.linkedProductId || undefined,
    });
  }

  for (const qItem of qrMenuItemsRaw) {
    if (qItem.isAvailable === false) continue;
    const normName = String(qItem.name || '').trim().toLowerCase();
    if (!normName || coveredNames.has(normName)) continue;
    coveredNames.add(normName);
    const catName = String(qItem.category || 'Menu').trim() || 'Menu';
    if (!activeCategories.some((c) => c.name.trim().toLowerCase() === catName.toLowerCase())) {
      extraCatNames.add(catName);
    }
    const activePromo = isQrItemPromoActiveNow(qItem);
    menuItems.push({
      id: String(qItem.id),
      source: 'qr_item',
      menuItemId: String(qItem.id),
      categoryName: catName,
      categoryPath: catName.includes(' › ')
        ? catName.split(' › ').map((s) => s.trim()).filter(Boolean)
        : [catName],
      name: String(qItem.name),
      description: qItem.description ? String(qItem.description) : undefined,
      price: Number(qItem.price || 0),
      hasPromo: activePromo ? true : undefined,
      promoPrice: activePromo ? Number(qItem.promoPrice) : undefined,
      promoDescription: activePromo ? qItem.promoDescription : undefined,
      photoUrl: qItem.photoUrl || undefined,
      isAvailable: true,
    });
  }

  const menuCategories: Array<{ id: string; name: string; kind?: string; sortOrder: number; parentCategoryId?: string }> = [
    ...activeCategories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      sortOrder: Number(c.sortOrder || 99),
      parentCategoryId: normalizeParentId(c.parentCategoryId),
    })),
    ...Array.from(extraCatNames).map((name, idx) => ({
      id: `qrcat_${idx}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      kind: 'other',
      sortOrder: 200 + idx,
    })),
  ];

  // Build unified public Rooms from business_rooms + roomsQrItems photo enrichment (never requiring double upload)
  const qrRoomsRaw: any[] = Array.isArray(qrPage?.roomsQrItems) ? qrPage.roomsQrItems : [];
  const qrRoomByNumOrName = new Map<string, any>();
  for (const qrRm of qrRoomsRaw) {
    if (!qrRm) continue;
    const kName = String(qrRm.name || '').trim().toLowerCase();
    if (kName) qrRoomByNumOrName.set(kName, qrRm);
    const kId = String(qrRm.id || '').trim();
    if (kId) qrRoomByNumOrName.set(kId, qrRm);
  }

  const nowMs = Date.now();
  const occupiedRoomKeys = new Set<string>();
  for (const ord of activeRoomOrders || []) {
    if (!ord || !['Reserved', 'Checked In'].includes(String(ord.status || ''))) continue;
    const startStr = ord.roomBooking?.actualCheckInAt || ord.roomBooking?.checkInAt;
    const endStr = ord.roomBooking?.actualCheckoutAt || ord.roomBooking?.expectedCheckoutAt;
    const isNow =
      ord.status === 'Checked In' ||
      (startStr && endStr && intervalsOverlap(nowMs, nowMs + 60 * 60 * 1000, startStr, endStr));
    if (!isNow) continue;
    if (ord.roomBooking?.roomId) occupiedRoomKeys.add(String(ord.roomBooking.roomId));
    if (ord.roomBooking?.roomNumber) occupiedRoomKeys.add(String(ord.roomBooking.roomNumber).trim().toLowerCase());
    if (ord.roomNumber) occupiedRoomKeys.add(String(ord.roomNumber).trim().toLowerCase());
  }

  const rooms: PublicCustomerRoom[] = [];
  const coveredRooms = new Set<string>();
  for (const rm of cfg.rooms || []) {
    if (!rm || rm.isAvailable === false) continue;
    const rNumKey = String(rm.roomNumber || '').trim().toLowerCase();
    const rNameKey = String(rm.name || '').trim().toLowerCase();
    const matchedQr =
      (rm.linkedQrRoomId && qrRoomByNumOrName.get(rm.linkedQrRoomId)) ||
      (rm.qrRoomId && qrRoomByNumOrName.get(rm.qrRoomId)) ||
      qrRoomByNumOrName.get(rNameKey) ||
      qrRoomByNumOrName.get(`room ${rNumKey}`);
    const photos = Array.from(
      new Set([
        ...(Array.isArray(rm.photos) ? rm.photos.filter(Boolean) : []),
        ...(Array.isArray(matchedQr?.photos) ? matchedQr.photos.filter(Boolean) : []),
      ])
    );
    const isOccupied = occupiedRoomKeys.has(rm.id) || occupiedRoomKeys.has(rNumKey);
    if (rNumKey) coveredRooms.add(rNumKey);
    if (rNameKey) coveredRooms.add(rNameKey);

    rooms.push({
      id: rm.id,
      source: 'business_room',
      roomNumber: rm.roomNumber,
      name: rm.name || `Room ${rm.roomNumber}`,
      roomType: rm.roomType || 'Standard',
      description: rm.description || matchedQr?.description || undefined,
      photos,
      overnightPrice: Number(rm.overnightPrice || matchedQr?.pricePerNight || matchedQr?.price || 0),
      shortStayPrice: Number(rm.shortStayPrice || 0),
      shortStayDurationHours: Number(rm.shortStayDurationHours || 4),
      hourlyPrice: rm.hourlyPrice ? Number(rm.hourlyPrice) : undefined,
      occupancy: rm.occupancy || matchedQr?.occupancy || '2 Guests',
      bedType: rm.bedType || matchedQr?.bedType || undefined,
      amenities: Array.isArray(rm.amenities) && rm.amenities.length > 0
        ? rm.amenities
        : Array.isArray(matchedQr?.amenities)
        ? matchedQr.amenities
        : [],
      isAvailable: true,
      isCurrentlyOccupied: isOccupied,
      liveAvailabilityLabel: isOccupied ? 'Currently Occupied (Book Next Slot)' : 'Available Now',
    });
  }

  // Fallback to Rooms QR items when no BusinessRoom records exist for those rooms
  for (const qRm of qrRoomsRaw) {
    if (!qRm || qRm.isAvailable === false) continue;
    const qNameKey = String(qRm.name || '').trim().toLowerCase();
    const strippedNum = qNameKey.replace(/^room\s+/i, '').trim();
    if (coveredRooms.has(qNameKey) || coveredRooms.has(strippedNum)) continue;
    const isOccupied = occupiedRoomKeys.has(String(qRm.id)) || occupiedRoomKeys.has(strippedNum);
    rooms.push({
      id: String(qRm.id),
      source: 'qr_room',
      roomNumber: strippedNum || qRm.name || String(qRm.id),
      name: String(qRm.name || 'Room'),
      roomType: qRm.bedType || 'Standard',
      description: qRm.description ? String(qRm.description) : undefined,
      photos: Array.isArray(qRm.photos) ? qRm.photos.filter(Boolean) : [],
      overnightPrice: Number(qRm.pricePerNight ?? qRm.price ?? 0),
      shortStayPrice: 0,
      shortStayDurationHours: 4,
      occupancy: String(qRm.occupancy || '2 Guests'),
      bedType: qRm.bedType || undefined,
      amenities: Array.isArray(qRm.amenities) ? qRm.amenities : [],
      isAvailable: true,
      isCurrentlyOccupied: isOccupied,
      liveAvailabilityLabel: isOccupied ? 'Currently Occupied (Book Next Slot)' : 'Available Now',
    });
  }

  const services: PublicCustomerService[] = (params.facilities || [])
    .filter((f) => f && f.isAvailable !== false && f.name)
    .map((f) => {
      const facPhotos = Array.isArray(f.photos)
        ? f.photos.map((p) => String(p || '').trim()).filter(Boolean)
        : f.photoUrl
        ? [String(f.photoUrl).trim()].filter(Boolean)
        : [];
      return {
        id: String(f.id),
        name: String(f.name),
        presetKey: f.presetKey,
        pricingMethod: f.pricingMethod || 'per_person',
        price: Number(f.price || 0),
        additionalFees:
          Array.isArray(f.additionalFees) && f.additionalFees.length > 0 ? f.additionalFees : undefined,
        description: f.description || undefined,
        photos: facPhotos,
        photoUrl: facPhotos[0] || undefined,
        isAvailable: true,
      };
    });

  return { menuCategories, menuItems, rooms, services };
}

export async function handleHospitalityApiRequest(
  request: Request,
  url: URL,
  db: any,
  ctx: any,
  deps: HospitalitySharedDeps
): Promise<Response | null> {
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const cors = deps.corsHeaders;

  // 0. PUBLIC QR CUSTOMER CATALOG, SELF-ORDERING & LIVE ORDER TRACKING (NO AUTH REQUIRED, STRICT WHITELIST + TOKEN SCOPING)
  if (path.startsWith('/api/public/qr-catalog/') && method === 'GET') {
    if (!db) return jsonResp({ ok: false, error: 'Database not bound on server.' }, 503, cors);
    await ensureHospitalityD1Tables(db, deps.executeD1Batch);
    const pageId = decodeURIComponent(path.replace('/api/public/qr-catalog/', '')).trim();
    const emailHint = (url.searchParams.get('email') || url.searchParams.get('u') || '').toLowerCase().trim();
    const resolved = deps.resolveQrContext ? await deps.resolveQrContext(pageId, emailHint) : null;
    if (!resolved || !resolved.ownerEmail) {
      return jsonResp({ ok: false, error: 'Business QR catalog not found.' }, 404, cors);
    }
    if (resolved.expired || resolved.page?.qrExpired || resolved.page?.graceExpired) {
      return jsonResp({ ok: false, expired: true, error: 'This QR menu is currently inactive.' }, 403, cors);
    }

    const ownerEmail = resolved.ownerEmail.toLowerCase().trim();
    const allowCustomerOrdering = resolved.page?.allowCustomerOrdering !== false;
    const allowWhatsAppOrdering = resolved.page?.allowWhatsAppOrdering !== false;

    const [cfg, facilities, mergedQrPage, bizRow, activeRoomRows] = await Promise.all([
      loadBusinessConfig(db, ownerEmail),
      loadFacilitiesFromD1(db, ownerEmail),
      mergeQrPagesForPublicCatalog(db, ownerEmail, resolved.page),
      db
        .prepare('SELECT business_name, business_type, currency FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
        .bind(ownerEmail)
        .first()
        .catch(() => null),
      db
        .prepare(`SELECT order_json FROM orders WHERE LOWER(user_email) = ? AND order_kind = 'room' AND status IN ('Reserved', 'Checked In')`)
        .bind(ownerEmail)
        .all()
        .catch(() => ({ results: [] })),
    ]);

    const activeRoomOrders: BusinessOrder[] = (activeRoomRows?.results || [])
      .map((r: any) => safeParseJson<BusinessOrder | null>(r.order_json, null))
      .filter((o: BusinessOrder | null): o is BusinessOrder => Boolean(o));

    const currency = String(mergedQrPage?.currency || bizRow?.currency || 'UGX');
    const businessName = String(mergedQrPage?.title || bizRow?.business_name || 'Briivu Business');
    const venueType = normalizeVenueTypeFromProfile(bizRow?.business_type);
    const effectiveAllowOrdering = allowCustomerOrdering && mergedQrPage?.allowCustomerOrdering !== false;

    if (!effectiveAllowOrdering) {
      return jsonResp(
        {
          ok: true,
          allowCustomerOrdering: false,
          allowWhatsAppOrdering,
          currency,
          businessName,
          venueType,
          menuCategories: [],
          menuItems: [],
          rooms: [],
          services: [],
        },
        200,
        cors
      );
    }

    const catalog = buildPublicCatalogSnapshot({
      cfg,
      facilities,
      qrPage: mergedQrPage,
      activeRoomOrders,
    });

    return jsonResp(
      {
        ok: true,
        allowCustomerOrdering: true,
        allowWhatsAppOrdering,
        currency,
        businessName,
        venueType,
        menuCategories: catalog.menuCategories,
        menuItems: catalog.menuItems,
        rooms: catalog.rooms,
        services: catalog.services,
      },
      200,
      cors
    );
  }

  if (path === '/api/public/customer-orders' && method === 'POST') {
    if (!db) return jsonResp({ ok: false, error: 'Database not bound on server.' }, 503, cors);
    await ensureHospitalityD1Tables(db, deps.executeD1Batch);
    const body: any = await request.json().catch(() => ({}));
    const pageId = String(body?.pageId || '').trim();
    const emailHint = String(body?.ownerEmailHint || body?.email || '').toLowerCase().trim();
    const clientRequestId = String(body?.clientRequestId || '').trim().slice(0, 120);

    if (!pageId) {
      return jsonResp({ ok: false, error: 'QR page identifier is required.' }, 400, cors);
    }
    const resolved = deps.resolveQrContext ? await deps.resolveQrContext(pageId, emailHint) : null;
    if (!resolved || !resolved.ownerEmail) {
      return jsonResp({ ok: false, error: 'Business QR page not found.' }, 404, cors);
    }
    if (resolved.expired || resolved.page?.qrExpired || resolved.page?.graceExpired) {
      return jsonResp({ ok: false, expired: true, error: 'This QR page is currently inactive.' }, 403, cors);
    }
    if (resolved.page?.allowCustomerOrdering === false) {
      return jsonResp({ ok: false, error: 'Customer self-ordering is disabled for this business.' }, 403, cors);
    }

    const ownerEmail = resolved.ownerEmail.toLowerCase().trim();
    const bizRow: any = await db
      .prepare('SELECT business_name, business_type, currency FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    const currency = String(resolved.page?.currency || bizRow?.currency || 'UGX');

    // Idempotency guard to prevent accidental double-taps or network retries creating duplicate orders
    if (clientRequestId) {
      const dupRow: any = await db
        .prepare('SELECT order_json FROM orders WHERE LOWER(user_email) = ? AND client_request_id = ? LIMIT 1')
        .bind(ownerEmail, clientRequestId)
        .first()
        .catch(() => null);
      if (dupRow?.order_json) {
        const existingOrd = safeParseJson<BusinessOrder | null>(dupRow.order_json, null);
        if (existingOrd) {
          return jsonResp(
            {
              ok: true,
              success: true,
              idempotent: true,
              order: buildPublicCustomerOrderStatusView(existingOrd, currency),
            },
            200,
            cors
          );
        }
      }
    }

    const [cfg, facilities, mergedQrPage] = await Promise.all([
      loadBusinessConfig(db, ownerEmail),
      loadFacilitiesFromD1(db, ownerEmail),
      mergeQrPagesForPublicCatalog(db, ownerEmail, resolved.page),
    ]);
    const catalog = buildPublicCatalogSnapshot({
      cfg,
      facilities,
      qrPage: mergedQrPage,
      activeRoomOrders: [],
    });
    const nowIso = new Date().toISOString();
    const venueType = normalizeVenueTypeFromProfile(bizRow?.business_type);
    const defaultBranch = cfg.branches.find((b) => b.isDefault && b.isActive !== false) || cfg.branches.find((b) => b.isActive !== false);

    const rawCustomerName = String(body?.customerName || '').trim().slice(0, 80);
    const rawCustomerPhone = String(body?.customerPhone || '').trim().slice(0, 32);
    const rawTableNumber = String(body?.tableNumber || '').trim().slice(0, 60);
    const rawRoomNumber = String(body?.roomNumber || '').trim().slice(0, 60);
    const rawDeliveryAddress = String(body?.deliveryAddress || '').trim().slice(0, 160);
    const rawNotes = String(body?.notes || '').trim().slice(0, 400);
    const reqKind: 'menu' | 'room' = body?.orderKind === 'room' || body?.roomBooking ? 'room' : 'menu';

    const orderId = `custord_${Date.now()}_${deps.generateSecureToken(6)}`;
    const todayPrefix = `ORD-${nowIso.slice(0, 10).replace(/-/g, '')}-`;
    const recentNumsRes: any = await db
      .prepare('SELECT order_number FROM orders WHERE LOWER(user_email) = ? AND order_number LIKE ? ORDER BY created_at DESC LIMIT 250')
      .bind(ownerEmail, `${todayPrefix}%`)
      .all()
      .catch(() => ({ results: [] }));
    const existingNums = (recentNumsRes?.results || []).map((r: any) => ({ orderNumber: String(r.order_number || '') }));
    const orderNumber = generateUniqueOrderNumber(existingNums);
    const customerTrackingToken = deps.generateSecureToken(24);

    let finalItems: OrderItem[] = [];
    let roomBooking: BusinessOrder['roomBooking'] = undefined;
    let normalizedOrderType: BusinessOrder['orderType'] = 'dine_in';
    let initialStatus: BusinessOrder['status'] = 'New';
    let branchId = defaultBranch?.id;
    let branchName = defaultBranch?.name;

    if (reqKind === 'room') {
      const rbIn = body?.roomBooking || {};
      const targetRoomId = String(rbIn.roomId || '').trim();
      const targetRoomNum = String(rbIn.roomNumber || rawRoomNumber || '').trim();
      const pubRoom = catalog.rooms.find(
        (rm) =>
          (targetRoomId && rm.id === targetRoomId) ||
          (targetRoomNum && rm.roomNumber.trim().toLowerCase() === targetRoomNum.toLowerCase()) ||
          (targetRoomNum && rm.name.trim().toLowerCase() === targetRoomNum.toLowerCase())
      );
      if (!pubRoom || !pubRoom.isAvailable) {
        return jsonResp({ ok: false, error: 'Selected room is unavailable for customer booking.' }, 400, cors);
      }

      const d1Room = cfg.rooms.find((r) => r.id === pubRoom.id);
      if (d1Room?.branchId) {
        branchId = d1Room.branchId;
        branchName = d1Room.branchName || cfg.branches.find((b) => b.id === d1Room.branchId)?.name || branchName;
      }

      const checkInAt = String(rbIn.checkInAt || nowIso);
      const expectedCheckoutAt = String(
        rbIn.expectedCheckoutAt ||
          new Date(new Date(checkInAt).getTime() + 86400000).toISOString()
      );
      const startMs = new Date(checkInAt).getTime();
      const endMs = new Date(expectedCheckoutAt).getTime();
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        return jsonResp({ ok: false, error: 'Check-out date & time must be after check-in.' }, 400, cors);
      }

      // Check overlapping active bookings for this room
      const activeRoomRows: any = await db
        .prepare(`SELECT id, order_json FROM orders WHERE LOWER(user_email) = ? AND order_kind = 'room' AND status NOT IN ('Checked Out', 'Cancelled', 'No Show')`)
        .bind(ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      for (const r of activeRoomRows?.results || []) {
        const other = safeParseJson<BusinessOrder | null>(r.order_json, null);
        if (!other?.roomBooking) continue;
        const sameRoom =
          other.roomBooking.roomId === pubRoom.id ||
          String(other.roomBooking.roomNumber || '').trim().toLowerCase() === pubRoom.roomNumber.trim().toLowerCase();
        if (sameRoom) {
          const otherStart = other.roomBooking.actualCheckInAt || other.roomBooking.checkInAt;
          const otherEnd = other.roomBooking.actualCheckoutAt || other.roomBooking.expectedCheckoutAt;
          if (intervalsOverlap(checkInAt, expectedCheckoutAt, otherStart, otherEnd)) {
            return jsonResp(
              {
                ok: false,
                conflict: true,
                error: `${pubRoom.name} is already booked during your selected dates (${other.orderNumber}). Please choose another room or time.`,
              },
              409,
              cors
            );
          }
        }
      }

      const stayType: RoomStayType =
        rbIn.stayType === 'short_stay' && pubRoom.shortStayPrice > 0
          ? 'short_stay'
          : rbIn.stayType === 'hourly' && (pubRoom.hourlyPrice || 0) > 0
          ? 'hourly'
          : 'overnight';

      const roomShapeForCharge: BusinessRoom = d1Room || {
        id: pubRoom.id,
        roomNumber: pubRoom.roomNumber,
        name: pubRoom.name,
        roomType: pubRoom.roomType,
        photos: pubRoom.photos,
        overnightPrice: pubRoom.overnightPrice,
        shortStayPrice: pubRoom.shortStayPrice,
        shortStayDurationHours: pubRoom.shortStayDurationHours,
        hourlyPrice: pubRoom.hourlyPrice,
        occupancy: pubRoom.occupancy,
        amenities: pubRoom.amenities,
        isAvailable: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const charge = calculateRoomBookingCharge({
        room: roomShapeForCharge,
        stayType,
        checkInAt,
        expectedCheckoutAt,
      });

      const receptionDept =
        cfg.departments.find((d) => d.isActive !== false && (d.code.includes('reception') || d.name.toLowerCase().includes('reception'))) ||
        cfg.departments.find((d) => d.isActive !== false && d.defaultFallback) ||
        cfg.departments[0];

      roomBooking = {
        roomId: pubRoom.id,
        roomNumber: pubRoom.roomNumber,
        roomName: pubRoom.name,
        roomType: pubRoom.roomType,
        stayType,
        checkInAt,
        expectedCheckoutAt,
        guestsCount: Math.max(1, Math.min(20, Number(rbIn.guestsCount) || 1)),
        pricingRuleApplied: charge.pricingRuleApplied,
        officialRate: charge.officialRate,
        unitsCount: charge.unitsCount,
        totalStayPrice: charge.totalStayPrice,
        additionalRequests: rawNotes || undefined,
      };
      normalizedOrderType = 'room_booking';
      initialStatus = 'Reserved';
      finalItems = [
        {
          id: `${orderId}_room_0`,
          itemName: `${pubRoom.name} (${charge.pricingRuleApplied})`,
          quantity: charge.unitsCount,
          unitName: stayType === 'short_stay' ? 'Stay' : stayType === 'hourly' ? 'Hour' : 'Night',
          unitPrice: roundCurrency(charge.officialRate),
          officialUnitPrice: roundCurrency(charge.officialRate),
          subtotal: roundCurrency(charge.totalStayPrice),
          departmentId: receptionDept?.id || 'dept-reception',
          departmentName: receptionDept?.name || 'Hotel Reception',
          photoUrl: Array.isArray(pubRoom.photos) ? pubRoom.photos.find(Boolean) : undefined,
          isRoomCharge: true,
        },
      ];
    } else {
      const rawItems = Array.isArray(body?.items) ? body.items : [];
      if (rawItems.length === 0 || rawItems.length > 50) {
        return jsonResp({ ok: false, error: 'Select between 1 and 50 available items to place an order.' }, 400, cors);
      }

      const menuMap = new Map(cfg.menuItems.map((m) => [m.id, m]));
      const pubMenuMap = new Map(catalog.menuItems.map((m) => [m.id, m]));
      const serviceMap = new Map(
        facilities
          .filter((f) => f && f.isAvailable !== false)
          .map((f) => [f.id, f])
      );
      const serviceDept =
        cfg.departments.find(
          (d) =>
            d.isActive !== false &&
            (d.code.includes('service') ||
              d.code.includes('facility') ||
              d.code.includes('reception') ||
              d.name.toLowerCase().includes('service') ||
              d.name.toLowerCase().includes('reception'))
        ) ||
        cfg.departments.find((d) => d.isActive !== false && d.defaultFallback) ||
        cfg.departments[0];

      for (let idx = 0; idx < rawItems.length; idx++) {
        const rawIt = rawItems[idx] || {};
        const explicitServiceId = String(rawIt.serviceId || '').trim();
        const lookupId = String(rawIt.menuItemId || rawIt.id || explicitServiceId || '').trim();
        const matchedService =
          (explicitServiceId ? serviceMap.get(explicitServiceId) : undefined) ||
          serviceMap.get(lookupId);

        if (matchedService) {
          const qty = Math.min(99, Math.max(1, Math.round(Number(rawIt.quantity) || 1)));
          const unitPrice = Number(matchedService.price || 0);
          const pricingLabel = String(matchedService.pricingMethod || 'per_person').replace(/_/g, ' ');
          const matchedServicePhoto =
            matchedService.photoUrl ||
            (Array.isArray(matchedService.photos) ? matchedService.photos[0] : undefined) ||
            undefined;
          finalItems.push({
            id: `${orderId}_item_${idx}`,
            menuItemId: matchedService.id,
            unitName: pricingLabel,
            categoryName: 'Services',
            departmentId: serviceDept?.id || 'dept-services',
            departmentName: serviceDept?.name || 'Facilities & Services',
            itemName: `${matchedService.name} (${pricingLabel})`,
            quantity: qty,
            unitPrice: roundCurrency(unitPrice),
            officialUnitPrice: roundCurrency(unitPrice),
            photoUrl: matchedServicePhoto,
            specialInstructions: rawIt.specialInstructions
              ? String(rawIt.specialInstructions).trim().slice(0, 160)
              : undefined,
            subtotal: roundCurrency(qty * unitPrice),
          });
          if (Array.isArray(rawIt.additionalFeeSelections) && Array.isArray(matchedService.additionalFees)) {
            const feeMap = new Map(matchedService.additionalFees.map((af) => [String(af.id), af]));
            rawIt.additionalFeeSelections.forEach((sel: any, selIdx: number) => {
              const selId = String(sel?.id || '').trim();
              const matchedFee = feeMap.get(selId);
              const selQty = Math.min(99, Math.max(0, Math.round(Number(sel?.quantity) || 0)));
              if (!matchedFee || selQty <= 0) return;
              const feeUnitPrice = roundCurrency(Math.max(0, Number(matchedFee.price || 0)));
              finalItems.push({
                id: `${orderId}_item_${idx}_extra_${selIdx}`,
                menuItemId: `${matchedService.id}_extra_${matchedFee.id}`,
                unitName: 'Extra',
                categoryName: 'Services',
                departmentId: serviceDept?.id || 'dept-services',
                departmentName: serviceDept?.name || 'Facilities & Services',
                itemName: `${matchedFee.name} (${matchedService.name} Extra)`,
                quantity: selQty,
                unitPrice: feeUnitPrice,
                officialUnitPrice: feeUnitPrice,
                subtotal: roundCurrency(selQty * feeUnitPrice),
              });
            });
          }
          continue;
        }

        const pubItem = pubMenuMap.get(lookupId);
        if (!pubItem || !pubItem.isAvailable) {
          return jsonResp(
            { ok: false, error: `"${String(rawIt.itemName || 'Selected item')}" is no longer available.` },
            400,
            cors
          );
        }

        const officialMenu = menuMap.get(lookupId);
        let unitPrice = pubItem.hasPromo && pubItem.promoPrice ? Number(pubItem.promoPrice) : Number(pubItem.price || 0);
        let selectedVariantName: string | undefined = undefined;
        let officialVariant: NonNullable<typeof officialMenu>['variants'] extends Array<infer U> ? U | undefined : undefined;
        if (rawIt.variant && Array.isArray(pubItem.variants) && pubItem.variants.length > 0) {
          const vMatch = pubItem.variants.find(
            (v) => v.name.trim().toLowerCase() === String(rawIt.variant).trim().toLowerCase() && v.isAvailable !== false
          );
          if (!vMatch) {
            return jsonResp({ ok: false, error: `Selected option for "${pubItem.name}" is unavailable.` }, 400, cors);
          }
          unitPrice = Number(vMatch.price || 0);
          selectedVariantName = vMatch.name;
          officialVariant = officialMenu?.variants?.find(
            (v) => v.id === vMatch.id || v.name.trim().toLowerCase() === vMatch.name.trim().toLowerCase()
          );
        }

        const resolvedProductId = officialVariant?.linkedProductId || officialMenu?.linkedProductId;
        const resolvedUnitId = officialVariant?.linkedUnitId || officialMenu?.linkedUnitId;
        const resolvedUnitName = officialVariant?.linkedUnitName || officialMenu?.linkedUnitName;
        const resolvedConv = Math.max(
          0.0001,
          Number(officialVariant?.conversionToBase || officialMenu?.conversionToBase || 1) *
            Math.max(0.0001, Number(officialVariant?.stockDeductionQty || 1))
        );
        const resolvedRecipes =
          officialVariant?.recipeIngredients && officialVariant.recipeIngredients.length > 0
            ? officialVariant.recipeIngredients
            : officialMenu?.recipeIngredients;

        const qty = Math.min(99, Math.max(1, Math.round(Number(rawIt.quantity) || 1)));
        const resolvedDept = resolveItemDepartment({
          item: {
            departmentId: officialMenu?.departmentId,
            departmentName: officialMenu?.departmentName || pubItem.departmentName,
            menuItemId: officialMenu?.id || pubItem.id,
            productId: resolvedProductId,
            categoryId: officialMenu?.categoryId || pubItem.categoryId,
            categoryName: officialMenu?.categoryName || pubItem.categoryName,
            itemName: pubItem.name,
            isRoomCharge: false,
          },
          departments: cfg.departments,
          menuCategories: cfg.menuCategories,
          menuItems: cfg.menuItems,
        });

        finalItems.push({
          id: `${orderId}_item_${idx}`,
          menuItemId: pubItem.id,
          productId: resolvedProductId,
          unitId: resolvedUnitId,
          unitName: resolvedUnitName,
          conversionToBase: resolvedConv,
          categoryId: officialMenu?.categoryId || pubItem.categoryId,
          categoryName: pubItem.categoryName,
          departmentId: resolvedDept.departmentId,
          departmentName: resolvedDept.departmentName,
          itemName: pubItem.name,
          quantity: qty,
          unitPrice: roundCurrency(unitPrice),
          officialUnitPrice: roundCurrency(unitPrice),
          variant: selectedVariantName,
          specialInstructions: rawIt.specialInstructions ? String(rawIt.specialInstructions).trim().slice(0, 160) : undefined,
          subtotal: roundCurrency(qty * unitPrice),
          recipeIngredients: resolvedRecipes,
          ...(resolvedDept.unresolvedRouting ? { _unresolvedRouting: true } : {}),
        } as OrderItem & { _unresolvedRouting?: boolean });
      }

      const rawType = String(body?.orderType || '').trim();
      normalizedOrderType =
        rawType === 'takeaway' || rawType === 'delivery' || rawType === 'bar_counter'
          ? (rawType as BusinessOrder['orderType'])
          : 'dine_in';
      initialStatus = 'New';
    }

    let unresolvedRouting = false;
    const tasksByDept = new Map<string, OrderDepartmentTask>();
    for (const it of finalItems as Array<OrderItem & { _unresolvedRouting?: boolean }>) {
      if (it._unresolvedRouting) unresolvedRouting = true;
      delete it._unresolvedRouting;
      const deptId = it.departmentId || 'dept-counter';
      const deptName = it.departmentName || 'Restaurant Counter';
      const prevTask = tasksByDept.get(deptId);
      if (prevTask) {
        prevTask.itemIds.push(it.id);
        prevTask.itemsSnapshot.push(it);
      } else {
        tasksByDept.set(deptId, {
          id: `task_${orderId}_${deptId}`,
          orderId,
          orderNumber,
          departmentId: deptId,
          departmentName: deptName,
          branchId,
          itemIds: [it.id],
          itemsSnapshot: [it],
          status: 'Pending',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    const totals = calculateOrderTotals({
      items: finalItems,
      discountAmount: 0,
      additionalCharges: 0,
      deliveryFee: 0,
      orderType: normalizedOrderType,
      amountPaid: 0,
    });

    const finalOrder: BusinessOrder = {
      id: orderId,
      orderNumber,
      clientRequestId: clientRequestId || undefined,
      orderKind: reqKind,
      orderSource: 'customer_qr',
      qrPageId: pageId,
      qrLabel: rawTableNumber || rawRoomNumber || undefined,
      customerTrackingToken,
      venueType,
      orderType: normalizedOrderType,
      status: initialStatus,
      roomStatus: reqKind === 'room' ? (initialStatus as any) : undefined,
      branchId,
      branchName,
      assignmentMode: 'department_broadcast',
      customerName: rawCustomerName || undefined,
      customerPhone: rawCustomerPhone || undefined,
      tableNumber:
        reqKind === 'menu' && (normalizedOrderType === 'dine_in' || normalizedOrderType === 'bar_counter')
          ? rawTableNumber || rawRoomNumber || undefined
          : undefined,
      roomNumber: reqKind === 'room' ? (roomBooking?.roomNumber || rawRoomNumber || undefined) : undefined,
      deliveryAddress: reqKind === 'menu' && normalizedOrderType === 'delivery' ? rawDeliveryAddress || undefined : undefined,
      staffId: 'customer_qr',
      staffName: rawCustomerName ? `Guest: ${rawCustomerName}` : 'QR Customer',
      items: finalItems,
      departmentTasks: Array.from(tasksByDept.values()),
      roomBooking,
      ...totals,
      notes: rawNotes || undefined,
      stockDeducted: false,
      salesRecorded: false,
      unresolvedRouting,
      version: 1,
      statusHistory: [
        {
          status: initialStatus,
          at: nowIso,
          staffId: 'customer_qr',
          staffName: rawCustomerName ? `Customer (${rawCustomerName})` : 'Customer Self-Order (QR)',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const customerActor: ActorContext = {
      ok: true,
      sessionId: 'public_qr',
      ownerEmail,
      isOwner: false,
      actorId: 'customer_qr',
      actorName: rawCustomerName ? `Customer: ${rawCustomerName}` : 'Customer (QR Self-Order)',
      actorRole: 'Customer',
      branchId: branchId || 'all',
      branchName,
      departmentIds: [],
      permissions: DEFAULT_STAFF_ORDER_PERMISSIONS,
      allowedPages: DEFAULT_WORKER_ALLOWED_PAGES,
      qrPermissions: {
        viewQrSection: false,
        uploadQrPhotosAndItems: false,
        editQrPhotosAndItems: false,
        deleteQrPhotosAndItems: false,
      },
    };

    await appendOrderActivity(
      db,
      ownerEmail,
      finalOrder,
      customerActor,
      'order_created',
      `Customer placed QR self-order #${finalOrder.orderNumber}${rawCustomerName ? ` (${rawCustomerName})` : ''}`,
      { orderNumber: finalOrder.orderNumber, orderSource: 'customer_qr', qrPageId: pageId },
      {
        previousStatus: 'None',
        newStatus: finalOrder.status,
        idempotencyKey: `create:${finalOrder.id}`,
      }
    );

    await upsertOrderToD1(db, deps.executeD1Batch, ownerEmail, finalOrder);
    await syncHotelOrderIntoOwnerBackup(db, ownerEmail, finalOrder);

    await upsertOrderNotificationsForOrder(
      db,
      ownerEmail,
      customerActor,
      finalOrder,
      'order_created',
      {
        previousStatus: 'None',
        unresolvedRouting,
        cfg,
        ctx,
        deps,
      }
    );

    return jsonResp(
      {
        ok: true,
        success: true,
        order: buildPublicCustomerOrderStatusView(finalOrder, currency),
      },
      201,
      cors
    );
  }

  if (path === '/api/public/customer-orders/track' && method === 'POST') {
    if (!db) return jsonResp({ ok: false, error: 'Database not bound on server.' }, 503, cors);
    await ensureHospitalityD1Tables(db, deps.executeD1Batch);
    const body: any = await request.json().catch(() => ({}));
    const refs = Array.isArray(body?.orders) ? body.orders.slice(0, 20) : [];
    const results: PublicCustomerOrderStatusView[] = [];

    for (const ref of refs) {
      const oid = String(ref?.orderId || '').trim();
      const token = String(ref?.trackingToken || '').trim();
      if (!oid || !token) continue;
      const row: any = await db
        .prepare('SELECT user_email, order_json FROM orders WHERE id = ? LIMIT 1')
        .bind(oid)
        .first()
        .catch(() => null);
      if (!row?.order_json) continue;
      const ord = safeParseJson<BusinessOrder | null>(row.order_json, null);
      if (!ord || ord.orderSource !== 'customer_qr') continue;
      if (!constantTimeEqualStr(ord.customerTrackingToken, token)) continue;
      const bizRow: any = await db
        .prepare('SELECT currency FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
        .bind(String(row.user_email || '').toLowerCase().trim())
        .first()
        .catch(() => null);
      results.push(buildPublicCustomerOrderStatusView(ord, bizRow?.currency ? String(bizRow.currency) : undefined));
    }

    return jsonResp({ ok: true, orders: results }, 200, cors);
  }

  if (path.startsWith('/api/public/customer-orders/') && method === 'GET') {
    if (!db) return jsonResp({ ok: false, error: 'Database not bound on server.' }, 503, cors);
    await ensureHospitalityD1Tables(db, deps.executeD1Batch);
    const oid = decodeURIComponent(path.replace('/api/public/customer-orders/', '')).trim();
    const token = String(url.searchParams.get('token') || '').trim();
    if (!oid || !token) {
      return jsonResp({ ok: false, error: 'Order tracking token is required.' }, 403, cors);
    }
    const row: any = await db
      .prepare('SELECT user_email, order_json FROM orders WHERE id = ? LIMIT 1')
      .bind(oid)
      .first()
      .catch(() => null);
    if (!row?.order_json) {
      return jsonResp({ ok: false, error: 'Order not found.' }, 404, cors);
    }
    const ord = safeParseJson<BusinessOrder | null>(row.order_json, null);
    if (!ord || ord.orderSource !== 'customer_qr' || !constantTimeEqualStr(ord.customerTrackingToken, token)) {
      return jsonResp({ ok: false, error: 'Invalid or expired tracking token.' }, 403, cors);
    }
    const bizRow: any = await db
      .prepare('SELECT currency FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(String(row.user_email || '').toLowerCase().trim())
      .first()
      .catch(() => null);
    return jsonResp(
      { ok: true, order: buildPublicCustomerOrderStatusView(ord, bizRow?.currency ? String(bizRow.currency) : undefined) },
      200,
      cors
    );
  }

  // 1. Worker & Assigned Admin Login (Email + Password or PIN)
  if (path === '/api/worker/login' && method === 'POST') {
    if (!db) return jsonResp({ ok: false, error: 'Database not bound on server.' }, 503, cors);
    await ensureHospitalityD1Tables(db, deps.executeD1Batch);
    const body: any = await request.json().catch(() => ({}));
    const email = String(body?.email || '').toLowerCase().trim();
    const password = typeof body?.password === 'string' ? body.password : '';
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    const businessEmail = String(body?.businessEmail || '').toLowerCase().trim();

    if (!email || !email.includes('@')) {
      return jsonResp({ ok: false, error: 'Please enter a valid worker or admin email address.' }, 400, cors);
    }
    if (!password && !pin) {
      return jsonResp({ ok: false, error: 'Password or access PIN is required.' }, 400, cors);
    }

    let staffQuery = `SELECT * FROM staff_directory WHERE LOWER(email) = ?`;
    const staffBinds: any[] = [email];
    if (businessEmail) {
      staffQuery += ` AND LOWER(user_email) = ?`;
      staffBinds.push(businessEmail);
    }
    let adminQuery = `SELECT * FROM admin_members WHERE LOWER(email) = ?`;
    const adminBinds: any[] = [email];
    if (businessEmail) {
      adminQuery += ` AND LOWER(user_email) = ?`;
      adminBinds.push(businessEmail);
    }

    const [staffRowsRes, adminRowsRes, personalUserRow]: any[] = await Promise.all([
      db.prepare(staffQuery).bind(...staffBinds).all().catch(() => ({ results: [] })),
      db.prepare(adminQuery).bind(...adminBinds).all().catch(() => ({ results: [] })),
      db.prepare('SELECT id, email, name, password_hash, password_salt FROM users WHERE LOWER(email) = ? LIMIT 1').bind(email).first().catch(() => null),
    ]);

    const staffMatches = staffRowsRes?.results || [];
    const adminMatches = (adminRowsRes?.results || []).filter(
      (r: any) => String(r?.user_email || '').toLowerCase().trim() !== email
    );

    if (staffMatches.length === 0 && adminMatches.length === 0) {
      return jsonResp({ ok: false, error: 'No staff or admin account found for this email.' }, 401, cors);
    }

    const workspaceMap = new Map<string, { businessEmail: string; workerName: string; role: string; staffRow?: any; adminRow?: any }>();
    for (const sr of staffMatches) {
      const owner = String(sr.user_email || '').toLowerCase().trim();
      if (!owner) continue;
      workspaceMap.set(owner, {
        businessEmail: owner,
        workerName: String(sr.name || 'Staff'),
        role: String(sr.role || 'Worker'),
        staffRow: sr,
      });
    }
    for (const ar of adminMatches) {
      const owner = String(ar.user_email || '').toLowerCase().trim();
      if (!owner) continue;
      const existing = workspaceMap.get(owner);
      if (existing) {
        existing.adminRow = ar;
      } else {
        workspaceMap.set(owner, {
          businessEmail: owner,
          workerName: String(ar.name || 'Admin'),
          role: String(ar.admin_role_name || 'Admin'),
          adminRow: ar,
        });
      }
    }

    const uniqueWorkspaces = Array.from(workspaceMap.values());
    if (uniqueWorkspaces.length > 1 && !businessEmail) {
      return jsonResp(
        {
          ok: false,
          multipleWorkspaces: true,
          workspaces: uniqueWorkspaces.map((w) => ({ businessEmail: w.businessEmail, workerName: w.workerName, role: w.role })),
          error: 'Multiple businesses found for this email. Please enter your business email.',
        },
        409,
        cors
      );
    }

    const chosen = uniqueWorkspaces[0];
    const ownerEmail = chosen.businessEmail;
    const staffRow = chosen.staffRow;
    const adminRow = chosen.adminRow;

    const worker = staffRow ? parseWorkerRow(staffRow) : null;
    if (worker && worker.isActive === false && !adminRow) {
      return jsonResp({ ok: false, error: 'Your worker account is deactivated. Contact your owner or manager.' }, 403, cors);
    }

    const adminRes = await resolveAdminAssignmentForOwner(db, ownerEmail, email, worker?.id);
    if (adminRow && adminRes.deactivated) {
      return jsonResp({ ok: false, error: 'Your admin access is deactivated. Contact your business owner.' }, 403, cors);
    }

    const secretInput = password || pin;
    let credentialOk = false;
    if (staffRow) {
      if (password && staffRow.password_hash && staffRow.password_salt) {
        credentialOk = await deps.verifyPasswordPBKDF2(password, String(staffRow.password_hash), String(staffRow.password_salt));
      } else if (pin && staffRow.pin_hash && staffRow.pin_salt) {
        credentialOk = await deps.verifyPasswordPBKDF2(pin, String(staffRow.pin_hash), String(staffRow.pin_salt));
      } else if (password && staffRow.pin_hash && staffRow.pin_salt) {
        credentialOk = await deps.verifyPasswordPBKDF2(password, String(staffRow.pin_hash), String(staffRow.pin_salt));
      }
    }
    if (!credentialOk && adminRow) {
      if (password && adminRow.password_hash && adminRow.password_salt) {
        credentialOk = await deps.verifyPasswordPBKDF2(password, String(adminRow.password_hash), String(adminRow.password_salt));
      } else if (pin && adminRow.pin_hash && adminRow.pin_salt) {
        credentialOk = await deps.verifyPasswordPBKDF2(pin, String(adminRow.pin_hash), String(adminRow.pin_salt));
      } else if (secretInput && adminRow.pin_hash && adminRow.pin_salt) {
        credentialOk = await deps.verifyPasswordPBKDF2(secretInput, String(adminRow.pin_hash), String(adminRow.pin_salt));
      } else if (secretInput && adminRow.password_hash && adminRow.password_salt) {
        credentialOk = await deps.verifyPasswordPBKDF2(secretInput, String(adminRow.password_hash), String(adminRow.password_salt));
      }
    }
    // If invited admin by email has no separate staff PIN/password configured yet, allow authenticating with their verified personal Brivu account password
    if (!credentialOk && adminRes.found && !adminRes.deactivated && personalUserRow?.password_hash && personalUserRow?.password_salt && secretInput) {
      credentialOk = await deps.verifyPasswordPBKDF2(
        secretInput,
        String(personalUserRow.password_hash),
        String(personalUserRow.password_salt)
      );
    }

    if (!credentialOk) {
      if (adminRes.found && !adminRes.deactivated && !adminRow?.pin_hash && !adminRow?.password_hash && !staffRow?.password_hash && !staffRow?.pin_hash && !personalUserRow?.password_hash) {
        return jsonResp(
          {
            ok: false,
            error: 'No Staff PIN or account password is set for this admin email yet. Sign in with Google or Create Account using this email, or ask the business owner to set a Staff Login PIN/Password.',
          },
          401,
          cors
        );
      }
      return jsonResp({ ok: false, error: 'Invalid email or password/PIN.' }, 401, cors);
    }

    const isAssignedAdmin = Boolean(adminRes.found && !adminRes.deactivated && adminRes.permissions && adminRes.member);
    const rawSessionToken = deps.generateSecureToken(32);
    const tokenHash = await deps.sha256Hex(rawSessionToken);
    const nowMs = Date.now();
    const expiresAt = nowMs + deps.sessionInactivityMs;
    const sessionId = `bsess_${deps.generateSecureToken(12)}`;
    const deviceLabel = deps.parseDeviceLabel(request.headers.get('User-Agent'));
    const nowIso = new Date().toISOString();

    await db
      .prepare(`
        INSERT INTO brivu_sessions (
          id, token_hash, user_id, user_email, worker_id, business_owner_email, branch_id,
          is_worker_session, is_assigned_admin, admin_member_id,
          device_label, created_at, expires_at, last_seen_at, revoked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `)
      .bind(
        sessionId,
        tokenHash,
        email,
        email,
        worker?.id || null,
        ownerEmail,
        (isAssignedAdmin ? adminRes.member?.branchId : worker?.branchId) || null,
        worker ? 1 : 0,
        isAssignedAdmin ? 1 : 0,
        isAssignedAdmin ? adminRes.member!.id : null,
        deviceLabel,
        nowMs,
        expiresAt,
        nowMs
      )
      .run();

    if (worker) {
      await db
        .prepare(`UPDATE staff_directory SET last_login_at = ?, invite_status = 'active', updated_at = ? WHERE id = ? AND LOWER(user_email) = ?`)
        .bind(nowIso, nowIso, worker.id, ownerEmail)
        .run()
        .catch(() => {});
    }

    const bizRow: any = await db
      .prepare('SELECT * FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(ownerEmail)
      .first()
      .catch(() => null);

    const ownerSubPayload = deps.getOwnerSubscription
      ? await deps.getOwnerSubscription(ownerEmail).catch(() => null)
      : null;

    const userPayload = isAssignedAdmin
      ? {
          id: worker ? `worker:${worker.id}` : `admin:${adminRes.member!.id}`,
          email,
          name: adminRes.member!.name || worker?.name || email.split('@')[0],
          provider: worker ? 'worker' : 'admin',
          emailVerified: true,
          syncedToCloudflare: true,
          isWorkerSession: Boolean(worker),
          isAssignedAdmin: true,
          adminMember: adminRes.member,
          adminRole: adminRes.role,
          adminPermissions: adminRes.permissions,
          workerId: worker?.id,
          businessOwnerEmail: ownerEmail,
          workerRole: worker?.role || adminRes.member!.adminRoleName || 'Admin',
          branchId: adminRes.member?.branchId || worker?.branchId || 'all',
          branchName: adminRes.member?.branchName || worker?.branchName,
          departmentIds: worker?.departmentIds || [],
          defaultAttendantId: worker?.defaultAttendantId,
          defaultAttendantName: worker?.defaultAttendantName,
          workerPermissions: buildAdminOrderPermissions(adminRes.permissions!),
          guestPermissions: worker?.guestPermissions,
          allowedPages: buildAdminAllowedPages(adminRes.permissions!),
          qrPermissions: buildAdminQrPermissions(adminRes.permissions!),
          subscriptionStatus: ownerSubPayload?.ownerSubscription?.status,
          subscriptionTier: ownerSubPayload?.ownerSubscription?.tier,
          subscriptionExpiresAt: ownerSubPayload?.ownerSubscription?.expiresAt,
          trialInfo: ownerSubPayload?.ownerTrialInfo || undefined,
          isActive: true,
        }
      : {
          id: `worker:${worker!.id}`,
          email,
          name: worker!.name,
          provider: 'worker',
          emailVerified: true,
          syncedToCloudflare: true,
          isWorkerSession: true,
          isAssignedAdmin: false,
          workerId: worker!.id,
          businessOwnerEmail: ownerEmail,
          workerRole: worker!.role || 'Waiter',
          branchId: worker!.branchId,
          branchName: worker!.branchName,
          departmentIds: worker!.departmentIds || [],
          defaultAttendantId: worker!.defaultAttendantId,
          defaultAttendantName: worker!.defaultAttendantName,
          workerPermissions: worker!.orderPermissions,
          guestPermissions: worker!.guestPermissions,
          allowedPages: worker!.allowedPages || DEFAULT_WORKER_ALLOWED_PAGES,
          qrPermissions: worker!.qrPermissions || resolveWorkerQrPermissions(worker!),
          subscriptionStatus: ownerSubPayload?.ownerSubscription?.status,
          subscriptionTier: ownerSubPayload?.ownerSubscription?.tier,
          subscriptionExpiresAt: ownerSubPayload?.ownerSubscription?.expiresAt,
          trialInfo: ownerSubPayload?.ownerTrialInfo || undefined,
          isActive: true,
        };

    return jsonResp(
      {
        ok: true,
        success: true,
        user: userPayload,
        worker: worker || undefined,
        sessionToken: rawSessionToken,
        sessionId,
        expiresAt,
        businessProfile: bizRow || null,
        ownerSubscription: ownerSubPayload?.ownerSubscription || null,
        ownerTrialInfo: ownerSubPayload?.ownerTrialInfo || null,
        message: isAssignedAdmin
          ? `Signed in as ${userPayload.name} (${adminRes.member!.adminRoleName}).`
          : `Signed in as ${worker!.name} (${worker!.role || 'Worker'}).`,
      },
      200,
      cors
    );
  }

  // 2. Workers & Permissions CRUD (/api/workers, /api/workers/:id, /api/workers/:id/toggle-active)
  if (path === '/api/workers' || path.startsWith('/api/workers/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    if (path === '/api/workers' && method === 'GET') {
      const canFullManage = hasActorPerm(actor, 'manageWorkers');
      const [rowsRes, bizTypeRow]: any[] = await Promise.all([
        db
          .prepare('SELECT * FROM staff_directory WHERE LOWER(user_email) = ? ORDER BY name ASC')
          .bind(actor.ownerEmail)
          .all(),
        db
          .prepare('SELECT business_type FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
          .bind(actor.ownerEmail)
          .first()
          .catch(() => null),
      ]);
      let list = (rowsRes?.results || []).map((r: any) => parseWorkerRow(r, bizTypeRow?.business_type));
      if (!actor.isOwner && actor.branchId && actor.branchId !== 'all') {
        list = list.filter((w: BusinessWorker) => !w.branchId || w.branchId === actor.branchId);
      }
      if (!canFullManage) {
        // Non-managers receive safe roster for order assignment/forwarding without coworkers' salary/NIN/permissions,
        // while keeping the signed-in worker's own permissions & allowedPages intact.
        list = list.map((w: BusinessWorker) => ({
          id: w.id,
          name: w.name,
          phone: '',
          email: w.email,
          salary: 0,
          role: w.role,
          isActive: w.isActive,
          branchId: w.branchId,
          branchName: w.branchName,
          departmentIds: w.departmentIds,
          defaultAttendantId: w.defaultAttendantId,
          defaultAttendantName: w.defaultAttendantName,
          isAttendant: w.isAttendant,
          createdAt: w.createdAt,
          ...(w.id === actor.actorId
            ? {
                orderPermissions: w.orderPermissions,
                guestPermissions: w.guestPermissions,
                allowedPages: w.allowedPages,
                qrPermissions: w.qrPermissions,
              }
            : {}),
        }));
      }
      return jsonResp({ ok: true, success: true, workers: list }, 200, cors);
    }

    if (!hasActorPerm(actor, 'manageWorkers')) {
      return jsonResp({ ok: false, error: 'Permission denied: manageWorkers required.' }, 403, cors);
    }

    if (path === '/api/workers' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const workerInput = body?.worker || body;
      if (!workerInput?.name) {
        return jsonResp({ ok: false, error: 'Worker name is required.' }, 400, cors);
      }
      const nowIso = new Date().toISOString();
      const id = String(workerInput.id || `wrk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      const cleanEmail = workerInput.email ? String(workerInput.email).toLowerCase().trim() : null;
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return jsonResp({ ok: false, error: 'Please enter a valid worker login email address.' }, 400, cors);
      }

      const existing: any = await db
        .prepare('SELECT password_hash, password_salt, pin_hash, pin_salt, order_permissions_json, worker_json FROM staff_directory WHERE id = ? AND LOWER(user_email) = ?')
        .bind(id, actor.ownerEmail)
        .first()
        .catch(() => null);
      const existingWorkerEmbedded = existing ? parseWorkerRow(existing) : null;

      const bizTypeRow: any = await db
        .prepare('SELECT business_type FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
        .bind(actor.ownerEmail)
        .first()
        .catch(() => null);

      const rawReqOrderPerms = workerInput.orderPermissions;
      const requestedOrderPerms: StaffOrderPermissions =
        rawReqOrderPerms && typeof rawReqOrderPerms === 'object' && Object.keys(rawReqOrderPerms).length > 0
          ? rawReqOrderPerms
          : existingWorkerEmbedded?.orderPermissions && Object.keys(existingWorkerEmbedded.orderPermissions).length > 0
          ? existingWorkerEmbedded.orderPermissions
          : getRolePresetPermissions(workerInput.role);
      let effectiveOrderPerms: StaffOrderPermissions = { ...requestedOrderPerms };
      let effectiveAllowedPages = resolveWorkerAllowedPages(workerInput, null, bizTypeRow?.business_type);
      let effectiveQrPerms = resolveWorkerQrPermissions({ ...workerInput, allowedPages: effectiveAllowedPages });

      // Prevent non-owner staff managers from escalating privileges beyond their own permissions/pages
      if (!actor.isOwner) {
        effectiveOrderPerms = { ...requestedOrderPerms };
        (Object.keys(requestedOrderPerms) as OrderPermissionKey[]).forEach((k) => {
          const requestedVal = Boolean(requestedOrderPerms[k]);
          const actorHolds = Boolean(actor.permissions[k]);
          const previouslyHeld = Boolean(existingWorkerEmbedded?.orderPermissions?.[k]);
          (effectiveOrderPerms as any)[k] = requestedVal && (actorHolds || previouslyHeld);
        });
        const nextAllowed = { ...effectiveAllowedPages };
        (Object.keys(effectiveAllowedPages) as Array<keyof WorkerAllowedPages>).forEach((p) => {
          const requestedVal = Boolean(effectiveAllowedPages[p]);
          const actorHolds = Boolean(actor.allowedPages[p]);
          const previouslyHeld = Boolean(existingWorkerEmbedded?.allowedPages?.[p]);
          nextAllowed[p] = requestedVal && (actorHolds || previouslyHeld);
        });
        effectiveAllowedPages = nextAllowed;
        effectiveQrPerms = {
          viewQrSection: Boolean(effectiveQrPerms.viewQrSection) && (Boolean(actor.qrPermissions.viewQrSection) || Boolean(existingWorkerEmbedded?.qrPermissions?.viewQrSection)),
          uploadQrPhotosAndItems: Boolean(effectiveQrPerms.uploadQrPhotosAndItems) && (Boolean(actor.qrPermissions.uploadQrPhotosAndItems) || Boolean(existingWorkerEmbedded?.qrPermissions?.uploadQrPhotosAndItems)),
          editQrPhotosAndItems: Boolean(effectiveQrPerms.editQrPhotosAndItems) && (Boolean(actor.qrPermissions.editQrPhotosAndItems) || Boolean(existingWorkerEmbedded?.qrPermissions?.editQrPhotosAndItems)),
          deleteQrPhotosAndItems: Boolean(effectiveQrPerms.deleteQrPhotosAndItems) && (Boolean(actor.qrPermissions.deleteQrPhotosAndItems) || Boolean(existingWorkerEmbedded?.qrPermissions?.deleteQrPhotosAndItems)),
        };
      }

      const isActive = workerInput.isActive !== false;

      let pwHash: string | null = null;
      let pwSalt: string | null = null;
      if (typeof body?.password === 'string' && body.password.trim().length > 0) {
        const trimmedPw = body.password.trim();
        if (trimmedPw.length < 4) {
          return jsonResp({ ok: false, error: 'Device login password must be at least 4 characters.' }, 400, cors);
        }
        const res = await deps.hashPasswordPBKDF2(trimmedPw);
        pwHash = res.hashHex;
        pwSalt = res.saltHex;
      }

      let pinHash: string | null = null;
      let pinSalt: string | null = null;
      if (typeof body?.pin === 'string' && body.pin.trim().length > 0) {
        const trimmedPin = body.pin.trim();
        if (!/^\d{4,8}$/.test(trimmedPin)) {
          return jsonResp({ ok: false, error: 'Quick Staff PIN must be 4 to 8 digits.' }, 400, cors);
        }
        const res = await deps.hashPasswordPBKDF2(trimmedPin);
        pinHash = res.hashHex;
        pinSalt = res.saltHex;
      }

      const finalPwHash = pwHash || existing?.password_hash || null;
      const finalPwSalt = pwSalt || existing?.password_salt || null;
      const finalPinHash = pinHash || existing?.pin_hash || null;
      const finalPinSalt = pinSalt || existing?.pin_salt || null;

      const orderPerms = effectiveOrderPerms;
      const workerDoc: BusinessWorker = {
        ...workerInput,
        id,
        email: cleanEmail || undefined,
        isActive,
        orderPermissions: orderPerms,
        allowedPages: effectiveAllowedPages,
        qrPermissions: effectiveQrPerms,
        passwordConfigured: Boolean(finalPwHash),
        hasPinConfigured: Boolean(finalPinHash),
        inviteStatus: workerInput.inviteStatus || (isActive ? 'active' : 'deactivated'),
        createdAt: workerInput.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await db
        .prepare(`
          INSERT INTO staff_directory (
            id, user_email, name, role, phone, email, hourly_rate, notes,
            password_hash, password_salt, pin_hash, pin_salt, is_active,
            branch_id, branch_name, department_ids_json, default_attendant_id, default_attendant_name,
            order_permissions_json, guest_permissions_json, is_attendant, invite_status, worker_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            role = excluded.role,
            phone = excluded.phone,
            email = excluded.email,
            hourly_rate = excluded.hourly_rate,
            notes = excluded.notes,
            password_hash = COALESCE(excluded.password_hash, staff_directory.password_hash),
            password_salt = COALESCE(excluded.password_salt, staff_directory.password_salt),
            pin_hash = COALESCE(excluded.pin_hash, staff_directory.pin_hash),
            pin_salt = COALESCE(excluded.pin_salt, staff_directory.pin_salt),
            is_active = excluded.is_active,
            branch_id = excluded.branch_id,
            branch_name = excluded.branch_name,
            department_ids_json = excluded.department_ids_json,
            default_attendant_id = excluded.default_attendant_id,
            default_attendant_name = excluded.default_attendant_name,
            order_permissions_json = excluded.order_permissions_json,
            guest_permissions_json = excluded.guest_permissions_json,
            is_attendant = excluded.is_attendant,
            invite_status = excluded.invite_status,
            worker_json = excluded.worker_json,
            updated_at = excluded.updated_at
        `)
        .bind(
          id,
          actor.ownerEmail,
          workerDoc.name,
          workerDoc.role || 'Waiter',
          workerDoc.phone || '',
          cleanEmail,
          Number(workerDoc.salary || 0),
          workerDoc.notes || null,
          finalPwHash,
          finalPwSalt,
          finalPinHash,
          finalPinSalt,
          isActive ? 1 : 0,
          workerDoc.branchId || null,
          workerDoc.branchName || null,
          JSON.stringify(workerDoc.departmentIds || []),
          workerDoc.defaultAttendantId || null,
          workerDoc.defaultAttendantName || null,
          JSON.stringify(orderPerms),
          JSON.stringify(workerDoc.guestPermissions || {}),
          workerDoc.isAttendant ? 1 : 0,
          workerDoc.inviteStatus || 'active',
          JSON.stringify(workerDoc),
          nowIso
        )
        .run();

      if (!isActive) {
        await db
          .prepare('UPDATE brivu_sessions SET revoked_at = ? WHERE worker_id = ? AND LOWER(business_owner_email) = ?')
          .bind(Date.now(), id, actor.ownerEmail)
          .run()
          .catch(() => {});
      }

      return jsonResp({ ok: true, success: true, worker: workerDoc }, 200, cors);
    }

    const parts = path.replace('/api/workers/', '').split('/').filter(Boolean);
    const workerId = decodeURIComponent(parts[0] || '');
    const subAction = parts[1] || '';

    if (workerId && subAction === 'toggle-active' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const row: any = await db
        .prepare('SELECT * FROM staff_directory WHERE id = ? AND LOWER(user_email) = ?')
        .bind(workerId, actor.ownerEmail)
        .first();
      if (!row) return jsonResp({ ok: false, error: 'Worker not found.' }, 404, cors);
      const current = parseWorkerRow(row);
      const nextActive = typeof body?.isActive === 'boolean' ? body.isActive : current.isActive === false;
      const nowIso = new Date().toISOString();
      const updated: BusinessWorker = {
        ...current,
        isActive: nextActive,
        inviteStatus: nextActive ? 'active' : 'deactivated',
        updatedAt: nowIso,
      };
      await db
        .prepare(`UPDATE staff_directory SET is_active = ?, invite_status = ?, worker_json = ?, updated_at = ? WHERE id = ? AND LOWER(user_email) = ?`)
        .bind(nextActive ? 1 : 0, updated.inviteStatus, JSON.stringify(updated), nowIso, workerId, actor.ownerEmail)
        .run();

      if (!nextActive) {
        await db
          .prepare('UPDATE brivu_sessions SET revoked_at = ? WHERE worker_id = ? AND LOWER(business_owner_email) = ?')
          .bind(Date.now(), workerId, actor.ownerEmail)
          .run()
          .catch(() => {});
      }

      return jsonResp({ ok: true, success: true, worker: updated }, 200, cors);
    }

    if (workerId && !subAction && method === 'DELETE') {
      if (!actor.isOwner && !hasActorPerm(actor, 'deleteStaff')) {
        return jsonResp({ ok: false, error: 'Permission denied: deleteStaff required to delete staff records.' }, 403, cors);
      }
      await db.prepare('DELETE FROM brivu_sessions WHERE worker_id = ? AND LOWER(business_owner_email) = ?').bind(workerId, actor.ownerEmail).run().catch(() => {});
      await db.prepare('DELETE FROM staff_directory WHERE id = ? AND LOWER(user_email) = ?').bind(workerId, actor.ownerEmail).run();
      return jsonResp({ ok: true, success: true, deletedId: workerId }, 200, cors);
    }

    return jsonResp({ ok: false, error: 'Unsupported worker action.' }, 405, cors);
  }

  // 3. Branches CRUD (/api/branches)
  if (path === '/api/branches' || path.startsWith('/api/branches/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    if (path === '/api/branches' && method === 'GET') {
      const rows: any = await db
        .prepare('SELECT id, name, email, is_active, password_hash, branch_json FROM branches WHERE LOWER(user_email) = ? ORDER BY name ASC')
        .bind(actor.ownerEmail)
        .all();
      let branches = (rows?.results || [])
        .map((r: any) => {
          const parsed = safeParseJson<any>(r.branch_json, null);
          if (!parsed) return null;
          return sanitizeBranchDoc({
            ...parsed,
            email: r.email || parsed.email,
            isActive: Number(r.is_active) !== 0 && parsed.isActive !== false,
            hasPassword: Boolean(r.password_hash || parsed.hasPassword),
          });
        })
        .filter(Boolean) as BusinessBranch[];
      if (!actor.isOwner && actor.branchId && actor.branchId !== 'all' && actor.branchId !== 'main') {
        branches = branches.filter((b: BusinessBranch) => b.id === actor.branchId);
      }
      return jsonResp({ ok: true, success: true, branches }, 200, cors);
    }

    if (actor.isBranchAccount) {
      return jsonResp({ ok: false, error: 'Branch accounts cannot create, edit, or delete branches.' }, 403, cors);
    }

    if (!actor.isOwner && !hasActorPerm(actor, 'manageWorkers')) {
      return jsonResp({ ok: false, error: 'Only owners or authorized managers can manage branches.' }, 403, cors);
    }

    if (path === '/api/branches' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const b = body?.branch || body;
      if (!b?.name) return jsonResp({ ok: false, error: 'Branch name is required.' }, 400, cors);
      const rawEmail = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
      if (rawEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          return jsonResp({ ok: false, error: 'Please enter a valid branch email address.' }, 400, cors);
        }
        if (rawEmail === actor.ownerEmail) {
          return jsonResp({ ok: false, error: 'Branch email must be different from the main account email.' }, 400, cors);
        }
      }
      const nowIso = new Date().toISOString();
      const targetId = String(b.id || `br_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const existingRow: any = await db
        .prepare('SELECT id, user_email, email, password_hash, password_salt FROM branches WHERE id = ? LIMIT 1')
        .bind(targetId)
        .first()
        .catch(() => null);
      if (existingRow && String(existingRow.user_email || '').toLowerCase().trim() !== actor.ownerEmail) {
        return jsonResp({ ok: false, error: 'Forbidden: branch belongs to another account.' }, 403, cors);
      }
      if (rawEmail) {
        const dupRow: any = await db
          .prepare('SELECT id FROM branches WHERE LOWER(email) = ? AND LOWER(user_email) = ? AND id != ? LIMIT 1')
          .bind(rawEmail, actor.ownerEmail, targetId)
          .first()
          .catch(() => null);
        if (dupRow) {
          return jsonResp({ ok: false, error: 'Another branch is already using that email address.' }, 409, cors);
        }
      }

      const rawPassword = typeof body?.password === 'string' ? body.password.trim() : '';
      let passwordHash: string | null = existingRow?.password_hash ? String(existingRow.password_hash) : null;
      let passwordSalt: string | null = existingRow?.password_salt ? String(existingRow.password_salt) : null;
      if (rawPassword) {
        if (rawPassword.length < 6) {
          return jsonResp({ ok: false, error: 'Branch login password must be at least 6 characters.' }, 400, cors);
        }
        const hashed = await deps.hashPasswordPBKDF2(rawPassword);
        passwordHash = hashed.hashHex;
        passwordSalt = hashed.saltHex;
      }

      const sanitized = sanitizeBranchDoc({
        ...b,
        id: targetId,
        email: rawEmail || undefined,
        isActive: b.isActive !== false,
        hasPassword: Boolean(passwordHash),
        createdAt: b.createdAt || nowIso,
        updatedAt: nowIso,
      })!;

      await db
        .prepare(`
          INSERT INTO branches (id, user_email, name, code, address, phone, email, password_hash, password_salt, is_default, is_active, branch_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name, code = excluded.code, address = excluded.address, phone = excluded.phone,
            email = excluded.email, password_hash = excluded.password_hash, password_salt = excluded.password_salt,
            is_default = excluded.is_default, is_active = excluded.is_active, branch_json = excluded.branch_json, updated_at = excluded.updated_at
        `)
        .bind(
          sanitized.id,
          actor.ownerEmail,
          sanitized.name,
          sanitized.code || null,
          sanitized.address || null,
          sanitized.phone || null,
          rawEmail || null,
          passwordHash,
          passwordSalt,
          sanitized.isDefault ? 1 : 0,
          sanitized.isActive ? 1 : 0,
          JSON.stringify(sanitized),
          sanitized.createdAt,
          nowIso
        )
        .run();
      return jsonResp({ ok: true, success: true, branch: sanitized }, 200, cors);
    }

    const branchId = decodeURIComponent(path.replace('/api/branches/', '').trim());
    if (branchId && method === 'DELETE') {
      if (actor.isAssignedAdmin && !actor.adminPermissions?.delete) {
        return jsonResp({ ok: false, error: 'Permission denied: admin Delete permission required to delete branches.' }, 403, cors);
      }
      await db.prepare('DELETE FROM brivu_sessions WHERE branch_id = ? AND admin_member_id = ? AND LOWER(business_owner_email) = ?').bind(branchId, `branch:${branchId}`, actor.ownerEmail).run().catch(() => {});
      await db.prepare('DELETE FROM branches WHERE id = ? AND LOWER(user_email) = ?').bind(branchId, actor.ownerEmail).run();
      return jsonResp({ ok: true, success: true, deletedId: branchId }, 200, cors);
    }
  }

  // 4. Departments CRUD (/api/departments)
  if (path === '/api/departments' || path.startsWith('/api/departments/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    const ensureOwnerDepartmentsSeeded = async () => {
      const existingCheck: any = await db
        .prepare('SELECT id FROM departments WHERE LOWER(user_email) = ? LIMIT 1')
        .bind(actor.ownerEmail)
        .first()
        .catch(() => null);
      if (existingCheck) return;
      const nowSeed = new Date().toISOString();
      const defaults = getDefaultDepartments(nowSeed);
      const stmts = defaults.map((defDept) =>
        db
          .prepare(`
            INSERT OR IGNORE INTO departments (id, user_email, name, code, branch_id, default_fallback, is_active, department_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .bind(
            `${actor.ownerEmail}::${defDept.id}`,
            actor.ownerEmail,
            defDept.name,
            defDept.code,
            defDept.branchId || null,
            defDept.defaultFallback ? 1 : 0,
            defDept.isActive ? 1 : 0,
            JSON.stringify(defDept),
            defDept.createdAt,
            defDept.updatedAt
          )
      );
      stmts.push(
        db
          .prepare(`
            INSERT OR IGNORE INTO departments (id, user_email, name, code, branch_id, default_fallback, is_active, department_json, created_at, updated_at)
            VALUES (?, ?, '__seeded__', '__seeded__', NULL, 0, 0, ?, ?, ?)
          `)
          .bind(
            `${actor.ownerEmail}::__depts_seeded__`,
            actor.ownerEmail,
            JSON.stringify({ _seededMarker: true }),
            nowSeed,
            nowSeed
          )
      );
      await deps.executeD1Batch(db, stmts);
    };

    if (path === '/api/departments' && method === 'GET') {
      const cfg = await loadBusinessConfig(db, actor.ownerEmail);
      return jsonResp({ ok: true, success: true, departments: cfg.departments }, 200, cors);
    }

    if (!hasActorPerm(actor, 'manageDepartments')) {
      return jsonResp({ ok: false, error: 'Permission denied: manageDepartments required.' }, 403, cors);
    }

    if (path === '/api/departments' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const d = body?.department || body;
      if (!d?.name || !String(d.name).trim()) {
        return jsonResp({ ok: false, error: 'Department name is required.' }, 400, cors);
      }
      await ensureOwnerDepartmentsSeeded();
      const nowIso = new Date().toISOString();
      const cleanName = String(d.name).trim();
      const cleanId = String(d.id || `dept_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).trim();
      const cleanCode = String(d.code || '').trim() || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const doc: BusinessDepartment = {
        ...d,
        id: cleanId,
        name: cleanName,
        code: cleanCode,
        defaultFallback: Boolean(d.defaultFallback),
        isActive: d.isActive !== false,
        createdAt: d.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const ownerRowsRes: any = await db
        .prepare('SELECT id, department_json FROM departments WHERE LOWER(user_email) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      const ownerRows = ownerRowsRes?.results || [];

      if (doc.defaultFallback) {
        const clearStmts: any[] = [];
        for (const r of ownerRows) {
          const parsed = safeParseJson<any>(r.department_json, null);
          if (!parsed || parsed._seededMarker || parsed.id === doc.id) continue;
          if (parsed.defaultFallback) {
            const cleared = { ...parsed, defaultFallback: false, updatedAt: nowIso };
            clearStmts.push(
              db
                .prepare('UPDATE departments SET default_fallback = 0, department_json = ?, updated_at = ? WHERE id = ? AND LOWER(user_email) = ?')
                .bind(JSON.stringify(cleared), nowIso, r.id, actor.ownerEmail)
            );
          }
        }
        if (clearStmts.length > 0) {
          await deps.executeD1Batch(db, clearStmts);
        }
      }

      const existingOwnerRow = ownerRows.find((r: any) => {
        if (r.id === doc.id || r.id === `${actor.ownerEmail}::${doc.id}`) return true;
        const parsed = safeParseJson<any>(r.department_json, null);
        return parsed && !parsed._seededMarker && parsed.id === doc.id;
      });

      if (existingOwnerRow) {
        await db
          .prepare(`
            UPDATE departments
            SET name = ?, code = ?, branch_id = ?, default_fallback = ?, is_active = ?, department_json = ?, updated_at = ?
            WHERE id = ? AND LOWER(user_email) = ?
          `)
          .bind(
            doc.name,
            doc.code,
            doc.branchId || null,
            doc.defaultFallback ? 1 : 0,
            doc.isActive ? 1 : 0,
            JSON.stringify(doc),
            nowIso,
            existingOwnerRow.id,
            actor.ownerEmail
          )
          .run();
      } else {
        const globalRow: any = await db
          .prepare('SELECT user_email FROM departments WHERE id = ? LIMIT 1')
          .bind(doc.id)
          .first()
          .catch(() => null);
        const targetRowId =
          globalRow && String(globalRow.user_email || '').toLowerCase() !== actor.ownerEmail
            ? `${actor.ownerEmail}::${doc.id}`
            : doc.id;
        await db
          .prepare(`
            INSERT INTO departments (id, user_email, name, code, branch_id, default_fallback, is_active, department_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name = excluded.name, code = excluded.code, branch_id = excluded.branch_id,
              default_fallback = excluded.default_fallback, is_active = excluded.is_active, department_json = excluded.department_json, updated_at = excluded.updated_at
          `)
          .bind(targetRowId, actor.ownerEmail, doc.name, doc.code, doc.branchId || null, doc.defaultFallback ? 1 : 0, doc.isActive ? 1 : 0, JSON.stringify(doc), doc.createdAt, nowIso)
          .run();
      }
      return jsonResp({ ok: true, success: true, department: doc }, 200, cors);
    }

    const deptId = decodeURIComponent(path.replace('/api/departments/', '').trim());
    if (deptId && method === 'DELETE') {
      if (actor.isAssignedAdmin && !actor.adminPermissions?.delete) {
        return jsonResp({ ok: false, error: 'Permission denied: admin Delete permission required to delete departments.' }, 403, cors);
      }
      await ensureOwnerDepartmentsSeeded();
      const ownerRowsRes: any = await db
        .prepare('SELECT id, department_json FROM departments WHERE LOWER(user_email) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      const matchingIds = (ownerRowsRes?.results || [])
        .filter((r: any) => {
          if (r.id === deptId || r.id === `${actor.ownerEmail}::${deptId}`) return true;
          const parsed = safeParseJson<any>(r.department_json, null);
          return parsed && !parsed._seededMarker && parsed.id === deptId;
        })
        .map((r: any) => r.id);

      if (matchingIds.length > 0) {
        const delStmts = matchingIds.map((rowId: string) =>
          db.prepare('DELETE FROM departments WHERE id = ? AND LOWER(user_email) = ?').bind(rowId, actor.ownerEmail)
        );
        await deps.executeD1Batch(db, delStmts);
      } else {
        await db
          .prepare('DELETE FROM departments WHERE (id = ? OR id = ?) AND LOWER(user_email) = ?')
          .bind(deptId, `${actor.ownerEmail}::${deptId}`, actor.ownerEmail)
          .run();
      }

      const catRowsRes: any = await db
        .prepare('SELECT id, category_json FROM menu_categories WHERE LOWER(user_email) = ? AND default_department_id = ?')
        .bind(actor.ownerEmail, deptId)
        .all()
        .catch(() => ({ results: [] }));
      const nowIso = new Date().toISOString();
      const catFixStmts = (catRowsRes?.results || []).map((cr: any) => {
        const parsedCat = safeParseJson<any>(cr.category_json, {});
        const updatedCat = { ...parsedCat, defaultDepartmentId: '', updatedAt: nowIso };
        return db
          .prepare('UPDATE menu_categories SET default_department_id = NULL, category_json = ?, updated_at = ? WHERE id = ? AND LOWER(user_email) = ?')
          .bind(JSON.stringify(updatedCat), nowIso, cr.id, actor.ownerEmail);
      });
      if (catFixStmts.length > 0) {
        await deps.executeD1Batch(db, catFixStmts);
      }

      return jsonResp({ ok: true, success: true, deletedId: deptId }, 200, cors);
    }
  }

  // 5. Menu Management API (/api/menu)
  if (path === '/api/menu' || path.startsWith('/api/menu/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    if (path === '/api/menu' && method === 'GET') {
      const cfg = await loadBusinessConfig(db, actor.ownerEmail);
      const items = !actor.isOwner && actor.branchId && actor.branchId !== 'all'
        ? cfg.menuItems.filter((i) => !i.branchId || i.branchId === actor.branchId)
        : cfg.menuItems;
      return jsonResp({ ok: true, success: true, categories: cfg.menuCategories, items }, 200, cors);
    }

    if (!hasActorPerm(actor, 'manageMenus')) {
      return jsonResp({ ok: false, error: 'Permission denied: manageMenus required.' }, 403, cors);
    }

    const ensureOwnerMenuCategoriesSeeded = async () => {
      const ownerCatRows: any = await db
        .prepare('SELECT id, category_json FROM menu_categories WHERE LOWER(user_email) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      const rows = ownerCatRows?.results || [];
      const hasMarker = rows.some((r: any) => safeParseJson<any>(r.category_json, null)?._seededMarker);
      if (hasMarker) return;

      const existingCatIds = new Set<string>();
      for (const r of rows) {
        const parsed = safeParseJson<any>(r.category_json, null);
        if (parsed?.id) existingCatIds.add(String(parsed.id));
        if (r.id) existingCatIds.add(String(r.id));
      }

      const nowSeed = new Date().toISOString();
      const defaults = getDefaultMenuCategories(nowSeed);
      const stmts: any[] = [];
      for (const defCat of defaults) {
        if (existingCatIds.has(defCat.id) || existingCatIds.has(`${actor.ownerEmail}::${defCat.id}`)) continue;
        stmts.push(
          db
            .prepare(`
              INSERT OR IGNORE INTO menu_categories (id, user_email, name, kind, sort_order, default_department_id, is_active, category_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .bind(
              `${actor.ownerEmail}::${defCat.id}`,
              actor.ownerEmail,
              defCat.name,
              defCat.kind,
              defCat.sortOrder,
              defCat.defaultDepartmentId || null,
              defCat.isActive ? 1 : 0,
              JSON.stringify(defCat),
              defCat.createdAt,
              defCat.updatedAt
            )
        );
      }
      stmts.push(
        db
          .prepare(`
            INSERT OR IGNORE INTO menu_categories (id, user_email, name, kind, sort_order, default_department_id, is_active, category_json, created_at, updated_at)
            VALUES (?, ?, '__seeded__', 'food', 999, NULL, 0, ?, ?, ?)
          `)
          .bind(
            `${actor.ownerEmail}::__mcats_seeded__`,
            actor.ownerEmail,
            JSON.stringify({ _seededMarker: true }),
            nowSeed,
            nowSeed
          )
      );
      await deps.executeD1Batch(db, stmts);
    };

    if (path === '/api/menu/categories' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const c = body?.category || body;
      if (!c?.name) return jsonResp({ ok: false, error: 'Category name is required.' }, 400, cors);
      await ensureOwnerMenuCategoriesSeeded();
      const nowIso = new Date().toISOString();
      const doc: MenuCategory = {
        ...c,
        id: String(c.id || `mcat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        sortOrder: Number(c.sortOrder || 0),
        isActive: c.isActive !== false,
        createdAt: c.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const ownerRowsRes: any = await db
        .prepare('SELECT id, category_json FROM menu_categories WHERE LOWER(user_email) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      const ownerRows = ownerRowsRes?.results || [];
      const existingOwnerRow = ownerRows.find((r: any) => {
        if (r.id === doc.id || r.id === `${actor.ownerEmail}::${doc.id}`) return true;
        const parsed = safeParseJson<any>(r.category_json, null);
        return parsed && !parsed._seededMarker && parsed.id === doc.id;
      });
      if (existingOwnerRow) {
        await db
          .prepare(`
            UPDATE menu_categories
            SET name = ?, kind = ?, sort_order = ?, default_department_id = ?, is_active = ?, category_json = ?, updated_at = ?
            WHERE id = ? AND LOWER(user_email) = ?
          `)
          .bind(
            doc.name,
            doc.kind || 'food',
            doc.sortOrder,
            doc.defaultDepartmentId || null,
            doc.isActive ? 1 : 0,
            JSON.stringify(doc),
            nowIso,
            existingOwnerRow.id,
            actor.ownerEmail
          )
          .run();
      } else {
        const globalRow: any = await db
          .prepare('SELECT user_email FROM menu_categories WHERE id = ? LIMIT 1')
          .bind(doc.id)
          .first()
          .catch(() => null);
        const targetRowId =
          globalRow && String(globalRow.user_email || '').toLowerCase() !== actor.ownerEmail
            ? `${actor.ownerEmail}::${doc.id}`
            : doc.id;
        await db
          .prepare(`
            INSERT INTO menu_categories (id, user_email, name, kind, sort_order, default_department_id, is_active, category_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name = excluded.name, kind = excluded.kind, sort_order = excluded.sort_order,
              default_department_id = excluded.default_department_id, is_active = excluded.is_active,
              category_json = excluded.category_json, updated_at = excluded.updated_at
          `)
          .bind(targetRowId, actor.ownerEmail, doc.name, doc.kind || 'food', doc.sortOrder, doc.defaultDepartmentId || null, doc.isActive ? 1 : 0, JSON.stringify(doc), doc.createdAt, nowIso)
          .run();
      }
      return jsonResp({ ok: true, success: true, category: doc }, 200, cors);
    }

    if (path === '/api/menu/items' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const item = body?.item || body;
      if (!item?.name) return jsonResp({ ok: false, error: 'Menu item name is required.' }, 400, cors);
      if (item.branchId && !canActorAccessBranch(actor, item.branchId)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch write denied.' }, 403, cors);
      }
      const nowIso = new Date().toISOString();
      const doc: MenuItem = {
        ...item,
        id: String(item.id || `mitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        categoryId: String(item.categoryId || 'uncategorized'),
        categoryName: String(item.categoryName || 'General'),
        price: roundCurrency(Math.max(0, Number(item.price) || 0)),
        isAvailable: item.isAvailable !== false,
        createdAt: item.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await db
        .prepare(`
          INSERT INTO menu_items (id, user_email, category_id, category_name, name, price, department_id, branch_id, is_available, item_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            category_id = excluded.category_id, category_name = excluded.category_name, name = excluded.name,
            price = excluded.price, department_id = excluded.department_id, branch_id = excluded.branch_id,
            is_available = excluded.is_available, item_json = excluded.item_json, updated_at = excluded.updated_at
        `)
        .bind(doc.id, actor.ownerEmail, doc.categoryId, doc.categoryName, doc.name, doc.price, doc.departmentId || null, doc.branchId || null, doc.isAvailable ? 1 : 0, JSON.stringify(doc), doc.createdAt, nowIso)
        .run();
      return jsonResp({ ok: true, success: true, item: doc }, 200, cors);
    }

    if (path.startsWith('/api/menu/categories/') && method === 'DELETE') {
      if (actor.isAssignedAdmin && !actor.adminPermissions?.delete) {
        return jsonResp({ ok: false, error: 'Permission denied: admin Delete permission required to delete categories.' }, 403, cors);
      }
      const cid = decodeURIComponent(path.replace('/api/menu/categories/', '').trim());
      await ensureOwnerMenuCategoriesSeeded();
      const ownerRowsRes: any = await db
        .prepare('SELECT id, category_json FROM menu_categories WHERE LOWER(user_email) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      const matchingIds = (ownerRowsRes?.results || [])
        .filter((r: any) => {
          if (r.id === cid || r.id === `${actor.ownerEmail}::${cid}`) return true;
          const parsed = safeParseJson<any>(r.category_json, null);
          return parsed && !parsed._seededMarker && parsed.id === cid;
        })
        .map((r: any) => r.id);
      if (matchingIds.length > 0) {
        const delStmts = matchingIds.map((rowId: string) =>
          db.prepare('DELETE FROM menu_categories WHERE id = ? AND LOWER(user_email) = ?').bind(rowId, actor.ownerEmail)
        );
        await deps.executeD1Batch(db, delStmts);
      } else {
        await db
          .prepare('DELETE FROM menu_categories WHERE (id = ? OR id = ?) AND LOWER(user_email) = ?')
          .bind(cid, `${actor.ownerEmail}::${cid}`, actor.ownerEmail)
          .run();
      }
      await appendOwnerBackupTombstones(db, actor.ownerEmail, {
        arrayKey: 'menuCategories',
        tombstoneKey: 'deletedMenuCategoryIds',
        deletedIds: [cid, ...matchingIds],
      });
      return jsonResp({ ok: true, success: true, deletedId: cid }, 200, cors);
    }

    if (path.startsWith('/api/menu/items/') && method === 'DELETE') {
      if (actor.isAssignedAdmin && !actor.adminPermissions?.delete) {
        return jsonResp({ ok: false, error: 'Permission denied: admin Delete permission required to delete menu items.' }, 403, cors);
      }
      const iid = decodeURIComponent(path.replace('/api/menu/items/', '').trim());
      const existingItemRow: any = await db
        .prepare('SELECT item_json FROM menu_items WHERE id = ? AND LOWER(user_email) = ?')
        .bind(iid, actor.ownerEmail)
        .first()
        .catch(() => null);
      const parsedItem = safeParseJson<any>(existingItemRow?.item_json, null);
      const itemMediaUrls: unknown[] = [];
      if (parsedItem?.photoUrl) itemMediaUrls.push(parsedItem.photoUrl);
      if (parsedItem?.image) itemMediaUrls.push(parsedItem.image);
      await db.prepare('DELETE FROM menu_items WHERE id = ? AND LOWER(user_email) = ?').bind(iid, actor.ownerEmail).run();
      await cleanupDeletedR2Media(db, deps.r2Bucket, itemMediaUrls);
      await appendOwnerBackupTombstones(db, actor.ownerEmail, {
        arrayKey: 'menuItems',
        tombstoneKey: 'deletedMenuItemIds',
        deletedIds: [iid],
      });
      return jsonResp({ ok: true, success: true, deletedId: iid }, 200, cors);
    }
  }

  // 6. Room Management API (/api/rooms)
  if (path === '/api/rooms' || path.startsWith('/api/rooms/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    if (path === '/api/rooms' && method === 'GET') {
      const cfg = await loadBusinessConfig(db, actor.ownerEmail);
      const roomOrdersRows: any = await db
        .prepare(`SELECT order_json FROM orders WHERE LOWER(user_email) = ? AND order_kind = 'room' AND status IN ('Reserved', 'Checked In')`)
        .bind(actor.ownerEmail)
        .all();
      const activeRoomOrders = (roomOrdersRows?.results || [])
        .map((r: any) => safeParseJson<BusinessOrder | null>(r.order_json, null))
        .filter(Boolean) as BusinessOrder[];

      const rooms = (!actor.isOwner && actor.branchId && actor.branchId !== 'all'
        ? cfg.rooms.filter((r) => !r.branchId || r.branchId === actor.branchId)
        : cfg.rooms
      ).map((rm) => {
        const checkedInOrder = activeRoomOrders.find(
          (o) =>
            o.status === 'Checked In' &&
            (o.roomBooking?.roomId === rm.id || o.roomBooking?.roomNumber === rm.roomNumber || o.roomNumber === rm.roomNumber)
        );
        const upcomingReservations = activeRoomOrders.filter(
          (o) =>
            o.status === 'Reserved' &&
            (o.roomBooking?.roomId === rm.id || o.roomBooking?.roomNumber === rm.roomNumber || o.roomNumber === rm.roomNumber)
        );
        return {
          ...rm,
          liveOccupancy: checkedInOrder ? 'Occupied' : upcomingReservations.length > 0 ? 'Reserved' : 'Available',
          currentGuestOrderId: checkedInOrder?.id,
          currentGuestName: checkedInOrder?.customerName,
          upcomingReservationsCount: upcomingReservations.length,
        };
      });
      return jsonResp({ ok: true, success: true, rooms }, 200, cors);
    }

    if (!hasActorPerm(actor, 'manageRooms')) {
      return jsonResp({ ok: false, error: 'Permission denied: manageRooms required.' }, 403, cors);
    }

    if (path === '/api/rooms' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const r = body?.room || body;
      if (!r?.roomNumber && !r?.name) {
        return jsonResp({ ok: false, error: 'Room number or name is required.' }, 400, cors);
      }
      if (r.branchId && !canActorAccessBranch(actor, r.branchId)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch write denied.' }, 403, cors);
      }
      const nowIso = new Date().toISOString();
      const doc: BusinessRoom = {
        ...r,
        id: String(r.id || `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        roomNumber: String(r.roomNumber || r.name).trim(),
        name: String(r.name || `Room ${r.roomNumber}`).trim(),
        roomType: String(r.roomType || 'Standard').trim(),
        overnightPrice: roundCurrency(Math.max(0, Number(r.overnightPrice) || 0)),
        shortStayPrice: roundCurrency(Math.max(0, Number(r.shortStayPrice) || 0)),
        shortStayDurationHours: Math.max(1, Number(r.shortStayDurationHours) || 4),
        hourlyPrice: r.hourlyPrice !== undefined ? roundCurrency(Math.max(0, Number(r.hourlyPrice) || 0)) : undefined,
        photos: Array.isArray(r.photos) ? r.photos : [],
        amenities: Array.isArray(r.amenities) ? r.amenities : [],
        occupancy: String(r.occupancy || '2 Guests'),
        isAvailable: r.isAvailable !== false,
        createdAt: r.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await db
        .prepare(`
          INSERT INTO business_rooms (
            id, user_email, room_number, name, room_type, branch_id, overnight_price, short_stay_price,
            short_stay_hours, hourly_price, is_available, room_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            room_number = excluded.room_number, name = excluded.name, room_type = excluded.room_type,
            branch_id = excluded.branch_id, overnight_price = excluded.overnight_price,
            short_stay_price = excluded.short_stay_price, short_stay_hours = excluded.short_stay_hours,
            hourly_price = excluded.hourly_price, is_available = excluded.is_available,
            room_json = excluded.room_json, updated_at = excluded.updated_at
        `)
        .bind(
          doc.id,
          actor.ownerEmail,
          doc.roomNumber,
          doc.name,
          doc.roomType,
          doc.branchId || null,
          doc.overnightPrice,
          doc.shortStayPrice,
          doc.shortStayDurationHours,
          doc.hourlyPrice || 0,
          doc.isAvailable ? 1 : 0,
          JSON.stringify(doc),
          doc.createdAt,
          nowIso
        )
        .run();
      return jsonResp({ ok: true, success: true, room: doc }, 200, cors);
    }

    const roomId = decodeURIComponent(path.replace('/api/rooms/', '').trim());
    if (roomId && method === 'DELETE') {
      if (actor.isAssignedAdmin && !actor.adminPermissions?.delete) {
        return jsonResp({ ok: false, error: 'Permission denied: admin Delete permission required to delete rooms.' }, 403, cors);
      }
      const relatedRaw = url.searchParams.get('relatedIds') || '';
      const targetIds = new Set<string>(
        [roomId, ...relatedRaw.split(',').map((s) => s.trim()).filter(Boolean)].map((x) => x.toLowerCase())
      );

      // Find all paired business_rooms rows matching by id, linkedQrRoomId, or qrRoomId
      const existingRows: any = await db
        .prepare('SELECT id, room_json FROM business_rooms WHERE LOWER(user_email) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      const rowIdsToDelete: string[] = [roomId];
      const roomMediaUrls: unknown[] = [];
      for (const row of existingRows?.results || []) {
        const parsed = safeParseJson<any>(row?.room_json, null);
        const ids = [row?.id, parsed?.id, parsed?.linkedQrRoomId, parsed?.qrRoomId]
          .map((x) => String(x || '').trim())
          .filter(Boolean);
        if (ids.some((id) => targetIds.has(id.toLowerCase()))) {
          if (parsed?.photoUrl) roomMediaUrls.push(parsed.photoUrl);
          if (parsed?.image) roomMediaUrls.push(parsed.image);
          if (Array.isArray(parsed?.photos)) roomMediaUrls.push(...parsed.photos);
          for (const id of ids) {
            targetIds.add(id.toLowerCase());
            rowIdsToDelete.push(id);
          }
        }
      }

      for (const delId of Array.from(new Set(rowIdsToDelete))) {
        await db.prepare('DELETE FROM business_rooms WHERE id = ? AND LOWER(user_email) = ?').bind(delId, actor.ownerEmail).run();
      }

      // Clean matching single-room pages and roomsQrItems arrays in D1 qr_pages
      const qrRows: any = await db
        .prepare('SELECT id, page_json FROM qr_pages WHERE LOWER(user_email) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      for (const qrRow of qrRows?.results || []) {
        const qId = String(qrRow?.id || '').trim();
        const parsedPage = safeParseJson<any>(qrRow?.page_json, null);
        if (!qId) continue;

        const qIdLower = qId.toLowerCase();
        const isSingleDeletedRoom =
          Array.from(targetIds).some(
            (tid) =>
              qIdLower === tid ||
              qIdLower === `user_${actor.ownerEmail}_room_${tid}`
          ) || (parsedPage?.pageType === 'room' && Array.isArray(parsedPage?.roomsQrItems) && parsedPage.roomsQrItems.some((r: any) => targetIds.has(String(r?.id || '').trim().toLowerCase())));

        if (isSingleDeletedRoom) {
          if (Array.isArray(parsedPage?.roomsQrItems)) {
            for (const rm of parsedPage.roomsQrItems) {
              if (Array.isArray(rm?.photos)) roomMediaUrls.push(...rm.photos);
              if (rm?.photoUrl) roomMediaUrls.push(rm.photoUrl);
            }
          }
          if (parsedPage?.coverImage) roomMediaUrls.push(parsedPage.coverImage);
          await db.prepare('DELETE FROM qr_pages WHERE id = ?').bind(qId).run().catch(() => {});
          continue;
        }

        if (parsedPage && Array.isArray(parsedPage.roomsQrItems)) {
          for (const rm of parsedPage.roomsQrItems) {
            if (rm?.id && targetIds.has(String(rm.id).trim().toLowerCase())) {
              if (Array.isArray(rm?.photos)) roomMediaUrls.push(...rm.photos);
              if (rm?.photoUrl) roomMediaUrls.push(rm.photoUrl);
            }
          }
          const nextRoomsQr = parsedPage.roomsQrItems.filter(
            (r: any) => r && r.id && !targetIds.has(String(r.id).trim().toLowerCase())
          );
          if (nextRoomsQr.length !== parsedPage.roomsQrItems.length) {
            if (parsedPage.pageType === 'rooms_hub' && nextRoomsQr.length === 0) {
              await db.prepare('DELETE FROM qr_pages WHERE id = ?').bind(qId).run().catch(() => {});
            } else {
              const updatedPage = {
                ...parsedPage,
                roomsQrItems: nextRoomsQr,
                menuItems: Array.isArray(parsedPage.menuItems)
                  ? parsedPage.menuItems.filter((mi: any) => {
                      const mid = String(mi?.id || '');
                      if (!mid.startsWith('room-item-')) return true;
                      return !targetIds.has(mid.replace(/^room-item-/, '').trim().toLowerCase());
                    })
                  : parsedPage.menuItems,
              };
              await db
                .prepare('UPDATE qr_pages SET page_json = ?, updated_at = ? WHERE id = ?')
                .bind(JSON.stringify(updatedPage), new Date().toISOString(), qId)
                .run()
                .catch(() => {});
            }
          }
        }
      }

      await cleanupDeletedR2Media(db, deps.r2Bucket, roomMediaUrls);

      // Also persist tombstones into the user's latest cloud backup snapshot (column is backup_data)
      await appendOwnerBackupTombstones(db, actor.ownerEmail, {
        arrayKey: 'businessRooms',
        tombstoneKey: 'deletedRoomIds',
        deletedIds: Array.from(targetIds),
        matchPredicate: (rm, delSet) => {
          const ids = [rm?.id, rm?.linkedQrRoomId, rm?.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
          return ids.some((id) => delSet.has(id));
        },
        extraPrune: (backup, delSet) => {
          if (Array.isArray(backup.roomsQrItems)) {
            backup.roomsQrItems = backup.roomsQrItems.filter((rm: any) => rm?.id && !delSet.has(String(rm.id).trim().toLowerCase()));
          }
          if (Array.isArray(backup.qrHostedPages)) {
            backup.qrHostedPages = backup.qrHostedPages
              .filter((pg: any) => {
                if (!pg) return false;
                const pid = String(pg.id || '').trim().toLowerCase();
                const isSingle = pg.pageType === 'room' || pid.startsWith('room-') || pid.includes('_room_');
                if (!isSingle) return true;
                if (delSet.has(pid)) return false;
                if (Array.isArray(pg.roomsQrItems) && pg.roomsQrItems.some((r: any) => delSet.has(String(r?.id || '').trim().toLowerCase()))) return false;
                return true;
              })
              .map((pg: any) =>
                Array.isArray(pg?.roomsQrItems)
                  ? { ...pg, roomsQrItems: pg.roomsQrItems.filter((r: any) => r?.id && !delSet.has(String(r.id).trim().toLowerCase())) }
                  : pg
              );
          }
        },
      });

      return jsonResp({ ok: true, success: true, deletedId: roomId, deletedIds: Array.from(targetIds) }, 200, cors);
    }
  }

  // 6B. Hotel Facilities & Customer Usage Records (/api/facilities, /api/facility-usages)
  if (path === '/api/facilities' || path.startsWith('/api/facilities/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    if (path === '/api/facilities' && method === 'GET') {
      const canRead =
        actor.isOwner ||
        actor.allowedPages?.services ||
        actor.allowedPages?.report ||
        hasActorPerm(actor, 'viewFacilities') ||
        hasActorPerm(actor, 'manageFacilities') ||
        hasActorPerm(actor, 'recordFacilityUsage');
      if (!canRead) {
        return jsonResp({ ok: false, error: 'Permission denied: services access required.' }, 403, cors);
      }
      const list = await loadFacilitiesFromD1(db, actor.ownerEmail);
      const filtered = list.filter((f) => canActorAccessBranch(actor, f.branchId));
      return jsonResp({ ok: true, success: true, facilities: filtered }, 200, cors);
    }

    if (path === '/api/facilities' && method === 'POST') {
      if (!actor.isOwner && !hasActorPerm(actor, 'manageFacilities')) {
        return jsonResp({ ok: false, error: 'Permission denied: manageFacilities required.' }, 403, cors);
      }
      const body: any = await request.json().catch(() => ({}));
      const raw = body?.facility || body;
      const name = String(raw?.name || '').trim();
      if (!name) {
        return jsonResp({ ok: false, error: 'Facility name is required.' }, 400, cors);
      }
      if (raw?.branchId && !canActorAccessBranch(actor, raw.branchId)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch write denied.' }, 403, cors);
      }
      const validMethods: FacilityPricingMethod[] = ['per_person', 'per_session', 'per_hour'];
      const pricingMethod: FacilityPricingMethod = validMethods.includes(raw?.pricingMethod)
        ? raw.pricingMethod
        : 'per_person';
      const sanitizedAdditionalFees: FacilityAdditionalFee[] = Array.isArray(raw?.additionalFees)
        ? raw.additionalFees
            .map((fee: any, feeIdx: number) => ({
              id: String(fee?.id || `facfee_${Date.now()}_${feeIdx}`).trim(),
              name: String(fee?.name || '').trim().slice(0, 100),
              price: roundCurrency(Math.max(0, Number(fee?.price) || 0)),
            }))
            .filter((fee: FacilityAdditionalFee) => fee.name.length > 0)
        : [];
      const sanitizedPhotos: string[] = Array.isArray(raw?.photos)
        ? Array.from(
            new Set<string>(
              raw.photos.map((p: any) => String(p || '').trim()).filter((p: string) => Boolean(p))
            )
          )
        : raw?.photoUrl && String(raw.photoUrl).trim()
        ? [String(raw.photoUrl).trim()]
        : [];
      const nowIso = new Date().toISOString();
      const doc: HotelFacility = {
        id: String(raw.id || `fac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        name,
        presetKey: raw.presetKey || 'custom',
        description: String(raw.description || '').trim() || undefined,
        price: roundCurrency(Math.max(0, Number(raw.price) || 0)),
        pricingMethod,
        additionalFees: sanitizedAdditionalFees,
        photos: sanitizedPhotos,
        photoUrl: sanitizedPhotos[0] || undefined,
        isAvailable: raw.isAvailable !== false,
        assignedWorkerIds: Array.isArray(raw.assignedWorkerIds) ? raw.assignedWorkerIds.map(String) : [],
        assignedWorkerNames: Array.isArray(raw.assignedWorkerNames) ? raw.assignedWorkerNames.map(String) : [],
        branchId: raw.branchId ? String(raw.branchId) : undefined,
        branchName: raw.branchName ? String(raw.branchName) : undefined,
        createdByWorkerId: raw.createdByWorkerId || actor.actorId,
        createdByName: raw.createdByName || actor.actorName,
        createdAt: raw.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await db
        .prepare(`
          INSERT INTO hotel_facilities (
            id, user_email, name, preset_key, pricing_method, price, is_available,
            branch_id, facility_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name, preset_key = excluded.preset_key, pricing_method = excluded.pricing_method,
            price = excluded.price, is_available = excluded.is_available, branch_id = excluded.branch_id,
            facility_json = excluded.facility_json, updated_at = excluded.updated_at
        `)
        .bind(
          doc.id,
          actor.ownerEmail,
          doc.name,
          doc.presetKey || 'custom',
          doc.pricingMethod,
          doc.price,
          doc.isAvailable ? 1 : 0,
          doc.branchId || null,
          JSON.stringify(doc),
          doc.createdAt,
          nowIso
        )
        .run();
      return jsonResp({ ok: true, success: true, facility: doc }, 200, cors);
    }

    const facId = decodeURIComponent(path.replace('/api/facilities/', '').trim());
    if (facId && method === 'DELETE') {
      if (!actor.isOwner && !hasActorPerm(actor, 'deleteFacilities')) {
        return jsonResp({ ok: false, error: 'Permission denied: deleteFacilities required.' }, 403, cors);
      }
      const existingRow: any = await db
        .prepare('SELECT branch_id FROM hotel_facilities WHERE id = ? AND LOWER(user_email) = ?')
        .bind(facId, actor.ownerEmail)
        .first()
        .catch(() => null);
      if (existingRow && !canActorAccessBranch(actor, existingRow.branch_id)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch delete denied.' }, 403, cors);
      }
      await db.prepare('DELETE FROM hotel_facilities WHERE id = ? AND LOWER(user_email) = ?').bind(facId, actor.ownerEmail).run();
      await appendOwnerBackupTombstones(db, actor.ownerEmail, {
        arrayKey: 'hotelFacilities',
        tombstoneKey: 'deletedFacilityIds',
        deletedIds: [facId],
      });
      return jsonResp({ ok: true, success: true, deletedId: facId }, 200, cors);
    }
  }

  if (path === '/api/facility-usages' || path.startsWith('/api/facility-usages/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    if (path === '/api/facility-usages' && method === 'GET') {
      const canRead =
        actor.isOwner ||
        actor.allowedPages?.services ||
        actor.allowedPages?.report ||
        actor.allowedPages?.sales ||
        actor.allowedPages?.debts ||
        hasActorPerm(actor, 'viewFacilities') ||
        hasActorPerm(actor, 'recordFacilityUsage') ||
        hasActorPerm(actor, 'manageFacilities');
      if (!canRead) {
        return jsonResp({ ok: false, error: 'Permission denied: services access required.' }, 403, cors);
      }
      const facFilter = url.searchParams.get('facilityId')?.trim() || '';
      const allUsages = await loadFacilityUsagesFromD1(db, actor.ownerEmail);
      const filtered = allUsages.filter((u) => {
        if (!canActorAccessBranch(actor, u.branchId)) return false;
        if (facFilter && u.facilityId !== facFilter) return false;
        return true;
      });
      return jsonResp({ ok: true, success: true, usages: filtered }, 200, cors);
    }

    if (path === '/api/facility-usages' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const raw = body?.usage || body;
      const usageId = String(raw?.id || `fusage_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const facilityId = String(raw?.facilityId || '').trim();
      const customerName = String(raw?.customerName || '').trim();
      if (!facilityId || !customerName) {
        return jsonResp({ ok: false, error: 'facilityId and customerName are required.' }, 400, cors);
      }

      const existingRow: any = await db
        .prepare('SELECT branch_id, usage_json FROM facility_usages WHERE id = ? AND LOWER(user_email) = ?')
        .bind(usageId, actor.ownerEmail)
        .first()
        .catch(() => null);

      const existingDoc = existingRow?.usage_json
        ? safeParseJson<FacilityUsageRecord | null>(existingRow.usage_json, null)
        : null;

      if (existingRow && !canActorAccessBranch(actor, existingRow.branch_id || existingDoc?.branchId)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch write denied.' }, 403, cors);
      }
      if (raw?.branchId && !canActorAccessBranch(actor, raw.branchId)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch write denied.' }, 403, cors);
      }

      if (existingDoc) {
        if (existingDoc.paymentStatus === 'paid') {
          const canEditPaid =
            actor.isOwner ||
            hasActorPerm(actor, 'editFacilityPayments') ||
            hasActorPerm(actor, 'confirmPaymentVerification');
          if (!canEditPaid) {
            return jsonResp(
              { ok: false, error: 'Permission denied: cannot modify completed/paid facility usage records.' },
              403,
              cors
            );
          }
        } else {
          const canEditOpen =
            actor.isOwner ||
            hasActorPerm(actor, 'recordFacilityUsage') ||
            hasActorPerm(actor, 'editFacilityPayments') ||
            hasActorPerm(actor, 'manageFacilities');
          if (!canEditOpen) {
            return jsonResp({ ok: false, error: 'Permission denied: cannot update facility usage.' }, 403, cors);
          }
        }
      } else {
        const canCreate =
          actor.isOwner ||
          hasActorPerm(actor, 'recordFacilityUsage') ||
          hasActorPerm(actor, 'manageFacilities');
        if (!canCreate) {
          return jsonResp({ ok: false, error: 'Permission denied: recordFacilityUsage required.' }, 403, cors);
        }
      }

      const facilityRow: any = await db
        .prepare('SELECT facility_json, price, name, pricing_method FROM hotel_facilities WHERE id = ? AND LOWER(user_email) = ?')
        .bind(facilityId, actor.ownerEmail)
        .first()
        .catch(() => null);
      const facilityDoc = facilityRow?.facility_json
        ? safeParseJson<HotelFacility | null>(facilityRow.facility_json, null)
        : null;

      const canOverridePrice = actor.isOwner || hasActorPerm(actor, 'overridePrices');
      const unitsCount = Math.max(0.5, Number(raw.unitsCount) || 1);
      const officialPrice = facilityDoc ? Number(facilityDoc.price || 0) : Number(facilityRow?.price || raw.unitPrice || 0);
      const unitPrice = canOverridePrice
        ? roundCurrency(Math.max(0, Number(raw.unitPrice ?? officialPrice) || 0))
        : roundCurrency(Math.max(0, officialPrice));
      const officialFeeMap = new Map<string, FacilityAdditionalFee>(
        (Array.isArray(facilityDoc?.additionalFees) ? facilityDoc.additionalFees : []).map((af) => [
          String(af.id),
          af,
        ])
      );
      const rawSelectedFees = Array.isArray(raw.selectedAdditionalFees)
        ? raw.selectedAdditionalFees
        : Array.isArray(existingDoc?.selectedAdditionalFees)
        ? existingDoc.selectedAdditionalFees
        : [];
      const selectedAdditionalFees: FacilitySelectedAdditionalFee[] = rawSelectedFees
        .map((sel: any, selIdx: number) => {
          const selId = String(sel?.id || `extra_${Date.now()}_${selIdx}`).trim();
          const officialFee = officialFeeMap.get(selId);
          const qty = Math.min(99, Math.max(0, Math.round(Number(sel?.quantity) || 0)));
          const feeName = String(officialFee?.name || sel?.name || '').trim().slice(0, 100);
          const requestedUnit = Number(sel?.unitPrice);
          const feeUnitPrice = officialFee
            ? canOverridePrice && Number.isFinite(requestedUnit) && requestedUnit >= 0
              ? roundCurrency(requestedUnit)
              : roundCurrency(Math.max(0, Number(officialFee.price) || 0))
            : roundCurrency(Math.max(0, Number.isFinite(requestedUnit) ? requestedUnit : 0));
          return {
            id: selId,
            name: feeName,
            unitPrice: feeUnitPrice,
            quantity: qty,
            subtotal: roundCurrency(feeUnitPrice * qty),
          };
        })
        .filter((f: FacilitySelectedAdditionalFee) => f.name.length > 0 && f.quantity > 0);
      const additionalFeesTotal = roundCurrency(
        selectedAdditionalFees.reduce((sum, f) => sum + Number(f.subtotal || 0), 0)
      );
      const totalAmount = roundCurrency(unitPrice * unitsCount + additionalFeesTotal);

      const validStatuses: FacilityPaymentStatus[] = ['paid', 'unpaid', 'partial'];
      const requestedStatus: FacilityPaymentStatus = validStatuses.includes(raw.paymentStatus)
        ? raw.paymentStatus
        : 'unpaid';
      let amountPaid = 0;
      let paymentStatus: FacilityPaymentStatus = requestedStatus;
      if (requestedStatus === 'paid') {
        amountPaid = totalAmount;
      } else if (requestedStatus === 'partial') {
        amountPaid = roundCurrency(Math.max(0, Math.min(totalAmount, Number(raw.amountPaid) || 0)));
        if (totalAmount > 0 && amountPaid >= totalAmount) {
          paymentStatus = 'paid';
          amountPaid = totalAmount;
        } else if (amountPaid <= 0) {
          paymentStatus = 'unpaid';
          amountPaid = 0;
        }
      }
      const nowIso = new Date().toISOString();
      const usageDate = String(raw.usageDate || nowIso.slice(0, 10));
      const usageTime = String(raw.usageTime || '12:00');
      const usedAt = String(raw.usedAt || `${usageDate}T${usageTime}:00`);

      const history: FacilityActivityEntry[] = Array.isArray(raw.activityHistory)
        ? raw.activityHistory
        : existingDoc?.activityHistory || [];

      const doc: FacilityUsageRecord = {
        ...existingDoc,
        ...raw,
        id: usageId,
        facilityId,
        facilityName: String(raw.facilityName || facilityDoc?.name || facilityRow?.name || 'Facility Service').trim(),
        pricingMethod: (facilityDoc?.pricingMethod || raw.pricingMethod || 'per_person') as FacilityPricingMethod,
        unitPrice,
        unitsCount,
        selectedAdditionalFees,
        additionalFeesTotal,
        totalAmount,
        customerType: raw.customerType === 'resident' ? 'resident' : 'external',
        customerId: raw.customerId ? String(raw.customerId) : undefined,
        customerName,
        customerPhone: raw.customerPhone ? String(raw.customerPhone) : undefined,
        roomNumber: raw.roomNumber ? String(raw.roomNumber) : undefined,
        guestVisitId: raw.guestVisitId ? String(raw.guestVisitId) : undefined,
        usageDate,
        usageTime,
        usedAt,
        assignedWorkerId: raw.assignedWorkerId ? String(raw.assignedWorkerId) : undefined,
        assignedWorkerName: raw.assignedWorkerName ? String(raw.assignedWorkerName) : undefined,
        registeredByWorkerId: existingDoc?.registeredByWorkerId || raw.registeredByWorkerId || actor.actorId,
        registeredByName: existingDoc?.registeredByName || raw.registeredByName || actor.actorName,
        paymentProcessedByWorkerId:
          amountPaid > 0
            ? raw.paymentProcessedByWorkerId || actor.actorId
            : existingDoc?.paymentProcessedByWorkerId,
        paymentProcessedByName:
          amountPaid > 0
            ? raw.paymentProcessedByName || actor.actorName
            : existingDoc?.paymentProcessedByName,
        paymentStatus,
        paymentMethod: amountPaid > 0 ? String(raw.paymentMethod || 'Cash') : undefined,
        amountPaid,
        paidAt: paymentStatus === 'paid' ? existingDoc?.paidAt || raw.paidAt || nowIso : undefined,
        salesRecorded: paymentStatus === 'paid',
        salesTransactionId: paymentStatus === 'paid' ? raw.salesTransactionId || existingDoc?.salesTransactionId : undefined,
        debtId: paymentStatus === 'paid' ? undefined : raw.debtId || existingDoc?.debtId,
        notes: raw.notes ? String(raw.notes).trim() : undefined,
        branchId: raw.branchId ? String(raw.branchId) : existingDoc?.branchId,
        branchName: raw.branchName ? String(raw.branchName) : existingDoc?.branchName,
        activityHistory: history,
        createdAt: existingDoc?.createdAt || raw.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await db
        .prepare(`
          INSERT INTO facility_usages (
            id, user_email, facility_id, facility_name, customer_name, customer_type,
            payment_status, total_amount, amount_paid, usage_date, used_at,
            assigned_worker_id, registered_by_worker_id, branch_id, usage_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            facility_id = excluded.facility_id, facility_name = excluded.facility_name,
            customer_name = excluded.customer_name, customer_type = excluded.customer_type,
            payment_status = excluded.payment_status, total_amount = excluded.total_amount,
            amount_paid = excluded.amount_paid, usage_date = excluded.usage_date,
            used_at = excluded.used_at, assigned_worker_id = excluded.assigned_worker_id,
            branch_id = excluded.branch_id, usage_json = excluded.usage_json, updated_at = excluded.updated_at
        `)
        .bind(
          doc.id,
          actor.ownerEmail,
          doc.facilityId,
          doc.facilityName,
          doc.customerName,
          doc.customerType,
          doc.paymentStatus,
          doc.totalAmount,
          doc.amountPaid,
          doc.usageDate,
          doc.usedAt,
          doc.assignedWorkerId || null,
          doc.registeredByWorkerId || null,
          doc.branchId || null,
          JSON.stringify(doc),
          doc.createdAt,
          nowIso
        )
        .run();
      return jsonResp({ ok: true, success: true, usage: doc }, 200, cors);
    }

    const usageId = decodeURIComponent(path.replace('/api/facility-usages/', '').trim());
    if (usageId && method === 'DELETE') {
      if (!actor.isOwner && !hasActorPerm(actor, 'deleteFacilities')) {
        return jsonResp({ ok: false, error: 'Permission denied: deleteFacilities required.' }, 403, cors);
      }
      const existingRow: any = await db
        .prepare('SELECT branch_id FROM facility_usages WHERE id = ? AND LOWER(user_email) = ?')
        .bind(usageId, actor.ownerEmail)
        .first()
        .catch(() => null);
      if (existingRow && !canActorAccessBranch(actor, existingRow.branch_id)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch delete denied.' }, 403, cors);
      }
      await db.prepare('DELETE FROM facility_usages WHERE id = ? AND LOWER(user_email) = ?').bind(usageId, actor.ownerEmail).run();
      await appendOwnerBackupTombstones(db, actor.ownerEmail, {
        arrayKey: 'facilityUsages',
        tombstoneKey: 'deletedFacilityUsageIds',
        deletedIds: [usageId],
      });
      return jsonResp({ ok: true, success: true, deletedId: usageId }, 200, cors);
    }
  }

  // 7. Live Sync, Read/Unread Sync, Push Token Registration & Notification Export
  if (path === '/api/notifications/push-token' && method === 'POST') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);
    const body: any = await request.json().catch(() => ({}));
    const deviceId = String(body?.deviceId || '').trim();
    const token = String(body?.token || '').trim();
    const platform = String(body?.platform || 'web').trim().slice(0, 24);
    const deviceLabel = String(body?.deviceLabel || deps.parseDeviceLabel(request.headers.get('User-Agent'))).slice(0, 120);
    if (!deviceId || !token) {
      return jsonResp({ ok: false, error: 'deviceId and token are required.' }, 400, cors);
    }
    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO push_device_tokens (device_id, user_email, actor_id, branch_id, token, platform, device_label, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(device_id) DO UPDATE SET
           user_email = excluded.user_email,
           actor_id = excluded.actor_id,
           branch_id = excluded.branch_id,
           token = excluded.token,
           platform = excluded.platform,
           device_label = excluded.device_label,
           enabled = 1,
           updated_at = excluded.updated_at`
      )
      .bind(deviceId, actor.ownerEmail, actor.actorId, actor.branchId || null, token, platform, deviceLabel, nowIso, nowIso)
      .run()
      .catch(() => {});
    return jsonResp({ ok: true, success: true }, 200, cors);
  }

  if (path === '/api/notifications/push-token/disable' && method === 'POST') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);
    const body: any = await request.json().catch(() => ({}));
    const deviceId = String(body?.deviceId || '').trim();
    if (deviceId) {
      await db
        .prepare(`UPDATE push_device_tokens SET enabled = 0, updated_at = ? WHERE device_id = ? AND LOWER(user_email) = ? AND actor_id = ?`)
        .bind(new Date().toISOString(), deviceId, actor.ownerEmail, actor.actorId)
        .run()
        .catch(() => {});
    }
    return jsonResp({ ok: true, success: true }, 200, cors);
  }

  if (path === '/api/notifications/export' && method === 'GET') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    const canExport =
      actor.isOwner ||
      hasActorPerm(actor, 'viewReports') ||
      hasActorPerm(actor, 'manageWorkers') ||
      hasActorPerm(actor, 'viewAllOrders');
    if (!canExport) {
      return jsonResp({ ok: false, error: 'Permission denied: administrator or manager report access required to export notification history.' }, 403, cors);
    }

    const fromParam = (url.searchParams.get('from') || '').trim();
    const toParam = (url.searchParams.get('to') || '').trim();
    const branchFilter = (url.searchParams.get('branchId') || '').trim();

    if (branchFilter && branchFilter !== 'all' && !canActorAccessBranch(actor, branchFilter)) {
      return jsonResp({ ok: false, error: 'Forbidden: cross-branch notification export denied.' }, 403, cors);
    }

    const { fromUtcIso, toUtcIso } = getKampalaDateRangeUtcBounds(fromParam, toParam);
    const bizRow: any = await db
      .prepare('SELECT business_name FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(actor.ownerEmail)
      .first()
      .catch(() => null);
    const businessName = String(bizRow?.business_name || 'Briivu Business').trim();

    let sql = `SELECT * FROM order_notifications WHERE LOWER(user_email) = ?`;
    const binds: any[] = [actor.ownerEmail];

    if (branchFilter && branchFilter !== 'all') {
      sql += ` AND branch_id = ?`;
      binds.push(branchFilter);
    } else if (!actor.isOwner && actor.branchId && actor.branchId !== 'all') {
      sql += ` AND (branch_id = ? OR branch_id IS NULL OR branch_id = '')`;
      binds.push(actor.branchId);
    }
    if (fromUtcIso) {
      sql += ` AND COALESCE(NULLIF(updated_at, ''), created_at) >= ?`;
      binds.push(fromUtcIso);
    }
    if (toUtcIso) {
      sql += ` AND COALESCE(NULLIF(updated_at, ''), created_at) <= ?`;
      binds.push(toUtcIso);
    }

    sql += ` ORDER BY COALESCE(NULLIF(updated_at, ''), created_at) DESC LIMIT 1000`;
    const rowsRes: any = await db.prepare(sql).bind(...binds).all().catch(() => ({ results: [] }));
    const records: OrderNotificationItem[] = [];

    for (const r of rowsRes?.results || []) {
      const parsed = safeParseJson<OrderNotificationItem | null>(r.notification_json, null);
      const branchIdVal = r.branch_id || parsed?.branchId || undefined;
      if (!canActorAccessBranch(actor, branchIdVal)) continue;

      const isRead = Number(r.is_read) === 1 || Boolean(parsed?.isRead);
      records.push({
        ...(parsed || ({} as any)),
        id: String(r.id),
        orderId: String(r.order_id || parsed?.orderId || ''),
        orderNumber: String(r.order_number || parsed?.orderNumber || ''),
        eventType: (r.event_type || parsed?.eventType || 'order_created') as any,
        orderStatus: r.order_status || parsed?.orderStatus || undefined,
        previousStatus: r.previous_status || parsed?.previousStatus || undefined,
        title: String(r.title || parsed?.title || ''),
        message: String(r.message || parsed?.message || ''),
        recipientId: r.recipient_id || parsed?.recipientId || undefined,
        recipientName: r.recipient_name || parsed?.recipientName || undefined,
        recipientRole: r.recipient_role || parsed?.recipientRole || undefined,
        branchId: branchIdVal,
        branchName: r.branch_name || parsed?.branchName || undefined,
        businessName: parsed?.businessName || businessName,
        isRead,
        readAt: r.read_at || parsed?.readAt || undefined,
        readByActorIds: parsed?.readByActorIds || (isRead && r.recipient_id ? [String(r.recipient_id)] : []),
        createdAt: String(r.created_at || parsed?.createdAt || ''),
        updatedAt: String(r.updated_at || parsed?.updatedAt || r.created_at || ''),
      });
    }

    return jsonResp(
      {
        ok: true,
        success: true,
        businessName,
        branchScope: branchFilter && branchFilter !== 'all' ? branchFilter : actor.branchName || actor.branchId || 'all',
        exportedBy: actor.actorName,
        timeZone: 'Africa/Kampala',
        notifications: records,
      },
      200,
      cors
    );
  }

  if (path === '/api/notifications/read' && method === 'POST') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);
    const body: any = await request.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body?.notificationIds) ? body.notificationIds.map(String) : [];
    const nowIso = new Date().toISOString();

    for (const nid of ids) {
      const row: any = await db
        .prepare(
          `SELECT id, recipient_id, branch_id, notification_json
           FROM order_notifications
           WHERE id = ? AND LOWER(user_email) = ?`
        )
        .bind(nid, actor.ownerEmail)
        .first()
        .catch(() => null);
      if (!row) continue;
      if (row.recipient_id && row.recipient_id !== actor.actorId && !actor.isOwner) continue;
      if (!canActorAccessBranch(actor, row.branch_id)) continue;

      const parsed = safeParseJson<OrderNotificationItem | null>(row.notification_json, null);
      const readBy = new Set(parsed?.readByActorIds || []);
      readBy.add(actor.actorId);
      const nextJson: OrderNotificationItem | null = parsed
        ? {
            ...parsed,
            isRead: true,
            readAt: nowIso,
            readByActorIds: Array.from(readBy),
            updatedAt: nowIso,
          }
        : null;

      await db
        .prepare(
          `UPDATE order_notifications
           SET is_read = 1, read_at = ?, updated_at = ?, notification_json = COALESCE(?, notification_json)
           WHERE id = ? AND LOWER(user_email) = ?`
        )
        .bind(nowIso, nowIso, nextJson ? JSON.stringify(nextJson) : null, nid, actor.ownerEmail)
        .run()
        .catch(() => {});
    }
    return jsonResp({ ok: true, success: true, readAt: nowIso }, 200, cors);
  }

  if (path === '/api/orders/live' && method === 'GET') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);
    const since = (url.searchParams.get('since') || '').trim();
    const serverTime = new Date().toISOString();
    const kampalaMonthStart = getKampalaMonthStartUtcIso();

    let orderSql = 'SELECT order_json FROM orders WHERE LOWER(user_email) = ?';
    const orderBinds: any[] = [actor.ownerEmail];
    if (since) {
      orderSql += ' AND updated_at > ?';
      orderBinds.push(since);
    }
    orderSql += ' ORDER BY updated_at DESC LIMIT 250';
    const ordRows: any = await db.prepare(orderSql).bind(...orderBinds).all();
    const visibleOrders = (ordRows?.results || [])
      .map((r: any) => safeParseJson<BusinessOrder | null>(r.order_json, null))
      .filter((o: BusinessOrder | null): o is BusinessOrder => Boolean(o && canActorSeeOrder(actor, o)));

    let notifSql = `SELECT * FROM order_notifications WHERE LOWER(user_email) = ? AND COALESCE(NULLIF(updated_at, ''), created_at) >= ?`;
    const notifBinds: any[] = [actor.ownerEmail, kampalaMonthStart];
    if (since) {
      notifSql += ` AND COALESCE(NULLIF(updated_at, ''), created_at) > ?`;
      notifBinds.push(since);
    }
    notifSql += ` ORDER BY COALESCE(NULLIF(updated_at, ''), created_at) DESC LIMIT 120`;
    const notifRows: any = await db.prepare(notifSql).bind(...notifBinds).all();
    const notifications = (notifRows?.results || [])
      .map((r: any) => {
        const parsed = safeParseJson<OrderNotificationItem | null>(r.notification_json, null);
        if (!parsed) return null;
        return {
          ...parsed,
          id: String(r.id || parsed.id),
          recipientId: r.recipient_id || parsed.recipientId,
          orderStatus: r.order_status || parsed.orderStatus,
          isRead: r.is_read !== undefined && r.is_read !== null ? Number(r.is_read) === 1 : Boolean(parsed.isRead),
          readAt: r.read_at || parsed.readAt,
          updatedAt: r.updated_at || parsed.updatedAt || r.created_at || parsed.createdAt,
        } as OrderNotificationItem;
      })
      .filter((n: OrderNotificationItem | null): n is OrderNotificationItem => {
        if (!n) return false;
        if (n.recipientId) {
          if (n.recipientId !== actor.actorId) return false;
          return canActorAccessBranch(actor, n.branchId);
        }
        if (actor.isOwner) return true;
        if (!canActorAccessBranch(actor, n.branchId)) return false;
        const hitsWorker = (n.targetWorkerIds || []).includes(actor.actorId);
        const hitsDept = (n.targetDepartmentIds || []).some((d) => actor.departmentIds.includes(d));
        return hitsWorker || hitsDept;
      });

    return jsonResp(
      {
        ok: true,
        success: true,
        serverTime,
        kampalaMonthStart,
        orders: visibleOrders,
        notifications,
      },
      200,
      cors
    );
  }

  // 8. Core Orders Dispatch, Task Claiming, Forwarding, Status, Payments & Refunds (/api/orders*)
  if (path === '/api/orders' || path.startsWith('/api/orders/')) {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    if (path === '/api/orders' && method === 'GET') {
      const statusFilter = (url.searchParams.get('status') || '').trim();
      const orderTypeFilter = (url.searchParams.get('orderType') || '').trim();
      const venueTypeFilter = (url.searchParams.get('venueType') || '').trim();
      const branchFilter = (url.searchParams.get('branchId') || '').trim();
      const dateFilter = (url.searchParams.get('date') || '').trim();
      const searchFilter = (url.searchParams.get('search') || '').toLowerCase().trim();

      if (branchFilter && !canActorAccessBranch(actor, branchFilter)) {
        return jsonResp({ ok: false, error: 'Forbidden: cross-branch read denied.' }, 403, cors);
      }

      let sql = 'SELECT order_json FROM orders WHERE LOWER(user_email) = ?';
      const binds: any[] = [actor.ownerEmail];
      if (statusFilter && statusFilter !== 'All') {
        sql += ' AND status = ?';
        binds.push(statusFilter);
      }
      if (orderTypeFilter && orderTypeFilter !== 'all') {
        if (orderTypeFilter === 'dine_in') {
          sql += ` AND order_type IN ('dine_in', 'room_service')`;
        } else {
          sql += ' AND order_type = ?';
          binds.push(orderTypeFilter);
        }
      }
      if (venueTypeFilter && venueTypeFilter !== 'all') {
        sql += ' AND venue_type = ?';
        binds.push(venueTypeFilter);
      }
      if (branchFilter && branchFilter !== 'all') {
        sql += ' AND branch_id = ?';
        binds.push(branchFilter);
      }
      if (dateFilter) {
        sql += ' AND created_at LIKE ?';
        binds.push(`${dateFilter}%`);
      }
      sql += ' ORDER BY created_at DESC LIMIT 500';
      const rows: any = await db.prepare(sql).bind(...binds).all();
      let orders = (rows?.results || [])
        .map((r: any) => safeParseJson<BusinessOrder | null>(r.order_json, null))
        .filter((o: BusinessOrder | null): o is BusinessOrder => Boolean(o && canActorSeeOrder(actor, o)));

      if (searchFilter) {
        orders = orders.filter(
          (o) =>
            String(o.orderNumber || '').toLowerCase().includes(searchFilter) ||
            String(o.customerName || '').toLowerCase().includes(searchFilter) ||
            String(o.tableNumber || '').toLowerCase().includes(searchFilter) ||
            String(o.roomNumber || '').toLowerCase().includes(searchFilter)
        );
      }
      return jsonResp({ ok: true, success: true, orders }, 200, cors);
    }

    if (path === '/api/orders' && method === 'POST') {
      if (!hasActorPerm(actor, 'createOrders')) {
        return jsonResp({ ok: false, error: 'Permission denied: createOrders required.' }, 403, cors);
      }
      const body: any = await request.json().catch(() => ({}));
      const incoming: BusinessOrder = body?.order || body;
      if (!incoming || !incoming.id || !incoming.orderNumber) {
        return jsonResp({ ok: false, error: 'Invalid order payload.' }, 400, cors);
      }

      // Enforce branch isolation
      const requestedBranchId = incoming.branchId || (!actor.isOwner && actor.branchId !== 'all' ? actor.branchId : undefined);
      if (requestedBranchId && !canActorAccessBranch(actor, requestedBranchId)) {
        return jsonResp({ ok: false, error: 'Forbidden: cannot create orders in another branch.' }, 403, cors);
      }

      // Offline sync idempotency guard
      if (incoming.clientRequestId) {
        const dupByReq: any = await db
          .prepare('SELECT order_json FROM orders WHERE LOWER(user_email) = ? AND client_request_id = ? LIMIT 1')
          .bind(actor.ownerEmail, String(incoming.clientRequestId))
          .first()
          .catch(() => null);
        if (dupByReq?.order_json) {
          const existingOrder = safeParseJson(dupByReq.order_json, null);
          if (existingOrder) {
            return jsonResp({ ok: true, success: true, idempotent: true, order: existingOrder }, 200, cors);
          }
        }
      }

      const existingRow: any = await db
        .prepare('SELECT status, sales_recorded FROM orders WHERE id = ? AND LOWER(user_email) = ?')
        .bind(String(incoming.id), actor.ownerEmail)
        .first()
        .catch(() => null);
      if (existingRow && (existingRow.sales_recorded === 1 || existingRow.status === 'Completed')) {
        return jsonResp({ ok: false, duplicate: true, error: 'Order is already completed and recorded.' }, 409, cors);
      }

      const cfg = await loadBusinessConfig(db, actor.ownerEmail);
      const canOverridePrice = actor.isOwner || hasActorPerm(actor, 'overridePrices');
      const canDiscount = actor.isOwner || hasActorPerm(actor, 'applyDiscounts');
      const nowIso = new Date().toISOString();
      const orderKind = incoming.orderKind || (incoming.orderType === 'room_booking' ? 'room' : 'menu');

      let finalItems: OrderItem[] = Array.isArray(incoming.items) ? [...incoming.items] : [];
      let roomBooking = incoming.roomBooking ? { ...incoming.roomBooking } : undefined;
      let initialStatus = incoming.status;

      // Room Order official pricing + overlap enforcement
      if (orderKind === 'room' || incoming.orderType === 'room_booking') {
        if (!roomBooking || (!roomBooking.roomId && !roomBooking.roomNumber)) {
          return jsonResp({ ok: false, error: 'Room selection is required for Room Orders.' }, 400, cors);
        }
        const registeredRoom = cfg.rooms.find(
          (rm) => rm.id === roomBooking!.roomId || rm.roomNumber === roomBooking!.roomNumber
        );
        if (registeredRoom && !canActorAccessBranch(actor, registeredRoom.branchId)) {
          return jsonResp({ ok: false, error: 'Forbidden: selected room belongs to another branch.' }, 403, cors);
        }
        const startMs = new Date(roomBooking.checkInAt).getTime();
        const endMs = new Date(roomBooking.expectedCheckoutAt).getTime();
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
          return jsonResp({ ok: false, error: 'Expected checkout date/time must be after check-in date/time.' }, 400, cors);
        }

        // Overlap validation against active non-completed/cancelled bookings
        const activeRoomRows: any = await db
          .prepare(`SELECT id, order_json FROM orders WHERE LOWER(user_email) = ? AND order_kind = 'room' AND status NOT IN ('Checked Out', 'Cancelled', 'No Show') AND id != ?`)
          .bind(actor.ownerEmail, incoming.id)
          .all()
          .catch(() => ({ results: [] }));
        for (const r of activeRoomRows?.results || []) {
          const other = safeParseJson<BusinessOrder | null>(r.order_json, null);
          if (!other?.roomBooking) continue;
          const sameRoom =
            (roomBooking.roomId && other.roomBooking.roomId === roomBooking.roomId) ||
            (roomBooking.roomNumber && other.roomBooking.roomNumber === roomBooking.roomNumber);
          if (sameRoom) {
            const otherStart = other.roomBooking.actualCheckInAt || other.roomBooking.checkInAt;
            const otherEnd = other.roomBooking.actualCheckoutAt || other.roomBooking.expectedCheckoutAt;
            if (intervalsOverlap(roomBooking.checkInAt, roomBooking.expectedCheckoutAt, otherStart, otherEnd)) {
              return jsonResp(
                {
                  ok: false,
                  conflict: true,
                  error: `Room ${roomBooking.roomNumber} is already ${other.status} during the selected date & time window (${other.orderNumber}).`,
                },
                409,
                cors
              );
            }
          }
        }

        if (registeredRoom) {
          const charge = calculateRoomBookingCharge({
            room: registeredRoom,
            stayType: roomBooking.stayType,
            checkInAt: roomBooking.checkInAt,
            expectedCheckoutAt: roomBooking.expectedCheckoutAt,
          });
          if (!canOverridePrice) {
            roomBooking.officialRate = charge.officialRate;
            roomBooking.unitsCount = charge.unitsCount;
            roomBooking.totalStayPrice = charge.totalStayPrice;
            roomBooking.pricingRuleApplied = charge.pricingRuleApplied;
          } else {
            roomBooking.officialRate = roomBooking.officialRate || charge.officialRate;
            roomBooking.unitsCount = roomBooking.unitsCount || charge.unitsCount;
            roomBooking.totalStayPrice = roomBooking.totalStayPrice || charge.totalStayPrice;
            roomBooking.pricingRuleApplied = roomBooking.pricingRuleApplied || charge.pricingRuleApplied;
          }
          roomBooking.roomId = registeredRoom.id;
          roomBooking.roomNumber = registeredRoom.roomNumber;
          roomBooking.roomName = registeredRoom.name;
          roomBooking.roomType = registeredRoom.roomType;
        }

        if (finalItems.length === 0) {
          finalItems = [
            {
              id: `item_room_${Date.now()}`,
              itemName: `Room ${roomBooking.roomNumber} (${roomBooking.pricingRuleApplied})`,
              quantity: roomBooking.unitsCount || 1,
              unitName: roomBooking.stayType === 'short_stay' ? 'Stay' : roomBooking.stayType === 'hourly' ? 'Hour' : 'Night',
              unitPrice: roundCurrency(roomBooking.officialRate),
              officialUnitPrice: roundCurrency(roomBooking.officialRate),
              subtotal: roundCurrency(roomBooking.totalStayPrice),
              isRoomCharge: true,
            },
          ];
        } else if (!canOverridePrice) {
          finalItems = finalItems.map((it) =>
            it.isRoomCharge
              ? {
                  ...it,
                  unitPrice: roundCurrency(roomBooking!.officialRate),
                  officialUnitPrice: roundCurrency(roomBooking!.officialRate),
                  quantity: roomBooking!.unitsCount || 1,
                  subtotal: roundCurrency(roomBooking!.totalStayPrice),
                }
              : it
          );
        }

        initialStatus = incoming.status === 'Checked In' ? 'Checked In' : 'Reserved';
        if (initialStatus === 'Checked In' && !roomBooking.actualCheckInAt) {
          roomBooking.actualCheckInAt = nowIso;
        }
      } else {
        // Menu Order: resolve official prices from catalog unless authorized to override
        const menuMap = new Map(cfg.menuItems.map((m) => [m.id, m]));
        const prodRows: any = await db
          .prepare('SELECT id, name, selling_price FROM products WHERE LOWER(shop_id) = ?')
          .bind(actor.ownerEmail)
          .all()
          .catch(() => ({ results: [] }));
        const prodMap = new Map<string, any>((prodRows?.results || []).map((p: any) => [String(p.id), p]));

        finalItems = finalItems.map((it, idx) => {
          const itemId = String(it.id || `${incoming.id}_item_${idx}`);
          let unitPrice = Number(it.unitPrice || 0);
          let officialUnitPrice = unitPrice;
          let deptId = it.departmentId;
          let deptName = it.departmentName;
          let catId = it.categoryId;
          let catName = it.categoryName;
          let recipe = it.recipeIngredients;
          let productId = it.productId;
          let linkedUnitId = it.unitId;
          let linkedUnitName = it.unitName;
          let conv = it.conversionToBase;

          const menuMatch = it.menuItemId ? menuMap.get(it.menuItemId) : undefined;
          if (menuMatch) {
            const variantMatch = it.variant && Array.isArray(menuMatch.variants)
              ? menuMatch.variants.find((v) => v.name === it.variant)
              : undefined;
            officialUnitPrice = variantMatch ? Number(variantMatch.price) : Number(menuMatch.price);
            if (!canOverridePrice) {
              unitPrice = officialUnitPrice;
            }
            deptId = deptId || menuMatch.departmentId;
            deptName = deptName || menuMatch.departmentName;
            catId = catId || menuMatch.categoryId;
            catName = catName || menuMatch.categoryName;
            recipe = recipe || variantMatch?.recipeIngredients || menuMatch.recipeIngredients;
            productId = productId || variantMatch?.linkedProductId || menuMatch.linkedProductId;
            linkedUnitId = linkedUnitId || variantMatch?.linkedUnitId || menuMatch.linkedUnitId;
            linkedUnitName = linkedUnitName || variantMatch?.linkedUnitName || menuMatch.linkedUnitName;
            const vMultiplier = (variantMatch?.stockDeductionQty && variantMatch.stockDeductionQty > 0) ? variantMatch.stockDeductionQty : 1;
            conv = conv || ((variantMatch?.conversionToBase || menuMatch.conversionToBase || 1) * vMultiplier);
          } else if (it.productId && prodMap.has(it.productId)) {
            const pRow = prodMap.get(it.productId);
            if (!canOverridePrice && (!conv || conv === 1)) {
              officialUnitPrice = Number(pRow.selling_price || unitPrice);
              unitPrice = officialUnitPrice;
            }
          } else if (!canOverridePrice && it.isCustom) {
            // Restrict unauthorized custom price creation unless explicit overridePrices permission
            unitPrice = Math.max(0, Number(it.officialUnitPrice ?? it.unitPrice) || 0);
          }

          const resolvedDept = resolveItemDepartment({
            item: {
              ...it,
              departmentId: deptId,
              departmentName: deptName,
              categoryId: catId,
              categoryName: catName,
              productId,
            },
            departments: cfg.departments,
            menuCategories: cfg.menuCategories,
            menuItems: cfg.menuItems,
          });

          const qty = Math.max(0.01, Number(it.quantity) || 1);
          return {
            ...it,
            id: itemId,
            productId,
            unitId: linkedUnitId,
            unitName: linkedUnitName,
            conversionToBase: conv || 1,
            categoryId: catId,
            categoryName: catName,
            departmentId: resolvedDept.departmentId,
            departmentName: resolvedDept.departmentName,
            unitPrice: roundCurrency(unitPrice),
            officialUnitPrice: roundCurrency(officialUnitPrice),
            subtotal: roundCurrency(qty * unitPrice),
            recipeIngredients: recipe,
            ...(resolvedDept.unresolvedRouting ? { _unresolvedRouting: true } : {}),
          } as OrderItem & { _unresolvedRouting?: boolean };
        });

        initialStatus = incoming.status || 'New';
      }

      // Discount check
      const requestedDiscount = canDiscount ? Math.max(0, Number(incoming.discountAmount) || 0) : 0;

      // Attendant auto-routing
      let assignmentMode = incoming.assignmentMode || 'individual';
      let assignedAttendantId = incoming.assignedAttendantId;
      let assignedAttendantName = incoming.assignedAttendantName;
      if (assignmentMode === 'individual' && !assignedAttendantId && actor.worker?.defaultAttendantId) {
        const att = cfg.workers.find((w) => w.id === actor.worker!.defaultAttendantId && w.isActive !== false);
        if (att) {
          assignedAttendantId = att.id;
          assignedAttendantName = att.name;
        }
      }
      if (assignmentMode === 'individual' && assignedAttendantId && (initialStatus === 'New' || initialStatus === 'Pending')) {
        initialStatus = 'Assigned';
      }

      // Build department tasks linked to exact same order ID & number
      let unresolvedRouting = false;
      const tasksByDept = new Map<string, OrderDepartmentTask>();
      for (const it of finalItems as Array<OrderItem & { _unresolvedRouting?: boolean }>) {
        if (it._unresolvedRouting) unresolvedRouting = true;
        delete it._unresolvedRouting;
        const deptId = it.departmentId || 'dept-counter';
        const deptName = it.departmentName || 'Restaurant Counter';
        const prevTask = tasksByDept.get(deptId);
        if (prevTask) {
          prevTask.itemIds.push(it.id);
          prevTask.itemsSnapshot.push(it);
        } else {
          tasksByDept.set(deptId, {
            id: `task_${incoming.id}_${deptId}`,
            orderId: incoming.id,
            orderNumber: incoming.orderNumber,
            departmentId: deptId,
            departmentName: deptName,
            branchId: requestedBranchId,
            itemIds: [it.id],
            itemsSnapshot: [it],
            status: 'Pending',
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      const totals = calculateOrderTotals({
        items: finalItems,
        discountAmount: requestedDiscount,
        additionalCharges: incoming.additionalCharges,
        deliveryFee: incoming.deliveryFee,
        orderType: incoming.orderType,
        amountPaid: 0, // Never mark paid or record revenue silently on order creation unless authorized payment entry submitted separately
      });

      const normalizedOrderType =
        orderKind === 'room'
          ? 'room_booking'
          : incoming.orderType === 'room_service'
          ? 'dine_in'
          : incoming.orderType;

      const finalOrder: BusinessOrder = {
        ...incoming,
        orderKind,
        orderType: normalizedOrderType,
        tableNumber:
          orderKind === 'menu' && (normalizedOrderType === 'dine_in' || normalizedOrderType === 'bar_counter')
            ? incoming.tableNumber || incoming.roomNumber || undefined
            : incoming.tableNumber,
        roomNumber: orderKind === 'room' ? incoming.roomNumber : undefined,
        status: initialStatus,
        roomStatus: orderKind === 'room' ? (initialStatus as any) : undefined,
        branchId: requestedBranchId,
        branchName:
          incoming.branchName ||
          cfg.branches.find((b) => b.id === requestedBranchId)?.name ||
          actor.branchName,
        assignmentMode,
        assignedAttendantId,
        assignedAttendantName,
        staffId: incoming.staffId || actor.actorId,
        staffName: incoming.staffName || actor.actorName,
        createdByWorkerId: actor.isOwner ? incoming.createdByWorkerId : actor.actorId,
        createdByWorkerName: actor.isOwner ? incoming.createdByWorkerName : actor.actorName,
        items: finalItems,
        departmentTasks: Array.from(tasksByDept.values()),
        roomBooking,
        ...totals,
        stockDeducted: false,
        salesRecorded: false,
        unresolvedRouting,
        version: 1,
        statusHistory:
          Array.isArray(incoming.statusHistory) && incoming.statusHistory.length > 0
            ? incoming.statusHistory
            : [{ status: initialStatus, at: nowIso, staffId: actor.actorId, staffName: actor.actorName }],
        createdAt: incoming.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await appendOrderActivity(
        db,
        actor.ownerEmail,
        finalOrder,
        actor,
        'order_created',
        `${actor.actorName} created ${orderKind === 'room' ? 'room order' : 'order'} ${finalOrder.orderNumber}`,
        { orderNumber: finalOrder.orderNumber, assignedAttendantId, assignedAttendantName },
        {
          previousStatus: 'None',
          newStatus: finalOrder.status,
          idempotencyKey: `create:${finalOrder.id}`,
        }
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, finalOrder);
      await syncHotelOrderIntoOwnerBackup(db, actor.ownerEmail, finalOrder);

      await upsertOrderNotificationsForOrder(
        db,
        actor.ownerEmail,
        actor,
        finalOrder,
        assignedAttendantId ? 'order_assigned' : 'order_created',
        {
          previousStatus: 'None',
          unresolvedRouting,
          cfg,
          ctx,
          deps,
        }
      );

      return jsonResp({ ok: true, success: true, order: finalOrder }, 200, cors);
    }

    const subPath = path.replace('/api/orders/', '');
    const parts = subPath.split('/').filter(Boolean);
    const orderId = decodeURIComponent(parts[0] || '').trim();
    const action = parts[1] || '';

    const existingRow: any = await db
      .prepare('SELECT id, status, stock_deducted, sales_recorded, branch_id, order_json FROM orders WHERE id = ? AND LOWER(user_email) = ?')
      .bind(orderId, actor.ownerEmail)
      .first()
      .catch(() => null);

    if (!existingRow) {
      return jsonResp({ ok: false, error: 'Order not found.' }, 404, cors);
    }

    const currentOrder = safeParseJson<BusinessOrder | null>(existingRow.order_json, null);
    if (!currentOrder) {
      return jsonResp({ ok: false, error: 'Order payload corrupted or missing.' }, 404, cors);
    }

    if (!canActorAccessBranch(actor, currentOrder.branchId || existingRow.branch_id)) {
      return jsonResp({ ok: false, error: 'Forbidden: cross-branch order access denied.' }, 403, cors);
    }

    // Update Order (PUT /api/orders/:id)
    if (!action && method === 'PUT') {
      if (!hasActorPerm(actor, 'createOrders')) {
        return jsonResp({ ok: false, error: 'Permission denied: createOrders required to edit orders.' }, 403, cors);
      }
      if (['Completed', 'Cancelled', 'Checked Out'].includes(currentOrder.status) || currentOrder.salesRecorded) {
        return jsonResp({ ok: false, error: `Cannot edit an order in ${currentOrder.status} status.` }, 409, cors);
      }
      if (!actor.isOwner && isOrderPreparingOrLater(currentOrder.status)) {
        return jsonResp(
          { ok: false, error: 'Once an order is marked Preparing or later, only an admin or owner can edit it.' },
          403,
          cors
        );
      }

      const body: any = await request.json().catch(() => ({}));
      const incoming: Partial<BusinessOrder> = body?.order || body;
      const cfg = await loadBusinessConfig(db, actor.ownerEmail);
      const canOverridePrice = actor.isOwner || hasActorPerm(actor, 'overridePrices');
      const canDiscount = actor.isOwner || hasActorPerm(actor, 'applyDiscounts');
      const nowIso = new Date().toISOString();

      const rawItems: OrderItem[] = Array.isArray(incoming.items) ? incoming.items : currentOrder.items || [];
      if (rawItems.length === 0) {
        return jsonResp({ ok: false, error: 'Add at least one valid item.' }, 400, cors);
      }

      const menuMap = new Map(cfg.menuItems.map((m) => [m.id, m]));
      const prodRows: any = await db
        .prepare('SELECT id, name, selling_price FROM products WHERE LOWER(shop_id) = ?')
        .bind(actor.ownerEmail)
        .all()
        .catch(() => ({ results: [] }));
      const prodMap = new Map<string, any>((prodRows?.results || []).map((p: any) => [String(p.id), p]));

      const finalItems: OrderItem[] = rawItems.map((it, idx) => {
        const itemId = String(it.id || `${currentOrder.id}_item_${idx}`);
        let unitPrice = Number(it.unitPrice || 0);
        let officialUnitPrice = Number(it.officialUnitPrice ?? unitPrice);
        let deptId = it.departmentId;
        let deptName = it.departmentName;
        let catId = it.categoryId;
        let catName = it.categoryName;
        let recipe = it.recipeIngredients;
        let productId = it.productId;
        let linkedUnitId = it.unitId;
        let linkedUnitName = it.unitName;
        let conv = it.conversionToBase;

        const menuMatch = it.menuItemId ? menuMap.get(it.menuItemId) : undefined;
        if (menuMatch) {
          const variantMatch = it.variant && Array.isArray(menuMatch.variants)
            ? menuMatch.variants.find((v) => v.name === it.variant)
            : undefined;
          officialUnitPrice = variantMatch ? Number(variantMatch.price) : Number(menuMatch.price);
          if (!canOverridePrice) {
            unitPrice = officialUnitPrice;
          }
          deptId = deptId || menuMatch.departmentId;
          deptName = deptName || menuMatch.departmentName;
          catId = catId || menuMatch.categoryId;
          catName = catName || menuMatch.categoryName;
          recipe = recipe || variantMatch?.recipeIngredients || menuMatch.recipeIngredients;
          productId = productId || variantMatch?.linkedProductId || menuMatch.linkedProductId;
          linkedUnitId = linkedUnitId || variantMatch?.linkedUnitId || menuMatch.linkedUnitId;
          linkedUnitName = linkedUnitName || variantMatch?.linkedUnitName || menuMatch.linkedUnitName;
          const vMultiplier = (variantMatch?.stockDeductionQty && variantMatch.stockDeductionQty > 0) ? variantMatch.stockDeductionQty : 1;
          conv = conv || ((variantMatch?.conversionToBase || menuMatch.conversionToBase || 1) * vMultiplier);
        } else if (it.productId && prodMap.has(it.productId)) {
          const pRow = prodMap.get(it.productId);
          if (!canOverridePrice && (!conv || conv === 1)) {
            officialUnitPrice = Number(pRow.selling_price || unitPrice);
            unitPrice = officialUnitPrice;
          }
        } else if (!canOverridePrice && it.isCustom) {
          unitPrice = Math.max(0, Number(it.officialUnitPrice ?? it.unitPrice) || 0);
        }

        const resolvedDept = resolveItemDepartment({
          item: {
            ...it,
            departmentId: deptId,
            departmentName: deptName,
            categoryId: catId,
            categoryName: catName,
            productId,
          },
          departments: cfg.departments,
          menuCategories: cfg.menuCategories,
          menuItems: cfg.menuItems,
        });

        const qty = Math.max(0.01, Number(it.quantity) || 1);
        return {
          ...it,
          id: itemId,
          productId,
          unitId: linkedUnitId,
          unitName: linkedUnitName,
          conversionToBase: conv || 1,
          categoryId: catId,
          categoryName: catName,
          departmentId: resolvedDept.departmentId,
          departmentName: resolvedDept.departmentName,
          unitPrice: roundCurrency(unitPrice),
          officialUnitPrice: roundCurrency(officialUnitPrice),
          subtotal: roundCurrency(qty * unitPrice),
          recipeIngredients: recipe,
        };
      });

      const discountAmount = canDiscount
        ? Math.max(0, Number(incoming.discountAmount ?? currentOrder.discountAmount) || 0)
        : currentOrder.discountAmount || 0;
      const orderType = incoming.orderType || currentOrder.orderType;
      const branchId = incoming.branchId !== undefined ? incoming.branchId : currentOrder.branchId;

      const tasksByDept = new Map<string, OrderDepartmentTask>();
      for (const it of finalItems) {
        const deptId = it.departmentId || 'dept-counter';
        const deptName = it.departmentName || 'Restaurant Counter';
        const prevTask = tasksByDept.get(deptId);
        if (prevTask) {
          prevTask.itemIds.push(it.id);
          prevTask.itemsSnapshot.push(it);
        } else {
          tasksByDept.set(deptId, {
            id: `task_${currentOrder.id}_${deptId}`,
            orderId: currentOrder.id,
            orderNumber: currentOrder.orderNumber,
            departmentId: deptId,
            departmentName: deptName,
            branchId,
            itemIds: [it.id],
            itemsSnapshot: [it],
            status: 'Pending',
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      const totals = calculateOrderTotals({
        items: finalItems,
        discountAmount,
        additionalCharges: incoming.additionalCharges ?? currentOrder.additionalCharges,
        deliveryFee: incoming.deliveryFee ?? currentOrder.deliveryFee,
        orderType,
        amountPaid: currentOrder.amountPaid,
        refundedAmount: currentOrder.refundedAmount,
      });

      const normalizedEditOrderType =
        currentOrder.orderKind !== 'room' && orderType === 'room_service' ? 'dine_in' : orderType;

      const updatedOrder: BusinessOrder = {
        ...currentOrder,
        orderType: normalizedEditOrderType,
        branchId,
        branchName: incoming.branchName !== undefined ? incoming.branchName : currentOrder.branchName,
        customerId: incoming.customerId !== undefined ? incoming.customerId : currentOrder.customerId,
        customerName: incoming.customerName !== undefined ? incoming.customerName : currentOrder.customerName,
        customerPhone: incoming.customerPhone !== undefined ? incoming.customerPhone : currentOrder.customerPhone,
        tableNumber: incoming.tableNumber !== undefined ? incoming.tableNumber : currentOrder.tableNumber,
        roomNumber:
          currentOrder.orderKind === 'room' || normalizedEditOrderType === 'room_booking'
            ? incoming.roomNumber !== undefined
              ? incoming.roomNumber
              : currentOrder.roomNumber
            : undefined,
        deliveryAddress: incoming.deliveryAddress !== undefined ? incoming.deliveryAddress : currentOrder.deliveryAddress,
        assignmentMode: incoming.assignmentMode || currentOrder.assignmentMode,
        assignedAttendantId:
          incoming.assignedAttendantId !== undefined ? incoming.assignedAttendantId : currentOrder.assignedAttendantId,
        assignedAttendantName:
          incoming.assignedAttendantName !== undefined ? incoming.assignedAttendantName : currentOrder.assignedAttendantName,
        items: finalItems,
        departmentTasks: Array.from(tasksByDept.values()),
        ...totals,
        notes: incoming.notes !== undefined ? incoming.notes : currentOrder.notes,
        updatedAt: nowIso,
        version: Number(currentOrder.version || 1) + 1,
      };

      await appendOrderActivity(
        db,
        actor.ownerEmail,
        updatedOrder,
        actor,
        'order_edited',
        `${actor.actorName} edited order ${updatedOrder.orderNumber}`,
        { itemCount: finalItems.length, totalAmount: updatedOrder.totalAmount },
        {
          previousStatus: currentOrder.status,
          newStatus: updatedOrder.status,
          idempotencyKey: `edit:${updatedOrder.id}:v${updatedOrder.version}`,
        }
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, updatedOrder);
      await syncHotelOrderIntoOwnerBackup(db, actor.ownerEmail, updatedOrder);
      await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, updatedOrder, 'order_edited', {
        previousStatus: currentOrder.status,
        cfg,
        ctx,
        deps,
      });
      return jsonResp({ ok: true, success: true, order: updatedOrder }, 200, cors);
    }

    // Delete Order (DELETE /api/orders/:id)
    if (!action && method === 'DELETE') {
      if (!actor.isOwner) {
        if (!hasActorPerm(actor, 'deleteOrders')) {
          return jsonResp({ ok: false, error: 'Permission denied: deleteOrders required to delete orders.' }, 403, cors);
        }
        if (!(actor.isAssignedAdmin && actor.adminPermissions?.delete)) {
          if (['Completed', 'Checked Out'].includes(currentOrder.status) || currentOrder.salesRecorded) {
            return jsonResp({ ok: false, error: 'Workers cannot delete completed orders. Only an admin or owner can delete them.' }, 403, cors);
          }
          if (isOrderPreparingOrLater(currentOrder.status)) {
            return jsonResp(
              { ok: false, error: 'Once an order is marked Preparing or later, only an admin or owner can delete it.' },
              403,
              cors
            );
          }
        }
      }

      await deps.executeD1Batch(db, [
        db.prepare('DELETE FROM order_notifications WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_activity_logs WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_department_tasks WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_payments WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_items WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM orders WHERE id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
      ]);

      await appendOwnerBackupTombstones(db, actor.ownerEmail, {
        arrayKey: 'orders',
        tombstoneKey: 'deletedOrderIds',
        deletedIds: [orderId],
        extraPrune: (backup, delSet) => {
          if (Array.isArray(backup.orderNotifications)) {
            backup.orderNotifications = backup.orderNotifications.filter(
              (n: any) => !n?.orderId || !delSet.has(String(n.orderId).trim().toLowerCase())
            );
          }
        },
      });

      return jsonResp({ ok: true, success: true, deletedId: orderId }, 200, cors);
    }

    // Atomic Department Task Claim & Prep Status (/api/orders/:id/tasks/:taskId/claim|status)
    if (action === 'tasks' && parts.length >= 4 && method === 'POST') {
      const taskId = decodeURIComponent(parts[2] || '').trim();
      const taskAction = parts[3] || '';
      const taskList = Array.isArray(currentOrder.departmentTasks) ? currentOrder.departmentTasks : [];
      const targetTaskIdx = taskList.findIndex((t) => t.id === taskId);
      if (targetTaskIdx === -1) {
        return jsonResp({ ok: false, error: 'Department task not found.' }, 404, cors);
      }
      const task = taskList[targetTaskIdx];
      if (!actor.isOwner && actor.departmentIds.length > 0 && !actor.departmentIds.includes(task.departmentId) && !hasActorPerm(actor, 'viewOrders')) {
        return jsonResp({ ok: false, error: 'Forbidden: you are not assigned to this department.' }, 403, cors);
      }

      const nowIso = new Date().toISOString();
      if (taskAction === 'claim') {
        if (!hasActorPerm(actor, 'acceptOrders') && !hasActorPerm(actor, 'prepareItems')) {
          return jsonResp({ ok: false, error: 'Permission denied: acceptOrders or prepareItems required.' }, 403, cors);
        }
        const claimRes: any = await db
          .prepare(`
            UPDATE order_department_tasks
            SET status = 'Claimed', claimed_by_worker_id = ?, claimed_by_worker_name = ?, claimed_at = ?, updated_at = ?
            WHERE id = ? AND order_id = ? AND LOWER(user_email) = ?
              AND (claimed_by_worker_id IS NULL OR claimed_by_worker_id = '')
          `)
          .bind(actor.actorId, actor.actorName, nowIso, nowIso, taskId, orderId, actor.ownerEmail)
          .run();

        if (Number(claimRes?.meta?.changes || 0) !== 1) {
          return jsonResp(
            { ok: false, conflict: true, error: 'This department task has already been claimed by another worker.' },
            409,
            cors
          );
        }

        const updatedTask: OrderDepartmentTask = {
          ...task,
          status: 'Claimed',
          claimedByWorkerId: actor.actorId,
          claimedByWorkerName: actor.actorName,
          claimedAt: nowIso,
          updatedAt: nowIso,
        };
        taskList[targetTaskIdx] = updatedTask;
        currentOrder.departmentTasks = taskList;
        const previousOrderStatus = currentOrder.status;
        if (!currentOrder.claimedByWorkerId) {
          currentOrder.claimedByWorkerId = actor.actorId;
          currentOrder.claimedByWorkerName = actor.actorName;
        }
        if (currentOrder.status === 'New' || currentOrder.status === 'Pending' || currentOrder.status === 'Assigned') {
          currentOrder.status = 'Accepted';
          currentOrder.acceptedAt = nowIso;
          currentOrder.statusHistory.push({
            status: 'Accepted',
            at: nowIso,
            staffId: actor.actorId,
            staffName: actor.actorName,
            note: `Claimed ${task.departmentName} task`,
          });
        }
        currentOrder.updatedAt = nowIso;
        currentOrder.version = Number(currentOrder.version || 1) + 1;
        await appendOrderActivity(
          db,
          actor.ownerEmail,
          currentOrder,
          actor,
          'task_claimed',
          `${actor.actorName} claimed ${task.departmentName} task`,
          { taskId, departmentId: task.departmentId, departmentName: task.departmentName },
          {
            previousStatus: previousOrderStatus,
            newStatus: currentOrder.status,
            idempotencyKey: `claim:${orderId}:${taskId}:${actor.actorId}`,
          }
        );
        await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
        await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, currentOrder, 'order_claimed', {
          previousStatus: previousOrderStatus,
          departmentName: task.departmentName,
          ctx,
          deps,
        });
        return jsonResp({ ok: true, success: true, order: currentOrder, task: updatedTask }, 200, cors);
      }

      if (taskAction === 'status') {
        if (!hasActorPerm(actor, 'prepareItems') && !hasActorPerm(actor, 'updateOrderStatus')) {
          return jsonResp({ ok: false, error: 'Permission denied: prepareItems or updateOrderStatus required.' }, 403, cors);
        }
        const body: any = await request.json().catch(() => ({}));
        const nextTaskStatus = String(body?.status || '').trim() as OrderDepartmentTask['status'];
        if (!['Preparing', 'Ready', 'Served', 'Cancelled'].includes(nextTaskStatus)) {
          return jsonResp({ ok: false, error: 'Invalid task status.' }, 400, cors);
        }
        const previousOrderStatus = currentOrder.status;
        const updatedTask: OrderDepartmentTask = {
          ...task,
          status: nextTaskStatus,
          claimedByWorkerId: task.claimedByWorkerId || actor.actorId,
          claimedByWorkerName: task.claimedByWorkerName || actor.actorName,
          claimedAt: task.claimedAt || nowIso,
          preparingAt: nextTaskStatus === 'Preparing' ? nowIso : task.preparingAt,
          readyAt: nextTaskStatus === 'Ready' ? nowIso : task.readyAt,
          servedAt: nextTaskStatus === 'Served' ? nowIso : task.servedAt,
          updatedAt: nowIso,
        };
        taskList[targetTaskIdx] = updatedTask;
        currentOrder.departmentTasks = taskList;
        // Derive overall menu prep state safely
        const activeTasks = taskList.filter((t) => t.status !== 'Cancelled');
        if (activeTasks.length > 0 && activeTasks.every((t) => t.status === 'Ready' || t.status === 'Served')) {
          if (currentOrder.status !== 'Served' && currentOrder.status !== 'Awaiting Payment Confirmation' && currentOrder.status !== 'Completed') {
            currentOrder.status = 'Ready';
            currentOrder.readyAt = nowIso;
          }
        } else if (nextTaskStatus === 'Preparing' && ['Pending', 'New', 'Assigned', 'Accepted'].includes(currentOrder.status)) {
          currentOrder.status = 'Preparing';
          currentOrder.preparingAt = nowIso;
        }
        currentOrder.updatedAt = nowIso;
        currentOrder.version = Number(currentOrder.version || 1) + 1;
        await appendOrderActivity(
          db,
          actor.ownerEmail,
          currentOrder,
          actor,
          'task_status',
          `${task.departmentName} marked ${nextTaskStatus} by ${actor.actorName}`,
          { taskId, departmentName: task.departmentName, taskStatus: nextTaskStatus },
          {
            previousStatus: previousOrderStatus,
            newStatus: currentOrder.status,
            idempotencyKey: `task_status:${orderId}:${taskId}:${nextTaskStatus}:v${Number(currentOrder.version) - 1}`,
          }
        );
        await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
        const derivedEvent: OrderNotificationItem['eventType'] =
          currentOrder.status === 'Ready' || nextTaskStatus === 'Ready'
            ? 'order_ready'
            : nextTaskStatus === 'Served'
            ? 'order_served'
            : nextTaskStatus === 'Cancelled'
            ? 'order_cancelled'
            : 'order_preparing';
        await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, currentOrder, derivedEvent, {
          previousStatus: previousOrderStatus,
          departmentName: task.departmentName,
          ctx,
          deps,
        });
        return jsonResp({ ok: true, success: true, order: currentOrder, task: updatedTask }, 200, cors);
      }
    }

    // Forward Order without duplicating order or sales (/api/orders/:id/forward)
    if (action === 'forward' && method === 'POST') {
      if (!hasActorPerm(actor, 'forwardOrders')) {
        return jsonResp({ ok: false, error: 'Permission denied: forwardOrders required.' }, 403, cors);
      }
      if (currentOrder.status === 'Completed' || currentOrder.status === 'Cancelled' || currentOrder.status === 'Checked Out') {
        return jsonResp({ ok: false, error: `Cannot forward an order in ${currentOrder.status} status.` }, 409, cors);
      }
      const body: any = await request.json().catch(() => ({}));
      const toAttendantId = body?.toAttendantId ? String(body.toAttendantId).trim() : undefined;
      const toDepartmentId = body?.toDepartmentId ? String(body.toDepartmentId).trim() : undefined;
      const reason = String(body?.reason || '').trim();
      if (!toAttendantId && !toDepartmentId) {
        return jsonResp({ ok: false, error: 'Target attendant or department is required to forward an order.' }, 400, cors);
      }

      const cfg = await loadBusinessConfig(db, actor.ownerEmail);
      let toAttendantName = body?.toAttendantName;
      if (toAttendantId) {
        const targetWorker = cfg.workers.find((w) => w.id === toAttendantId);
        if (!targetWorker || targetWorker.isActive === false) {
          return jsonResp({ ok: false, error: 'Selected target worker is unavailable or deactivated.' }, 400, cors);
        }
        if (!canActorAccessBranch(actor, targetWorker.branchId)) {
          return jsonResp({ ok: false, error: 'Cannot forward an order to a worker in another branch.' }, 403, cors);
        }
        toAttendantName = targetWorker.name;
      }

      let toDepartmentName = body?.toDepartmentName;
      if (toDepartmentId) {
        const dept = cfg.departments.find((d) => d.id === toDepartmentId);
        if (dept) toDepartmentName = dept.name;
      }

      const prevAttendantId = currentOrder.assignedAttendantId;
      const prevAttendantName = currentOrder.assignedAttendantName;
      const nowIso = new Date().toISOString();

      const fwdEntry: OrderForwardingEntry = {
        id: `fwd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        at: nowIso,
        forwardedById: actor.actorId,
        forwardedByName: actor.actorName,
        fromAttendantId: prevAttendantId,
        fromAttendantName: prevAttendantName,
        toAttendantId,
        toAttendantName,
        toDepartmentId,
        toDepartmentName,
        reason: reason || undefined,
      };

      const previousOrderStatus = currentOrder.status;
      currentOrder.forwardingHistory = [...(currentOrder.forwardingHistory || []), fwdEntry];
      if (toAttendantId) {
        currentOrder.assignedAttendantId = toAttendantId;
        currentOrder.assignedAttendantName = toAttendantName;
        if (currentOrder.status === 'New' || currentOrder.status === 'Pending') {
          currentOrder.status = 'Assigned';
        }
      }
      if (toDepartmentId && Array.isArray(currentOrder.departmentTasks) && body?.taskId) {
        currentOrder.departmentTasks = currentOrder.departmentTasks.map((t) =>
          t.id === body.taskId
            ? {
                ...t,
                departmentId: toDepartmentId,
                departmentName: toDepartmentName || t.departmentName,
                claimedByWorkerId: undefined,
                claimedByWorkerName: undefined,
                status: 'Pending',
                updatedAt: nowIso,
              }
            : t
        );
      }
      currentOrder.updatedAt = nowIso;
      currentOrder.version = Number(currentOrder.version || 1) + 1;

      const summary = `${actor.actorName} forwarded ${currentOrder.orderNumber}${prevAttendantName ? ` from ${prevAttendantName}` : ''} to ${toAttendantName || toDepartmentName}${reason ? ` (${reason})` : ''}`;
      await appendOrderActivity(db, actor.ownerEmail, currentOrder, actor, 'order_forwarded', summary, fwdEntry, {
        previousStatus: previousOrderStatus,
        newStatus: currentOrder.status,
        idempotencyKey: `fwd:${currentOrder.id}:v${Number(currentOrder.version) - 1}:${toAttendantId || ''}:${toDepartmentId || ''}`,
      });
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);

      await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, currentOrder, 'order_forwarded', {
        previousStatus: previousOrderStatus,
        reason,
        forwardTargetName: toAttendantName || toDepartmentName,
        extraWorkerIds: [prevAttendantId, toAttendantId].filter(Boolean) as string[],
        extraDepartmentIds: toDepartmentId ? [toDepartmentId] : [],
        cfg,
        ctx,
        deps,
      });

      return jsonResp({ ok: true, success: true, order: currentOrder }, 200, cors);
    }

    // Status Transition (/api/orders/:id/status)
    if (action === 'status' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const nextStatus = String(body?.status || '').trim() as BusinessOrder['status'];
      const reason = String(body?.reason || '').trim();

      if (nextStatus === 'Cancelled' && !actor.isOwner && isOrderPreparingOrLater(currentOrder.status)) {
        return jsonResp(
          { ok: false, error: 'Once an order is marked Preparing or later, only an admin or owner can cancel it.' },
          403,
          cors
        );
      }
      if (nextStatus === 'Cancelled' && !hasActorPerm(actor, 'cancelOrders')) {
        return jsonResp({ ok: false, error: 'Permission denied: cancelOrders required.' }, 403, cors);
      }
      if ((nextStatus === 'Accepted') && !hasActorPerm(actor, 'acceptOrders') && !hasActorPerm(actor, 'updateOrderStatus')) {
        return jsonResp({ ok: false, error: 'Permission denied: acceptOrders required.' }, 403, cors);
      }
      if ((nextStatus === 'Preparing' || nextStatus === 'Ready') && !hasActorPerm(actor, 'prepareItems') && !hasActorPerm(actor, 'updateOrderStatus')) {
        return jsonResp({ ok: false, error: 'Permission denied: prepareItems or updateOrderStatus required.' }, 403, cors);
      }
      if ((nextStatus === 'Served' || nextStatus === 'Checked In' || nextStatus === 'Checked Out' || nextStatus === 'No Show') && !hasActorPerm(actor, 'updateOrderStatus')) {
        return jsonResp({ ok: false, error: 'Permission denied: updateOrderStatus required.' }, 403, cors);
      }
      if (nextStatus === 'Completed' && !hasActorPerm(actor, 'completePayments') && !hasActorPerm(actor, 'confirmPaymentVerification')) {
        return jsonResp({ ok: false, error: 'Permission denied: payment completion/verification required.' }, 403, cors);
      }

      if (!canTransitionOrderStatus(currentOrder.status, nextStatus)) {
        return jsonResp({ ok: false, error: `Invalid transition from ${currentOrder.status} to ${nextStatus}.` }, 409, cors);
      }
      if (nextStatus === 'Cancelled' && !reason) {
        return jsonResp({ ok: false, error: 'Cancellation reason is required.' }, 400, cors);
      }

      const previousStatus = currentOrder.status;
      const nowIso = new Date().toISOString();
      currentOrder.status = nextStatus;
      if (currentOrder.orderKind === 'room' && ['Reserved', 'Checked In', 'Checked Out', 'Cancelled', 'No Show'].includes(nextStatus)) {
        currentOrder.roomStatus = nextStatus as any;
        if (nextStatus === 'Checked In' && currentOrder.roomBooking) {
          if (!currentOrder.roomBooking.actualCheckInAt) {
            currentOrder.roomBooking.actualCheckInAt = nowIso;
          }
          const incomingExpOut = String(body?.expectedCheckoutAt || '').trim();
          if (incomingExpOut && Number.isFinite(new Date(incomingExpOut).getTime())) {
            currentOrder.roomBooking.expectedCheckoutAt = incomingExpOut;
          }
        }
        if (nextStatus === 'Checked Out' && currentOrder.roomBooking) {
          // Keep expectedCheckoutAt untouched; record actualCheckoutAt separately
          currentOrder.roomBooking.actualCheckoutAt = nowIso;
        }
      }

      if (nextStatus === 'Accepted') currentOrder.acceptedAt = nowIso;
      if (nextStatus === 'Preparing') currentOrder.preparingAt = nowIso;
      if (nextStatus === 'Ready') currentOrder.readyAt = nowIso;
      if (nextStatus === 'Served') {
        currentOrder.servedAt = nowIso;
        // CRITICAL: Served MUST NOT auto-mark paid or Completed
      }
      if (nextStatus === 'Awaiting Payment Confirmation') {
        currentOrder.awaitingPaymentVerificationById = actor.actorId;
        currentOrder.awaitingPaymentVerificationByName = actor.actorName;
        currentOrder.awaitingPaymentVerificationAt = nowIso;
      }
      if (nextStatus === 'Cancelled') {
        currentOrder.cancellationReason = reason;
        currentOrder.cancelledAt = nowIso;
      }
      if (nextStatus === 'Completed') {
        const compRes: any = await db
          .prepare(`UPDATE orders SET sales_recorded = 1, status = 'Completed' WHERE id = ? AND LOWER(user_email) = ? AND sales_recorded = 0`)
          .bind(orderId, actor.ownerEmail)
          .run();
        if (Number(compRes?.meta?.changes || 0) === 0 && currentOrder.salesRecorded) {
          return jsonResp({ ok: false, duplicate: true, error: 'Order already completed.' }, 409, cors);
        }
        await deductD1InventoryForCompletedOrder(db, actor.ownerEmail, currentOrder);
        currentOrder.salesRecorded = true;
        currentOrder.completedAt = nowIso;
        currentOrder.paymentVerifiedById = actor.actorId;
        currentOrder.paymentVerifiedByName = actor.actorName;
        currentOrder.paymentVerifiedAt = nowIso;
      }

      currentOrder.statusHistory = [
        ...(currentOrder.statusHistory || []),
        { status: nextStatus, at: nowIso, staffId: actor.actorId, staffName: actor.actorName, note: reason || undefined },
      ];
      currentOrder.updatedAt = nowIso;
      currentOrder.version = Number(currentOrder.version || 1) + 1;

      await appendOrderActivity(
        db,
        actor.ownerEmail,
        currentOrder,
        actor,
        `status_${nextStatus.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        `${actor.actorName} moved ${currentOrder.orderNumber} from ${previousStatus} to ${nextStatus}${reason ? ` (${reason})` : ''}`,
        { reason: reason || undefined },
        {
          previousStatus,
          newStatus: nextStatus,
          idempotencyKey: `status:${currentOrder.id}:${previousStatus}:${nextStatus}:v${Number(currentOrder.version) - 1}`,
        }
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
      await syncHotelOrderIntoOwnerBackup(db, actor.ownerEmail, currentOrder);

      const notifEvent: OrderNotificationItem['eventType'] =
        nextStatus === 'Awaiting Payment Confirmation'
          ? 'awaiting_payment_verification'
          : nextStatus === 'Checked In'
          ? 'room_checked_in'
          : nextStatus === 'Checked Out'
          ? 'room_checked_out'
          : nextStatus === 'Preparing'
          ? 'order_preparing'
          : nextStatus === 'Ready'
          ? 'order_ready'
          : nextStatus === 'Served'
          ? 'order_served'
          : nextStatus === 'Completed'
          ? 'order_completed'
          : nextStatus === 'Cancelled'
          ? 'order_cancelled'
          : 'order_accepted';

      await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, currentOrder, notifEvent, {
        previousStatus,
        reason,
        ctx,
        deps,
      });

      return jsonResp({ ok: true, success: true, order: currentOrder }, 200, cors);
    }

    // Record Partial / Full Payment + Optional Verification Gate (/api/orders/:id/payments)
    if (action === 'payments' && method === 'POST') {
      if (!hasActorPerm(actor, 'recordPayments') && !hasActorPerm(actor, 'completePayments') && !hasActorPerm(actor, 'confirmPaymentVerification')) {
        return jsonResp({ ok: false, error: 'Permission denied: payment recording permission required.' }, 403, cors);
      }
      if (currentOrder.status === 'Cancelled') {
        return jsonResp({ ok: false, error: 'Cannot record payments on cancelled orders.' }, 409, cors);
      }

      const body: any = await request.json().catch(() => ({}));
      const amount = roundCurrency(Math.max(0, Number(body?.amount) || 0));
      const methodName = String(body?.method || currentOrder.paymentMethod || 'Cash').trim();
      const reference = body?.reference ? String(body.reference).trim() : undefined;
      const submitForVerification = body?.submitForVerification === true;
      const finalizeCompletion = body?.finalizeCompletion === true;

      if (amount <= 0) {
        return jsonResp({ ok: false, error: 'Payment amount must be greater than zero.' }, 400, cors);
      }

      const nowIso = new Date().toISOString();
      const payEntry: OrderPaymentEntry = {
        id: `opay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        amount,
        method: methodName,
        reference,
        receivedById: actor.actorId,
        receivedByName: actor.actorName,
        notes: body?.notes ? String(body.notes).trim() : undefined,
        paidAt: nowIso,
      };

      const nextEntries = [...(currentOrder.paymentEntries || []), payEntry];
      const nextPaidTotal = roundCurrency(nextEntries.reduce((s, p) => s + Number(p.amount || 0), 0));
      const nextTotals = calculateOrderTotals({
        items: currentOrder.items,
        discountAmount: currentOrder.discountAmount,
        additionalCharges: currentOrder.additionalCharges,
        deliveryFee: currentOrder.deliveryFee,
        orderType: currentOrder.orderType,
        amountPaid: nextPaidTotal,
        refundedAmount: currentOrder.refundedAmount || 0,
      });

      currentOrder.paymentEntries = nextEntries;
      currentOrder.paymentMethod = methodName;
      currentOrder.amountPaid = nextTotals.amountPaid;
      currentOrder.balanceDue = nextTotals.balanceDue;
      currentOrder.paymentStatus = nextTotals.paymentStatus;

      await db
        .prepare(
          `INSERT INTO order_payments (id, order_id, user_email, amount, method, reference, received_by_id, received_by_name, paid_at, payment_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(payEntry.id, orderId, actor.ownerEmail, payEntry.amount, payEntry.method, payEntry.reference || null, actor.actorId, actor.actorName, nowIso, JSON.stringify(payEntry))
        .run()
        .catch(() => {});

      const previousStatus = currentOrder.status;
      const canVerifyComplete = actor.isOwner || hasActorPerm(actor, 'completePayments') || hasActorPerm(actor, 'confirmPaymentVerification');
      if (finalizeCompletion && canVerifyComplete && nextTotals.balanceDue <= 0) {
        const compRes: any = await db
          .prepare(`UPDATE orders SET sales_recorded = 1, status = 'Completed' WHERE id = ? AND LOWER(user_email) = ? AND sales_recorded = 0`)
          .bind(orderId, actor.ownerEmail)
          .run();
        if (Number(compRes?.meta?.changes || 0) === 1 || !currentOrder.salesRecorded) {
          await deductD1InventoryForCompletedOrder(db, actor.ownerEmail, currentOrder);
          payEntry.verifiedById = actor.actorId;
          payEntry.verifiedByName = actor.actorName;
          payEntry.verifiedAt = nowIso;
          currentOrder.salesRecorded = true;
          currentOrder.status = 'Completed';
          currentOrder.completedAt = nowIso;
          currentOrder.paymentVerifiedById = actor.actorId;
          currentOrder.paymentVerifiedByName = actor.actorName;
          currentOrder.paymentVerifiedAt = nowIso;
        }
      } else if (submitForVerification || (nextTotals.balanceDue <= 0 && !canVerifyComplete && currentOrder.orderKind !== 'room')) {
        currentOrder.status = 'Awaiting Payment Confirmation';
        currentOrder.awaitingPaymentVerificationById = actor.actorId;
        currentOrder.awaitingPaymentVerificationByName = actor.actorName;
        currentOrder.awaitingPaymentVerificationAt = nowIso;
      }

      currentOrder.updatedAt = nowIso;
      currentOrder.version = Number(currentOrder.version || 1) + 1;
      await appendOrderActivity(
        db,
        actor.ownerEmail,
        currentOrder,
        actor,
        'payment_recorded',
        `${actor.actorName} recorded payment of ${amount} (${methodName}) on ${currentOrder.orderNumber}. Balance due: ${currentOrder.balanceDue}`,
        { amount, method: methodName, balanceDue: currentOrder.balanceDue },
        {
          previousStatus,
          newStatus: currentOrder.status,
          idempotencyKey: `pay:${currentOrder.id}:${payEntry.id}`,
        }
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
      await syncHotelOrderIntoOwnerBackup(db, actor.ownerEmail, currentOrder);

      const payNotifEvent: OrderNotificationItem['eventType'] =
        currentOrder.status === 'Completed'
          ? 'order_completed'
          : currentOrder.status === 'Awaiting Payment Confirmation'
          ? 'awaiting_payment_verification'
          : 'payment_recorded';
      await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, currentOrder, payNotifEvent, {
        previousStatus,
        includeVerifiers: true,
        ctx,
        deps,
      });

      return jsonResp({ ok: true, success: true, order: currentOrder, paymentEntry: payEntry }, 200, cors);
    }

    // Verify & Complete Payment Atomically (/api/orders/:id/verify-complete or complete-payment)
    if ((action === 'verify-complete' || action === 'complete-payment') && method === 'POST') {
      if (!hasActorPerm(actor, 'completePayments') && !hasActorPerm(actor, 'confirmPaymentVerification')) {
        return jsonResp({ ok: false, error: 'Permission denied: completePayments or confirmPaymentVerification required.' }, 403, cors);
      }
      if (existingRow.sales_recorded === 1 || existingRow.status === 'Completed' || currentOrder.salesRecorded) {
        return jsonResp({ ok: false, duplicate: true, error: 'Order payment and sale have already been completed.' }, 409, cors);
      }
      if (currentOrder.status === 'Cancelled') {
        return jsonResp({ ok: false, error: 'Cancelled orders cannot be completed.' }, 409, cors);
      }

      const compRes: any = await db
        .prepare(`UPDATE orders SET sales_recorded = 1 WHERE id = ? AND LOWER(user_email) = ? AND sales_recorded = 0`)
        .bind(orderId, actor.ownerEmail)
        .run();
      if (Number(compRes?.meta?.changes || 0) !== 1) {
        return jsonResp({ ok: false, duplicate: true, error: 'Order was concurrently completed.' }, 409, cors);
      }

      const body: any = await request.json().catch(() => ({}));
      const nowIso = new Date().toISOString();
      const incomingPayAmt = body?.amountPaid !== undefined ? roundCurrency(Math.max(0, Number(body.amountPaid) || 0)) : undefined;
      const payMethod = String(body?.paymentMethod || currentOrder.paymentMethod || 'Cash');

      if (incomingPayAmt !== undefined && incomingPayAmt > currentOrder.amountPaid) {
        const diff = roundCurrency(incomingPayAmt - currentOrder.amountPaid);
        currentOrder.paymentEntries = [
          ...(currentOrder.paymentEntries || []),
          {
            id: `opay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            amount: diff,
            method: payMethod,
            receivedById: actor.actorId,
            receivedByName: actor.actorName,
            verifiedById: actor.actorId,
            verifiedByName: actor.actorName,
            verifiedAt: nowIso,
            paidAt: nowIso,
          },
        ];
        currentOrder.amountPaid = incomingPayAmt;
      }

      const totals = calculateOrderTotals({
        items: currentOrder.items,
        discountAmount: body?.discountAmount !== undefined ? Number(body.discountAmount) : currentOrder.discountAmount,
        additionalCharges: currentOrder.additionalCharges,
        deliveryFee: currentOrder.deliveryFee,
        orderType: currentOrder.orderType,
        amountPaid: currentOrder.amountPaid,
        refundedAmount: currentOrder.refundedAmount || 0,
      });

      const previousStatus = currentOrder.status;
      await deductD1InventoryForCompletedOrder(db, actor.ownerEmail, currentOrder);
      currentOrder.paymentMethod = payMethod;
      currentOrder.amountPaid = totals.amountPaid;
      currentOrder.balanceDue = totals.balanceDue;
      currentOrder.paymentStatus = totals.paymentStatus;
      currentOrder.salesRecorded = true;
      currentOrder.status = 'Completed';
      currentOrder.completedAt = nowIso;
      currentOrder.paymentVerifiedById = actor.actorId;
      currentOrder.paymentVerifiedByName = actor.actorName;
      currentOrder.paymentVerifiedAt = nowIso;
      if (body?.receiptId) currentOrder.receiptId = body.receiptId;
      currentOrder.updatedAt = nowIso;
      currentOrder.version = Number(currentOrder.version || 1) + 1;
      currentOrder.statusHistory = [
        ...(currentOrder.statusHistory || []),
        { status: 'Completed', at: nowIso, staffId: actor.actorId, staffName: actor.actorName, note: 'Payment verified & completed' },
      ];

      await appendOrderActivity(
        db,
        actor.ownerEmail,
        currentOrder,
        actor,
        'order_completed',
        `${actor.actorName} verified payment & completed ${currentOrder.orderNumber}`,
        { amountPaid: currentOrder.amountPaid, paymentMethod: payMethod },
        {
          previousStatus,
          newStatus: 'Completed',
          idempotencyKey: `complete:${currentOrder.id}`,
        }
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
      await syncHotelOrderIntoOwnerBackup(db, actor.ownerEmail, currentOrder);

      await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, currentOrder, 'order_completed', {
        previousStatus,
        includeVerifiers: true,
        ctx,
        deps,
      });

      return jsonResp({ ok: true, success: true, order: currentOrder }, 200, cors);
    }

    // Refund / Adjustment (/api/orders/:id/refund)
    if (action === 'refund' && method === 'POST') {
      if (!hasActorPerm(actor, 'refundOrders')) {
        return jsonResp({ ok: false, error: 'Permission denied: refundOrders required.' }, 403, cors);
      }
      const body: any = await request.json().catch(() => ({}));
      const amount = roundCurrency(Math.max(0, Number(body?.amount) || 0));
      const reason = String(body?.reason || '').trim();
      if (amount <= 0) return jsonResp({ ok: false, error: 'Refund amount must be greater than zero.' }, 400, cors);
      if (!reason) return jsonResp({ ok: false, error: 'Refund reason is required.' }, 400, cors);
      const maxRefundable = roundCurrency(Math.max(0, (currentOrder.amountPaid || 0) - (currentOrder.refundedAmount || 0)));
      if (amount > maxRefundable) {
        return jsonResp({ ok: false, error: `Refund cannot exceed net paid amount (${maxRefundable}).` }, 400, cors);
      }

      const nowIso = new Date().toISOString();
      const refundEntry: OrderRefundEntry = {
        id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        amount,
        method: String(body?.method || currentOrder.paymentMethod || 'Cash'),
        reason,
        refundedById: actor.actorId,
        refundedByName: actor.actorName,
        at: nowIso,
      };
      currentOrder.refundEntries = [...(currentOrder.refundEntries || []), refundEntry];
      currentOrder.refundedAmount = roundCurrency((currentOrder.refundedAmount || 0) + amount);
      const totals = calculateOrderTotals({
        items: currentOrder.items,
        discountAmount: currentOrder.discountAmount,
        additionalCharges: currentOrder.additionalCharges,
        deliveryFee: currentOrder.deliveryFee,
        orderType: currentOrder.orderType,
        amountPaid: currentOrder.amountPaid,
        refundedAmount: currentOrder.refundedAmount,
      });
      currentOrder.balanceDue = totals.balanceDue;
      currentOrder.paymentStatus = totals.paymentStatus;
      currentOrder.updatedAt = nowIso;
      currentOrder.version = Number(currentOrder.version || 1) + 1;

      await appendOrderActivity(
        db,
        actor.ownerEmail,
        currentOrder,
        actor,
        'order_refunded',
        `${actor.actorName} issued refund of ${amount} (${reason})`,
        { amount, reason },
        {
          previousStatus: currentOrder.status,
          newStatus: currentOrder.status,
          idempotencyKey: `refund:${currentOrder.id}:${refundEntry.id}`,
        }
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
      await upsertOrderNotificationsForOrder(db, actor.ownerEmail, actor, currentOrder, 'order_refunded', {
        previousStatus: currentOrder.status,
        reason,
        includeVerifiers: true,
        ctx,
        deps,
      });

      return jsonResp({ ok: true, success: true, order: currentOrder, refundEntry }, 200, cors);
    }
  }

  // 10. Scoped Allowed-Pages Data Pull & Sync for Signed-In Workers (/api/worker/pages-data)
  if (path === '/api/worker/pages-data' && method === 'GET') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    const allowed = actor.allowedPages || DEFAULT_WORKER_ALLOWED_PAGES;
    const needsBackupData = Boolean(
      allowed.stock ||
      allowed.sales ||
      allowed.services ||
      allowed.qrHosting ||
      allowed.receipts ||
      allowed.customers ||
      allowed.expense ||
      allowed.debts ||
      allowed.report ||
      allowed.shoppingList ||
      allowed.sectorWorkspace ||
      allowed.workers
    );

    if (!needsBackupData) {
      return jsonResp({ ok: true, success: true, allowedPages: allowed, pagesData: {} }, 200, cors);
    }

    const row: any = await db
      .prepare('SELECT backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
      .bind(`user_${actor.ownerEmail}`, actor.ownerEmail)
      .first()
      .catch(() => null);

    const backup = safeParseJson<Record<string, any>>(row?.backup_data, {});
    const pagesData: Record<string, any> = {};

    const toDelSet = (arr: unknown): Set<string> =>
      new Set(Array.isArray(arr) ? arr.map((x: any) => String(x || '').trim().toLowerCase()).filter(Boolean) : []);
    const delProdSet = toDelSet(backup.deletedProductIds);
    const delRecSet = toDelSet(backup.deletedReceiptIds);
    const delFacSet = toDelSet(backup.deletedFacilityIds);
    const delFacUsageSet = toDelSet(backup.deletedFacilityUsageIds);
    const delRoomSet = toDelSet(backup.deletedRoomIds);
    const delEvtSet = toDelSet(backup.deletedEventIds);
    const delWebSet = toDelSet(backup.deletedWebsiteIds);

    if (allowed.stock || allowed.sales || allowed.receipts || allowed.report) {
      pagesData.deletedProductIds = Array.from(delProdSet);
      pagesData.inventoryProducts = (Array.isArray(backup.inventoryProducts) ? backup.inventoryProducts : []).filter(
        (p: any) => p?.id && !delProdSet.has(String(p.id).trim().toLowerCase())
      );
      pagesData.productCategories = Array.isArray(backup.productCategories) ? backup.productCategories : [];
      pagesData.stockMovements = Array.isArray(backup.stockMovements) ? backup.stockMovements : [];
    }
    if (allowed.stock) {
      pagesData.suppliers = Array.isArray(backup.suppliers) ? backup.suppliers : [];
      pagesData.stockPurchases = Array.isArray(backup.stockPurchases) ? backup.stockPurchases : [];
    }
    if (allowed.sales || allowed.report) {
      pagesData.inventorySales = Array.isArray(backup.inventorySales) ? backup.inventorySales : [];
      pagesData.posDrafts = Array.isArray(backup.posDrafts) ? backup.posDrafts : [];
    }
    if (allowed.expense || allowed.report) {
      pagesData.inventoryExpenses = Array.isArray(backup.inventoryExpenses) ? backup.inventoryExpenses : [];
    }
    if (allowed.debts || allowed.report || allowed.services || allowed.sectorWorkspace || actor.isOwner || actor.isAssignedAdmin) {
      pagesData.schoolTerms = Array.isArray(backup.schoolTerms) ? backup.schoolTerms : [];
      pagesData.schoolTermArchives = Array.isArray(backup.schoolTermArchives) ? backup.schoolTermArchives : [];
    }
    if (allowed.debts || allowed.report || allowed.services) {
      pagesData.inventoryDebts = Array.isArray(backup.inventoryDebts) ? backup.inventoryDebts : [];
    }
    if (allowed.shoppingList) {
      pagesData.shoppingListItems = Array.isArray(backup.shoppingListItems) ? backup.shoppingListItems : [];
      pagesData.shoppingCategories = Array.isArray(backup.shoppingCategories) ? backup.shoppingCategories : [];
      pagesData.shoppingFolders = Array.isArray(backup.shoppingFolders) ? backup.shoppingFolders : [];
    }
    if (allowed.receipts) {
      pagesData.deletedReceiptIds = Array.from(delRecSet);
      pagesData.receipts = (Array.isArray(backup.receipts) ? backup.receipts : []).filter((r: any) => {
        if (!r?.id) return false;
        const rId = String(r.id).trim().toLowerCase();
        const rNum = String(r.receiptNumber || '').trim().toLowerCase();
        return !delRecSet.has(rId) && (!rNum || !delRecSet.has(rNum));
      });
    }
    if (allowed.customers || allowed.services || allowed.orders) {
      pagesData.customers = Array.isArray(backup.customers) ? backup.customers : [];
      pagesData.customerPayments = Array.isArray(backup.customerPayments) ? backup.customerPayments : [];
      pagesData.guestVisits = Array.isArray(backup.guestVisits) ? backup.guestVisits : [];
      pagesData.guestRoomAssignments = Array.isArray(backup.guestRoomAssignments) ? backup.guestRoomAssignments : [];
    }
    if (allowed.customers || allowed.services) {
      pagesData.agents = Array.isArray(backup.agents) ? backup.agents : [];
      pagesData.agentLedger = Array.isArray(backup.agentLedger) ? backup.agentLedger : [];
      if (allowed.customers) {
        pagesData.guestAmenities = Array.isArray(backup.guestAmenities) ? backup.guestAmenities : [];
        pagesData.guestRequests = Array.isArray(backup.guestRequests) ? backup.guestRequests : [];
      }
    }
    if (allowed.sectorWorkspace || allowed.services || actor.isOwner || actor.isAssignedAdmin) {
      const delSecSet = toDelSet(backup.deletedSectorRecordIds);
      pagesData.deletedSectorRecordIds = Array.from(delSecSet);
      pagesData.sectorRecords = (Array.isArray(backup.sectorRecords) ? backup.sectorRecords : []).filter(
        (r: any) => r?.id && !delSecSet.has(String(r.id).trim().toLowerCase())
      );
    }
    if (allowed.workers) {
      pagesData.staffAttendance = Array.isArray(backup.staffAttendance) ? backup.staffAttendance : [];
      pagesData.staffLosses = Array.isArray(backup.staffLosses) ? backup.staffLosses : [];
      pagesData.staffSales = Array.isArray(backup.staffSales) ? backup.staffSales : [];
      pagesData.staffIncidents = Array.isArray(backup.staffIncidents) ? backup.staffIncidents : [];
      pagesData.staffDuties = Array.isArray(backup.staffDuties) ? backup.staffDuties : [];
      pagesData.staffSalaryPayments = Array.isArray(backup.staffSalaryPayments) ? backup.staffSalaryPayments : [];
    }
    if (actor.isOwner || actor.isAssignedAdmin) {
      pagesData.businessStores = Array.isArray(backup.businessStores) ? backup.businessStores : [];
      pagesData.stockTransfers = Array.isArray(backup.stockTransfers) ? backup.stockTransfers : [];
      pagesData.returnedItems = Array.isArray(backup.returnedItems) ? backup.returnedItems : [];
      pagesData.cashRegisterSessions = Array.isArray(backup.cashRegisterSessions) ? backup.cashRegisterSessions : [];
      pagesData.salesLeads = Array.isArray(backup.salesLeads) ? backup.salesLeads : [];
      pagesData.moneyTransactions = Array.isArray(backup.moneyTransactions) ? backup.moneyTransactions : [];
      pagesData.financialYears = Array.isArray(backup.financialYears) ? backup.financialYears : [];
      pagesData.activityLogs = Array.isArray(backup.activityLogs) ? backup.activityLogs : [];
      pagesData.priceOverrides = Array.isArray(backup.priceOverrides) ? backup.priceOverrides : [];
      pagesData.adminRoles = Array.isArray(backup.adminRoles) ? backup.adminRoles : [];
      pagesData.adminMembers = Array.isArray(backup.adminMembers) ? backup.adminMembers : [];
    }
    if (allowed.services || allowed.report) {
      const [d1Facs, d1Usages] = await Promise.all([
        loadFacilitiesFromD1(db, actor.ownerEmail).catch(() => []),
        loadFacilityUsagesFromD1(db, actor.ownerEmail).catch(() => []),
      ]);
      const facMap = new Map<string, HotelFacility>();
      for (const f of (Array.isArray(backup.hotelFacilities) ? backup.hotelFacilities : [])) {
        if (f?.id && !delFacSet.has(String(f.id).trim().toLowerCase())) facMap.set(f.id, f);
      }
      for (const f of d1Facs) {
        if (!f?.id || delFacSet.has(String(f.id).trim().toLowerCase())) continue;
        const prev = facMap.get(f.id);
        if (!prev || String(f.updatedAt || '') >= String(prev.updatedAt || '')) facMap.set(f.id, f);
      }
      pagesData.deletedFacilityIds = Array.from(delFacSet);
      pagesData.hotelFacilities = Array.from(facMap.values()).filter((f) => canActorAccessBranch(actor, f.branchId));

      const usageMap = new Map<string, FacilityUsageRecord>();
      for (const u of (Array.isArray(backup.facilityUsages) ? backup.facilityUsages : [])) {
        if (u?.id && !delFacUsageSet.has(String(u.id).trim().toLowerCase())) usageMap.set(u.id, u);
      }
      for (const u of d1Usages) {
        if (!u?.id || delFacUsageSet.has(String(u.id).trim().toLowerCase())) continue;
        const prev = usageMap.get(u.id);
        if (!prev || String(u.updatedAt || '') >= String(prev.updatedAt || '')) usageMap.set(u.id, u);
      }
      pagesData.deletedFacilityUsageIds = Array.from(delFacUsageSet);
      pagesData.facilityUsages = Array.from(usageMap.values()).filter((u) => canActorAccessBranch(actor, u.branchId));
    }
    if (allowed.qrHosting) {
      pagesData.deletedRoomIds = Array.from(delRoomSet);
      pagesData.deletedEventIds = Array.from(delEvtSet);
      pagesData.deletedWebsiteIds = Array.from(delWebSet);
      pagesData.qrHostedPages = Array.isArray(backup.qrHostedPages) ? backup.qrHostedPages : [];
      pagesData.eventsQrItems = (Array.isArray(backup.eventsQrItems) ? backup.eventsQrItems : []).filter(
        (e: any) => e?.id && !delEvtSet.has(String(e.id).trim().toLowerCase())
      );
      pagesData.roomsQrItems = (Array.isArray(backup.roomsQrItems) ? backup.roomsQrItems : []).filter(
        (r: any) => r?.id && !delRoomSet.has(String(r.id).trim().toLowerCase())
      );
      pagesData.websitesQrItems = (Array.isArray(backup.websitesQrItems) ? backup.websitesQrItems : []).filter(
        (w: any) => w?.id && !delWebSet.has(String(w.id).trim().toLowerCase())
      );
      pagesData.socialsQrItems = Array.isArray(backup.socialsQrItems) ? backup.socialsQrItems : [];
    }

    return jsonResp({ ok: true, success: true, allowedPages: allowed, pagesData }, 200, cors);
  }

  if (path === '/api/worker/pages-data' && method === 'POST') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    const rawText = await request.text().catch(() => '');
    if (rawText.length > 12_000_000) {
      return jsonResp({ ok: false, error: 'Payload exceeds maximum allowed size.' }, 413, cors);
    }
    const body: any = safeParseJson<any>(rawText, {});
    const incoming = body?.pagesData;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return jsonResp({ ok: false, error: 'Invalid pagesData payload.' }, 400, cors);
    }

    const allowed = actor.allowedPages || DEFAULT_WORKER_ALLOWED_PAGES;
    const row: any = await db
      .prepare('SELECT id, backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
      .bind(`user_${actor.ownerEmail}`, actor.ownerEmail)
      .first()
      .catch(() => null);

    const backup: Record<string, any> = safeParseJson<Record<string, any>>(row?.backup_data, {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: { name: 'Briivu Business', email: actor.ownerEmail },
      settings: {},
      receipts: [],
    });

    const reconcileAuthorizedArray = <T extends Record<string, any>>(
      existingArrRaw: unknown,
      incomingArrRaw: unknown,
      rules: { allowAdd: boolean; allowEdit: boolean; allowDelete: boolean }
    ): T[] => {
      const existingArr = Array.isArray(existingArrRaw) ? (existingArrRaw as T[]) : [];
      const incomingArr = Array.isArray(incomingArrRaw) ? (incomingArrRaw as T[]) : [];
      const existingMap = new Map<string, T>();
      for (const item of existingArr) {
        if (item && item.id !== undefined && item.id !== null) {
          existingMap.set(String(item.id), item);
        }
      }
      const result: T[] = [];
      const seenIds = new Set<string>();
      for (const item of incomingArr) {
        if (!item || typeof item !== 'object') continue;
        const itemId = item.id !== undefined && item.id !== null ? String(item.id) : '';
        if (itemId && existingMap.has(itemId)) {
          seenIds.add(itemId);
          result.push(rules.allowEdit ? item : existingMap.get(itemId)!);
        } else if (rules.allowAdd) {
          if (itemId) seenIds.add(itemId);
          result.push(item);
        }
      }
      if (!rules.allowDelete) {
        for (const item of existingArr) {
          const itemId = item && item.id !== undefined && item.id !== null ? String(item.id) : '';
          if (itemId && !seenIds.has(itemId)) {
            result.push(item);
          }
        }
      }
      return result;
    };

    const mergeTombstones = (existingRaw: unknown, incomingRaw: unknown): string[] =>
      Array.from(
        new Set([
          ...(Array.isArray(existingRaw) ? existingRaw.map((x: any) => String(x || '').trim().toLowerCase()) : []),
          ...(Array.isArray(incomingRaw) ? incomingRaw.map((x: any) => String(x || '').trim().toLowerCase()) : []),
        ].filter(Boolean))
      ).slice(-500);

    const canStockWrite = hasActorPerm(actor, 'manageStock');
    const canStockDelete = allowed.stock && hasActorPerm(actor, 'deleteStock');
    const canStockDeduct = canStockWrite || hasActorPerm(actor, 'createSales') || hasActorPerm(actor, 'createReceipts') || hasActorPerm(actor, 'createOrders');
    if (Array.isArray(incoming.deletedProductIds) && canStockDelete) {
      backup.deletedProductIds = mergeTombstones(backup.deletedProductIds, incoming.deletedProductIds);
    }
    const delProdSet = new Set(Array.isArray(backup.deletedProductIds) ? backup.deletedProductIds.map((x: any) => String(x || '').trim().toLowerCase()) : []);
    if (Array.isArray(incoming.inventoryProducts) && (allowed.stock || allowed.sales || allowed.receipts)) {
      backup.inventoryProducts = reconcileAuthorizedArray(backup.inventoryProducts, incoming.inventoryProducts, {
        allowAdd: allowed.stock && canStockWrite,
        allowEdit: canStockDeduct,
        allowDelete: canStockDelete,
      }).filter((p: any) => p?.id && !delProdSet.has(String(p.id).trim().toLowerCase()));
      for (const delPid of Array.from(delProdSet)) {
        await db.prepare('DELETE FROM products WHERE LOWER(id) = ? AND LOWER(shop_id) = ?').bind(delPid, actor.ownerEmail).run().catch(() => {});
      }
      if (canStockWrite) {
        const upTime = new Date().toISOString();
        for (const p of backup.inventoryProducts) {
          if (!p?.id) continue;
          await db
            .prepare(`
              INSERT INTO products (id, shop_id, name, barcode, category, selling_price, cost_price, stock_quantity, image, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                name = excluded.name, barcode = excluded.barcode, category = excluded.category,
                selling_price = excluded.selling_price, cost_price = excluded.cost_price,
                stock_quantity = excluded.stock_quantity, image = excluded.image, updated_at = excluded.updated_at
            `)
            .bind(
              p.id,
              actor.ownerEmail,
              p.name || 'Unnamed Product',
              p.itemId || p.barcode || null,
              p.category || 'General',
              Number(p.sellingPrice || p.price || 0),
              Number(p.costPrice || 0),
              Number(p.quantity ?? 0),
              typeof p.image === 'string' && p.image.trim().startsWith('data:') ? null : (p.image || null),
              upTime
            )
            .run()
            .catch(() => {});
        }
      }
    }
    if (Array.isArray(incoming.productCategories) && allowed.stock) {
      backup.productCategories = reconcileAuthorizedArray(backup.productCategories, incoming.productCategories, {
        allowAdd: canStockWrite,
        allowEdit: canStockWrite,
        allowDelete: hasActorPerm(actor, 'deleteStock'),
      });
    }
    if (Array.isArray(incoming.suppliers) && allowed.stock) {
      backup.suppliers = reconcileAuthorizedArray(backup.suppliers, incoming.suppliers, {
        allowAdd: canStockWrite,
        allowEdit: canStockWrite,
        allowDelete: hasActorPerm(actor, 'deleteStock'),
      });
    }
    if (Array.isArray(incoming.stockPurchases) && allowed.stock) {
      backup.stockPurchases = reconcileAuthorizedArray(backup.stockPurchases, incoming.stockPurchases, {
        allowAdd: canStockWrite,
        allowEdit: canStockWrite,
        allowDelete: hasActorPerm(actor, 'deleteStock'),
      });
    }
    if (Array.isArray(incoming.stockMovements) && (allowed.stock || allowed.sales || allowed.receipts)) {
      backup.stockMovements = reconcileAuthorizedArray(backup.stockMovements, incoming.stockMovements, {
        allowAdd: canStockDeduct,
        allowEdit: canStockWrite,
        allowDelete: allowed.stock && hasActorPerm(actor, 'deleteStock'),
      });
    }
    if (Array.isArray(incoming.inventorySales) && allowed.sales) {
      backup.inventorySales = reconcileAuthorizedArray(backup.inventorySales, incoming.inventorySales, {
        allowAdd: hasActorPerm(actor, 'createSales'),
        allowEdit: hasActorPerm(actor, 'editSales'),
        allowDelete: hasActorPerm(actor, 'deleteSales'),
      });
    }
    if (Array.isArray(incoming.posDrafts) && allowed.sales) {
      backup.posDrafts = reconcileAuthorizedArray(backup.posDrafts, incoming.posDrafts, {
        allowAdd: hasActorPerm(actor, 'createSales'),
        allowEdit: true,
        allowDelete: true,
      });
    }
    if (Array.isArray(incoming.inventoryExpenses) && allowed.expense) {
      backup.inventoryExpenses = reconcileAuthorizedArray(backup.inventoryExpenses, incoming.inventoryExpenses, {
        allowAdd: hasActorPerm(actor, 'manageExpenses'),
        allowEdit: hasActorPerm(actor, 'manageExpenses'),
        allowDelete: hasActorPerm(actor, 'deleteExpenses'),
      });
    }
    if (Array.isArray(incoming.inventoryDebts) && allowed.debts) {
      backup.inventoryDebts = reconcileAuthorizedArray(backup.inventoryDebts, incoming.inventoryDebts, {
        allowAdd: hasActorPerm(actor, 'manageDebts'),
        allowEdit: hasActorPerm(actor, 'manageDebts'),
        allowDelete: hasActorPerm(actor, 'deleteDebts'),
      });
    }
    if (
      Array.isArray(incoming.schoolTerms) &&
      ((allowed.debts && hasActorPerm(actor, 'manageDebts')) ||
        ((allowed.sectorWorkspace || allowed.services) && hasActorPerm(actor, 'manageSectorRecords')) ||
        actor.isOwner ||
        actor.isAssignedAdmin)
    ) {
      backup.schoolTerms = incoming.schoolTerms;
    }
    if (
      Array.isArray(incoming.schoolTermArchives) &&
      ((allowed.debts && hasActorPerm(actor, 'manageDebts')) ||
        ((allowed.sectorWorkspace || allowed.services) && hasActorPerm(actor, 'manageSectorRecords')) ||
        actor.isOwner ||
        actor.isAssignedAdmin)
    ) {
      backup.schoolTermArchives = incoming.schoolTermArchives;
    }
    if (Array.isArray(incoming.shoppingListItems) && allowed.shoppingList) {
      backup.shoppingListItems = reconcileAuthorizedArray(backup.shoppingListItems, incoming.shoppingListItems, {
        allowAdd: hasActorPerm(actor, 'manageShoppingList'),
        allowEdit: hasActorPerm(actor, 'manageShoppingList'),
        allowDelete: hasActorPerm(actor, 'deleteShoppingList'),
      });
    }
    if (Array.isArray(incoming.shoppingCategories) && allowed.shoppingList) {
      backup.shoppingCategories = reconcileAuthorizedArray(backup.shoppingCategories, incoming.shoppingCategories, {
        allowAdd: hasActorPerm(actor, 'manageShoppingList'),
        allowEdit: hasActorPerm(actor, 'manageShoppingList'),
        allowDelete: hasActorPerm(actor, 'deleteShoppingList'),
      });
    }
    if (Array.isArray(incoming.deletedReceiptIds) && allowed.receipts && hasActorPerm(actor, 'deleteReceipts')) {
      backup.deletedReceiptIds = mergeTombstones(backup.deletedReceiptIds, incoming.deletedReceiptIds);
    }
    if (Array.isArray(incoming.receipts) && allowed.receipts) {
      const delRecSet = new Set(Array.isArray(backup.deletedReceiptIds) ? backup.deletedReceiptIds.map((x: any) => String(x || '').trim().toLowerCase()) : []);
      backup.receipts = reconcileAuthorizedArray(backup.receipts, incoming.receipts, {
        allowAdd: hasActorPerm(actor, 'createReceipts'),
        allowEdit: hasActorPerm(actor, 'editReceipts'),
        allowDelete: hasActorPerm(actor, 'deleteReceipts'),
      }).filter((r: any) => r?.id && !delRecSet.has(String(r.id).trim().toLowerCase()) && !delRecSet.has(String(r.receiptNumber || '').trim().toLowerCase()));
    }
    if (allowed.services) {
      const canManageFac = hasActorPerm(actor, 'manageFacilities');
      const canDeleteFac = hasActorPerm(actor, 'deleteFacilities');
      const canRecordFac = canManageFac || hasActorPerm(actor, 'recordFacilityUsage');
      if (Array.isArray(incoming.deletedFacilityIds) && canDeleteFac) {
        backup.deletedFacilityIds = mergeTombstones(backup.deletedFacilityIds, incoming.deletedFacilityIds);
      }
      if (Array.isArray(incoming.deletedFacilityUsageIds) && canDeleteFac) {
        backup.deletedFacilityUsageIds = mergeTombstones(backup.deletedFacilityUsageIds, incoming.deletedFacilityUsageIds);
      }
      const delFacSet = new Set(Array.isArray(backup.deletedFacilityIds) ? backup.deletedFacilityIds.map((x: any) => String(x || '').trim().toLowerCase()) : []);
      const delUsageSet = new Set(Array.isArray(backup.deletedFacilityUsageIds) ? backup.deletedFacilityUsageIds.map((x: any) => String(x || '').trim().toLowerCase()) : []);
      if (Array.isArray(incoming.hotelFacilities)) {
        backup.hotelFacilities = reconcileAuthorizedArray(backup.hotelFacilities, incoming.hotelFacilities, {
          allowAdd: canManageFac,
          allowEdit: canManageFac,
          allowDelete: canDeleteFac,
        }).filter((f: any) => f?.id && !delFacSet.has(String(f.id).trim().toLowerCase()));
      }
      if (Array.isArray(incoming.facilityUsages)) {
        backup.facilityUsages = reconcileAuthorizedArray(backup.facilityUsages, incoming.facilityUsages, {
          allowAdd: canRecordFac,
          allowEdit: canRecordFac,
          allowDelete: canDeleteFac,
        }).filter((u: any) => u?.id && !delUsageSet.has(String(u.id).trim().toLowerCase()));
      }
    }
    const canWriteGuestCustomerRecords =
      allowed.customers ||
      (allowed.orders &&
        (hasActorPerm(actor, 'createOrders') ||
          hasActorPerm(actor, 'updateOrderStatus') ||
          hasActorPerm(actor, 'manageCustomers') ||
          hasActorGuestPerm(actor, 'checkInGuests') ||
          hasActorGuestPerm(actor, 'checkOutGuests') ||
          hasActorGuestPerm(actor, 'registerGuests')));
    if (Array.isArray(incoming.customers) && canWriteGuestCustomerRecords) {
      backup.customers = reconcileAuthorizedArray(backup.customers, incoming.customers, {
        allowAdd: allowed.customers
          ? hasActorPerm(actor, 'manageCustomers') || hasActorGuestPerm(actor, 'registerGuests')
          : true,
        allowEdit: allowed.customers
          ? hasActorPerm(actor, 'manageCustomers') || hasActorGuestPerm(actor, 'registerGuests')
          : true,
        allowDelete: allowed.customers && hasActorPerm(actor, 'deleteGuests'),
      });
    }
    if (Array.isArray(incoming.guestVisits) && canWriteGuestCustomerRecords) {
      backup.guestVisits = reconcileAuthorizedArray(backup.guestVisits, incoming.guestVisits, {
        allowAdd: true,
        allowEdit: true,
        allowDelete: allowed.customers && hasActorPerm(actor, 'deleteGuests'),
      });
    }
    if (Array.isArray(incoming.guestRoomAssignments) && canWriteGuestCustomerRecords) {
      backup.guestRoomAssignments = reconcileAuthorizedArray(
        backup.guestRoomAssignments,
        incoming.guestRoomAssignments,
        {
          allowAdd: true,
          allowEdit: true,
          allowDelete: allowed.customers && hasActorPerm(actor, 'deleteGuests'),
        }
      );
    }
    if (Array.isArray(incoming.guestAmenities) && allowed.customers) {
      backup.guestAmenities = reconcileAuthorizedArray(backup.guestAmenities, incoming.guestAmenities, {
        allowAdd: hasActorGuestPerm(actor, 'manageAmenities'),
        allowEdit: hasActorGuestPerm(actor, 'manageAmenities'),
        allowDelete: allowed.customers && hasActorPerm(actor, 'deleteGuests'),
      });
    }
    if (Array.isArray(incoming.guestRequests) && allowed.customers) {
      backup.guestRequests = reconcileAuthorizedArray(backup.guestRequests, incoming.guestRequests, {
        allowAdd: hasActorGuestPerm(actor, 'manageRequests'),
        allowEdit: hasActorGuestPerm(actor, 'manageRequests'),
        allowDelete: allowed.customers && hasActorPerm(actor, 'deleteGuests'),
      });
    }
    if (Array.isArray(incoming.agents) && allowed.customers) {
      backup.agents = reconcileAuthorizedArray(backup.agents, incoming.agents, {
        allowAdd: hasActorPerm(actor, 'manageCustomers'),
        allowEdit: hasActorPerm(actor, 'manageCustomers'),
        allowDelete: hasActorPerm(actor, 'deleteGuests'),
      });
    }
    if (Array.isArray(incoming.agentLedger) && allowed.customers) {
      backup.agentLedger = reconcileAuthorizedArray(backup.agentLedger, incoming.agentLedger, {
        allowAdd: hasActorPerm(actor, 'manageCustomers'),
        allowEdit: hasActorPerm(actor, 'manageCustomers'),
        allowDelete: hasActorPerm(actor, 'deleteGuests'),
      });
    }
    const canAccessSectorSync = Boolean(allowed.sectorWorkspace || allowed.services || actor.isOwner || actor.isAssignedAdmin);
    if (Array.isArray(incoming.deletedSectorRecordIds) && canAccessSectorSync && hasActorPerm(actor, 'deleteSectorRecords')) {
      backup.deletedSectorRecordIds = mergeTombstones(backup.deletedSectorRecordIds, incoming.deletedSectorRecordIds);
    }
    if (Array.isArray(incoming.sectorRecords) && canAccessSectorSync) {
      const delSecSet = new Set(
        Array.isArray(backup.deletedSectorRecordIds)
          ? backup.deletedSectorRecordIds.map((x: any) => String(x || '').trim().toLowerCase())
          : []
      );
      const canAddSec = hasActorPerm(actor, 'manageSectorRecords');
      const canEditSec = hasActorPerm(actor, 'manageSectorRecords');
      const existingSec = Array.isArray(backup.sectorRecords) ? backup.sectorRecords : [];
      const secMap = new Map<string, any>();
      for (const item of existingSec) {
        if (item?.id && !delSecSet.has(String(item.id).trim().toLowerCase())) {
          secMap.set(String(item.id), item);
        }
      }
      for (const inc of incoming.sectorRecords) {
        if (!inc || typeof inc !== 'object' || !inc.id) continue;
        const sid = String(inc.id);
        if (delSecSet.has(sid.trim().toLowerCase())) continue;
        const prev = secMap.get(sid);
        if (prev) {
          if (canEditSec) {
            const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime() || 0;
            const incTs = new Date(inc.updatedAt || inc.createdAt || 0).getTime() || 0;
            if (incTs >= prevTs) {
              secMap.set(sid, inc);
            }
          }
        } else if (canAddSec) {
          secMap.set(sid, inc);
        }
      }
      backup.sectorRecords = Array.from(secMap.values());
    }
    if (allowed.workers) {
      const canManageWorkers = hasActorPerm(actor, 'manageWorkers');
      const canDelStaff = hasActorPerm(actor, 'deleteStaff');
      if (Array.isArray(incoming.staffAttendance)) {
        backup.staffAttendance = reconcileAuthorizedArray(backup.staffAttendance, incoming.staffAttendance, { allowAdd: canManageWorkers, allowEdit: canManageWorkers, allowDelete: canDelStaff });
      }
      if (Array.isArray(incoming.staffLosses)) {
        backup.staffLosses = reconcileAuthorizedArray(backup.staffLosses, incoming.staffLosses, { allowAdd: canManageWorkers, allowEdit: canManageWorkers, allowDelete: canDelStaff });
      }
      if (Array.isArray(incoming.staffSales)) {
        backup.staffSales = reconcileAuthorizedArray(backup.staffSales, incoming.staffSales, { allowAdd: canManageWorkers, allowEdit: canManageWorkers, allowDelete: canDelStaff });
      }
      if (Array.isArray(incoming.staffIncidents)) {
        backup.staffIncidents = reconcileAuthorizedArray(backup.staffIncidents, incoming.staffIncidents, { allowAdd: canManageWorkers, allowEdit: canManageWorkers, allowDelete: canDelStaff });
      }
      if (Array.isArray(incoming.staffDuties)) {
        backup.staffDuties = reconcileAuthorizedArray(backup.staffDuties, incoming.staffDuties, { allowAdd: canManageWorkers, allowEdit: canManageWorkers, allowDelete: canDelStaff });
      }
      if (Array.isArray(incoming.staffSalaryPayments)) {
        backup.staffSalaryPayments = reconcileAuthorizedArray(backup.staffSalaryPayments, incoming.staffSalaryPayments, { allowAdd: canManageWorkers, allowEdit: canManageWorkers, allowDelete: canDelStaff });
      }
    }
    if (Array.isArray(incoming.shoppingFolders) && allowed.shoppingList) {
      backup.shoppingFolders = reconcileAuthorizedArray(backup.shoppingFolders, incoming.shoppingFolders, {
        allowAdd: hasActorPerm(actor, 'manageShoppingList'),
        allowEdit: hasActorPerm(actor, 'manageShoppingList'),
        allowDelete: hasActorPerm(actor, 'deleteShoppingList'),
      });
    }
    if (actor.isOwner || actor.isAssignedAdmin) {
      const canAddMore = actor.isOwner || Boolean(actor.adminPermissions?.add);
      const canEditMore = actor.isOwner || Boolean(actor.adminPermissions?.edit);
      const canDelMore = actor.isOwner || Boolean(actor.adminPermissions?.delete);
      const moreRules = { allowAdd: canAddMore, allowEdit: canEditMore, allowDelete: canDelMore };
      if (Array.isArray(incoming.customerPayments)) {
        backup.customerPayments = reconcileAuthorizedArray(backup.customerPayments, incoming.customerPayments, moreRules);
      }
      if (Array.isArray(incoming.priceOverrides)) {
        backup.priceOverrides = reconcileAuthorizedArray(backup.priceOverrides, incoming.priceOverrides, moreRules);
      }
      if (Array.isArray(incoming.businessStores)) {
        backup.businessStores = reconcileAuthorizedArray(backup.businessStores, incoming.businessStores, moreRules);
      }
      if (Array.isArray(incoming.stockTransfers)) {
        backup.stockTransfers = reconcileAuthorizedArray(backup.stockTransfers, incoming.stockTransfers, moreRules);
      }
      if (Array.isArray(incoming.returnedItems)) {
        backup.returnedItems = reconcileAuthorizedArray(backup.returnedItems, incoming.returnedItems, moreRules);
      }
      if (Array.isArray(incoming.cashRegisterSessions)) {
        backup.cashRegisterSessions = reconcileAuthorizedArray(backup.cashRegisterSessions, incoming.cashRegisterSessions, moreRules);
      }
      if (Array.isArray(incoming.salesLeads)) {
        backup.salesLeads = reconcileAuthorizedArray(backup.salesLeads, incoming.salesLeads, moreRules);
      }
      if (Array.isArray(incoming.moneyTransactions)) {
        backup.moneyTransactions = reconcileAuthorizedArray(backup.moneyTransactions, incoming.moneyTransactions, moreRules);
      }
      if (Array.isArray(incoming.financialYears)) {
        backup.financialYears = reconcileAuthorizedArray(backup.financialYears, incoming.financialYears, moreRules);
      }
      if (Array.isArray(incoming.activityLogs)) {
        backup.activityLogs = reconcileAuthorizedArray(backup.activityLogs, incoming.activityLogs, moreRules);
      }
      if (Array.isArray(incoming.adminRoles)) {
        backup.adminRoles = reconcileAuthorizedArray(backup.adminRoles, incoming.adminRoles, moreRules);
      }
      if (Array.isArray(incoming.adminMembers)) {
        backup.adminMembers = reconcileAuthorizedArray(backup.adminMembers, incoming.adminMembers, moreRules);
      }
    }
    if (allowed.qrHosting && actor.qrPermissions?.viewQrSection) {
      const qrRules = {
        allowAdd: Boolean(actor.qrPermissions.uploadQrPhotosAndItems),
        allowEdit: Boolean(actor.qrPermissions.editQrPhotosAndItems),
        allowDelete: Boolean(actor.qrPermissions.deleteQrPhotosAndItems),
      };
      if (Array.isArray(incoming.deletedRoomIds) && qrRules.allowDelete) {
        backup.deletedRoomIds = mergeTombstones(backup.deletedRoomIds, incoming.deletedRoomIds);
      }
      if (Array.isArray(incoming.deletedEventIds) && qrRules.allowDelete) {
        backup.deletedEventIds = mergeTombstones(backup.deletedEventIds, incoming.deletedEventIds);
      }
      if (Array.isArray(incoming.deletedWebsiteIds) && qrRules.allowDelete) {
        backup.deletedWebsiteIds = mergeTombstones(backup.deletedWebsiteIds, incoming.deletedWebsiteIds);
      }
      if (Array.isArray(incoming.qrHostedPages)) {
        backup.qrHostedPages = reconcileAuthorizedArray(backup.qrHostedPages, incoming.qrHostedPages, qrRules);
      }
      if (Array.isArray(incoming.eventsQrItems)) {
        backup.eventsQrItems = reconcileAuthorizedArray(backup.eventsQrItems, incoming.eventsQrItems, qrRules);
      }
      if (Array.isArray(incoming.roomsQrItems)) {
        backup.roomsQrItems = reconcileAuthorizedArray(backup.roomsQrItems, incoming.roomsQrItems, qrRules);
      }
      if (Array.isArray(incoming.websitesQrItems)) {
        const mergedWebDelSet = new Set(
          (Array.isArray(backup.deletedWebsiteIds) ? backup.deletedWebsiteIds : []).map((x: any) => String(x || '').trim().toLowerCase())
        );
        backup.websitesQrItems = reconcileAuthorizedArray(backup.websitesQrItems, incoming.websitesQrItems, qrRules)
          .filter((w: any) => w?.id && !mergedWebDelSet.has(String(w.id).trim().toLowerCase()));
      }
      if (Array.isArray(incoming.socialsQrItems)) {
        backup.socialsQrItems = reconcileAuthorizedArray(backup.socialsQrItems, incoming.socialsQrItems, qrRules);
      }
    }

    const nowIso = new Date().toISOString();
    backup.exportedAt = nowIso;
    const backupId = row?.id || `user_${actor.ownerEmail}`;
    await db
      .prepare(`
        INSERT INTO backups (id, user_email, backup_data, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          backup_data = excluded.backup_data,
          updated_at = excluded.updated_at
      `)
      .bind(backupId, actor.ownerEmail, JSON.stringify(backup), nowIso)
      .run();

    return jsonResp({ ok: true, success: true, updatedAt: nowIso }, 200, cors);
  }

  return null;
}

export async function loadFacilitiesFromD1(db: any, ownerEmail: string): Promise<HotelFacility[]> {
  if (!db) return [];
  const rows: any = await db
    .prepare('SELECT id, name, preset_key, pricing_method, price, is_available, branch_id, facility_json, created_at, updated_at FROM hotel_facilities WHERE LOWER(user_email) = ? ORDER BY name ASC')
    .bind(ownerEmail.toLowerCase().trim())
    .all()
    .catch(() => ({ results: [] }));
  const out: HotelFacility[] = [];
  for (const r of rows?.results || []) {
    const parsed = safeParseJson<HotelFacility | null>(r.facility_json, null);
    if (parsed && parsed.id) {
      out.push(parsed);
    } else if (r.id) {
      out.push({
        id: String(r.id),
        name: String(r.name || 'Facility'),
        presetKey: (r.preset_key || 'custom') as any,
        pricingMethod: (r.pricing_method || 'per_person') as FacilityPricingMethod,
        price: Number(r.price || 0),
        isAvailable: Number(r.is_available ?? 1) !== 0,
        assignedWorkerIds: [],
        branchId: r.branch_id || undefined,
        createdAt: String(r.created_at || new Date().toISOString()),
        updatedAt: String(r.updated_at || new Date().toISOString()),
      });
    }
  }
  return out;
}

export async function loadFacilityUsagesFromD1(db: any, ownerEmail: string): Promise<FacilityUsageRecord[]> {
  if (!db) return [];
  const rows: any = await db
    .prepare('SELECT id, usage_json, updated_at FROM facility_usages WHERE LOWER(user_email) = ? ORDER BY used_at DESC LIMIT 1000')
    .bind(ownerEmail.toLowerCase().trim())
    .all()
    .catch(() => ({ results: [] }));
  const out: FacilityUsageRecord[] = [];
  for (const r of rows?.results || []) {
    const parsed = safeParseJson<FacilityUsageRecord | null>(r.usage_json, null);
    if (parsed && parsed.id) {
      out.push(parsed);
    }
  }
  return out;
}
