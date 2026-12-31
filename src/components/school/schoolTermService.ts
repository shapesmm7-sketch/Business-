import { jsPDF } from 'jspdf';
import {
  ActivityLogEntry,
  BusinessProfile,
  BusinessWorker,
  InventoryDebt,
  InventoryExpense,
  InventorySale,
  MoneyTransaction,
  Receipt,
  SchoolTeacherLessonLog,
  SchoolTermArchive,
  SchoolTermArchiveFeeItem,
  SchoolTermArchiveReportCard,
  SchoolTermConfig,
  SchoolTermStatus,
  SectorRecord,
  StaffAttendanceRecord,
  StaffSalaryPaymentRecord,
} from '../../types';
import { saveJsPdf } from '../../services/fileSaver';
import { StorageService } from '../../services/storage';
import { formatCurrency } from '../../utils/currencies';
import {
  SCHOOL_SECTION_KEYS,
  getSchoolAllWorkers,
  getSchoolClasses,
  getSchoolRecords,
  getSchoolStudents,
  makeSchoolRecordId,
  normalizeClassName,
  saveSchoolRecord,
  todayIsoDate,
} from './schoolShared';
import {
  inferEducationLevel,
  parseWeightingConfig,
  resolveGrade,
  resolveScaleForClassOrLevel,
} from './schoolGradingUtils';

export function normalizeCanonicalYear(raw?: string, fallbackDate?: string): string {
  const currentYear = String(new Date().getFullYear());
  const tryExtract = (input?: string): string | null => {
    if (!input) return null;
    const match = String(input).match(/\b(19\d{2}|20\d{2}|21\d{2})\b/);
    if (!match) return null;
    const num = Number(match[1]);
    if (num >= 1990 && num <= 2100) return String(num);
    return null;
  };
  return tryExtract(raw) || tryExtract(fallbackDate) || currentYear;
}

export function resolveTermAcademicYear(term: {
  academicYear?: string;
  startDate?: string;
  endDate?: string;
  createdAt?: string;
  closedAt?: string;
}): string {
  return normalizeCanonicalYear(
    term.academicYear,
    term.startDate || term.endDate || term.createdAt || term.closedAt
  );
}

export function suggestNextTermNameForYear(
  terms: SchoolTermConfig[],
  academicYear: string
): string {
  const canonical = normalizeCanonicalYear(academicYear);
  const termsInYear = terms.filter((t) => resolveTermAcademicYear(t) === canonical);
  const existingNames = new Set(termsInYear.map((t) => t.name.trim().toLowerCase()));
  let num = 1;
  while (existingNames.has(`term ${num}`)) {
    num += 1;
  }
  return `Term ${num}`;
}

export function findDuplicateTerm(
  terms: SchoolTermConfig[],
  termName: string,
  academicYear: string,
  excludeTermId?: string
): SchoolTermConfig | undefined {
  const normalizedName = termName.trim().toLowerCase();
  const canonicalYear = normalizeCanonicalYear(academicYear);
  if (!normalizedName) return undefined;
  return terms.find(
    (t) =>
      t.id !== excludeTermId &&
      t.name.trim().toLowerCase() === normalizedName &&
      resolveTermAcademicYear(t) === canonicalYear
  );
}

export function getTermStatus(term: SchoolTermConfig): SchoolTermStatus {
  if (term.status === 'active' || term.status === 'closed' || term.status === 'planned') {
    return term.status;
  }
  return 'planned';
}

export function formatTermDateRange(term: SchoolTermConfig): string {
  if (!term.startDate && !term.endDate) return 'Dates not set';
  const fmt = (s: string) => {
    if (!s) return '?';
    const parts = s.slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return s;
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };
  return `${fmt(term.startDate)} – ${fmt(term.endDate)}`;
}

export function suggestNextClassName(currentClass: string, availableClasses: SectorRecord[]): string {
  const raw = (currentClass || '').trim();
  if (!raw || raw.toLowerCase() === 'unassigned') return '';

  const parts = raw.split('·').map((p) => p.trim());
  const base = parts[0];
  const stream = parts.slice(1).join(' · ');
  const lower = base.toLowerCase();

  if (lower === 'baby class' || lower === 'baby') return stream ? `Middle Class · ${stream}` : 'Middle Class';
  if (lower === 'middle class' || lower === 'middle') return stream ? `Top Class · ${stream}` : 'Top Class';
  if (lower === 'top class' || lower === 'top') return stream ? `Primary 1 · ${stream}` : 'Primary 1';
  if (lower === 'nursery' || lower === 'kg1') return stream ? `KG2 · ${stream}` : 'KG2';
  if (lower === 'kg2' || lower === 'pre-primary') return stream ? `Primary 1 · ${stream}` : 'Primary 1';

  const numMatch = base.match(/^(primary|p\.?|grade|class|s\.?|senior|form|year|level|std|standard)\s*(\d+)$/i);
  if (numMatch) {
    const prefix = numMatch[1];
    const num = parseInt(numMatch[2], 10);
    const upperPrefix = prefix.toLowerCase();
    const maxForStage =
      upperPrefix.startsWith('p') || upperPrefix === 'primary'
        ? 7
        : upperPrefix === 's' || upperPrefix === 's.' || upperPrefix === 'senior'
        ? 6
        : upperPrefix === 'form'
        ? 6
        : 12;

    if (num >= maxForStage) {
      return 'Graduated';
    }
    const nextNum = num + 1;
    const candidateBase = `${prefix}${prefix.endsWith('.') ? '' : ' '}${nextNum}`.replace(/\s+/g, ' ').trim();
    const candidate = stream ? `${candidateBase} · ${stream}` : candidateBase;
    const matchedExisting = availableClasses.find(
      (c) => normalizeClassName(c).toLowerCase() === candidate.toLowerCase() || c.title.toLowerCase() === candidateBase.toLowerCase()
    );
    if (matchedExisting) {
      return stream ? `${matchedExisting.title} · ${stream}` : matchedExisting.title;
    }
    return candidate;
  }

  // Fallback: check ordered classes list
  const orderedNames = availableClasses.map((c) => c.title.trim()).filter(Boolean);
  const idx = orderedNames.findIndex((n) => n.toLowerCase() === lower);
  if (idx >= 0 && idx + 1 < orderedNames.length) {
    return stream ? `${orderedNames[idx + 1]} · ${stream}` : orderedNames[idx + 1];
  }
  return raw;
}

function collectArchivedIdsForOtherTerms(excludeTermId: string): {
  staffAttIds: Set<string>;
  lessonLogIds: Set<string>;
  markIds: Set<string>;
  debtIds: Set<string>;
  moneyTxIds: Set<string>;
  receiptIds: Set<string>;
  saleIds: Set<string>;
  expenseIds: Set<string>;
  salaryIds: Set<string>;
  activityIds: Set<string>;
  sectorIds: Set<string>;
} {
  const archives = StorageService.getSchoolTermArchives().filter((a) => a.termId !== excludeTermId);
  const sets = {
    staffAttIds: new Set<string>(),
    lessonLogIds: new Set<string>(),
    markIds: new Set<string>(),
    debtIds: new Set<string>(),
    moneyTxIds: new Set<string>(),
    receiptIds: new Set<string>(),
    saleIds: new Set<string>(),
    expenseIds: new Set<string>(),
    salaryIds: new Set<string>(),
    activityIds: new Set<string>(),
    sectorIds: new Set<string>(),
  };

  for (const arch of archives) {
    arch.attendance?.staffAttendance?.forEach((x) => sets.staffAttIds.add(x.id));
    arch.attendance?.teacherLessonLogs?.forEach((x) => sets.lessonLogIds.add(x.id));
    arch.attendance?.boardingLogs?.forEach((x) => sets.sectorIds.add(x.id));
    arch.exams?.markEntries?.forEach((x) => sets.markIds.add(x.id));
    arch.fees?.debts?.forEach((x) => sets.debtIds.add(x.id));
    arch.payments?.moneyTransactions?.forEach((x) => sets.moneyTxIds.add(x.id));
    arch.payments?.receipts?.forEach((x) => sets.receiptIds.add(x.id));
    arch.payments?.sales?.forEach((x) => sets.saleIds.add(x.id));
    arch.payments?.expenses?.forEach((x) => sets.expenseIds.add(x.id));
    arch.payments?.salaryPayments?.forEach((x) => sets.salaryIds.add(x.id));
    arch.activities?.activityLogs?.forEach((x) => sets.activityIds.add(x.id));
    [
      ...(arch.activities?.libraryLoans || []),
      ...(arch.activities?.mealsServed || []),
      ...(arch.activities?.boardingAllocations || []),
      ...(arch.activities?.transportAssignments || []),
      ...(arch.activities?.uniformSales || []),
      ...(arch.activities?.healthVisits || []),
      ...(arch.activities?.healthEmergencies || []),
      ...(arch.activities?.healthReferrals || []),
    ].forEach((x) => sets.sectorIds.add(x.id));
  }
  return sets;
}

function matchesTermScope(
  opts: {
    id: string;
    explicitTermId?: string;
    date?: string;
    createdAt?: string;
  },
  term: SchoolTermConfig,
  archivedElsewhere: Set<string>
): boolean {
  if (opts.explicitTermId) {
    return opts.explicitTermId === term.id;
  }
  const hasDateBounds = Boolean(term.startDate || term.endDate);
  const rawDate = (opts.date || opts.createdAt || '').slice(0, 10);
  if (hasDateBounds) {
    if (!rawDate) return false;
    if (term.startDate && rawDate < term.startDate) return false;
    if (term.endDate && rawDate > term.endDate) return false;
    return true;
  }
  return !archivedElsewhere.has(opts.id);
}

export function buildTermArchiveSnapshot(
  term: SchoolTermConfig,
  opts?: { closedBy?: string; notes?: string }
): SchoolTermArchive {
  const archivedElsewhere = collectArchivedIdsForOtherTerms(term.id);

  const allStudents = getSchoolStudents();
  const termStudents = allStudents.filter((stu) => {
    const enrolledIds = Array.isArray(stu.schoolMeta?.enrolledTermIds)
      ? (stu.schoolMeta?.enrolledTermIds as string[])
      : [];
    if (enrolledIds.includes(term.id)) return true;
    if (stu.schoolMeta?.currentTermId === term.id) return true;
    const status = String(stu.schoolMeta?.enrollmentStatus || 'Active');
    if (status === 'Graduated' || status === 'Withdrawn') return false;
    if (!term.startDate && !term.endDate) return true;
    return matchesTermScope(
      { id: stu.id, date: stu.date, createdAt: stu.createdAt },
      term,
      archivedElsewhere.sectorIds
    );
  });
  // Fallback: if no students matched strict date range because students were registered earlier and kept permanent, include active non-graduated students
  const snapshotStudentList =
    termStudents.length > 0
      ? termStudents
      : allStudents.filter((s) => {
          const st = String(s.schoolMeta?.enrollmentStatus || 'Active');
          return st !== 'Graduated' && st !== 'Withdrawn';
        });

  const allWorkers = getSchoolAllWorkers();
  const classes = getSchoolClasses();

  // Attendance
  const staffAttendance: StaffAttendanceRecord[] = StorageService.getStaffAttendance().filter((a) =>
    matchesTermScope(
      { id: a.id, date: a.date, createdAt: a.createdAt },
      term,
      archivedElsewhere.staffAttIds
    )
  );

  const teacherLessonLogs: SchoolTeacherLessonLog[] = [];
  for (const cls of classes) {
    for (const log of cls.teacherLessonLogs || []) {
      if (
        matchesTermScope(
          { id: log.id, date: log.date, createdAt: log.createdAt },
          term,
          archivedElsewhere.lessonLogIds
        )
      ) {
        teacherLessonLogs.push(log);
      }
    }
  }

  const boardingLogs = getSchoolRecords(SCHOOL_SECTION_KEYS.BD_RECORDS).filter((r) =>
    matchesTermScope(
      {
        id: r.id,
        explicitTermId: r.schoolMeta?.termId,
        date: r.date,
        createdAt: r.createdAt,
      },
      term,
      archivedElsewhere.sectorIds
    )
  );

  // Exams & Report Cards
  const allMarks = getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ENTRIES);
  const markEntries = allMarks.filter((m) =>
    matchesTermScope(
      {
        id: m.id,
        explicitTermId: m.schoolMeta?.termId,
        date: m.date,
        createdAt: m.createdAt,
      },
      term,
      archivedElsewhere.markIds
    )
  );

  const scaleRecords = getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SCALES);
  const weighting = parseWeightingConfig(getSchoolRecords(SCHOOL_SECTION_KEYS.MK_WEIGHTING));

  const resolveArchiveScale = (className: string) => {
    const matchedCls = classes.find((c) => {
      const cleanTitle = c.title.trim().toLowerCase();
      const normTitle = normalizeClassName(c).trim().toLowerCase();
      const target = className.trim().toLowerCase();
      return target === cleanTitle || target === normTitle || target.includes(cleanTitle);
    });
    const lvl = inferEducationLevel(className, weighting.classLevelOverrides, matchedCls?.id);
    return resolveScaleForClassOrLevel({
      level: lvl,
      scaleRecords,
      classId: matchedCls?.id,
      classLabel: className,
    });
  };

  const studentById = new Map<string, SectorRecord>(allStudents.map((s) => [s.id, s]));
  const marksByStudent = new Map<
    string,
    {
      studentId: string;
      studentName: string;
      admissionNo?: string;
      className: string;
      entries: Array<{ subject: string; score: number; grade: string; examType: string }>;
    }
  >();

  for (const m of markEntries) {
    const sid = String(m.schoolMeta?.studentId || m.id);
    const stu = studentById.get(sid);
    const className = stu?.subtitle || m.category || 'Unassigned';
    const scale = resolveArchiveScale(className);
    const subject = String(m.schoolMeta?.subject || m.title.split('·')[1] || 'Subject').trim();
    const score = Number(m.amount) || 0;
    const examType = String(m.schoolMeta?.examType || 'Exam');
    const band = resolveGrade(score, scale.bands);
    const grade = String(
      m.schoolMeta?.grade || (scale.numericOnly ? `${Math.round(score)}/100` : band.grade)
    );

    const cur = marksByStudent.get(sid) || {
      studentId: sid,
      studentName: String(m.schoolMeta?.studentName || stu?.title || m.title.split('·')[0] || 'Student').trim(),
      admissionNo: stu?.codeOrRef,
      className,
      entries: [],
    };
    cur.entries.push({ subject, score, grade, examType });
    marksByStudent.set(sid, cur);
  }

  const reportCards: SchoolTermArchiveReportCard[] = Array.from(marksByStudent.values())
    .map((entry) => {
      const scale = resolveArchiveScale(entry.className);
      const totalScore = entry.entries.reduce((s, e) => s + e.score, 0);
      const averageScore = entry.entries.length > 0 ? totalScore / entry.entries.length : 0;
      const band = resolveGrade(averageScore, scale.bands);
      return {
        studentId: entry.studentId,
        studentName: entry.studentName,
        admissionNo: entry.admissionNo,
        className: entry.className,
        subjectsCount: entry.entries.length,
        totalScore,
        averageScore: Math.round(averageScore * 10) / 10,
        grade: scale.numericOnly ? band.remark : band.grade,
        remark: band.remark,
        position: 0,
        subjectBreakdown: entry.entries,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore);

  reportCards.forEach((rc, idx) => {
    if (idx > 0 && rc.totalScore === reportCards[idx - 1].totalScore) {
      rc.position = reportCards[idx - 1].position;
    } else {
      rc.position = idx + 1;
    }
  });

  // Fees & Debts
  const debts: InventoryDebt[] = StorageService.getInventoryDebts().filter((d) =>
    matchesTermScope(
      { id: d.id, date: d.date, createdAt: d.createdAt },
      term,
      archivedElsewhere.debtIds
    )
  );

  const transportAssignments = getSchoolRecords(SCHOOL_SECTION_KEYS.TR_ASSIGNMENTS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );

  const uniformSales = getSchoolRecords(SCHOOL_SECTION_KEYS.UF_SALES).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );

  const feeItems: SchoolTermArchiveFeeItem[] = [];
  for (const stu of snapshotStudentList) {
    const snap = stu.schoolMeta?.termFeeSnapshots?.[term.id];
    const totalAmt = snap ? Number(snap.amount) || 0 : Number(stu.amount) || 0;
    const paidAmt = snap ? Number(snap.amountPaid) || 0 : Number(stu.amountPaid) || 0;
    if (totalAmt > 0 || paidAmt > 0) {
      feeItems.push({
        id: `tuition-${stu.id}`,
        source: 'tuition',
        studentName: stu.title,
        className: snap?.className || stu.subtitle,
        phone: stu.partyPhone,
        label: 'Term Tuition & School Fees',
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        balance: Math.max(0, totalAmt - paidAmt),
        status: snap?.status || stu.status || (paidAmt >= totalAmt ? 'Paid Full' : paidAmt > 0 ? 'Partial Fee' : 'Pending'),
        date: stu.date,
        dueDate: stu.dueOrExpiryDate,
      });
    }
  }
  for (const d of debts) {
    const totalAmt = Number(d.amount) || 0;
    const paidAmt = Number(d.paidAmount) || (d.status === 'paid' ? totalAmt : 0);
    feeItems.push({
      id: d.id,
      source: 'debt_ledger',
      studentName: d.customerName,
      phone: d.phone,
      label: d.productTaken || 'School Fee',
      totalAmount: totalAmt,
      amountPaid: paidAmt,
      balance: Math.max(0, totalAmt - paidAmt),
      status: d.status === 'paid' ? 'Paid Full' : d.status === 'partial' ? 'Partial' : 'Unpaid',
      date: d.date,
      dueDate: d.dueDate,
    });
  }
  for (const tr of transportAssignments) {
    const totalAmt = Number(tr.amount) || 0;
    const paidAmt = Number(tr.amountPaid) || 0;
    if (totalAmt > 0 || paidAmt > 0) {
      feeItems.push({
        id: tr.id,
        source: 'transport',
        studentName: tr.partyName || tr.title,
        phone: tr.partyPhone,
        label: `Transport · ${tr.subtitle || tr.title}`,
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        balance: Math.max(0, totalAmt - paidAmt),
        status: tr.status || 'Active',
        date: tr.date,
        dueDate: tr.dueOrExpiryDate,
      });
    }
  }
  for (const uf of uniformSales) {
    const totalAmt = Number(uf.amount) || 0;
    const paidAmt = Number(uf.amountPaid) || 0;
    if (totalAmt > 0 || paidAmt > 0) {
      feeItems.push({
        id: uf.id,
        source: 'uniform',
        studentName: uf.partyName || 'Student',
        phone: uf.partyPhone,
        label: `Uniform · ${uf.title}`,
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        balance: Math.max(0, totalAmt - paidAmt),
        status: uf.status || 'Issued',
        date: uf.date,
      });
    }
  }
  const sportsPlayersFeeRecs = getSchoolRecords(SCHOOL_SECTION_KEYS.SP_PLAYERS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  for (const sp of sportsPlayersFeeRecs) {
    const totalAmt = Number(sp.amount) || 0;
    const paidAmt = Number(sp.amountPaid) || 0;
    if (totalAmt > 0 || paidAmt > 0) {
      feeItems.push({
        id: sp.id,
        source: 'sports',
        studentName: sp.title || 'Student',
        phone: sp.partyPhone,
        label: `Sports · ${sp.subtitle || sp.category || 'Team'}`,
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        balance: Math.max(0, totalAmt - paidAmt),
        status: sp.status || 'Registered',
        date: sp.date,
      });
    }
  }
  const tripParticipantsRecs = getSchoolRecords(SCHOOL_SECTION_KEYS.TP_PARTICIPANTS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  for (const tp of tripParticipantsRecs) {
    if (tp.schoolMeta?.role === 'teacher') continue;
    const totalAmt = Number(tp.amount) || 0;
    const paidAmt = Number(tp.amountPaid) || 0;
    if (totalAmt > 0 || paidAmt > 0) {
      feeItems.push({
        id: tp.id,
        source: 'trip',
        studentName: tp.title || 'Student',
        phone: tp.partyPhone,
        label: `Trip · ${tp.category || tp.schoolMeta?.tripTitle || 'Excursion'}`,
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        balance: Math.max(0, totalAmt - paidAmt),
        status: tp.status || 'Registered',
        date: tp.date,
      });
    }
  }

  // Payments, Receipts, Sales, Expenses, Salaries
  const moneyTransactions: MoneyTransaction[] = StorageService.getMoneyTransactions().filter((tx) =>
    matchesTermScope(
      { id: tx.id, date: tx.date, createdAt: tx.createdAt },
      term,
      archivedElsewhere.moneyTxIds
    )
  );
  const receipts: Receipt[] = StorageService.getReceipts().filter((r) =>
    matchesTermScope({ id: r.id, createdAt: r.createdAt }, term, archivedElsewhere.receiptIds)
  );
  const sales: InventorySale[] = StorageService.getInventorySales().filter((s) =>
    matchesTermScope(
      { id: s.id, date: s.date, createdAt: s.createdAt },
      term,
      archivedElsewhere.saleIds
    )
  );
  const expenses: InventoryExpense[] = StorageService.getInventoryExpenses().filter((ex) =>
    matchesTermScope(
      { id: ex.id, date: ex.date, createdAt: ex.createdAt },
      term,
      archivedElsewhere.expenseIds
    )
  );
  const salaryPayments: StaffSalaryPaymentRecord[] = StorageService.getStaffSalaryPayments().filter((sp) =>
    matchesTermScope(
      { id: sp.id, date: sp.date, createdAt: sp.createdAt },
      term,
      archivedElsewhere.salaryIds
    )
  );

  // Activities & school operations
  const activityLogs: ActivityLogEntry[] = StorageService.getActivityLogs().filter((al) =>
    matchesTermScope({ id: al.id, createdAt: al.timestamp }, term, archivedElsewhere.activityIds)
  );
  const libraryLoans = getSchoolRecords(SCHOOL_SECTION_KEYS.LIB_LOANS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const mealsServed = getSchoolRecords(SCHOOL_SECTION_KEYS.ML_SERVED).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const boardingAllocations = getSchoolRecords(SCHOOL_SECTION_KEYS.BD_ALLOCATIONS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const healthVisits = getSchoolRecords(SCHOOL_SECTION_KEYS.HL_VISITS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const healthEmergencies = getSchoolRecords(SCHOOL_SECTION_KEYS.HL_EMERGENCIES).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const healthReferrals = getSchoolRecords(SCHOOL_SECTION_KEYS.HL_REFERRALS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const examPapers = getSchoolRecords(SCHOOL_SECTION_KEYS.EX_PAPERS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const sportsMatches = getSchoolRecords(SCHOOL_SECTION_KEYS.SP_MATCHES).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const sportsActivities = [...sportsPlayersFeeRecs, ...sportsMatches];
  const tripEvents = getSchoolRecords(SCHOOL_SECTION_KEYS.TP_TRIPS).filter((r) =>
    matchesTermScope(
      { id: r.id, explicitTermId: r.schoolMeta?.termId, date: r.date, createdAt: r.createdAt },
      term,
      archivedElsewhere.sectorIds
    )
  );
  const trips = [...tripEvents, ...tripParticipantsRecs];

  const totalFeesBilled = feeItems.reduce((s, f) => s + f.totalAmount, 0);
  const totalFeesCollected = feeItems.reduce((s, f) => s + f.amountPaid, 0);
  const totalFeesOutstanding = feeItems.reduce((s, f) => s + f.balance, 0);

  const moneyInPayments = moneyTransactions
    .filter((t) => t.type === 'money_in')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const totalReceiptsAmount = receipts.reduce((s, r) => s + (Number(r.amountPaid) || Number(r.total) || 0), 0);
  const totalExpensesAmount = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const teacherLessonsAttended = teacherLessonLogs.filter((l) => l.status === 'attended').length;
  const teacherLessonsMissed = teacherLessonLogs.filter((l) => l.status === 'missed').length;

  const totalActivitiesCount =
    activityLogs.length +
    libraryLoans.length +
    mealsServed.length +
    boardingAllocations.length +
    transportAssignments.length +
    uniformSales.length +
    healthVisits.length +
    healthEmergencies.length +
    healthReferrals.length +
    examPapers.length +
    sportsActivities.length +
    trips.length;

  const studentsSnapshot = snapshotStudentList.map((stu) => {
    const snap = stu.schoolMeta?.termFeeSnapshots?.[term.id];
    return {
      id: stu.id,
      name: stu.title,
      className: snap?.className || stu.subtitle || 'Unassigned',
      admissionNo: stu.codeOrRef,
      category: stu.category,
      parentName: stu.partyName,
      parentPhone: stu.partyPhone,
      tuitionAmount: snap ? Number(snap.amount) || 0 : Number(stu.amount) || 0,
      tuitionPaid: snap ? Number(snap.amountPaid) || 0 : Number(stu.amountPaid) || 0,
      feeStatus: snap?.status || stu.status,
      enrollmentStatus: String(stu.schoolMeta?.enrollmentStatus || 'Active'),
    };
  });

  const staffSnapshot = allWorkers.map((w) => ({
    id: w.id,
    name: w.name,
    role: w.role || 'Staff',
    phone: w.phone,
    salary: Number(w.salary) || 0,
    isActive: w.isActive !== false,
  }));

  const nowIso = new Date().toISOString();

  return {
    id: `arch-${term.id}-${Date.now()}`,
    termId: term.id,
    termName: term.name,
    academicYear: resolveTermAcademicYear(term),
    startDate: term.startDate,
    endDate: term.endDate,
    closedAt: nowIso,
    closedBy: opts?.closedBy || 'Administrator',
    notes: opts?.notes?.trim() || term.notes,
    summary: {
      totalStudents: studentsSnapshot.length,
      activeStaff: staffSnapshot.filter((s) => s.isActive).length,
      totalClasses: classes.length,
      staffAttendanceCount: staffAttendance.length,
      teacherLessonsAttended,
      teacherLessonsMissed,
      examEntriesCount: markEntries.length,
      reportCardsCount: reportCards.length,
      totalFeesBilled,
      totalFeesCollected,
      totalFeesOutstanding,
      totalPaymentsCount: moneyTransactions.length,
      totalPaymentsAmount: moneyInPayments > 0 ? moneyInPayments : totalFeesCollected,
      totalReceiptsCount: receipts.length,
      totalReceiptsAmount,
      totalExpensesCount: expenses.length,
      totalExpensesAmount,
      totalActivitiesCount,
    },
    studentsSnapshot,
    staffSnapshot,
    attendance: {
      staffAttendance,
      teacherLessonLogs,
      boardingLogs,
    },
    exams: {
      markEntries,
      reportCards,
    },
    fees: {
      items: feeItems,
      debts,
    },
    payments: {
      moneyTransactions,
      receipts,
      sales,
      expenses,
      salaryPayments,
    },
    activities: {
      activityLogs,
      libraryLoans,
      mealsServed,
      boardingAllocations,
      transportAssignments,
      uniformSales,
      healthVisits,
      healthEmergencies,
      healthReferrals,
      sportsActivities,
      trips,
    },
  };
}

export function closeAndArchiveSchoolTerm(
  termId: string,
  opts?: { closedBy?: string; notes?: string }
): { term: SchoolTermConfig; archive: SchoolTermArchive } | null {
  const terms = StorageService.getSchoolTerms();
  const target = terms.find((t) => t.id === termId);
  if (!target) return null;

  const archive = buildTermArchiveSnapshot(target, opts);
  StorageService.saveSchoolTermArchive(archive);

  // Stamp term fee snapshots onto permanent student records without deleting anything
  const students = getSchoolStudents();
  for (const stu of students) {
    const existingSnaps = (stu.schoolMeta?.termFeeSnapshots as Record<string, any>) || {};
    if (!existingSnaps[termId] && ((Number(stu.amount) || 0) > 0 || (Number(stu.amountPaid) || 0) > 0)) {
      StorageService.saveSectorRecord({
        ...stu,
        schoolMeta: {
          ...(stu.schoolMeta || {}),
          termFeeSnapshots: {
            ...existingSnaps,
            [termId]: {
              termName: target.name,
              className: stu.subtitle || 'Unassigned',
              amount: Number(stu.amount) || 0,
              amountPaid: Number(stu.amountPaid) || 0,
              status: stu.status || 'Pending',
              archivedAt: archive.closedAt,
            },
          },
        },
        updatedAt: archive.closedAt,
      });
    }
  }

  const updatedTerm: SchoolTermConfig = {
    ...target,
    status: 'closed',
    closedAt: archive.closedAt,
    notes: opts?.notes?.trim() || target.notes,
  };
  const nextTerms = terms.map((t) => (t.id === termId ? updatedTerm : t));
  StorageService.saveSchoolTerms(nextTerms);

  StorageService.logActivity({
    module: 'Term Management',
    action: 'edited',
    summary: `Closed & archived "${target.name}" (${archive.summary.totalStudents} students, ${archive.summary.examEntriesCount} exam records, ${archive.summary.totalPaymentsCount} payments) under Academic History`,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('brivu_school_terms_changed'));
    window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
  }

  return { term: updatedTerm, archive };
}

export type StudentNewTermAction = 'keep' | 'promote' | 'graduate' | 'exclude';
export type NewTermTuitionMode = 'reset' | 'set_fee' | 'carry_unpaid';

export interface StartNewTermStudentInput {
  studentId: string;
  action: StudentNewTermAction;
  targetClass?: string;
  tuitionFee?: number;
}

export interface NewStudentInlineInput {
  name: string;
  className: string;
  admissionNo?: string;
  category?: string;
  parentName?: string;
  parentPhone?: string;
  tuitionFee?: number;
  amountPaid?: number;
}

export interface NewStaffInlineInput {
  name: string;
  role: string;
  phone?: string;
  monthlySalary?: number;
}

export interface StartNewTermPayload {
  mode: 'create' | 'existing';
  existingTermId?: string;
  name: string;
  academicYear?: string;
  startDate: string;
  endDate: string;
  notes?: string;
  closeActiveTermFirst: boolean;
  tuitionMode: NewTermTuitionMode;
  standardTuitionByClass?: Record<string, number>;
  studentDecisions: StartNewTermStudentInput[];
  newStudents: NewStudentInlineInput[];
  staffCarryMode: 'all' | 'selected' | 'none';
  selectedStaffIds: string[];
  carryClassTeacherAssignments: boolean;
  newStaff: NewStaffInlineInput[];
  actorName?: string;
}

export function startNewSchoolTerm(payload: StartNewTermPayload): {
  term: SchoolTermConfig;
  closedArchive?: SchoolTermArchive | null;
  promotedCount: number;
  carriedCount: number;
  graduatedCount: number;
  newStudentsCount: number;
  activeStaffCount: number;
  newStaffCount: number;
} {
  let terms = StorageService.getSchoolTerms();
  const prevActiveTerm = terms.find((t) => getTermStatus(t) === 'active') || null;
  let closedArchive: SchoolTermArchive | null = null;

  if (
    payload.closeActiveTermFirst &&
    prevActiveTerm &&
    prevActiveTerm.id !== payload.existingTermId
  ) {
    const res = closeAndArchiveSchoolTerm(prevActiveTerm.id, {
      closedBy: payload.actorName,
      notes: `Archived automatically when starting ${payload.name}`,
    });
    closedArchive = res?.archive || null;
    terms = StorageService.getSchoolTerms();
  } else if (prevActiveTerm && prevActiveTerm.id !== payload.existingTermId) {
    // Ensure only one term is active at a time
    terms = terms.map((t) =>
      t.id === prevActiveTerm.id ? { ...t, status: 'planned' } : t
    );
  }

  const nowIso = new Date().toISOString();
  let targetTerm: SchoolTermConfig;

  if (payload.mode === 'existing' && payload.existingTermId) {
    const found = terms.find((t) => t.id === payload.existingTermId);
    const resolvedStart = payload.startDate || found?.startDate || todayIsoDate();
    const resolvedYear = normalizeCanonicalYear(
      payload.academicYear || found?.academicYear,
      resolvedStart
    );
    targetTerm = {
      ...(found || { id: payload.existingTermId, name: payload.name, startDate: '', endDate: '' }),
      name: payload.name.trim() || found?.name || 'New Term',
      academicYear: resolvedYear,
      startDate: resolvedStart,
      endDate: payload.endDate || found?.endDate || '',
      notes: payload.notes?.trim() || found?.notes,
      status: 'active',
      startedAt: nowIso,
      closedAt: undefined,
    };
    terms = terms.map((t) => (t.id === targetTerm.id ? targetTerm : t));
  } else {
    const newId = `term-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const resolvedStart = payload.startDate || todayIsoDate();
    targetTerm = {
      id: newId,
      name: payload.name.trim() || 'New Term',
      academicYear: normalizeCanonicalYear(payload.academicYear, resolvedStart),
      startDate: resolvedStart,
      endDate: payload.endDate || '',
      notes: payload.notes?.trim() || undefined,
      status: 'active',
      startedAt: nowIso,
      createdAt: nowIso,
    };
    terms = [...terms, targetTerm];
  }

  StorageService.saveSchoolTerms(terms);
  StorageService.setActiveSchoolTerm(targetTerm.id);

  // Process permanent Student profiles (NEVER delete!)
  const students = getSchoolStudents();
  const decisionById = new Map(payload.studentDecisions.map((d) => [d.studentId, d]));
  let promotedCount = 0;
  let carriedCount = 0;
  let graduatedCount = 0;
  const termStartDate = targetTerm.startDate || todayIsoDate();

  for (const stu of students) {
    const decision = decisionById.get(stu.id);
    if (!decision) continue;

    const existingSnaps = (stu.schoolMeta?.termFeeSnapshots as Record<string, any>) || {};
    const snapTermKey = prevActiveTerm?.id || closedArchive?.termId;
    const nextSnaps = { ...existingSnaps };
    if (snapTermKey && !nextSnaps[snapTermKey] && ((Number(stu.amount) || 0) > 0 || (Number(stu.amountPaid) || 0) > 0)) {
      nextSnaps[snapTermKey] = {
        termName: prevActiveTerm?.name || 'Previous Term',
        className: stu.subtitle || 'Unassigned',
        amount: Number(stu.amount) || 0,
        amountPaid: Number(stu.amountPaid) || 0,
        status: stu.status || 'Pending',
        archivedAt: nowIso,
      };
    }

    const existingEnrolled = Array.isArray(stu.schoolMeta?.enrolledTermIds)
      ? ([...stu.schoolMeta!.enrolledTermIds] as string[])
      : [];

    if (decision.action === 'graduate') {
      graduatedCount += 1;
      StorageService.saveSectorRecord({
        ...stu,
        schoolMeta: {
          ...(stu.schoolMeta || {}),
          enrollmentStatus: 'Graduated',
          graduatedAt: nowIso,
          graduatedAfterTermId: snapTermKey,
          termFeeSnapshots: nextSnaps,
        },
        updatedAt: nowIso,
      });
      continue;
    }

    if (decision.action === 'exclude') {
      StorageService.saveSectorRecord({
        ...stu,
        schoolMeta: {
          ...(stu.schoolMeta || {}),
          enrollmentStatus: 'Inactive',
          termFeeSnapshots: nextSnaps,
        },
        updatedAt: nowIso,
      });
      continue;
    }

    // Carry forward or promote
    const oldClass = (stu.subtitle || '').trim() || 'Unassigned';
    const nextClass =
      decision.action === 'promote' && decision.targetClass?.trim()
        ? decision.targetClass.trim()
        : oldClass;

    const wasPromoted = decision.action === 'promote' && nextClass.toLowerCase() !== oldClass.toLowerCase();
    if (wasPromoted) promotedCount += 1;
    else carriedCount += 1;

    const existingPromotions = Array.isArray(stu.schoolMeta?.promotionHistory)
      ? ([...stu.schoolMeta!.promotionHistory] as any[])
      : [];
    if (wasPromoted) {
      existingPromotions.push({
        termId: targetTerm.id,
        termName: targetTerm.name,
        fromClass: oldClass,
        toClass: nextClass,
        promotedAt: nowIso,
      });
    }

    const classFeeDefault = payload.standardTuitionByClass?.[nextClass] ?? decision.tuitionFee;
    const prevBalance = Math.max(0, (Number(stu.amount) || 0) - (Number(stu.amountPaid) || 0));
    let nextAmount: number | undefined = stu.amount;
    let nextPaid: number | undefined = 0;
    let nextStatus = 'Pending';

    if (payload.tuitionMode === 'reset') {
      nextAmount = classFeeDefault !== undefined && classFeeDefault > 0 ? classFeeDefault : undefined;
      nextPaid = 0;
      nextStatus = nextAmount && nextAmount > 0 ? 'Pending' : 'Pending';
    } else if (payload.tuitionMode === 'set_fee') {
      const feeVal = classFeeDefault !== undefined ? classFeeDefault : Number(stu.amount) || 0;
      nextAmount = feeVal > 0 ? feeVal : undefined;
      nextPaid = 0;
      nextStatus = nextAmount && nextAmount > 0 ? 'Pending' : 'Paid Full';
    } else if (payload.tuitionMode === 'carry_unpaid') {
      const baseFee = classFeeDefault !== undefined ? classFeeDefault : 0;
      const combined = prevBalance + baseFee;
      nextAmount = combined > 0 ? combined : undefined;
      nextPaid = 0;
      nextStatus = combined > 0 ? 'Pending' : 'Paid Full';
    }

    if (!existingEnrolled.includes(targetTerm.id)) {
      existingEnrolled.push(targetTerm.id);
    }

    StorageService.saveSectorRecord({
      ...stu,
      subtitle: nextClass,
      amount: nextAmount,
      amountPaid: nextPaid,
      additionalFees: undefined,
      date: termStartDate,
      status: nextStatus,
      schoolMeta: {
        ...(stu.schoolMeta || {}),
        enrollmentStatus: 'Active',
        currentTermId: targetTerm.id,
        enrolledTermIds: existingEnrolled,
        termFeeSnapshots: nextSnaps,
        promotionHistory: existingPromotions,
      },
      updatedAt: nowIso,
    });
  }

  // Register any newly added students inline
  let newStudentsCount = 0;
  for (const ns of payload.newStudents) {
    if (!ns.name.trim()) continue;
    newStudentsCount += 1;
    const tuition = ns.tuitionFee && ns.tuitionFee > 0 ? ns.tuitionFee : undefined;
    const paid = ns.amountPaid && ns.amountPaid > 0 ? ns.amountPaid : 0;
    const stuStatus =
      tuition && paid >= tuition ? 'Paid Full' : paid > 0 ? 'Partial Fee' : 'Pending';
    const createdStu = saveSchoolRecord({
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sectionKey: SCHOOL_SECTION_KEYS.STUDENTS,
      title: ns.name.trim(),
      subtitle: ns.className.trim() || 'Unassigned',
      codeOrRef: ns.admissionNo?.trim() || undefined,
      category: ns.category?.trim() || 'Day Scholar',
      partyName: ns.parentName?.trim() || undefined,
      partyPhone: ns.parentPhone?.trim() || undefined,
      amount: tuition,
      amountPaid: paid > 0 || tuition ? paid : undefined,
      date: termStartDate,
      status: stuStatus,
      schoolMeta: {
        enrollmentStatus: 'Active',
        currentTermId: targetTerm.id,
        enrolledTermIds: [targetTerm.id],
      },
    });
    if (createdStu.partyName || createdStu.partyPhone) {
      StorageService.syncStudentParentToCustomers({
        studentName: createdStu.title,
        studentClass: createdStu.subtitle,
        parentName: createdStu.partyName,
        parentPhone: createdStu.partyPhone,
      });
    }
  }

  // Process Teachers & Staff permanently (NEVER delete!)
  const allWorkers = getSchoolAllWorkers();
  const selectedStaffSet = new Set(payload.selectedStaffIds);
  let activeStaffCount = 0;

  if (allWorkers.length > 0) {
    const nextWorkers: BusinessWorker[] = allWorkers.map((w) => {
      const keepActive =
        payload.staffCarryMode === 'all'
          ? true
          : payload.staffCarryMode === 'selected'
          ? selectedStaffSet.has(w.id)
          : false;
      if (keepActive) activeStaffCount += 1;
      return {
        ...w,
        isActive: keepActive,
        updatedAt: nowIso,
      };
    });
    StorageService.saveWorkers(nextWorkers);
  }

  if (!payload.carryClassTeacherAssignments) {
    const classes = getSchoolClasses();
    for (const cls of classes) {
      if (Array.isArray(cls.classTeachers) && cls.classTeachers.length > 0) {
        StorageService.saveSectorRecord({
          ...cls,
          classTeachers: [],
          updatedAt: nowIso,
        });
      }
    }
  }

  let newStaffCount = 0;
  for (const st of payload.newStaff) {
    if (!st.name.trim()) continue;
    newStaffCount += 1;
    activeStaffCount += 1;
    StorageService.addWorker({
      name: st.name.trim(),
      role: st.role.trim() || 'Teacher',
      phone: st.phone?.trim() || '',
      salary: st.monthlySalary && st.monthlySalary > 0 ? st.monthlySalary : 0,
      salaryPeriod: 'monthly',
      isActive: true,
      updatedAt: nowIso,
    });
  }

  StorageService.logActivity({
    module: 'Term Management',
    action: 'added',
    summary: `Started "${targetTerm.name}" (${promotedCount} promoted, ${carriedCount} carried forward, ${newStudentsCount} new students, ${activeStaffCount} active staff)`,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('brivu_school_terms_changed'));
    window.dispatchEvent(new CustomEvent('brivu_staff_changed'));
    window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    window.dispatchEvent(new CustomEvent('brivu_more_features_changed'));
  }

  return {
    term: targetTerm,
    closedArchive,
    promotedCount,
    carriedCount,
    graduatedCount,
    newStudentsCount,
    activeStaffCount,
    newStaffCount,
  };
}

export function reopenClosedSchoolTerm(termId: string): boolean {
  const terms = StorageService.getSchoolTerms();
  const target = terms.find((t) => t.id === termId);
  if (!target) return false;

  const updatedTerms = terms.map((t) => {
    if (t.id === termId) {
      return { ...t, status: 'active' as SchoolTermStatus, startedAt: new Date().toISOString() };
    }
    if (getTermStatus(t) === 'active') {
      return { ...t, status: 'planned' as SchoolTermStatus };
    }
    return t;
  });

  StorageService.saveSchoolTerms(updatedTerms);
  StorageService.setActiveSchoolTerm(termId);
  StorageService.logActivity({
    module: 'Term Management',
    action: 'edited',
    summary: `Reopened archived term "${target.name}"`,
  });
  return true;
}

export async function exportTermArchivePdf(
  archive: SchoolTermArchive,
  business: BusinessProfile,
  currency: string
): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  let y = 44;

  const ensureSpace = (needed = 40) => {
    if (y + needed > 790) {
      doc.addPage();
      y = 44;
    }
  };

  doc.setFillColor(14, 106, 51);
  doc.rect(0, 0, w, 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(business.name || 'School Management', 36, 30);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Academic History Archive · ${archive.termName}${archive.academicYear ? ` (${archive.academicYear})` : ''}`,
    36,
    49
  );
  doc.text(`Closed: ${archive.closedAt.slice(0, 10)}`, w - 135, 49);

  y = 96;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Term Summary', 36, y);
  y += 16;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const lines = [
    `Period: ${archive.startDate || '—'} to ${archive.endDate || '—'}`,
    `Students Snapshot: ${archive.summary.totalStudents} · Active Staff: ${archive.summary.activeStaff} · Classes: ${archive.summary.totalClasses}`,
    `Attendance: ${archive.summary.staffAttendanceCount} staff logs · ${archive.summary.teacherLessonsAttended} lessons attended / ${archive.summary.teacherLessonsMissed} missed`,
    `Exams & Reports: ${archive.summary.examEntriesCount} mark entries · ${archive.summary.reportCardsCount} report cards`,
    `Fees Billed: ${formatCurrency(archive.summary.totalFeesBilled, currency)} · Collected: ${formatCurrency(archive.summary.totalFeesCollected, currency)} · Balance: ${formatCurrency(archive.summary.totalFeesOutstanding, currency)}`,
    `Payments: ${archive.summary.totalPaymentsCount} transactions (${formatCurrency(archive.summary.totalPaymentsAmount, currency)}) · Receipts: ${archive.summary.totalReceiptsCount}`,
    `Expenses: ${archive.summary.totalExpensesCount} (${formatCurrency(archive.summary.totalExpensesAmount, currency)}) · Activities: ${archive.summary.totalActivitiesCount}`,
  ];
  for (const line of lines) {
    ensureSpace(18);
    doc.text(line, 36, y);
    y += 15;
  }

  if (archive.exams.reportCards.length > 0) {
    y += 12;
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Academic Report Cards Summary', 36, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    for (const rc of archive.exams.reportCards.slice(0, 60)) {
      ensureSpace(15);
      doc.text(
        `#${rc.position || '-'}  ${rc.studentName} (${rc.className}) — ${rc.subjectsCount} subj · Total ${rc.totalScore} · Avg ${rc.averageScore}% · Grade ${rc.grade || '-'}`,
        36,
        y
      );
      y += 14;
    }
  }

  if (archive.fees.items.length > 0) {
    y += 12;
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Fees & Balances Summary', 36, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    for (const f of archive.fees.items.slice(0, 80)) {
      ensureSpace(15);
      doc.text(
        `${f.studentName} · ${f.label} — Total ${formatCurrency(f.totalAmount, currency)} · Paid ${formatCurrency(f.amountPaid, currency)} · Bal ${formatCurrency(f.balance, currency)}`,
        36,
        y
      );
      y += 14;
    }
  }

  const safeName = archive.termName.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  await saveJsPdf(doc, `academic_history_${safeName}.pdf`);
}

export async function exportArchivedReportCardPdf(
  archive: SchoolTermArchive,
  rc: SchoolTermArchiveReportCard,
  business: BusinessProfile
): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(14, 106, 51);
  doc.rect(0, 0, w, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(business.name || 'Academic Report Card', 36, 30);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Archived Report Card · ${archive.termName}${archive.academicYear ? ` (${archive.academicYear})` : ''}`, 36, 50);

  let y = 98;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(rc.studentName, 36, y);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  y += 16;
  doc.text(
    `Class: ${rc.className}${rc.admissionNo ? ` · ID: ${rc.admissionNo}` : ''} · Position: #${rc.position || '-'} · Overall Grade: ${rc.grade || '-'}`,
    36,
    y
  );

  y += 24;
  doc.setFillColor(241, 245, 249);
  doc.rect(36, y - 14, w - 72, 22, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Subject', 44, y);
  doc.text('Exam', 260, y);
  doc.text('Score', 390, y);
  doc.text('Grade', 460, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  for (const row of rc.subjectBreakdown) {
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
    doc.text(row.subject, 44, y);
    doc.text(row.examType, 260, y);
    doc.text(`${row.score}%`, 390, y);
    doc.text(row.grade, 460, y);
    y += 18;
  }

  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Total: ${rc.totalScore} · Average: ${rc.averageScore}% · Grade: ${rc.grade || '-'} (${rc.remark || ''})`,
    36,
    y
  );

  const safeStudent = rc.studentName.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  const safeTerm = archive.termName.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  await saveJsPdf(doc, `report_card_${safeStudent}_${safeTerm}.pdf`);
}
