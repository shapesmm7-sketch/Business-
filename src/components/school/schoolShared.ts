import {
  ActivityLogAction,
  AdminCrudPermissions,
  BusinessAdminMember,
  BusinessWorker,
  InventoryDebt,
  InventoryExpense,
  InventoryProduct,
  InventorySale,
  MoneyTransaction,
  PaymentMethod,
  SectorRecord,
  Supplier,
} from '../../types';
import { StorageService } from '../../services/storage';

export const SCHOOL_SECTION_KEYS = {
  // Existing Briivu school section keys (reused directly — zero duplicates)
  STUDENTS: 'students',
  CLASSES: 'notices',

  // 1. Library Management
  LIB_CATEGORIES: 'school_lib_categories',
  LIB_BORROW_CATEGORIES: 'school_lib_borrow_categories',
  LIB_BOOKS: 'school_lib_books',
  LIB_LOANS: 'school_lib_loans',

  // 2. Transport Management
  TR_VEHICLES: 'school_tr_vehicles',
  TR_ROUTES: 'school_tr_routes',
  TR_ASSIGNMENTS: 'school_tr_assignments',

  // 3. Boarding Management
  BD_DORMS: 'school_bd_dorms',
  BD_ALLOCATIONS: 'school_bd_allocations',
  BD_RECORDS: 'school_bd_records',

  // 4. Meals Management
  ML_PLANS: 'school_ml_plans',
  ML_SUPPLIES: 'school_ml_supplies',
  ML_SERVED: 'school_ml_served',
  ML_BUDGETS: 'school_ml_budgets',

  // 5. School Uniforms Management
  UF_ITEMS: 'school_uf_items',
  UF_SALES: 'school_uf_sales',

  // 6. Marks & Grading
  MK_SUBJECTS: 'school_mk_subjects',
  MK_SCALES: 'school_mk_scales',
  MK_ENTRIES: 'school_mk_entries',
  MK_ASSESSMENTS: 'school_mk_assessments',
  MK_EXAM_TYPES: 'school_mk_exam_types',
  MK_WEIGHTING: 'school_mk_weighting',
  MK_COMMENTS: 'school_mk_comments',

  // 7. Health Department
  HL_PROFILES: 'school_hl_profiles',
  HL_VISITS: 'school_hl_visits',
  HL_DIAGNOSES: 'school_hl_diagnoses',
  HL_MEDICATIONS: 'school_hl_medications',
  HL_EMERGENCIES: 'school_hl_emergencies',
  HL_REFERRALS: 'school_hl_referrals',
  HL_INVENTORY: 'school_hl_inventory',
  HL_STAFF: 'school_hl_staff',
  HL_SETTINGS: 'school_hl_settings',

  // 8. Tests & Exams
  EX_PAPERS: 'school_ex_papers',
  EX_QUESTIONS: 'school_ex_questions',

  // 9. Sports Management
  SP_CATEGORIES: 'school_sp_categories',
  SP_TEAMS: 'school_sp_teams',
  SP_PLAYERS: 'school_sp_players',
  SP_COMPETITIONS: 'school_sp_competitions',
  SP_MATCHES: 'school_sp_matches',

  // 10. Trips & Excursions
  TP_CATEGORIES: 'school_tp_categories',
  TP_TRIPS: 'school_tp_trips',
  TP_PARTICIPANTS: 'school_tp_participants',
  TP_EXPENSES: 'school_tp_expenses',
} as const;

export const SCHOOL_PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Mobile Money',
  'Momo Pay',
  'Airtel Pay',
  'Bank',
  'Card',
  'Check',
  'Other',
];

export interface SchoolModuleProps {
  currency: string;
  adminPerms: AdminCrudPermissions;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function makeSchoolRecordId(prefix: string): string {
  return `sch-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getSchoolRecords(sectionKey: string): SectorRecord[] {
  return StorageService.getSectorRecords('school', sectionKey);
}

/** Existing Students directory (no duplication) */
export function getSchoolStudents(): SectorRecord[] {
  return StorageService.getSectorRecords('school', SCHOOL_SECTION_KEYS.STUDENTS);
}

/** Existing Classes & Teachers directory (no duplication) */
export function getSchoolClasses(): SectorRecord[] {
  return StorageService.getSectorRecords('school', SCHOOL_SECTION_KEYS.CLASSES);
}

/** Existing Staff / Workers directory merged with teachers added in Classes & Teachers (no duplication) */
export function getSchoolStaff(): BusinessWorker[] {
  const workers = StorageService.getWorkers().filter((w) => w && w.isActive !== false);
  const result: BusinessWorker[] = [...workers];
  const seenIds = new Set<string>(workers.map((w) => w.id));
  const seenNames = new Set<string>(
    workers.map((w) => (w.name || '').trim().toLowerCase()).filter(Boolean)
  );
  const teacherSubjects = new Map<string, Set<string>>();
  const teacherClasses = new Map<string, Set<string>>();
  const teacherNames = new Map<string, string>();

  for (const cls of getSchoolClasses()) {
    const classTitle = (cls.title || '').trim();
    for (const ct of cls.classTeachers || []) {
      const name = (ct.teacherName || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      // Skip if already linked to a worker record or matches an active worker name
      if (ct.workerId && seenIds.has(ct.workerId)) continue;
      if (seenNames.has(key)) continue;
      if (!teacherNames.has(key)) teacherNames.set(key, name);
      if (ct.subject?.trim()) {
        if (!teacherSubjects.has(key)) teacherSubjects.set(key, new Set());
        teacherSubjects.get(key)!.add(ct.subject.trim());
      }
      if (classTitle) {
        if (!teacherClasses.has(key)) teacherClasses.set(key, new Set());
        teacherClasses.get(key)!.add(classTitle);
      }
    }
  }

  for (const [key, displayName] of teacherNames.entries()) {
    const slug = key.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'teacher';
    const id = `class-teacher-${slug}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const subjList = Array.from(teacherSubjects.get(key) || []);
    const clsList = Array.from(teacherClasses.get(key) || []);
    const roleParts: string[] = ['Teacher'];
    if (subjList.length > 0) roleParts.push(subjList.join(', '));
    result.push({
      id,
      name: displayName,
      phone: '',
      salary: 0,
      role: roleParts.join(' · '),
      notes: clsList.length > 0 ? `Classes: ${clsList.join(', ')}` : 'Added in Classes & Teachers',
      isActive: true,
      createdAt: new Date().toISOString(),
    });
  }

  return result;
}

export interface SchoolSubjectInfo {
  name: string;
  code?: string;
  classLabel: string;
  levels?: string[];
  classes: string[];
  teachers: string[];
  customId?: string;
  fromClasses: boolean;
}

export function parseSubjectLevels(category?: string, metaLevels?: unknown): string[] {
  const rawList: string[] = Array.isArray(metaLevels)
    ? metaLevels.map((v) => String(v || '').trim())
    : String(category || '')
        .split(',')
        .map((v) => v.trim());

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawList) {
    if (!item || item === 'All Classes' || item === 'All Levels') continue;
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(item);
    }
  }
  return cleaned;
}

export const SCHOOL_STAFF_ROLES = [
  'Teacher',
  'Bursar',
  'Secretary',
  'Matron',
  'Cleaner',
  'Security',
  'Driver',
  'Headmaster',
  'DOS',
  'Nurse',
  'Director',
] as const;

export function getClassSubjects(cls: SectorRecord): string[] {
  const fromMeta = Array.isArray(cls.schoolMeta?.subjects)
    ? cls.schoolMeta.subjects.map((s: any) => String(s || '').trim()).filter(Boolean)
    : [];
  const fromTeachers = (cls.classTeachers || [])
    .map((ct) => String(ct.subject || '').trim())
    .filter((s) => Boolean(s) && s.toLowerCase() !== 'general');
  const map = new Map<string, string>();
  for (const s of [...fromMeta, ...fromTeachers]) {
    const k = s.toLowerCase();
    if (!map.has(k)) map.set(k, s);
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

/** Unified subjects directory pulled from Home Page Subjects (MK_SUBJECTS) + any legacy class subjects (no duplication) */
export function getSchoolSubjects(): SchoolSubjectInfo[] {
  const map = new Map<
    string,
    {
      name: string;
      code?: string;
      levels?: string[];
      classes: Set<string>;
      teachers: Set<string>;
      customId?: string;
      customClassLabel?: string;
      fromClasses: boolean;
    }
  >();

  // 1. Central Subjects created from Home Page Subjects section
  for (const s of getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SUBJECTS)) {
    const nm = (s.title || '').trim();
    if (!nm) continue;
    const key = nm.toLowerCase();
    const parsedLevels = parseSubjectLevels(s.category, s.schoolMeta?.levels);
    map.set(key, {
      name: nm,
      code: s.codeOrRef,
      levels: parsedLevels.length > 0 ? parsedLevels : ['All Levels'],
      classes: new Set(),
      teachers: new Set(),
      customId: s.id,
      customClassLabel: parsedLevels.length > 0 ? parsedLevels.join(', ') : 'All Levels',
      fromClasses: false,
    });
  }

  // 2. Link classes & teachers (and keep legacy subjects visible without losing historical data)
  for (const c of getSchoolClasses()) {
    const classTitle = (c.title || '').trim();
    const metaSubjects: string[] = Array.isArray(c.schoolMeta?.subjects)
      ? c.schoolMeta.subjects.map((s: any) => String(s || '').trim()).filter(Boolean)
      : [];
    for (const nm of metaSubjects) {
      const key = nm.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: nm,
          classes: new Set(),
          teachers: new Set(),
          fromClasses: true,
        });
      }
      const entry = map.get(key)!;
      entry.fromClasses = true;
      if (classTitle) entry.classes.add(classTitle);
    }

    for (const ct of c.classTeachers || []) {
      const nm = (ct.subject || '').trim();
      if (!nm) continue;
      const key = nm.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: nm,
          classes: new Set(),
          teachers: new Set(),
          fromClasses: true,
        });
      }
      const entry = map.get(key)!;
      entry.fromClasses = true;
      if (classTitle) entry.classes.add(classTitle);
      if (ct.teacherName?.trim()) entry.teachers.add(ct.teacherName.trim());
    }
  }

  return Array.from(map.values())
    .map((entry) => {
      const classList = Array.from(entry.classes);
      return {
        name: entry.name,
        code: entry.code,
        levels: entry.levels,
        classes: classList,
        teachers: Array.from(entry.teachers),
        classLabel: classList.length > 0 ? classList.join(', ') : entry.customClassLabel || 'All Levels',
        customId: entry.customId,
        fromClasses: entry.fromClasses,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getSchoolAllWorkers(): BusinessWorker[] {
  return StorageService.getWorkers().filter(Boolean);
}

export function getSchoolAdminMembers(): BusinessAdminMember[] {
  return StorageService.getAdminMembers().filter(Boolean);
}

export function nowTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** Existing Inventory products (no duplication) */
export function getSchoolProducts(): InventoryProduct[] {
  return StorageService.getInventoryProducts();
}

/** Existing Suppliers directory (no duplication) */
export function getSchoolSuppliers(): Supplier[] {
  return StorageService.getSuppliers();
}

export function getSchoolDebts(): InventoryDebt[] {
  return StorageService.getInventoryDebts();
}

export function getSchoolExpenses(): InventoryExpense[] {
  return StorageService.getInventoryExpenses();
}

export function getSchoolSales(): InventorySale[] {
  return StorageService.getInventorySales();
}

export function getSchoolMoneyTransactions(): MoneyTransaction[] {
  return StorageService.getMoneyTransactions();
}

export function saveSchoolRecordWithStatus(
  record: Omit<SectorRecord, 'businessType' | 'createdAt' | 'updatedAt'> & {
    createdAt?: string;
    updatedAt?: string;
  },
  logMeta?: { module: string; action: ActivityLogAction; summary: string }
): { ok: boolean; record: SectorRecord } {
  const now = new Date().toISOString();
  const full: SectorRecord = {
    ...record,
    businessType: 'school',
    createdAt: record.createdAt || now,
    updatedAt: now,
  };
  const ok = StorageService.saveSectorRecord(full);
  if (logMeta) {
    StorageService.logActivity(logMeta);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    window.dispatchEvent(new CustomEvent('brivu_sector_records_changed'));
  }
  return { ok, record: full };
}

export function saveSchoolRecord(
  record: Omit<SectorRecord, 'businessType' | 'createdAt' | 'updatedAt'> & {
    createdAt?: string;
    updatedAt?: string;
  },
  logMeta?: { module: string; action: ActivityLogAction; summary: string }
): SectorRecord {
  return saveSchoolRecordWithStatus(record, logMeta).record;
}

export function deleteSchoolRecord(
  id: string,
  logMeta?: { module: string; action: ActivityLogAction; summary: string }
): boolean {
  const ok = StorageService.deleteSectorRecord(id);
  if (logMeta) {
    StorageService.logActivity(logMeta);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
    window.dispatchEvent(new CustomEvent('brivu_sector_records_changed'));
  }
  return ok;
}

/**
 * Syncs a school fee balance (Transport, Boarding, Uniforms) into existing InventoryDebts
 * using `sourceFacilityUsageId` to prevent duplicates.
 * Also optionally records a new payment amount in MoneyTransactions (when paymentDelta > 0).
 */
export function syncSchoolFeeToFinance(opts: {
  sourceRefId: string;
  categoryLabel: string; // e.g. 'Transport Fee', 'Boarding Fee', 'Uniform Balance'
  studentName: string;
  parentPhone?: string;
  itemLabel: string;
  totalAmount: number;
  totalPaid: number;
  paymentDelta?: number;
  paymentMethod?: PaymentMethod;
  date?: string;
  dueDate?: string;
  notes?: string;
  syncDebt?: boolean;
  syncMoneyTx?: boolean;
}): { debtId?: string; moneyTxId?: string } {
  const dateStr = opts.date || todayIsoDate();
  const total = Math.max(0, Number(opts.totalAmount) || 0);
  const paid = Math.min(total, Math.max(0, Number(opts.totalPaid) || 0));
  const delta = Math.max(0, Number(opts.paymentDelta) || 0);
  let debtId: string | undefined;
  let moneyTxId: string | undefined;

  if (opts.syncDebt && total > 0) {
    const status: 'paid' | 'partial' | 'unpaid' =
      paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
    const existingDebt = StorageService.getInventoryDebts().find(
      (d) => d.sourceFacilityUsageId === opts.sourceRefId
    );
    const payments = existingDebt?.payments ? [...existingDebt.payments] : [];
    if (delta > 0) {
      payments.push({ amount: delta, date: new Date().toISOString() });
    }
    const debt = StorageService.recordInventoryDebt({
      customerName: opts.studentName,
      productTaken: `${opts.categoryLabel}: ${opts.itemLabel}`,
      phone: opts.parentPhone || '',
      amount: total,
      paidAmount: paid,
      status,
      date: dateStr,
      dueDate: opts.dueDate,
      description: opts.notes || `${opts.categoryLabel} recorded via School Manager`,
      sourceFacilityUsageId: opts.sourceRefId,
      payments,
    });
    debtId = debt.id;
  }

  if (opts.syncMoneyTx && delta > 0) {
    const tx = StorageService.saveMoneyTransaction({
      type: 'money_in',
      category: opts.categoryLabel,
      title: `${opts.categoryLabel} · ${opts.studentName}`,
      amount: delta,
      paymentMethod: opts.paymentMethod || 'Cash',
      partyName: opts.studentName,
      referenceNumber: opts.sourceRefId,
      date: dateStr,
      notes: opts.notes || opts.itemLabel,
    });
    moneyTxId = tx.id;
  }

  return { debtId, moneyTxId };
}

/**
 * Records a school expense into existing InventoryExpenses AND optionally MoneyTransactions
 * so Cash Flow & Expenses stay automatically in sync without duplicating records.
 */
export function recordSchoolExpense(opts: {
  title: string;
  category: string;
  amount: number;
  date?: string;
  paymentMethod?: PaymentMethod;
  notes?: string;
  partyName?: string;
  referenceNumber?: string;
  alsoLogMoneyTx?: boolean;
}): { expenseId: string; moneyTxId?: string } {
  const dateStr = opts.date || todayIsoDate();
  const amount = Math.max(0, Number(opts.amount) || 0);
  const exp = StorageService.recordInventoryExpense({
    title: opts.title,
    category: opts.category,
    amount,
    date: dateStr,
    notes: opts.notes,
  });
  let moneyTxId: string | undefined;
  if (opts.alsoLogMoneyTx !== false && amount > 0) {
    const tx = StorageService.saveMoneyTransaction({
      type: 'money_out',
      category: opts.category,
      title: opts.title,
      amount,
      paymentMethod: opts.paymentMethod || 'Cash',
      partyName: opts.partyName,
      referenceNumber: opts.referenceNumber || exp.id,
      date: dateStr,
      notes: opts.notes,
      skipCashRegister: true,
    });
    moneyTxId = tx.id;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
    window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
  }
  return { expenseId: exp.id, moneyTxId };
}

export function isDatePast(dateStr?: string): boolean {
  if (!dateStr) return false;
  return dateStr.slice(0, 10) < todayIsoDate();
}

export function normalizeClassName(rec: SectorRecord): string {
  const stream = rec.subtitle?.trim();
  return stream ? `${rec.title} · ${stream}` : rec.title;
}

export function getStudentClassLabel(student: SectorRecord): string {
  return (student.subtitle || '').trim() || 'Unassigned';
}

export function getStudentPhone(student: SectorRecord): string {
  return (student.partyPhone || '').trim();
}

export function getStudentGuardian(student: SectorRecord): string {
  return (student.partyName || '').trim();
}
