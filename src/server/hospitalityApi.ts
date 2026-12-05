import {
  BusinessBranch,
  BusinessDepartment,
  BusinessOrder,
  BusinessRoom,
  BusinessWorker,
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
  StaffOrderPermissions,
  WorkerAllowedPages,
} from '../types';
import {
  DEFAULT_WORKER_ALLOWED_PAGES,
  FULL_OWNER_ALLOWED_PAGES,
  FULL_OWNER_ORDER_PERMISSIONS,
  calculateOrderTotals,
  calculateRoomBookingCharge,
  canTransitionOrderStatus,
  getRolePresetPermissions,
  intervalsOverlap,
  isOrderPreparingOrLater,
  resolveItemDepartment,
  resolveWorkerAllowedPages,
} from '../utils/orderHelpers';
import { roundCurrency } from '../utils/unitConversion';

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
}

export interface ActorContext {
  ok: true;
  sessionId: string;
  ownerEmail: string;
  isOwner: boolean;
  actorId: string;
  actorName: string;
  actorRole: string;
  branchId: string; // 'all' for owners or unrestricted managers
  branchName?: string;
  departmentIds: string[];
  permissions: StaffOrderPermissions;
  allowedPages: WorkerAllowedPages;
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
      ];

      await executeD1Batch(db, statements, 25);

      const alterStatements = [
        `ALTER TABLE brivu_sessions ADD COLUMN worker_id TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN business_owner_email TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN branch_id TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN is_worker_session INTEGER DEFAULT 0`,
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
      ];

      for (const sql of alterStatements) {
        try {
          await db.prepare(sql).run();
        } catch {
          // Column already exists
        }
      }

      try {
        await db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_client_req ON orders(user_email, client_request_id)`).run();
        await db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_branch ON orders(user_email, branch_id, updated_at)`).run();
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

export function hasActorPerm(actor: ActorContext, key: OrderPermissionKey): boolean {
  if (actor.isOwner) return true;
  if (key === 'viewOrders') {
    return Boolean(actor.permissions.viewOrders || actor.permissions.viewAllOrders);
  }
  return Boolean(actor.permissions[key]);
}

export function canActorAccessBranch(actor: ActorContext, targetBranchId?: string | null): boolean {
  if (actor.isOwner || !actor.branchId || actor.branchId === 'all') return true;
  const target = String(targetBranchId || '').trim();
  if (!target) return true;
  return target === actor.branchId;
}

export function parseWorkerRow(row: any): BusinessWorker {
  const embedded = safeParseJson<Partial<BusinessWorker>>(row?.worker_json, {});
  const orderPermissions = safeParseJson<StaffOrderPermissions>(
    row?.order_permissions_json,
    embedded.orderPermissions || getRolePresetPermissions(row?.role || embedded.role)
  );
  const guestPermissions = safeParseJson<any>(row?.guest_permissions_json, embedded.guestPermissions);
  const departmentIds = safeParseJson<string[]>(
    row?.department_ids_json,
    Array.isArray(embedded.departmentIds) ? embedded.departmentIds : []
  );
  const isActive =
    row?.is_active !== undefined && row?.is_active !== null
      ? Number(row.is_active) !== 0
      : embedded.isActive !== false;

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
    allowedPages: resolveWorkerAllowedPages({ allowedPages: embedded.allowedPages }),
    createdAt: embedded.createdAt || String(row?.updated_at || new Date().toISOString()),
    updatedAt: String(row?.updated_at || embedded.updatedAt || new Date().toISOString()),
  };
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
      `SELECT id, user_id, user_email, worker_id, business_owner_email, branch_id, is_worker_session, created_at, expires_at, last_seen_at, revoked_at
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
  const isWorkerSession = Number(sess.is_worker_session) === 1 || Boolean(sess.worker_id);

  if (isWorkerSession) {
    const ownerEmail = String(sess.business_owner_email || '').toLowerCase().trim();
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
    const worker = parseWorkerRow(staffRow);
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

    const touch = db
      .prepare('UPDATE brivu_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?')
      .bind(nowMs, Math.min(nowMs + deps.sessionInactivityMs, createdAt + deps.sessionMaxAgeMs), sess.id)
      .run()
      .catch(() => {});
    if (ctx?.waitUntil) ctx.waitUntil(touch);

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
      allowedPages: resolveWorkerAllowedPages(worker),
      worker,
    };
  }

  if (sess.revoked_at || expiresAt <= nowMs || nowMs >= createdAt + deps.sessionMaxAgeMs) {
    return { ok: false, status: 401, expired: true, error: 'Session expired. Please sign in again.' };
  }

  const touch = db
    .prepare('UPDATE brivu_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?')
    .bind(nowMs, Math.min(nowMs + deps.sessionInactivityMs, createdAt + deps.sessionMaxAgeMs), sess.id)
    .run()
    .catch(() => {});
  if (ctx?.waitUntil) ctx.waitUntil(touch);

  const ownerEmail = String(sess.user_email || sess.user_id || '').toLowerCase().trim();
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
  let menuCategories: MenuCategory[] = (catRows?.results || []).map((r: any) => safeParseJson(r.category_json, null)).filter(Boolean);
  if (menuCategories.length > 0) {
    const legacyRename: Record<string, { legacyNames: string[]; nextName: string; sortOrder: number }> = {
      'mcat-soft-drinks': { legacyNames: ['soda, water & juice'], nextName: 'Drinks', sortOrder: 2 },
      'mcat-alcohol': { legacyNames: ['beer, wine & spirits'], nextName: 'Beer & Cider', sortOrder: 3 },
      'mcat-snacks': { legacyNames: ['snacks & breakfast'], nextName: 'Desserts & Sweets', sortOrder: 6 },
    };
    let migratedAny = false;
    menuCategories = menuCategories.map((c) => {
      const rule = legacyRename[c.id];
      if (rule && rule.legacyNames.includes(String(c.name || '').trim().toLowerCase())) {
        migratedAny = true;
        return { ...c, name: rule.nextName, sortOrder: rule.sortOrder };
      }
      return c;
    });
    if (migratedAny) {
      const nowIso = new Date().toISOString();
      const catIds = new Set(menuCategories.map((c) => c.id));
      if (!catIds.has('mcat-wines-liquors')) {
        menuCategories.push({ id: 'mcat-wines-liquors', name: 'Wines & Liquors', kind: 'alcoholic_drink', sortOrder: 4, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: nowIso, updatedAt: nowIso });
      }
      if (!catIds.has('mcat-cocktails')) {
        menuCategories.push({ id: 'mcat-cocktails', name: 'Cocktails & Mocktails', kind: 'alcoholic_drink', sortOrder: 5, defaultDepartmentId: 'dept-bar', isActive: true, createdAt: nowIso, updatedAt: nowIso });
      }
      menuCategories.sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
    }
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
  details?: Record<string, any>
): Promise<OrderActivityEntry> {
  const entry: OrderActivityEntry = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    action,
    summary,
    actorId: actor.actorId,
    actorName: actor.actorName,
    actorRole: actor.actorRole,
    details,
  };
  order.activityHistory = [...(order.activityHistory || []), entry];
  await db
    .prepare(
      `INSERT INTO order_activity_logs (id, order_id, user_email, action, summary, actor_id, actor_name, actor_role, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      details ? JSON.stringify(details) : null,
      entry.at
    )
    .run()
    .catch(() => {});
  return entry;
}

async function emitOrderNotification(
  db: any,
  ownerEmail: string,
  notif: Omit<OrderNotificationItem, 'id' | 'createdAt'>
): Promise<OrderNotificationItem> {
  const full: OrderNotificationItem = {
    ...notif,
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  await db
    .prepare(
      `INSERT INTO order_notifications (id, user_email, order_id, order_number, event_type, title, message, branch_id, notification_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      full.id,
      ownerEmail,
      full.orderId,
      full.orderNumber,
      full.eventType,
      full.title,
      full.message,
      full.branchId || null,
      JSON.stringify(full),
      full.createdAt
    )
    .run()
    .catch(() => {});
  return full;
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

  // 1. Worker Login (Email + Password or PIN)
  if (path === '/api/worker/login' && method === 'POST') {
    if (!db) return jsonResp({ ok: false, error: 'Database not bound on server.' }, 503, cors);
    await ensureHospitalityD1Tables(db, deps.executeD1Batch);
    const body: any = await request.json().catch(() => ({}));
    const email = String(body?.email || '').toLowerCase().trim();
    const password = typeof body?.password === 'string' ? body.password : '';
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    const businessEmail = String(body?.businessEmail || '').toLowerCase().trim();

    if (!email || !email.includes('@')) {
      return jsonResp({ ok: false, error: 'Please enter a valid worker email address.' }, 400, cors);
    }
    if (!password && !pin) {
      return jsonResp({ ok: false, error: 'Password or access PIN is required.' }, 400, cors);
    }

    let query = `SELECT * FROM staff_directory WHERE LOWER(email) = ?`;
    const binds: any[] = [email];
    if (businessEmail) {
      query += ` AND LOWER(user_email) = ?`;
      binds.push(businessEmail);
    }
    const rowsRes: any = await db.prepare(query).bind(...binds).all().catch(() => ({ results: [] }));
    const matches = rowsRes?.results || [];
    if (matches.length === 0) {
      return jsonResp({ ok: false, error: 'Worker account not found for this email.' }, 401, cors);
    }
    if (matches.length > 1 && !businessEmail) {
      return jsonResp(
        {
          ok: false,
          multipleWorkspaces: true,
          workspaces: matches.map((m: any) => ({ businessEmail: m.user_email, workerName: m.name, role: m.role })),
          error: 'Multiple businesses found for this worker email. Please enter your business email.',
        },
        409,
        cors
      );
    }

    const row = matches[0];
    const worker = parseWorkerRow(row);
    if (worker.isActive === false) {
      return jsonResp({ ok: false, error: 'Your worker account is deactivated. Contact your owner or manager.' }, 403, cors);
    }

    let credentialOk = false;
    if (password && row.password_hash && row.password_salt) {
      credentialOk = await deps.verifyPasswordPBKDF2(password, String(row.password_hash), String(row.password_salt));
    } else if (pin && row.pin_hash && row.pin_salt) {
      credentialOk = await deps.verifyPasswordPBKDF2(pin, String(row.pin_hash), String(row.pin_salt));
    } else if (password && row.pin_hash && row.pin_salt) {
      credentialOk = await deps.verifyPasswordPBKDF2(password, String(row.pin_hash), String(row.pin_salt));
    }

    if (!credentialOk) {
      return jsonResp({ ok: false, error: 'Invalid email or worker password/PIN.' }, 401, cors);
    }

    const ownerEmail = String(row.user_email || '').toLowerCase().trim();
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
          id, token_hash, user_id, user_email, worker_id, business_owner_email, branch_id, is_worker_session,
          device_label, created_at, expires_at, last_seen_at, revoked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, NULL)
      `)
      .bind(
        sessionId,
        tokenHash,
        email,
        email,
        worker.id,
        ownerEmail,
        worker.branchId || null,
        deviceLabel,
        nowMs,
        expiresAt,
        nowMs
      )
      .run();

    await db
      .prepare(`UPDATE staff_directory SET last_login_at = ?, invite_status = 'active', updated_at = ? WHERE id = ? AND LOWER(user_email) = ?`)
      .bind(nowIso, nowIso, worker.id, ownerEmail)
      .run()
      .catch(() => {});

    const bizRow: any = await db
      .prepare('SELECT * FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(ownerEmail)
      .first()
      .catch(() => null);

    const userPayload = {
      id: `worker:${worker.id}`,
      email,
      name: worker.name,
      provider: 'worker',
      emailVerified: true,
      syncedToCloudflare: true,
      isWorkerSession: true,
      workerId: worker.id,
      businessOwnerEmail: ownerEmail,
      workerRole: worker.role || 'Waiter',
      branchId: worker.branchId,
      branchName: worker.branchName,
      departmentIds: worker.departmentIds || [],
      defaultAttendantId: worker.defaultAttendantId,
      defaultAttendantName: worker.defaultAttendantName,
      workerPermissions: worker.orderPermissions,
      guestPermissions: worker.guestPermissions,
      allowedPages: worker.allowedPages || DEFAULT_WORKER_ALLOWED_PAGES,
      isActive: true,
    };

    return jsonResp(
      {
        ok: true,
        success: true,
        user: userPayload,
        worker,
        sessionToken: rawSessionToken,
        sessionId,
        expiresAt,
        businessProfile: bizRow || null,
        message: `Signed in as ${worker.name} (${worker.role || 'Worker'}).`,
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
      const rowsRes: any = await db
        .prepare('SELECT * FROM staff_directory WHERE LOWER(user_email) = ? ORDER BY name ASC')
        .bind(actor.ownerEmail)
        .all();
      let list = (rowsRes?.results || []).map((r: any) => parseWorkerRow(r));
      if (!actor.isOwner && actor.branchId && actor.branchId !== 'all') {
        list = list.filter((w: BusinessWorker) => !w.branchId || w.branchId === actor.branchId);
      }
      if (!canFullManage) {
        // Non-managers receive safe roster for order assignment/forwarding without salary/NIN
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
      const orderPerms = workerInput.orderPermissions || getRolePresetPermissions(workerInput.role);
      const isActive = workerInput.isActive !== false;

      let pwHash: string | null = null;
      let pwSalt: string | null = null;
      if (typeof body?.password === 'string' && body.password.trim().length >= 4) {
        const res = await deps.hashPasswordPBKDF2(body.password.trim());
        pwHash = res.hashHex;
        pwSalt = res.saltHex;
      }

      let pinHash: string | null = null;
      let pinSalt: string | null = null;
      if (typeof body?.pin === 'string' && body.pin.trim().length >= 4) {
        const res = await deps.hashPasswordPBKDF2(body.pin.trim());
        pinHash = res.hashHex;
        pinSalt = res.saltHex;
      }

      const existing: any = await db
        .prepare('SELECT password_hash, password_salt, pin_hash, pin_salt FROM staff_directory WHERE id = ? AND LOWER(user_email) = ?')
        .bind(id, actor.ownerEmail)
        .first()
        .catch(() => null);

      const finalPwHash = pwHash || existing?.password_hash || null;
      const finalPwSalt = pwSalt || existing?.password_salt || null;
      const finalPinHash = pinHash || existing?.pin_hash || null;
      const finalPinSalt = pinSalt || existing?.pin_salt || null;

      const workerDoc: BusinessWorker = {
        ...workerInput,
        id,
        email: cleanEmail || undefined,
        isActive,
        orderPermissions: orderPerms,
        allowedPages: resolveWorkerAllowedPages(workerInput),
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
        .prepare('SELECT branch_json FROM branches WHERE LOWER(user_email) = ? ORDER BY name ASC')
        .bind(actor.ownerEmail)
        .all();
      let branches = (rows?.results || []).map((r: any) => safeParseJson(r.branch_json, null)).filter(Boolean);
      if (!actor.isOwner && actor.branchId && actor.branchId !== 'all') {
        branches = branches.filter((b: BusinessBranch) => b.id === actor.branchId);
      }
      return jsonResp({ ok: true, success: true, branches }, 200, cors);
    }

    if (!actor.isOwner && !hasActorPerm(actor, 'manageWorkers')) {
      return jsonResp({ ok: false, error: 'Only owners or authorized managers can manage branches.' }, 403, cors);
    }

    if (path === '/api/branches' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const b = body?.branch || body;
      if (!b?.name) return jsonResp({ ok: false, error: 'Branch name is required.' }, 400, cors);
      const nowIso = new Date().toISOString();
      const doc: BusinessBranch = {
        ...b,
        id: String(b.id || `br_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        isActive: b.isActive !== false,
        createdAt: b.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await db
        .prepare(`
          INSERT INTO branches (id, user_email, name, code, address, phone, is_default, is_active, branch_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name, code = excluded.code, address = excluded.address, phone = excluded.phone,
            is_default = excluded.is_default, is_active = excluded.is_active, branch_json = excluded.branch_json, updated_at = excluded.updated_at
        `)
        .bind(doc.id, actor.ownerEmail, doc.name, doc.code || null, doc.address || null, doc.phone || null, doc.isDefault ? 1 : 0, doc.isActive ? 1 : 0, JSON.stringify(doc), doc.createdAt, nowIso)
        .run();
      return jsonResp({ ok: true, success: true, branch: doc }, 200, cors);
    }

    const branchId = decodeURIComponent(path.replace('/api/branches/', '').trim());
    if (branchId && method === 'DELETE') {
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

    if (path === '/api/menu/categories' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const c = body?.category || body;
      if (!c?.name) return jsonResp({ ok: false, error: 'Category name is required.' }, 400, cors);
      const nowIso = new Date().toISOString();
      const doc: MenuCategory = {
        ...c,
        id: String(c.id || `mcat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        sortOrder: Number(c.sortOrder || 0),
        isActive: c.isActive !== false,
        createdAt: c.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await db
        .prepare(`
          INSERT INTO menu_categories (id, user_email, name, kind, sort_order, default_department_id, is_active, category_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name, kind = excluded.kind, sort_order = excluded.sort_order,
            default_department_id = excluded.default_department_id, is_active = excluded.is_active,
            category_json = excluded.category_json, updated_at = excluded.updated_at
        `)
        .bind(doc.id, actor.ownerEmail, doc.name, doc.kind || 'food', doc.sortOrder, doc.defaultDepartmentId || null, doc.isActive ? 1 : 0, JSON.stringify(doc), doc.createdAt, nowIso)
        .run();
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
      const cid = decodeURIComponent(path.replace('/api/menu/categories/', '').trim());
      await db.prepare('DELETE FROM menu_categories WHERE id = ? AND LOWER(user_email) = ?').bind(cid, actor.ownerEmail).run();
      return jsonResp({ ok: true, success: true, deletedId: cid }, 200, cors);
    }

    if (path.startsWith('/api/menu/items/') && method === 'DELETE') {
      const iid = decodeURIComponent(path.replace('/api/menu/items/', '').trim());
      await db.prepare('DELETE FROM menu_items WHERE id = ? AND LOWER(user_email) = ?').bind(iid, actor.ownerEmail).run();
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
      await db.prepare('DELETE FROM business_rooms WHERE id = ? AND LOWER(user_email) = ?').bind(roomId, actor.ownerEmail).run();
      return jsonResp({ ok: true, success: true, deletedId: roomId }, 200, cors);
    }
  }

  // 7. Live Sync & Notifications (/api/orders/live, /api/notifications/read)
  if (path === '/api/notifications/read' && method === 'POST') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);
    const body: any = await request.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body?.notificationIds) ? body.notificationIds : [];
    for (const nid of ids) {
      const row: any = await db
        .prepare('SELECT notification_json FROM order_notifications WHERE id = ? AND LOWER(user_email) = ?')
        .bind(nid, actor.ownerEmail)
        .first()
        .catch(() => null);
      if (row?.notification_json) {
        const parsed = safeParseJson<OrderNotificationItem | null>(row.notification_json, null);
        if (parsed) {
          const readBy = new Set(parsed.readByActorIds || []);
          readBy.add(actor.actorId);
          parsed.readByActorIds = Array.from(readBy);
          await db
            .prepare('UPDATE order_notifications SET notification_json = ? WHERE id = ?')
            .bind(JSON.stringify(parsed), nid)
            .run()
            .catch(() => {});
        }
      }
    }
    return jsonResp({ ok: true, success: true }, 200, cors);
  }

  if (path === '/api/orders/live' && method === 'GET') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);
    const since = (url.searchParams.get('since') || '').trim();
    const serverTime = new Date().toISOString();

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

    let notifSql = 'SELECT notification_json FROM order_notifications WHERE LOWER(user_email) = ?';
    const notifBinds: any[] = [actor.ownerEmail];
    if (since) {
      notifSql += ' AND created_at > ?';
      notifBinds.push(since);
    }
    notifSql += ' ORDER BY created_at DESC LIMIT 80';
    const notifRows: any = await db.prepare(notifSql).bind(...notifBinds).all();
    const notifications = (notifRows?.results || [])
      .map((r: any) => safeParseJson<OrderNotificationItem | null>(r.notification_json, null))
      .filter((n: OrderNotificationItem | null): n is OrderNotificationItem => {
        if (!n) return false;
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
        sql += ' AND order_type = ?';
        binds.push(orderTypeFilter);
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
            recipe = recipe || menuMatch.recipeIngredients;
            productId = productId || menuMatch.linkedProductId;
            linkedUnitId = linkedUnitId || menuMatch.linkedUnitId;
            linkedUnitName = linkedUnitName || menuMatch.linkedUnitName;
            conv = conv || menuMatch.conversionToBase;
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

      const finalOrder: BusinessOrder = {
        ...incoming,
        orderKind,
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
        `${actor.actorName} created ${orderKind === 'room' ? 'room order' : 'order'} ${finalOrder.orderNumber}`
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, finalOrder);

      // Emit notifications to assigned attendant, department workers, creator & owner
      await emitOrderNotification(db, actor.ownerEmail, {
        orderId: finalOrder.id,
        orderNumber: finalOrder.orderNumber,
        eventType: assignedAttendantId ? 'order_assigned' : 'order_created',
        title: `New Order ${finalOrder.orderNumber}`,
        message: `${actor.actorName} created ${finalOrder.orderNumber}${assignedAttendantName ? ` → Assigned to ${assignedAttendantName}` : ''}`,
        targetWorkerIds: [actor.actorId, assignedAttendantId].filter(Boolean) as string[],
        targetDepartmentIds: (finalOrder.departmentTasks || []).map((t) => t.departmentId),
        targetOwner: true,
        branchId: finalOrder.branchId,
      });

      if (unresolvedRouting) {
        await emitOrderNotification(db, actor.ownerEmail, {
          orderId: finalOrder.id,
          orderNumber: finalOrder.orderNumber,
          eventType: 'unresolved_routing',
          title: `Routing Review Needed (${finalOrder.orderNumber})`,
          message: `One or more items used fallback department routing. Configure explicit menu/product routing rules.`,
          targetOwner: true,
          branchId: finalOrder.branchId,
        });
      }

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
          recipe = recipe || menuMatch.recipeIngredients;
          productId = productId || menuMatch.linkedProductId;
          linkedUnitId = linkedUnitId || menuMatch.linkedUnitId;
          linkedUnitName = linkedUnitName || menuMatch.linkedUnitName;
          conv = conv || menuMatch.conversionToBase;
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

      const updatedOrder: BusinessOrder = {
        ...currentOrder,
        orderType,
        branchId,
        branchName: incoming.branchName !== undefined ? incoming.branchName : currentOrder.branchName,
        customerId: incoming.customerId !== undefined ? incoming.customerId : currentOrder.customerId,
        customerName: incoming.customerName !== undefined ? incoming.customerName : currentOrder.customerName,
        customerPhone: incoming.customerPhone !== undefined ? incoming.customerPhone : currentOrder.customerPhone,
        tableNumber: incoming.tableNumber !== undefined ? incoming.tableNumber : currentOrder.tableNumber,
        roomNumber: incoming.roomNumber !== undefined ? incoming.roomNumber : currentOrder.roomNumber,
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
        `${actor.actorName} edited order ${updatedOrder.orderNumber}`
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, updatedOrder);
      return jsonResp({ ok: true, success: true, order: updatedOrder }, 200, cors);
    }

    // Delete Order (DELETE /api/orders/:id)
    if (!action && method === 'DELETE') {
      if (!actor.isOwner) {
        if (!hasActorPerm(actor, 'deleteOrders')) {
          return jsonResp({ ok: false, error: 'Permission denied: deleteOrders required to delete orders.' }, 403, cors);
        }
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

      await deps.executeD1Batch(db, [
        db.prepare('DELETE FROM order_notifications WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_activity_logs WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_department_tasks WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_payments WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM order_items WHERE order_id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
        db.prepare('DELETE FROM orders WHERE id = ? AND LOWER(user_email) = ?').bind(orderId, actor.ownerEmail),
      ]);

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
        await appendOrderActivity(db, actor.ownerEmail, currentOrder, actor, 'task_claimed', `${actor.actorName} claimed ${task.departmentName} task`);
        await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
        await emitOrderNotification(db, actor.ownerEmail, {
          orderId: currentOrder.id,
          orderNumber: currentOrder.orderNumber,
          eventType: 'order_claimed',
          title: `${task.departmentName} Claimed (${currentOrder.orderNumber})`,
          message: `${actor.actorName} claimed ${task.departmentName} items on ${currentOrder.orderNumber}`,
          targetWorkerIds: [currentOrder.staffId, currentOrder.assignedAttendantId].filter(Boolean) as string[],
          targetOwner: true,
          branchId: currentOrder.branchId,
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
        await appendOrderActivity(db, actor.ownerEmail, currentOrder, actor, 'task_status', `${task.departmentName} marked ${nextTaskStatus} by ${actor.actorName}`);
        await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
        await emitOrderNotification(db, actor.ownerEmail, {
          orderId: currentOrder.id,
          orderNumber: currentOrder.orderNumber,
          eventType: nextTaskStatus === 'Ready' ? 'order_ready' : 'order_preparing',
          title: `${task.departmentName}: ${nextTaskStatus} (${currentOrder.orderNumber})`,
          message: `${task.departmentName} items on ${currentOrder.orderNumber} are ${nextTaskStatus}`,
          targetWorkerIds: [currentOrder.staffId, currentOrder.assignedAttendantId].filter(Boolean) as string[],
          targetOwner: true,
          branchId: currentOrder.branchId,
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
      await appendOrderActivity(db, actor.ownerEmail, currentOrder, actor, 'order_forwarded', summary, fwdEntry);
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);

      await emitOrderNotification(db, actor.ownerEmail, {
        orderId: currentOrder.id,
        orderNumber: currentOrder.orderNumber,
        eventType: 'order_forwarded',
        title: `Order Forwarded: ${currentOrder.orderNumber}`,
        message: summary,
        targetWorkerIds: [prevAttendantId, toAttendantId, currentOrder.staffId].filter(Boolean) as string[],
        targetDepartmentIds: toDepartmentId ? [toDepartmentId] : [],
        targetOwner: true,
        branchId: currentOrder.branchId,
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

      const nowIso = new Date().toISOString();
      currentOrder.status = nextStatus;
      if (currentOrder.orderKind === 'room' && ['Reserved', 'Checked In', 'Checked Out', 'Cancelled', 'No Show'].includes(nextStatus)) {
        currentOrder.roomStatus = nextStatus as any;
        if (nextStatus === 'Checked In' && currentOrder.roomBooking && !currentOrder.roomBooking.actualCheckInAt) {
          currentOrder.roomBooking.actualCheckInAt = nowIso;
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
        `${actor.actorName} moved ${currentOrder.orderNumber} to ${nextStatus}${reason ? ` (${reason})` : ''}`
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);

      const notifEvent =
        nextStatus === 'Awaiting Payment Confirmation'
          ? 'awaiting_payment_verification'
          : nextStatus === 'Checked In'
          ? 'room_checked_in'
          : nextStatus === 'Checked Out'
          ? 'room_checked_out'
          : nextStatus === 'Ready'
          ? 'order_ready'
          : nextStatus === 'Served'
          ? 'order_served'
          : nextStatus === 'Cancelled'
          ? 'order_cancelled'
          : 'order_accepted';

      await emitOrderNotification(db, actor.ownerEmail, {
        orderId: currentOrder.id,
        orderNumber: currentOrder.orderNumber,
        eventType: notifEvent as any,
        title: `${currentOrder.orderNumber} → ${nextStatus}`,
        message: `${actor.actorName} updated ${currentOrder.orderNumber} to ${nextStatus}`,
        targetWorkerIds: [currentOrder.staffId, currentOrder.assignedAttendantId].filter(Boolean) as string[],
        targetOwner: true,
        branchId: currentOrder.branchId,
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
        `${actor.actorName} recorded payment of ${amount} (${methodName}) on ${currentOrder.orderNumber}. Balance due: ${currentOrder.balanceDue}`
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);

      await emitOrderNotification(db, actor.ownerEmail, {
        orderId: currentOrder.id,
        orderNumber: currentOrder.orderNumber,
        eventType: currentOrder.status === 'Awaiting Payment Confirmation' ? 'awaiting_payment_verification' : 'payment_recorded',
        title: `Payment Recorded (${currentOrder.orderNumber})`,
        message: `${actor.actorName} recorded ${amount} (${methodName}). Balance: ${currentOrder.balanceDue}`,
        targetWorkerIds: [currentOrder.staffId, currentOrder.assignedAttendantId].filter(Boolean) as string[],
        targetOwner: true,
        branchId: currentOrder.branchId,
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
        `${actor.actorName} verified payment & completed ${currentOrder.orderNumber}`
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);

      await emitOrderNotification(db, actor.ownerEmail, {
        orderId: currentOrder.id,
        orderNumber: currentOrder.orderNumber,
        eventType: 'order_completed',
        title: `Order Completed: ${currentOrder.orderNumber}`,
        message: `${actor.actorName} verified & completed ${currentOrder.orderNumber}`,
        targetWorkerIds: [currentOrder.staffId, currentOrder.assignedAttendantId].filter(Boolean) as string[],
        targetOwner: true,
        branchId: currentOrder.branchId,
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
        `${actor.actorName} issued refund of ${amount} (${reason})`
      );
      await upsertOrderToD1(db, deps.executeD1Batch, actor.ownerEmail, currentOrder);
      await emitOrderNotification(db, actor.ownerEmail, {
        orderId: currentOrder.id,
        orderNumber: currentOrder.orderNumber,
        eventType: 'order_refunded',
        title: `Refund Issued (${currentOrder.orderNumber})`,
        message: `${actor.actorName} refunded ${amount}: ${reason}`,
        targetOwner: true,
        branchId: currentOrder.branchId,
      });

      return jsonResp({ ok: true, success: true, order: currentOrder, refundEntry }, 200, cors);
    }
  }

  // 10. Scoped Allowed-Pages Data Pull for Signed-In Workers (/api/worker/pages-data)
  if (path === '/api/worker/pages-data' && method === 'GET') {
    const actor = await resolveActorContext(request, db, deps, ctx);
    if (isActorError(actor)) return jsonResp({ ok: false, expired: actor.expired, error: actor.error }, actor.status, cors);

    const allowed = actor.allowedPages || DEFAULT_WORKER_ALLOWED_PAGES;
    const needsBackupData = Boolean(
      allowed.stock ||
      allowed.sales ||
      allowed.qrHosting ||
      allowed.receipts ||
      allowed.customers ||
      allowed.expense ||
      allowed.debts ||
      allowed.report ||
      allowed.shoppingList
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

    if (allowed.stock || allowed.sales || allowed.report) {
      pagesData.inventoryProducts = Array.isArray(backup.inventoryProducts) ? backup.inventoryProducts : [];
    }
    if (allowed.sales || allowed.report) {
      pagesData.inventorySales = Array.isArray(backup.inventorySales) ? backup.inventorySales : [];
    }
    if (allowed.expense || allowed.report) {
      pagesData.inventoryExpenses = Array.isArray(backup.inventoryExpenses) ? backup.inventoryExpenses : [];
    }
    if (allowed.debts || allowed.report) {
      pagesData.inventoryDebts = Array.isArray(backup.inventoryDebts) ? backup.inventoryDebts : [];
    }
    if (allowed.shoppingList) {
      pagesData.shoppingListItems = Array.isArray(backup.shoppingListItems) ? backup.shoppingListItems : [];
    }
    if (allowed.receipts) {
      pagesData.receipts = Array.isArray(backup.receipts) ? backup.receipts : [];
    }
    if (allowed.customers) {
      pagesData.customers = Array.isArray(backup.customers) ? backup.customers : [];
      pagesData.guestVisits = Array.isArray(backup.guestVisits) ? backup.guestVisits : [];
      pagesData.guestRoomAssignments = Array.isArray(backup.guestRoomAssignments) ? backup.guestRoomAssignments : [];
      pagesData.guestAmenities = Array.isArray(backup.guestAmenities) ? backup.guestAmenities : [];
      pagesData.guestRequests = Array.isArray(backup.guestRequests) ? backup.guestRequests : [];
    }
    if (allowed.qrHosting) {
      pagesData.qrHostedPages = Array.isArray(backup.qrHostedPages) ? backup.qrHostedPages : [];
      pagesData.eventsQrItems = Array.isArray(backup.eventsQrItems) ? backup.eventsQrItems : [];
      pagesData.roomsQrItems = Array.isArray(backup.roomsQrItems) ? backup.roomsQrItems : [];
      pagesData.websitesQrItems = Array.isArray(backup.websitesQrItems) ? backup.websitesQrItems : [];
      pagesData.socialsQrItems = Array.isArray(backup.socialsQrItems) ? backup.socialsQrItems : [];
    }

    return jsonResp({ ok: true, success: true, allowedPages: allowed, pagesData }, 200, cors);
  }

  return null;
}
