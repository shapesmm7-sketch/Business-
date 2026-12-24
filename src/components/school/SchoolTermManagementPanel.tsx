import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  Lock,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BusinessProfile,
  SchoolTermArchive,
  SchoolTermArchiveReportCard,
  SchoolTermConfig,
  SectorRecord,
} from '../../types';
import { StorageService } from '../../services/storage';
import { formatCurrency } from '../../utils/currencies';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { PhoneInputField } from '../PhoneInputField';
import {
  SchoolModuleProps,
  getSchoolAllWorkers,
  getSchoolClasses,
  getSchoolStudents,
  normalizeClassName,
  todayIsoDate,
} from './schoolShared';
import {
  NewStaffInlineInput,
  NewStudentInlineInput,
  NewTermTuitionMode,
  StartNewTermStudentInput,
  StudentNewTermAction,
  buildTermArchiveSnapshot,
  closeAndArchiveSchoolTerm,
  exportArchivedReportCardPdf,
  exportTermArchivePdf,
  findDuplicateTerm,
  formatTermDateRange,
  getTermStatus,
  normalizeCanonicalYear,
  reopenClosedSchoolTerm,
  resolveTermAcademicYear,
  startNewSchoolTerm,
  suggestNextClassName,
  suggestNextTermNameForYear,
} from './schoolTermService';
import {
  CalendarYearPicker,
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  SchoolStatCard,
  SchoolSubTabs,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from './SchoolUi';

function shiftIsoDateToYear(dateStr: string, targetYear: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const yr = normalizeCanonicalYear(targetYear);
  const rest = dateStr.slice(4);
  if (rest === '-02-29') {
    const yNum = Number(yr);
    const isLeap = (yNum % 4 === 0 && yNum % 100 !== 0) || yNum % 400 === 0;
    return isLeap ? `${yr}-02-29` : `${yr}-02-28`;
  }
  return `${yr}${rest}`;
}

interface SchoolTermManagementPanelProps extends SchoolModuleProps {
  business: BusinessProfile;
  onOpenStudentRegistration?: () => void;
}

type TermTab = 'terms' | 'start_term' | 'history' | 'profiles';
type ArchiveDetailTab = 'reports' | 'fees' | 'payments' | 'attendance' | 'roster' | 'activities';

export const SchoolTermManagementPanel: React.FC<SchoolTermManagementPanelProps> = ({
  business,
  currency,
  adminPerms,
  onOpenStudentRegistration,
  onDataChanged,
  showToast,
}) => {
  const [tab, setTab] = useState<TermTab>('terms');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  useEffect(() => {
    const sync = () => setTick((t) => t + 1);
    window.addEventListener('brivu_school_terms_changed', sync);
    window.addEventListener('brivu_data_refreshed', sync);
    return () => {
      window.removeEventListener('brivu_school_terms_changed', sync);
      window.removeEventListener('brivu_data_refreshed', sync);
    };
  }, []);

  const terms = useMemo(() => StorageService.getSchoolTerms(), [tick]);
  const activeFilterTermId = useMemo(() => StorageService.getActiveSchoolTerm(), [tick]);
  const archives = useMemo(() => StorageService.getSchoolTermArchives(), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const classes = useMemo(() => getSchoolClasses(), [tick]);
  const allWorkers = useMemo(() => getSchoolAllWorkers(), [tick]);

  const currentActiveTerm = useMemo(
    () => terms.find((t) => getTermStatus(t) === 'active') || null,
    [terms]
  );

  // Live preview of currently active (or selected) term
  const activeLivePreview = useMemo(() => {
    if (!currentActiveTerm) return null;
    return buildTermArchiveSnapshot(currentActiveTerm);
  }, [currentActiveTerm, tick]);

  // Overview & History Year Filters
  const [selectedOverviewYear, setSelectedOverviewYear] = useState<string>('all');
  const [selectedHistoryYear, setSelectedHistoryYear] = useState<string>('all');

  // Create / Edit Term Modal
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<SchoolTermConfig | null>(null);
  const [formTermName, setFormTermName] = useState('');
  const [formAcademicYear, setFormAcademicYear] = useState(() => String(new Date().getFullYear()));
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formTermNotes, setFormTermNotes] = useState('');
  const [formNameCustom, setFormNameCustom] = useState(false);

  // Close & Archive Term Modal
  const [closingTermTarget, setClosingTermTarget] = useState<SchoolTermConfig | null>(null);
  const [closeNotes, setCloseNotes] = useState('');

  // Reopen / Delete Confirm Modal
  const [reopenTarget, setReopenTarget] = useState<SchoolTermConfig | null>(null);
  const [deleteTermTarget, setDeleteTermTarget] = useState<SchoolTermConfig | null>(null);

  // ==================== START NEW TERM WIZARD STATE ====================
  const [wizardMode, setWizardMode] = useState<'create' | 'existing'>('create');
  const [wizardExistingTermId, setWizardExistingTermId] = useState('');
  const [wizardTermName, setWizardTermName] = useState('');
  const [wizardNameCustom, setWizardNameCustom] = useState(false);
  const [wizardYear, setWizardYear] = useState(() => String(new Date().getFullYear()));
  const [wizardStartDate, setWizardStartDate] = useState(todayIsoDate());
  const [wizardEndDate, setWizardEndDate] = useState('');
  const [wizardNotes, setWizardNotes] = useState('');
  const [closeActiveFirst, setCloseActiveFirst] = useState(true);
  const [tuitionMode, setTuitionMode] = useState<NewTermTuitionMode>('reset');
  const [classFeeInputs, setClassFeeInputs] = useState<Record<string, string>>({});
  const [classPromotionMap, setClassPromotionMap] = useState<Record<string, string>>({});
  const [studentDecisions, setStudentDecisions] = useState<
    Record<string, { action: StudentNewTermAction; targetClass: string; tuitionFee: string }>
  >({});
  const [wizardStudentSearch, setWizardStudentSearch] = useState('');
  const [newStudentsQueue, setNewStudentsQueue] = useState<NewStudentInlineInput[]>([]);
  const [addNewStudentOpen, setAddNewStudentOpen] = useState(false);
  const [nsName, setNsName] = useState('');
  const [nsClass, setNsClass] = useState('');
  const [nsAdmission, setNsAdmission] = useState('');
  const [nsCategory, setNsCategory] = useState('Day Scholar');
  const [nsParent, setNsParent] = useState('');
  const [nsPhone, setNsPhone] = useState('');
  const [nsFee, setNsFee] = useState('');
  const [nsPaid, setNsPaid] = useState('');

  // Staff carry forward & new staff
  const [staffCarryMode, setStaffCarryMode] = useState<'all' | 'selected' | 'none'>('all');
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [carryClassTeachers, setCarryClassTeachers] = useState(true);
  const [wizardStaffSearch, setWizardStaffSearch] = useState('');
  const [newStaffQueue, setNewStaffQueue] = useState<NewStaffInlineInput[]>([]);
  const [addNewStaffOpen, setAddNewStaffOpen] = useState(false);
  const [nwkName, setNwkName] = useState('');
  const [nwkRole, setNwkRole] = useState('Teacher');
  const [nwkPhone, setNwkPhone] = useState('');
  const [nwkSalary, setNwkSalary] = useState('');

  // ==================== ACADEMIC HISTORY STATE ====================
  const [selectedArchiveId, setSelectedArchiveId] = useState<string>('');
  const [archiveDetailTab, setArchiveDetailTab] = useState<ArchiveDetailTab>('reports');
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveClassFilter, setArchiveClassFilter] = useState('all');
  const [viewingReportCard, setViewingReportCard] = useState<SchoolTermArchiveReportCard | null>(null);

  // ==================== PERMANENT PROFILES STATE ====================
  const [profileViewTab, setProfileViewTab] = useState<'students' | 'staff'>('students');
  const [profileSearch, setProfileSearch] = useState('');
  const [profileStatusFilter, setProfileStatusFilter] = useState<'all' | 'Active' | 'Graduated' | 'Inactive'>('all');
  const [inspectingStudent, setInspectingStudent] = useState<SectorRecord | null>(null);

  const termCountsByYear = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of terms) {
      const yr = resolveTermAcademicYear(t);
      counts[yr] = (counts[yr] || 0) + 1;
    }
    return counts;
  }, [terms]);

  const termsGroupedByYear = useMemo(() => {
    const map = new Map<string, SchoolTermConfig[]>();
    for (const t of terms) {
      const yr = resolveTermAcademicYear(t);
      const list = map.get(yr) || [];
      list.push(t);
      map.set(yr, list);
    }
    const years = Array.from(map.keys()).sort((a, b) => Number(b) - Number(a));
    return years.map((yr) => {
      const yearTerms = (map.get(yr) || []).slice().sort((a, b) => {
        if (a.startDate && b.startDate && a.startDate !== b.startDate) {
          return a.startDate.localeCompare(b.startDate);
        }
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      });
      const yearArchives = archives.filter((a) => resolveTermAcademicYear(a) === yr);
      const archiveByTermId = new Map(yearArchives.map((a) => [a.termId, a]));

      let feesCollected = 0;
      let feesBilled = 0;
      let examEntries = 0;
      let expensesAmount = 0;

      for (const term of yearTerms) {
        const arch = archiveByTermId.get(term.id);
        if (arch) {
          feesCollected += arch.summary.totalFeesCollected || 0;
          feesBilled += arch.summary.totalFeesBilled || 0;
          examEntries += arch.summary.examEntriesCount || 0;
          expensesAmount += arch.summary.totalExpensesAmount || 0;
        } else if (currentActiveTerm && term.id === currentActiveTerm.id && activeLivePreview) {
          feesCollected += activeLivePreview.summary.totalFeesCollected || 0;
          feesBilled += activeLivePreview.summary.totalFeesBilled || 0;
          examEntries += activeLivePreview.summary.examEntriesCount || 0;
          expensesAmount += activeLivePreview.summary.totalExpensesAmount || 0;
        }
      }

      return {
        year: yr,
        terms: yearTerms,
        activeCount: yearTerms.filter((t) => getTermStatus(t) === 'active').length,
        plannedCount: yearTerms.filter((t) => getTermStatus(t) === 'planned').length,
        closedCount: yearTerms.filter((t) => getTermStatus(t) === 'closed').length,
        feesCollected,
        feesBilled,
        examEntries,
        expensesAmount,
      };
    });
  }, [terms, archives, currentActiveTerm, activeLivePreview]);

  const archivesGroupedByYear = useMemo(() => {
    const map = new Map<string, SchoolTermArchive[]>();
    for (const arch of archives) {
      const yr = resolveTermAcademicYear(arch);
      const list = map.get(yr) || [];
      list.push(arch);
      map.set(yr, list);
    }
    return Array.from(map.keys())
      .sort((a, b) => Number(b) - Number(a))
      .map((yr) => {
        const list = map.get(yr) || [];
        return {
          year: yr,
          archives: list,
          feesCollected: list.reduce((s, a) => s + (a.summary.totalFeesCollected || 0), 0),
          feesBilled: list.reduce((s, a) => s + (a.summary.totalFeesBilled || 0), 0),
          examEntries: list.reduce((s, a) => s + (a.summary.examEntriesCount || 0), 0),
          reportCards: list.reduce((s, a) => s + (a.summary.reportCardsCount || 0), 0),
          expensesAmount: list.reduce((s, a) => s + (a.summary.totalExpensesAmount || 0), 0),
        };
      });
  }, [archives]);

  // Helper: initialize Start New Term wizard defaults
  const initWizardDefaults = (preselectPlannedTerm?: SchoolTermConfig) => {
    const classNames = Array.from(
      new Set([
        ...classes.map((c) => c.title.trim()).filter(Boolean),
        ...students.map((s) => (s.subtitle || '').trim()).filter(Boolean),
      ])
    ).sort();

    const defaultMap: Record<string, string> = {};
    for (const cls of classNames) {
      defaultMap[cls] = suggestNextClassName(cls, classes) || cls;
    }
    setClassPromotionMap(defaultMap);

    const decs: Record<string, { action: StudentNewTermAction; targetClass: string; tuitionFee: string }> = {};
    for (const stu of students) {
      const curClass = (stu.subtitle || '').trim() || 'Unassigned';
      const st = String(stu.schoolMeta?.enrollmentStatus || 'Active');
      if (st === 'Graduated') {
        decs[stu.id] = { action: 'graduate', targetClass: curClass, tuitionFee: '' };
      } else if (st === 'Inactive' || st === 'Withdrawn') {
        decs[stu.id] = { action: 'exclude', targetClass: curClass, tuitionFee: '' };
      } else {
        decs[stu.id] = {
          action: 'keep',
          targetClass: defaultMap[curClass] || curClass,
          tuitionFee: stu.amount ? String(stu.amount) : '',
        };
      }
    }
    setStudentDecisions(decs);
    setSelectedStaffIds(allWorkers.filter((w) => w.isActive !== false).map((w) => w.id));
    setStaffCarryMode('all');
    setCarryClassTeachers(true);
    setNewStudentsQueue([]);
    setNewStaffQueue([]);
    setCloseActiveFirst(Boolean(currentActiveTerm));

    if (preselectPlannedTerm) {
      const resolvedYr = resolveTermAcademicYear(preselectPlannedTerm);
      setWizardMode('existing');
      setWizardExistingTermId(preselectPlannedTerm.id);
      setWizardTermName(preselectPlannedTerm.name);
      setWizardNameCustom(true);
      setWizardYear(resolvedYr);
      setWizardStartDate(preselectPlannedTerm.startDate || todayIsoDate());
      setWizardEndDate(preselectPlannedTerm.endDate || '');
      setWizardNotes(preselectPlannedTerm.notes || '');
    } else {
      const defaultYr = String(new Date().getFullYear());
      setWizardMode('create');
      setWizardExistingTermId('');
      setWizardTermName(suggestNextTermNameForYear(terms, defaultYr));
      setWizardNameCustom(false);
      setWizardYear(defaultYr);
      setWizardStartDate(todayIsoDate());
      setWizardEndDate('');
      setWizardNotes('');
    }
    setTab('start_term');
  };

  const handleWizardYearPicked = (pickedYear: string) => {
    const canonical = normalizeCanonicalYear(pickedYear);
    setWizardYear(canonical);
    if (wizardMode === 'create') {
      const shiftedStart = shiftIsoDateToYear(wizardStartDate, canonical);
      setWizardStartDate(shiftedStart);
      if (wizardEndDate && shiftedStart && wizardEndDate < shiftedStart) {
        setWizardEndDate('');
      }
      if (!wizardNameCustom || /^term \d+$/i.test(wizardTermName.trim())) {
        setWizardTermName(suggestNextTermNameForYear(terms, canonical));
      }
    }
  };

  const handleWizardStartDateChange = (nextDate: string) => {
    setWizardStartDate(nextDate);
    if (wizardMode === 'create' && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const dateYear = normalizeCanonicalYear(nextDate.slice(0, 4));
      if (dateYear !== wizardYear) {
        setWizardYear(dateYear);
        if (!wizardNameCustom || /^term \d+$/i.test(wizardTermName.trim())) {
          setWizardTermName(suggestNextTermNameForYear(terms, dateYear));
        }
      }
    }
  };

  // Term Modal handlers
  const openCreateTermModal = (presetYear?: string) => {
    const yr = normalizeCanonicalYear(presetYear);
    setEditingTerm(null);
    setFormTermName(suggestNextTermNameForYear(terms, yr));
    setFormNameCustom(false);
    setFormAcademicYear(yr);
    setFormStartDate('');
    setFormEndDate('');
    setFormTermNotes('');
    setTermModalOpen(true);
  };

  const openEditTermModal = (t: SchoolTermConfig) => {
    setEditingTerm(t);
    setFormTermName(t.name);
    setFormNameCustom(true);
    setFormAcademicYear(resolveTermAcademicYear(t));
    setFormStartDate(t.startDate || '');
    setFormEndDate(t.endDate || '');
    setFormTermNotes(t.notes || '');
    setTermModalOpen(true);
  };

  const handleFormYearPicked = (pickedYear: string) => {
    const canonical = normalizeCanonicalYear(pickedYear);
    setFormAcademicYear(canonical);
    if (formStartDate) {
      const shiftedStart = shiftIsoDateToYear(formStartDate, canonical);
      setFormStartDate(shiftedStart);
      if (formEndDate && shiftedStart && formEndDate < shiftedStart) {
        setFormEndDate('');
      }
    }
    if (!editingTerm && (!formNameCustom || /^term \d+$/i.test(formTermName.trim()))) {
      setFormTermName(suggestNextTermNameForYear(terms, canonical));
    }
  };

  const handleFormStartDateChange = (nextDate: string) => {
    setFormStartDate(nextDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const dateYear = normalizeCanonicalYear(nextDate.slice(0, 4));
      if (dateYear !== formAcademicYear) {
        setFormAcademicYear(dateYear);
        if (!editingTerm && (!formNameCustom || /^term \d+$/i.test(formTermName.trim()))) {
          setFormTermName(suggestNextTermNameForYear(terms, dateYear));
        }
      }
    }
  };

  const handleSaveTermConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formTermName.trim();
    if (!cleanName) {
      showToast('Enter a term name.');
      return;
    }
    const canonicalYear = normalizeCanonicalYear(formAcademicYear, formStartDate);
    const duplicate = findDuplicateTerm(terms, cleanName, canonicalYear, editingTerm?.id);
    if (duplicate) {
      showToast(`"${duplicate.name}" already exists under ${canonicalYear}. Choose a different term name or year.`);
      return;
    }

    const nowIso = new Date().toISOString();
    let nextTerms: SchoolTermConfig[];
    if (editingTerm) {
      nextTerms = terms.map((t) =>
        t.id === editingTerm.id
          ? {
              ...t,
              name: cleanName,
              academicYear: canonicalYear,
              startDate: formStartDate,
              endDate: formEndDate,
              notes: formTermNotes.trim() || undefined,
            }
          : t
      );
      StorageService.logActivity({
        module: 'Term Management',
        action: 'edited',
        summary: `Updated term "${cleanName}" (${canonicalYear})`,
      });
    } else {
      const created: SchoolTermConfig = {
        id: `term-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        academicYear: canonicalYear,
        startDate: formStartDate,
        endDate: formEndDate,
        notes: formTermNotes.trim() || undefined,
        status: 'planned',
        createdAt: nowIso,
      };
      nextTerms = [...terms, created];
      StorageService.logActivity({
        module: 'Term Management',
        action: 'added',
        summary: `Created term "${created.name}" (${canonicalYear})`,
      });
    }
    StorageService.saveSchoolTerms(nextTerms);
    setTermModalOpen(false);
    showToast(editingTerm ? 'Term updated.' : `Term created under ${canonicalYear}.`);
    reload();
  };

  const closingPreview = useMemo(() => {
    if (!closingTermTarget) return null;
    return buildTermArchiveSnapshot(closingTermTarget);
  }, [closingTermTarget]);

  const handleConfirmCloseTerm = () => {
    if (!closingTermTarget) return;
    const res = closeAndArchiveSchoolTerm(closingTermTarget.id, {
      notes: closeNotes,
    });
    setClosingTermTarget(null);
    setCloseNotes('');
    if (res) {
      setSelectedArchiveId(res.archive.id);
      showToast(`"${res.term.name}" closed & archived under Academic History.`);
      reload();
    }
  };

  const handleConfirmReopenTerm = () => {
    if (!reopenTarget) return;
    reopenClosedSchoolTerm(reopenTarget.id);
    setReopenTarget(null);
    showToast(`Reopened "${reopenTarget.name}" as active term.`);
    reload();
  };

  const handleConfirmDeleteTerm = () => {
    if (!deleteTermTarget) return;
    const next = terms.filter((t) => t.id !== deleteTermTarget.id);
    StorageService.saveSchoolTerms(next);
    if (activeFilterTermId === deleteTermTarget.id) {
      StorageService.setActiveSchoolTerm('all');
    }
    setDeleteTermTarget(null);
    showToast('Planned term removed.');
    reload();
  };

  // Wizard Bulk Actions
  const applyPromoteAllStudents = () => {
    setStudentDecisions((prev) => {
      const next = { ...prev };
      for (const stu of students) {
        const cur = next[stu.id];
        if (!cur || cur.action === 'exclude') continue;
        const curClass = (stu.subtitle || '').trim() || 'Unassigned';
        const suggested = classPromotionMap[curClass] || suggestNextClassName(curClass, classes) || curClass;
        if (suggested.toLowerCase() === 'graduated') {
          next[stu.id] = { ...cur, action: 'graduate', targetClass: 'Graduated' };
        } else {
          next[stu.id] = { ...cur, action: 'promote', targetClass: suggested };
        }
      }
      return next;
    });
    showToast('Applied class promotion mapping to active students.');
  };

  const applyCarrySameClassAll = () => {
    setStudentDecisions((prev) => {
      const next = { ...prev };
      for (const stu of students) {
        const curClass = (stu.subtitle || '').trim() || 'Unassigned';
        next[stu.id] = {
          ...(next[stu.id] || { tuitionFee: stu.amount ? String(stu.amount) : '' }),
          action: 'keep',
          targetClass: curClass,
        };
      }
      return next;
    });
    showToast('All students set to carry forward in their current class.');
  };

  const applyNewStudentsOnlyMode = () => {
    setStudentDecisions((prev) => {
      const next = { ...prev };
      for (const stu of students) {
        const curClass = (stu.subtitle || '').trim() || 'Unassigned';
        next[stu.id] = {
          ...(next[stu.id] || { tuitionFee: '' }),
          action: 'exclude',
          targetClass: curClass,
        };
      }
      return next;
    });
    showToast('Existing student profiles preserved permanently and excluded from new term enrollment.');
  };

  const handleAddInlineStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nsName.trim()) {
      showToast('Enter student full name.');
      return;
    }
    setNewStudentsQueue((prev) => [
      ...prev,
      {
        name: nsName.trim(),
        className: nsClass.trim() || classes[0]?.title || 'Primary 1',
        admissionNo: nsAdmission.trim() || undefined,
        category: nsCategory,
        parentName: nsParent.trim() || undefined,
        parentPhone: nsPhone.trim() || undefined,
        tuitionFee: Number(nsFee) || 0,
        amountPaid: Number(nsPaid) || 0,
      },
    ]);
    setNsName('');
    setNsAdmission('');
    setNsParent('');
    setNsPhone('');
    setNsFee('');
    setNsPaid('');
    setAddNewStudentOpen(false);
    showToast('New student queued for term start.');
  };

  const handleAddInlineStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nwkName.trim()) {
      showToast('Enter teacher or staff name.');
      return;
    }
    setNewStaffQueue((prev) => [
      ...prev,
      {
        name: nwkName.trim(),
        role: nwkRole.trim() || 'Teacher',
        phone: nwkPhone.trim() || undefined,
        monthlySalary: Number(nwkSalary) || 0,
      },
    ]);
    setNwkName('');
    setNwkPhone('');
    setNwkSalary('');
    setAddNewStaffOpen(false);
    showToast('New staff member queued for term start.');
  };

  const handleLaunchNewTerm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = wizardTermName.trim();
    if (!cleanName) {
      showToast('Enter a name for the new term.');
      return;
    }
    const canonicalYear = normalizeCanonicalYear(wizardYear, wizardStartDate || todayIsoDate());
    const duplicate = findDuplicateTerm(
      terms,
      cleanName,
      canonicalYear,
      wizardMode === 'existing' ? wizardExistingTermId : undefined
    );
    if (duplicate) {
      showToast(
        `"${duplicate.name}" already exists under ${canonicalYear}. Choose a different name or select it from Start Planned.`
      );
      return;
    }
    const stdFees: Record<string, number> = {};
    Object.entries(classFeeInputs).forEach(([cls, val]) => {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) stdFees[cls] = n;
    });

    const studentInputs: StartNewTermStudentInput[] = students.map((stu) => {
      const d = studentDecisions[stu.id] || {
        action: 'keep' as StudentNewTermAction,
        targetClass: stu.subtitle || 'Unassigned',
        tuitionFee: '',
      };
      const feeNum = Number(d.tuitionFee);
      return {
        studentId: stu.id,
        action: d.action,
        targetClass: d.targetClass,
        tuitionFee: Number.isFinite(feeNum) && d.tuitionFee !== '' ? feeNum : undefined,
      };
    });

    const res = startNewSchoolTerm({
      mode: wizardMode,
      existingTermId: wizardMode === 'existing' ? wizardExistingTermId : undefined,
      name: cleanName,
      academicYear: canonicalYear,
      startDate: wizardStartDate || todayIsoDate(),
      endDate: wizardEndDate,
      notes: wizardNotes.trim(),
      closeActiveTermFirst: closeActiveFirst,
      tuitionMode,
      standardTuitionByClass: stdFees,
      studentDecisions: studentInputs,
      newStudents: newStudentsQueue,
      staffCarryMode,
      selectedStaffIds,
      carryClassTeacherAssignments: carryClassTeachers,
      newStaff: newStaffQueue,
    });

    showToast(
      `Started "${res.term.name}" (${canonicalYear}) · ${res.promotedCount} promoted, ${res.carriedCount} carried forward, ${res.newStudentsCount} new.`
    );
    setTab('terms');
    reload();
  };

  // Distinct classes for promotion mapper
  const distinctStudentClasses = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const st = String(s.schoolMeta?.enrollmentStatus || 'Active');
      if (st === 'Graduated' || st === 'Withdrawn') continue;
      const cls = (s.subtitle || '').trim() || 'Unassigned';
      map.set(cls, (map.get(cls) || 0) + 1);
    }
    return Array.from(map.entries()).map(([className, count]) => ({ className, count }));
  }, [students]);

  const wizardFilteredStudents = useMemo(() => {
    const q = wizardStudentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.subtitle || '').toLowerCase().includes(q) ||
        (s.codeOrRef || '').toLowerCase().includes(q)
    );
  }, [students, wizardStudentSearch]);

  const wizardFilteredStaff = useMemo(() => {
    const q = wizardStaffSearch.trim().toLowerCase();
    if (!q) return allWorkers;
    return allWorkers.filter(
      (w) => w.name.toLowerCase().includes(q) || (w.role || '').toLowerCase().includes(q)
    );
  }, [allWorkers, wizardStaffSearch]);

  // Active Archive selection for Academic History
  const selectedArchive: SchoolTermArchive | null = useMemo(() => {
    if (archives.length === 0) return null;
    return archives.find((a) => a.id === selectedArchiveId) || archives[0];
  }, [archives, selectedArchiveId]);

  const archiveClasses = useMemo(() => {
    if (!selectedArchive) return [];
    return Array.from(
      new Set(selectedArchive.studentsSnapshot.map((s) => s.className).filter(Boolean))
    ).sort();
  }, [selectedArchive]);

  // Download Archive JSON
  const handleDownloadArchiveJson = (arch: SchoolTermArchive) => {
    const blob = new Blob([JSON.stringify(arch, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `academic_history_${arch.termName.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Academic History JSON downloaded.');
  };

  // Permanent Profiles filtering
  const filteredPermanentStudents = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    return students.filter((s) => {
      const st = String(s.schoolMeta?.enrollmentStatus || 'Active');
      if (profileStatusFilter !== 'all' && st !== profileStatusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.subtitle || '').toLowerCase().includes(q) ||
        (s.codeOrRef || '').toLowerCase().includes(q) ||
        (s.partyName || '').toLowerCase().includes(q)
      );
    });
  }, [students, profileSearch, profileStatusFilter]);

  const filteredPermanentStaff = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    return allWorkers.filter((w) => {
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (w.role || '').toLowerCase().includes(q) ||
        (w.phone || '').toLowerCase().includes(q)
      );
    });
  }, [allWorkers, profileSearch]);

  const plannedTerms = useMemo(
    () => terms.filter((t) => getTermStatus(t) === 'planned'),
    [terms]
  );

  return (
    <div className="space-y-4">
      <SchoolSubTabs
        tabs={[
          { key: 'terms', label: 'Terms Overview', count: terms.length },
          { key: 'start_term', label: 'Start New Term' },
          { key: 'history', label: 'Academic History', count: archives.length },
          {
            key: 'profiles',
            label: 'Permanent Profiles',
            count: students.length + allWorkers.length,
          },
        ]}
        active={tab}
        onChange={(next) => {
          if (next === 'start_term' && !wizardTermName) {
            initWizardDefaults();
            return;
          }
          setTab(next);
        }}
      />

      {/* ==================== 1. TERMS OVERVIEW ==================== */}
      {tab === 'terms' && (
        <div className="space-y-3.5">
          {/* Active Term Spotlight */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400">
                  {currentActiveTerm ? 'Current Running Academic Term' : 'No Active Term Running'}
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                  {currentActiveTerm
                    ? `${currentActiveTerm.name}${
                        currentActiveTerm.academicYear ? ` · ${currentActiveTerm.academicYear}` : ''
                      }`
                    : 'Start or select an academic term'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {currentActiveTerm
                    ? `${formatTermDateRange(currentActiveTerm)} · App filter: ${
                        activeFilterTermId === currentActiveTerm.id ? 'Scoped to this term' : 'All / Custom'
                      }`
                    : 'Create an academic term or launch a new term with student promotion and staff reuse.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {adminPerms.add && (
                  <button
                    type="button"
                    onClick={() => openCreateTermModal()}
                    className={schoolSecondaryBtnCls}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Term</span>
                  </button>
                )}
                {adminPerms.add && (
                  <button
                    type="button"
                    onClick={() => initWizardDefaults()}
                    className={schoolPrimaryBtnCls}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Start New Term</span>
                  </button>
                )}
                {currentActiveTerm && adminPerms.edit && (
                  <button
                    type="button"
                    onClick={() => {
                      setCloseNotes('');
                      setClosingTermTarget(currentActiveTerm);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Close & Archive Term</span>
                  </button>
                )}
              </div>
            </div>

            {currentActiveTerm && activeLivePreview && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <SchoolStatCard
                  label="Enrolled Students"
                  value={activeLivePreview.summary.totalStudents}
                  sub={`${activeLivePreview.summary.activeStaff} active staff`}
                  tone="emerald"
                />
                <SchoolStatCard
                  label="Attendance & Marks"
                  value={`${
                    activeLivePreview.summary.staffAttendanceCount +
                    activeLivePreview.summary.teacherLessonsAttended
                  } / ${activeLivePreview.summary.examEntriesCount}`}
                  sub="Attendance logs / exam entries"
                  tone="blue"
                />
                <SchoolStatCard
                  label="Fees Collected"
                  value={formatCurrency(activeLivePreview.summary.totalFeesCollected, currency)}
                  sub={`of ${formatCurrency(activeLivePreview.summary.totalFeesBilled, currency)} billed`}
                  tone="indigo"
                />
                <SchoolStatCard
                  label="Payments & Activities"
                  value={`${activeLivePreview.summary.totalPaymentsCount} / ${activeLivePreview.summary.totalActivitiesCount}`}
                  sub={`Receipts: ${activeLivePreview.summary.totalReceiptsCount}`}
                  tone="slate"
                />
              </div>
            )}
          </div>

          {/* Academic Terms Grouped by Canonical Calendar Year */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
              <div>
                <h3 className="text-xs font-black text-slate-700 dark:text-slate-200">
                  Terms by Academic Year ({terms.length} total across {termsGroupedByYear.length} year{termsGroupedByYear.length === 1 ? '' : 's'})
                </h3>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Every term lives under a single calendar year for clean analytics &amp; history
                </span>
              </div>

              {termsGroupedByYear.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedOverviewYear('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap cursor-pointer border ${
                      selectedOverviewYear === 'all'
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    All Years
                  </button>
                  {termsGroupedByYear.map((yg) => (
                    <button
                      key={yg.year}
                      type="button"
                      onClick={() => setSelectedOverviewYear(yg.year)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap tabular-nums cursor-pointer border ${
                        selectedOverviewYear === yg.year
                          ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {yg.year} ({yg.terms.length})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {termsGroupedByYear
              .filter((yg) => selectedOverviewYear === 'all' || yg.year === selectedOverviewYear)
              .map((yg) => (
                <div
                  key={yg.year}
                  className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2.5"
                >
                  {/* Year Header + Analytics Strip */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0E6A33] text-white text-xs font-black tabular-nums">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{yg.year}</span>
                      </span>
                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {yg.terms.length} Term{yg.terms.length === 1 ? '' : 's'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {[
                          yg.activeCount > 0 ? `${yg.activeCount} active` : null,
                          yg.plannedCount > 0 ? `${yg.plannedCount} planned` : null,
                          yg.closedCount > 0 ? `${yg.closedCount} archived` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(yg.feesCollected > 0 || yg.feesBilled > 0 || yg.examEntries > 0) && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                            Fees: {formatCurrency(yg.feesCollected, currency)}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                            Marks: {yg.examEntries}
                          </span>
                        </div>
                      )}
                      {adminPerms.add && (
                        <button
                          type="button"
                          onClick={() => openCreateTermModal(yg.year)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Term to {yg.year}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Terms inside this Calendar Year */}
                  <div className="space-y-2">
                    {yg.terms.map((term) => {
                      const status = getTermStatus(term);
                      const linkedArchive = archives.find((a) => a.termId === term.id);
                      const isAppFilter = activeFilterTermId === term.id;

                      return (
                        <div
                          key={term.id}
                          className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            status === 'active'
                              ? 'border-emerald-300 dark:border-emerald-800'
                              : ''
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                                {term.name}
                              </h4>
                              <SchoolBadge
                                label={
                                  status === 'active'
                                    ? 'Active Term'
                                    : status === 'closed'
                                    ? 'Closed & Archived'
                                    : 'Planned'
                                }
                                tone={
                                  status === 'active'
                                    ? 'emerald'
                                    : status === 'closed'
                                    ? 'slate'
                                    : 'blue'
                                }
                              />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {[
                                `Year ${yg.year}`,
                                formatTermDateRange(term),
                                linkedArchive
                                  ? `${linkedArchive.summary.totalStudents} students · ${linkedArchive.summary.examEntriesCount} exams · ${formatCurrency(linkedArchive.summary.totalFeesCollected, currency)} fees`
                                  : null,
                                isAppFilter ? 'Current app view' : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            {term.notes && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate">
                                {term.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {status === 'planned' && adminPerms.edit && (
                              <button
                                type="button"
                                onClick={() => initWizardDefaults(term)}
                                className={schoolPrimaryBtnCls}
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Start Term</span>
                              </button>
                            )}

                            {status === 'active' && adminPerms.edit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCloseNotes('');
                                  setClosingTermTarget(term);
                                }}
                                className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
                                <span>Close & Archive</span>
                              </button>
                            )}

                            {status === 'closed' && linkedArchive && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedArchiveId(linkedArchive.id);
                                  setTab('history');
                                }}
                                className={schoolPrimaryBtnCls}
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>View Archive</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                StorageService.setActiveSchoolTerm(isAppFilter ? 'all' : term.id);
                                showToast(
                                  isAppFilter
                                    ? 'Showing all terms across school pages.'
                                    : `School pages filtered to "${term.name}".`
                                );
                                reload();
                              }}
                              className={schoolSecondaryBtnCls}
                            >
                              <span>{isAppFilter ? 'Show All Terms' : 'Filter App View'}</span>
                            </button>

                            {status === 'closed' && adminPerms.edit && (
                              <button
                                type="button"
                                onClick={() => setReopenTarget(term)}
                                className={schoolSecondaryBtnCls}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reopen</span>
                              </button>
                            )}

                            {adminPerms.edit && (
                              <button
                                type="button"
                                onClick={() => openEditTermModal(term)}
                                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                                aria-label="Edit term"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {status === 'planned' && adminPerms.delete && terms.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setDeleteTermTarget(term)}
                                className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                                aria-label="Delete planned term"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ==================== 2. START NEW TERM WIZARD ==================== */}
      {tab === 'start_term' && (
        <form onSubmit={handleLaunchNewTerm} className="space-y-4">
          {/* Step 1: New Term Details */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  1. New Term Configuration
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Set term dates and optionally archive the currently running term without losing any data.
                </p>
              </div>
              {plannedTerms.length > 0 && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setWizardMode('create')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      wizardMode === 'create'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Create New
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWizardMode('existing');
                      const first = plannedTerms[0];
                      if (first) {
                        setWizardExistingTermId(first.id);
                        setWizardTermName(first.name);
                        setWizardNameCustom(true);
                        setWizardYear(resolveTermAcademicYear(first));
                        setWizardStartDate(first.startDate || wizardStartDate);
                        setWizardEndDate(first.endDate || '');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      wizardMode === 'existing'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Start Planned ({plannedTerms.length})
                  </button>
                </div>
              )}
            </div>

            {wizardMode === 'existing' && plannedTerms.length > 0 && (
              <div>
                <label className={schoolLabelCls}>Select Planned Term</label>
                <select
                  value={wizardExistingTermId}
                  onChange={(e) => {
                    const found = plannedTerms.find((p) => p.id === e.target.value);
                    setWizardExistingTermId(e.target.value);
                    if (found) {
                      setWizardTermName(found.name);
                      setWizardNameCustom(true);
                      setWizardYear(resolveTermAcademicYear(found));
                      setWizardStartDate(found.startDate || wizardStartDate);
                      setWizardEndDate(found.endDate || '');
                    }
                  }}
                  className={schoolInputCls}
                >
                  {plannedTerms.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.name} ({resolveTermAcademicYear(pt)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2">
                <label className={schoolLabelCls}>Term Name *</label>
                <input
                  type="text"
                  value={wizardTermName}
                  onChange={(e) => {
                    setWizardTermName(e.target.value);
                    setWizardNameCustom(true);
                  }}
                  placeholder={`e.g. Term 1 (${wizardYear})`}
                  className={schoolInputCls}
                  required
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Academic Year (Calendar)</label>
                <CalendarYearPicker
                  value={wizardYear}
                  onChange={handleWizardYearPicked}
                  termCountsByYear={termCountsByYear}
                  title="Select Academic Year"
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Start Date *</label>
                <input
                  type="date"
                  value={wizardStartDate}
                  onChange={(e) => handleWizardStartDateChange(e.target.value)}
                  className={schoolInputCls}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className={schoolLabelCls}>End Date</label>
                <input
                  type="date"
                  value={wizardEndDate}
                  onChange={(e) => setWizardEndDate(e.target.value)}
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Term Notes (optional)</label>
                <input
                  type="text"
                  value={wizardNotes}
                  onChange={(e) => setWizardNotes(e.target.value)}
                  placeholder="Opening notes, holiday dates, or theme"
                  className={schoolInputCls}
                />
              </div>
            </div>

            {currentActiveTerm && currentActiveTerm.id !== wizardExistingTermId && (
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={closeActiveFirst}
                  onChange={(e) => setCloseActiveFirst(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#0E6A33]"
                />
                <span className="text-xs text-slate-700 dark:text-slate-200">
                  <strong>Close & archive "{currentActiveTerm.name}" automatically</strong> under Academic History before starting this term (keeps all student & staff profiles permanent).
                </span>
              </label>
            )}
          </div>

          {/* Step 2: Students Carry Forward, Promotion & Tuition */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  2. Students — Carry Forward, Promote or Register New
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Student profiles are permanent. Choose who carries into {wizardTermName || 'this term'}, promote classes, or add new students.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAddNewStudentOpen(true)}
                  className={schoolPrimaryBtnCls}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register New Student</span>
                </button>
                {onOpenStudentRegistration && (
                  <button
                    type="button"
                    onClick={onOpenStudentRegistration}
                    className={schoolSecondaryBtnCls}
                  >
                    <span>Open Full Registration</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Mode Buttons */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={applyPromoteAllStudents}
                className={schoolSecondaryBtnCls}
              >
                <GraduationCap className="w-3.5 h-3.5 text-[#0E6A33]" />
                <span>Promote All Students to Next Class</span>
              </button>
              <button
                type="button"
                onClick={applyCarrySameClassAll}
                className={schoolSecondaryBtnCls}
              >
                <Users className="w-3.5 h-3.5 text-blue-600" />
                <span>Reuse All in Same Class</span>
              </button>
              <button
                type="button"
                onClick={applyNewStudentsOnlyMode}
                className={schoolSecondaryBtnCls}
              >
                <span>New Students Only (Keep Previous Archived)</span>
              </button>
            </div>

            {/* Bulk Class Promotion Mapper */}
            {distinctStudentClasses.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                  Class-by-Class Promotion & New Term Tuition Fee Mapping
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {distinctStudentClasses.map(({ className, count }) => (
                    <div
                      key={className}
                      className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2"
                    >
                      <div className="min-w-[100px] flex-1">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {className}
                        </div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {count} student{count === 1 ? '' : 's'}
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={classPromotionMap[className] ?? ''}
                        onChange={(e) => {
                          const target = e.target.value;
                          setClassPromotionMap((prev) => ({ ...prev, [className]: target }));
                        }}
                        placeholder="Target class or Graduated"
                        className="w-32 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={classFeeInputs[classPromotionMap[className] || className] || ''}
                        onChange={(e) => {
                          const targetCls = classPromotionMap[className] || className;
                          setClassFeeInputs((prev) => ({ ...prev, [targetCls]: e.target.value }));
                        }}
                        placeholder="New fee"
                        className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const target = (classPromotionMap[className] || '').trim() || className;
                          setStudentDecisions((prev) => {
                            const next = { ...prev };
                            for (const stu of students) {
                              if (((stu.subtitle || '').trim() || 'Unassigned') === className) {
                                const cur = next[stu.id] || {
                                  action: 'keep',
                                  targetClass: className,
                                  tuitionFee: '',
                                };
                                next[stu.id] = {
                                  ...cur,
                                  action:
                                    target.toLowerCase() === 'graduated'
                                      ? 'graduate'
                                      : target.toLowerCase() === className.toLowerCase()
                                      ? 'keep'
                                      : 'promote',
                                  targetClass: target,
                                };
                              }
                            }
                            return next;
                          });
                          showToast(`Mapped ${className} -> ${target}`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[10.5px] font-extrabold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tuition Fee Transition Rule */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'reset',
                    title: 'Fresh Term Fee Ledger',
                    desc: 'Archive old term fees; start new term with 0 paid (or class fee above).',
                  },
                  {
                    id: 'set_fee',
                    title: 'Reuse Previous Tuition Rate',
                    desc: 'Keep each student’s tuition rate (or class fee) with Paid reset to 0.',
                  },
                  {
                    id: 'carry_unpaid',
                    title: 'Carry Unpaid Balances Forward',
                    desc: 'Add any unpaid balance from the previous term into new term fee.',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTuitionMode(opt.id)}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    tuitionMode === opt.id
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-[#0E6A33] text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="text-xs font-extrabold">{opt.title}</div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>

            {/* Individual Students List */}
            {students.length > 0 && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={wizardStudentSearch}
                    onChange={(e) => setWizardStudentSearch(e.target.value)}
                    placeholder={`Search ${students.length} permanent students by name, class or ID...`}
                    className={`${schoolInputCls} pl-9`}
                  />
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {wizardFilteredStudents.map((stu) => {
                    const dec = studentDecisions[stu.id] || {
                      action: 'keep' as StudentNewTermAction,
                      targetClass: stu.subtitle || 'Unassigned',
                      tuitionFee: '',
                    };
                    const curClass = (stu.subtitle || '').trim() || 'Unassigned';
                    const prevBal = Math.max(0, (Number(stu.amount) || 0) - (Number(stu.amountPaid) || 0));
                    return (
                      <div
                        key={stu.id}
                        className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {stu.title}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {curClass}
                            {stu.codeOrRef ? ` · ${stu.codeOrRef}` : ''}
                            {prevBal > 0 ? ` · Prev Bal: ${formatCurrency(prevBal, currency)}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <select
                            value={dec.action}
                            onChange={(e) => {
                              const act = e.target.value as StudentNewTermAction;
                              setStudentDecisions((prev) => ({
                                ...prev,
                                [stu.id]: {
                                  ...dec,
                                  action: act,
                                  targetClass:
                                    act === 'promote'
                                      ? classPromotionMap[curClass] || suggestNextClassName(curClass, classes) || curClass
                                      : act === 'graduate'
                                      ? 'Graduated'
                                      : curClass,
                                },
                              }));
                            }}
                            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                          >
                            <option value="keep">Keep Same Class</option>
                            <option value="promote">Promote Class</option>
                            <option value="graduate">Mark Graduated</option>
                            <option value="exclude">Not This Term</option>
                          </select>

                          {(dec.action === 'promote' || dec.action === 'keep') && (
                            <input
                              type="text"
                              value={dec.targetClass}
                              onChange={(e) =>
                                setStudentDecisions((prev) => ({
                                  ...prev,
                                  [stu.id]: { ...dec, targetClass: e.target.value },
                                }))
                              }
                              placeholder="Class"
                              className="w-28 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-900 dark:text-white"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Queued New Students */}
            {newStudentsQueue.length > 0 && (
              <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-1.5">
                <div className="text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-300">
                  New Students to Register ({newStudentsQueue.length})
                </div>
                {newStudentsQueue.map((ns, idx) => (
                  <div
                    key={`${ns.name}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <span>
                      <strong>{ns.name}</strong> · {ns.className}
                      {ns.tuitionFee ? ` · Fee ${formatCurrency(ns.tuitionFee, currency)}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewStudentsQueue((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-rose-600 text-[11px] font-bold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 3: Teachers & Staff */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  3. Teachers & Staff — Carry Forward or Register New
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Teacher and staff profiles stay permanent. Choose who is active in this term.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddNewStaffOpen(true)}
                className={schoolSecondaryBtnCls}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register New Teacher / Staff</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'all', label: `Reuse All Staff (${allWorkers.length})` },
                  { id: 'selected', label: 'Select Specific Staff' },
                  { id: 'none', label: 'New Staff Only (Pause Existing)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStaffCarryMode(opt.id)}
                  className={`py-2 px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
                    staffCarryMode === opt.id
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={carryClassTeachers}
                onChange={(e) => setCarryClassTeachers(e.target.checked)}
                className="rounded border-slate-300 text-[#0E6A33]"
              />
              <span>Reuse existing Class & Subject timetable assignments</span>
            </label>

            {staffCarryMode === 'selected' && allWorkers.length > 0 && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={wizardStaffSearch}
                  onChange={(e) => setWizardStaffSearch(e.target.value)}
                  placeholder="Search staff by name or role..."
                  className={schoolInputCls}
                />
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {wizardFilteredStaff.map((w) => {
                    const checked = selectedStaffIds.includes(w.id);
                    return (
                      <label
                        key={w.id}
                        className="flex items-center justify-between gap-2 p-2.5 bg-white dark:bg-slate-900 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedStaffIds((prev) =>
                                checked ? prev.filter((id) => id !== w.id) : [...prev, w.id]
                              )
                            }
                            className="rounded border-slate-300 text-[#0E6A33]"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {w.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500">
                              {w.role || 'Staff'} {w.phone ? `· ${w.phone}` : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10.5px] font-bold text-slate-500">
                          {checked ? 'Active in term' : 'Paused'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {newStaffQueue.length > 0 && (
              <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 space-y-1.5">
                <div className="text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
                  New Staff to Register ({newStaffQueue.length})
                </div>
                {newStaffQueue.map((st, idx) => (
                  <div
                    key={`${st.name}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <span>
                      <strong>{st.name}</strong> · {st.role}
                      {st.phone ? ` · ${st.phone}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewStaffQueue((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600 text-[11px] font-bold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setTab('terms')}
              className={schoolSecondaryBtnCls}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!adminPerms.add && !adminPerms.edit}
              className={`${schoolPrimaryBtnCls} px-5 py-2.5`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Start {wizardTermName.trim() || 'New Term'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ==================== 3. ACADEMIC HISTORY (ARCHIVED TERMS) ==================== */}
      {tab === 'history' && (
        <div className="space-y-3.5">
          {archives.length === 0 ? (
            <SchoolEmptyState
              icon={History}
              title="No Archived Terms Yet"
              description="When you close an academic term, all its attendance logs, exams, report cards, fees, payments, receipts, and school activities are safely archived here without deleting anything."
              actionLabel={currentActiveTerm ? `Close & Archive ${currentActiveTerm.name}` : 'Go to Terms Overview'}
              onAction={() => {
                if (currentActiveTerm) {
                  setClosingTermTarget(currentActiveTerm);
                } else {
                  setTab('terms');
                }
              }}
            />
          ) : (
            <>
              {/* Year Filter & Annual Analytics Rollup */}
              {archivesGroupedByYear.length > 0 && (
                <div className={`${schoolCardCls} space-y-2.5`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                      <h3 className="text-xs font-black text-slate-900 dark:text-white">
                        Academic History by Year
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedHistoryYear('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap cursor-pointer border ${
                          selectedHistoryYear === 'all'
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        All Years ({archives.length})
                      </button>
                      {archivesGroupedByYear.map((yg) => (
                        <button
                          key={yg.year}
                          type="button"
                          onClick={() => {
                            setSelectedHistoryYear(yg.year);
                            if (yg.archives[0]) setSelectedArchiveId(yg.archives[0].id);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap tabular-nums cursor-pointer border ${
                            selectedHistoryYear === yg.year
                              ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {yg.year} ({yg.archives.length})
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedHistoryYear !== 'all' && (() => {
                    const yrStats = archivesGroupedByYear.find((g) => g.year === selectedHistoryYear);
                    if (!yrStats) return null;
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <SchoolStatCard
                          label={`${yrStats.year} Archived Terms`}
                          value={yrStats.archives.length}
                          tone="emerald"
                        />
                        <SchoolStatCard
                          label={`${yrStats.year} Fees Collected`}
                          value={formatCurrency(yrStats.feesCollected, currency)}
                          sub={`of ${formatCurrency(yrStats.feesBilled, currency)} billed`}
                          tone="indigo"
                        />
                        <SchoolStatCard
                          label={`${yrStats.year} Exams & Reports`}
                          value={`${yrStats.examEntries} / ${yrStats.reportCards}`}
                          tone="blue"
                        />
                        <SchoolStatCard
                          label={`${yrStats.year} Expenses`}
                          value={formatCurrency(yrStats.expensesAmount, currency)}
                          tone="amber"
                        />
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Archived Term Selector */}
              <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-0.5">
                {archives
                  .filter(
                    (arch) =>
                      selectedHistoryYear === 'all' ||
                      resolveTermAcademicYear(arch) === selectedHistoryYear
                  )
                  .map((arch) => {
                    const isSel = selectedArchive?.id === arch.id;
                    return (
                      <button
                        key={arch.id}
                        type="button"
                        onClick={() => {
                          setSelectedArchiveId(arch.id);
                          setArchiveSearch('');
                          setArchiveClassFilter('all');
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                          isSel
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {arch.termName} ({resolveTermAcademicYear(arch)})
                      </button>
                    );
                  })}
              </div>

              {selectedArchive && (
                <div className="space-y-3.5">
                  {/* Archive Header & Retrieval Actions */}
                  <div className={`${schoolCardCls} space-y-3`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400">
                          Academic History Archive · Closed {selectedArchive.closedAt.slice(0, 10)}
                        </div>
                        <h3 className="text-base font-black text-slate-900 dark:text-white">
                          {selectedArchive.termName}
                          {selectedArchive.academicYear ? ` · ${selectedArchive.academicYear}` : ''}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedArchive.startDate || '—'} to {selectedArchive.endDate || '—'}
                          {selectedArchive.notes ? ` · ${selectedArchive.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            StorageService.setActiveSchoolTerm(selectedArchive.termId);
                            showToast(`Briivu pages filtered to "${selectedArchive.termName}".`);
                          }}
                          className={schoolSecondaryBtnCls}
                        >
                          <span>Filter App to Term</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => exportTermArchivePdf(selectedArchive, business, currency)}
                          className={schoolPrimaryBtnCls}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadArchiveJson(selectedArchive)}
                          className={schoolSecondaryBtnCls}
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <SchoolStatCard
                        label="Students / Staff"
                        value={`${selectedArchive.summary.totalStudents} / ${selectedArchive.summary.activeStaff}`}
                        tone="emerald"
                      />
                      <SchoolStatCard
                        label="Attendance"
                        value={
                          selectedArchive.summary.staffAttendanceCount +
                          selectedArchive.summary.teacherLessonsAttended +
                          selectedArchive.summary.teacherLessonsMissed
                        }
                        sub={`${selectedArchive.summary.teacherLessonsAttended} attended`}
                        tone="blue"
                      />
                      <SchoolStatCard
                        label="Exams / Reports"
                        value={`${selectedArchive.summary.examEntriesCount} / ${selectedArchive.summary.reportCardsCount}`}
                        tone="indigo"
                      />
                      <SchoolStatCard
                        label="Fees Collected"
                        value={formatCurrency(selectedArchive.summary.totalFeesCollected, currency)}
                        sub={`Bal: ${formatCurrency(selectedArchive.summary.totalFeesOutstanding, currency)}`}
                        tone="emerald"
                      />
                      <SchoolStatCard
                        label="Payments / Receipts"
                        value={`${selectedArchive.summary.totalPaymentsCount} / ${selectedArchive.summary.totalReceiptsCount}`}
                        sub={`Exp: ${formatCurrency(selectedArchive.summary.totalExpensesAmount, currency)}`}
                        tone="amber"
                      />
                      <SchoolStatCard
                        label="Activities"
                        value={selectedArchive.summary.totalActivitiesCount}
                        tone="slate"
                      />
                    </div>
                  </div>

                  {/* Detail Category Sub-tabs & Search */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {(
                        [
                          { key: 'reports', label: 'Exams & Reports' },
                          { key: 'fees', label: 'Fees & Balances' },
                          { key: 'payments', label: 'Payments & Receipts' },
                          { key: 'attendance', label: 'Attendance' },
                          { key: 'roster', label: 'Students & Staff' },
                          { key: 'activities', label: 'Activities' },
                        ] as const
                      ).map((dt) => (
                        <button
                          key={dt.key}
                          type="button"
                          onClick={() => setArchiveDetailTab(dt.key)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                            archiveDetailTab === dt.key
                              ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {dt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {archiveClasses.length > 0 && (
                        <select
                          value={archiveClassFilter}
                          onChange={(e) => setArchiveClassFilter(e.target.value)}
                          className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          <option value="all">All Classes</option>
                          {archiveClasses.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="relative w-48 sm:w-56">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={archiveSearch}
                          onChange={(e) => setArchiveSearch(e.target.value)}
                          placeholder="Search archive..."
                          className={`${schoolInputCls} pl-8`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Archive Detail Views */}
                  {archiveDetailTab === 'reports' && (
                    <div className="space-y-3">
                      {selectedArchive.exams.reportCards.length === 0 &&
                      selectedArchive.exams.markEntries.length === 0 ? (
                        <div className={`${schoolCardCls} text-center py-6 text-xs text-slate-500`}>
                          No exam marks or report cards recorded in this term.
                        </div>
                      ) : (
                        <>
                          {selectedArchive.exams.reportCards
                            .filter((rc) => {
                              if (archiveClassFilter !== 'all' && rc.className !== archiveClassFilter) return false;
                              const q = archiveSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                rc.studentName.toLowerCase().includes(q) ||
                                rc.className.toLowerCase().includes(q)
                              );
                            })
                            .map((rc) => (
                              <div
                                key={rc.studentId}
                                className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                                      #{rc.position || '-'}
                                    </span>
                                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                      {rc.studentName}
                                    </h4>
                                    <SchoolBadge label={`Grade ${rc.grade || '-'}`} tone="emerald" />
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                    {rc.className} · {rc.subjectsCount} subjects · Total {rc.totalScore} · Avg{' '}
                                    {rc.averageScore}%
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setViewingReportCard(rc)}
                                    className={schoolSecondaryBtnCls}
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>View Report Card</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      exportArchivedReportCardPdf(selectedArchive, rc, business)
                                    }
                                    className={schoolPrimaryBtnCls}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>PDF</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                        </>
                      )}
                    </div>
                  )}

                  {archiveDetailTab === 'fees' && (
                    <div className="space-y-2">
                      {selectedArchive.fees.items.length === 0 ? (
                        <div className={`${schoolCardCls} text-center py-6 text-xs text-slate-500`}>
                          No fees recorded in this term.
                        </div>
                      ) : (
                        selectedArchive.fees.items
                          .filter((f) => {
                            if (archiveClassFilter !== 'all' && f.className && f.className !== archiveClassFilter) {
                              return false;
                            }
                            const q = archiveSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              f.studentName.toLowerCase().includes(q) ||
                              f.label.toLowerCase().includes(q)
                            );
                          })
                          .map((f) => (
                            <div
                              key={f.id}
                              className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                  {f.studentName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {f.label}
                                  {f.className ? ` · ${f.className}` : ''}
                                  {f.date ? ` · ${f.date}` : ''}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums shrink-0">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">
                                  Total: {formatCurrency(f.totalAmount, currency)}
                                </span>
                                <span className="font-bold text-[#0E6A33] dark:text-emerald-400">
                                  Paid: {formatCurrency(f.amountPaid, currency)}
                                </span>
                                <span
                                  className={`font-extrabold ${
                                    f.balance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'
                                  }`}
                                >
                                  Bal: {formatCurrency(f.balance, currency)}
                                </span>
                              </div>
                            </div>
                          ))
                      )}
                    </div>
                  )}

                  {archiveDetailTab === 'payments' && (
                    <div className="space-y-3">
                      <div className={`${schoolCardCls} space-y-2`}>
                        <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">
                          Money Transactions ({selectedArchive.payments.moneyTransactions.length}) & Receipts (
                          {selectedArchive.payments.receipts.length})
                        </h4>
                        {selectedArchive.payments.moneyTransactions.length === 0 &&
                        selectedArchive.payments.receipts.length === 0 &&
                        selectedArchive.payments.expenses.length === 0 ? (
                          <p className="text-xs text-slate-500 py-3">
                            No payment, receipt, or expense transactions captured for this term.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {selectedArchive.payments.moneyTransactions
                              .filter((tx) => {
                                const q = archiveSearch.trim().toLowerCase();
                                if (!q) return true;
                                return (
                                  tx.title.toLowerCase().includes(q) ||
                                  (tx.partyName || '').toLowerCase().includes(q) ||
                                  tx.category.toLowerCase().includes(q)
                                );
                              })
                              .map((tx) => (
                                <div
                                  key={tx.id}
                                  className="py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 dark:text-white truncate">
                                      {tx.title}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500">
                                      {tx.date} · {tx.category} · {tx.paymentMethod}
                                      {tx.partyName ? ` · ${tx.partyName}` : ''}
                                    </div>
                                  </div>
                                  <span
                                    className={`font-black tabular-nums shrink-0 ${
                                      tx.type === 'money_in'
                                        ? 'text-[#0E6A33] dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                  >
                                    {tx.type === 'money_in' ? '+' : '-'}
                                    {formatCurrency(tx.amount, currency)}
                                  </span>
                                </div>
                              ))}
                            {selectedArchive.payments.receipts
                              .filter((r) => {
                                const q = archiveSearch.trim().toLowerCase();
                                if (!q) return true;
                                return (
                                  (r.customerName || '').toLowerCase().includes(q) ||
                                  r.receiptNumber.toLowerCase().includes(q)
                                );
                              })
                              .map((r) => (
                                <div
                                  key={r.id}
                                  className="py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 dark:text-white truncate">
                                      {r.receiptNumber} · {r.customerName || 'Walk-in'}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500">
                                      {r.createdAt.slice(0, 10)} · {r.documentType || 'receipt'} · {r.paymentMethod}
                                    </div>
                                  </div>
                                  <span className="font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                                    {formatCurrency(r.total, currency)}
                                  </span>
                                </div>
                              ))}
                            {selectedArchive.payments.expenses.map((ex) => (
                              <div
                                key={ex.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 dark:text-white truncate">
                                    Expense: {ex.title}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500">
                                    {ex.date} · {ex.category}
                                  </div>
                                </div>
                                <span className="font-black text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                                  -{formatCurrency(ex.amount, currency)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {archiveDetailTab === 'attendance' && (
                    <div className="space-y-3">
                      <div className={`${schoolCardCls} space-y-2`}>
                        <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">
                          Teacher Lesson Attendance ({selectedArchive.attendance.teacherLessonLogs.length}) · Staff Attendance (
                          {selectedArchive.attendance.staffAttendance.length})
                        </h4>
                        {selectedArchive.attendance.teacherLessonLogs.length === 0 &&
                        selectedArchive.attendance.staffAttendance.length === 0 ? (
                          <p className="text-xs text-slate-500 py-3">
                            No attendance records logged during this term.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {selectedArchive.attendance.teacherLessonLogs
                              .filter((l) => {
                                const q = archiveSearch.trim().toLowerCase();
                                if (!q) return true;
                                return (
                                  l.teacherName.toLowerCase().includes(q) ||
                                  l.className.toLowerCase().includes(q) ||
                                  l.subject.toLowerCase().includes(q)
                                );
                              })
                              .map((l) => (
                                <div
                                  key={l.id}
                                  className="py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <div className="font-bold text-slate-900 dark:text-white">
                                      {l.teacherName} · {l.subject}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500">
                                      {l.className} · {l.date}
                                      {l.reason ? ` · ${l.reason}` : ''}
                                    </div>
                                  </div>
                                  <SchoolBadge
                                    label={l.status === 'attended' ? 'Attended' : 'Missed'}
                                    tone={l.status === 'attended' ? 'emerald' : 'rose'}
                                  />
                                </div>
                              ))}
                            {selectedArchive.attendance.staffAttendance.map((a) => (
                              <div
                                key={a.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div>
                                  <div className="font-bold text-slate-900 dark:text-white">
                                    Staff Attendance · {a.date}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500">
                                    {a.checkInTime ? `In ${a.checkInTime}` : ''}
                                    {a.checkOutTime ? ` · Out ${a.checkOutTime}` : ''}
                                    {a.notes ? ` · ${a.notes}` : ''}
                                  </div>
                                </div>
                                <SchoolBadge label={a.status} tone="blue" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {archiveDetailTab === 'roster' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className={`${schoolCardCls} space-y-2`}>
                        <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">
                          Students Snapshot ({selectedArchive.studentsSnapshot.length})
                        </h4>
                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedArchive.studentsSnapshot
                            .filter((s) => {
                              if (archiveClassFilter !== 'all' && s.className !== archiveClassFilter) return false;
                              const q = archiveSearch.trim().toLowerCase();
                              if (!q) return true;
                              return s.name.toLowerCase().includes(q) || s.className.toLowerCase().includes(q);
                            })
                            .map((s) => (
                              <div key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 dark:text-white truncate">
                                    {s.name}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500">
                                    {s.className}
                                    {s.admissionNo ? ` · ${s.admissionNo}` : ''}
                                  </div>
                                </div>
                                <div className="text-right tabular-nums text-[11px] shrink-0">
                                  <div className="font-bold text-[#0E6A33] dark:text-emerald-400">
                                    Paid {formatCurrency(s.tuitionPaid, currency)}
                                  </div>
                                  <div className="text-slate-500">
                                    of {formatCurrency(s.tuitionAmount, currency)}
                                  </div>
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>

                      <div className={`${schoolCardCls} space-y-2`}>
                        <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">
                          Teachers & Staff Snapshot ({selectedArchive.staffSnapshot.length})
                        </h4>
                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedArchive.staffSnapshot.map((st) => (
                            <div key={st.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white truncate">
                                  {st.name}
                                </div>
                                <div className="text-[10.5px] text-slate-500">
                                  {st.role}
                                  {st.phone ? ` · ${st.phone}` : ''}
                                </div>
                              </div>
                              <SchoolBadge
                                label={st.isActive ? 'Active' : 'Inactive'}
                                tone={st.isActive ? 'emerald' : 'slate'}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {archiveDetailTab === 'activities' && (
                    <div className={`${schoolCardCls} space-y-2.5`}>
                      <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">
                        School Activities & Departmental Operations
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div className="text-[10px] text-slate-500 font-bold">Library Loans</div>
                          <div className="text-sm font-black tabular-nums">{selectedArchive.activities.libraryLoans.length}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div className="text-[10px] text-slate-500 font-bold">Meals Served</div>
                          <div className="text-sm font-black tabular-nums">{selectedArchive.activities.mealsServed.length}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div className="text-[10px] text-slate-500 font-bold">Clinic Visits</div>
                          <div className="text-sm font-black tabular-nums">{selectedArchive.activities.healthVisits.length}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div className="text-[10px] text-slate-500 font-bold">Sports &amp; Matches</div>
                          <div className="text-sm font-black tabular-nums">{selectedArchive.activities.sportsActivities?.length || 0}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div className="text-[10px] text-slate-500 font-bold">Trips &amp; Roster</div>
                          <div className="text-sm font-black tabular-nums">{selectedArchive.activities.trips?.length || 0}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div className="text-[10px] text-slate-500 font-bold">Activity Logs</div>
                          <div className="text-sm font-black tabular-nums">{selectedArchive.activities.activityLogs.length}</div>
                        </div>
                      </div>

                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                        {selectedArchive.activities.activityLogs.length === 0 ? (
                          <p className="text-xs text-slate-500 py-3">
                            No activity log entries recorded in this term.
                          </p>
                        ) : (
                          selectedArchive.activities.activityLogs
                            .filter((al) => {
                              const q = archiveSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                al.summary.toLowerCase().includes(q) ||
                                al.module.toLowerCase().includes(q)
                              );
                            })
                            .map((al) => (
                              <div key={al.id} className="py-2 text-xs">
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {al.summary}
                                </div>
                                <div className="text-[10.5px] text-slate-500">
                                  {al.module} · {al.timestamp.slice(0, 10)} · {al.actorName}
                                </div>
                              </div>
                            ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== 4. PERMANENT PROFILES DIRECTORY ==================== */}
      {tab === 'profiles' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setProfileViewTab('students')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                  profileViewTab === 'students'
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Permanent Students ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setProfileViewTab('staff')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                  profileViewTab === 'staff'
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Permanent Teachers & Staff ({allWorkers.length})
              </button>
            </div>

            <div className="flex items-center gap-2">
              {profileViewTab === 'students' && (
                <select
                  value={profileStatusFilter}
                  onChange={(e) => setProfileStatusFilter(e.target.value as any)}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Graduated">Graduated</option>
                  <option value="Inactive">Inactive</option>
                </select>
              )}
              <div className="relative w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={profileSearch}
                  onChange={(e) => setProfileSearch(e.target.value)}
                  placeholder="Search profiles..."
                  className={`${schoolInputCls} pl-8`}
                />
              </div>
            </div>
          </div>

          {profileViewTab === 'students' ? (
            filteredPermanentStudents.length === 0 ? (
              <SchoolEmptyState
                icon={Users}
                title="No Student Profiles Found"
                description="Register students to maintain permanent profiles and track promotions across every academic term."
              />
            ) : (
              <div className="space-y-2">
                {filteredPermanentStudents.map((stu) => {
                  const status = String(stu.schoolMeta?.enrollmentStatus || 'Active');
                  const promoCount = Array.isArray(stu.schoolMeta?.promotionHistory)
                    ? stu.schoolMeta!.promotionHistory.length
                    : 0;
                  return (
                    <div
                      key={stu.id}
                      className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {stu.title}
                          </h4>
                          <SchoolBadge
                            label={status}
                            tone={
                              status === 'Active'
                                ? 'emerald'
                                : status === 'Graduated'
                                ? 'indigo'
                                : 'slate'
                            }
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {stu.subtitle || 'Unassigned'}
                          {stu.codeOrRef ? ` · ${stu.codeOrRef}` : ''}
                          {stu.partyName ? ` · Guardian: ${stu.partyName}` : ''}
                          {promoCount > 0 ? ` · ${promoCount} promotion${promoCount === 1 ? '' : 's'}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectingStudent(stu)}
                        className={schoolSecondaryBtnCls}
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Term History</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredPermanentStaff.length === 0 ? (
            <SchoolEmptyState
              icon={UserCheck}
              title="No Staff Profiles Found"
              description="Teachers and staff profiles remain permanently saved across terms."
            />
          ) : (
            <div className="space-y-2">
              {filteredPermanentStaff.map((w) => (
                <div
                  key={w.id}
                  className={`${schoolCardCls} flex items-center justify-between gap-2`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {w.name}
                      </h4>
                      <SchoolBadge
                        label={w.isActive !== false ? 'Active' : 'Paused'}
                        tone={w.isActive !== false ? 'emerald' : 'slate'}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {w.role || 'Staff'}
                      {w.phone ? ` · ${w.phone}` : ''}
                      {w.salary ? ` · Salary: ${formatCurrency(w.salary, currency)}` : ''}
                    </p>
                  </div>
                  {adminPerms.edit && (
                    <button
                      type="button"
                      onClick={() => {
                        StorageService.updateWorker(w.id, {
                          isActive: w.isActive === false,
                          updatedAt: new Date().toISOString(),
                        });
                        showToast(
                          w.isActive === false ? `${w.name} reactivated.` : `${w.name} paused.`
                        );
                        reload();
                      }}
                      className={schoolSecondaryBtnCls}
                    >
                      <span>{w.isActive !== false ? 'Pause' : 'Reactivate'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      {/* Create / Edit Term Modal */}
      <SchoolModal
        open={termModalOpen}
        title={editingTerm ? `Edit ${editingTerm.name}` : 'Create Academic Term'}
        subtitle="Select calendar year and term dates"
        onClose={() => setTermModalOpen(false)}
      >
        <form onSubmit={handleSaveTermConfig} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Term Name *</label>
              <input
                type="text"
                value={formTermName}
                onChange={(e) => {
                  setFormTermName(e.target.value);
                  setFormNameCustom(true);
                }}
                placeholder="e.g. Term 1"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Academic Year (Calendar)</label>
              <CalendarYearPicker
                value={formAcademicYear}
                onChange={handleFormYearPicked}
                termCountsByYear={termCountsByYear}
                title="Select Academic Year"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Start Date</label>
              <input
                type="date"
                value={formStartDate}
                onChange={(e) => handleFormStartDateChange(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>End Date</label>
              <input
                type="date"
                value={formEndDate}
                onChange={(e) => setFormEndDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Notes (optional)</label>
            <input
              type="text"
              value={formTermNotes}
              onChange={(e) => setFormTermNotes(e.target.value)}
              placeholder="Term calendar or notes"
              className={schoolInputCls}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTermModalOpen(false)}
              className={schoolSecondaryBtnCls}
            >
              Cancel
            </button>
            <button type="submit" className={schoolPrimaryBtnCls}>
              Save Term
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Close & Archive Term Modal */}
      <SchoolModal
        open={Boolean(closingTermTarget)}
        title={`Close & Archive ${closingTermTarget?.name || ''}`}
        subtitle="Archives all term records under Academic History without deleting anything"
        onClose={() => setClosingTermTarget(null)}
      >
        {closingTermTarget && closingPreview && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Closing <strong>{closingTermTarget.name}</strong> creates a permanent{' '}
              <strong>Academic History</strong> archive of all attendance, exams, report cards, fees,
              payments, receipts, and school activities for this term.{' '}
              <strong>No records, student profiles, or staff profiles will be deleted.</strong>
            </p>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500 font-bold">Students & Staff</div>
                <div className="text-sm font-black tabular-nums">
                  {closingPreview.summary.totalStudents} students · {closingPreview.summary.activeStaff} staff
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500 font-bold">Attendance Logs</div>
                <div className="text-sm font-black tabular-nums">
                  {closingPreview.summary.staffAttendanceCount +
                    closingPreview.summary.teacherLessonsAttended +
                    closingPreview.summary.teacherLessonsMissed}{' '}
                  records
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500 font-bold">Exams & Report Cards</div>
                <div className="text-sm font-black tabular-nums">
                  {closingPreview.summary.examEntriesCount} marks · {closingPreview.summary.reportCardsCount} reports
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500 font-bold">Fees & Payments</div>
                <div className="text-sm font-black tabular-nums">
                  {formatCurrency(closingPreview.summary.totalFeesCollected, currency)} ({closingPreview.summary.totalPaymentsCount} tx)
                </div>
              </div>
            </div>

            <div>
              <label className={schoolLabelCls}>Closing Remarks (optional)</label>
              <input
                type="text"
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                placeholder="e.g. End of Term 1 official close"
                className={schoolInputCls}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClosingTermTarget(null)}
                className={schoolSecondaryBtnCls}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCloseTerm}
                className={schoolPrimaryBtnCls}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Close & Archive Term</span>
              </button>
            </div>
          </div>
        )}
      </SchoolModal>

      {/* Register New Student Inline Modal */}
      <SchoolModal
        open={addNewStudentOpen}
        title="Register New Student for New Term"
        subtitle="Adds a permanent student profile enrolled in the new term"
        onClose={() => setAddNewStudentOpen(false)}
      >
        <form onSubmit={handleAddInlineStudent} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Student Full Name *</label>
              <input
                type="text"
                value={nsName}
                onChange={(e) => setNsName(e.target.value)}
                placeholder="e.g. Sarah Nakato"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Class / Grade *</label>
              <input
                type="text"
                value={nsClass}
                onChange={(e) => setNsClass(e.target.value)}
                placeholder={classes[0]?.title || 'e.g. Primary 1'}
                className={schoolInputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Admission ID</label>
              <input
                type="text"
                value={nsAdmission}
                onChange={(e) => setNsAdmission(e.target.value)}
                placeholder="e.g. SCH-2026-09"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Section</label>
              <select
                value={nsCategory}
                onChange={(e) => setNsCategory(e.target.value)}
                className={schoolInputCls}
              >
                <option value="Day Scholar">Day Scholar</option>
                <option value="Boarding">Boarding</option>
                <option value="Primary">Primary</option>
                <option value="Secondary">Secondary</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Parent / Guardian Name</label>
              <input
                type="text"
                value={nsParent}
                onChange={(e) => setNsParent(e.target.value)}
                placeholder="Guardian name"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Parent Phone</label>
              <PhoneInputField
                value={nsPhone}
                onChange={setNsPhone}
                placeholder="Phone number"
                compact
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Term Tuition Fee ({currency})</label>
              <input
                type="number"
                min="0"
                value={nsFee}
                onChange={(e) => setNsFee(e.target.value)}
                placeholder="0"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Amount Paid ({currency})</label>
              <input
                type="number"
                min="0"
                value={nsPaid}
                onChange={(e) => setNsPaid(e.target.value)}
                placeholder="0"
                className={schoolInputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddNewStudentOpen(false)}
              className={schoolSecondaryBtnCls}
            >
              Cancel
            </button>
            <button type="submit" className={schoolPrimaryBtnCls}>
              Add to New Term
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Register New Staff Inline Modal */}
      <SchoolModal
        open={addNewStaffOpen}
        title="Register New Teacher / Staff"
        subtitle="Adds a permanent staff profile active in the new term"
        onClose={() => setAddNewStaffOpen(false)}
      >
        <form onSubmit={handleAddInlineStaff} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Full Name *</label>
              <input
                type="text"
                value={nwkName}
                onChange={(e) => setNwkName(e.target.value)}
                placeholder="e.g. Mr. David Okello"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Role</label>
              <input
                type="text"
                value={nwkRole}
                onChange={(e) => setNwkRole(e.target.value)}
                placeholder="Teacher, Bursar, Nurse..."
                className={schoolInputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Phone Number</label>
              <PhoneInputField
                value={nwkPhone}
                onChange={setNwkPhone}
                placeholder="Phone number"
                compact
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Monthly Salary ({currency})</label>
              <input
                type="number"
                min="0"
                value={nwkSalary}
                onChange={(e) => setNwkSalary(e.target.value)}
                placeholder="0"
                className={schoolInputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddNewStaffOpen(false)}
              className={schoolSecondaryBtnCls}
            >
              Cancel
            </button>
            <button type="submit" className={schoolPrimaryBtnCls}>
              Add Staff
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Archived Report Card Viewer Modal */}
      <SchoolModal
        open={Boolean(viewingReportCard && selectedArchive)}
        title={`Archived Report Card · ${viewingReportCard?.studentName || ''}`}
        subtitle={`${selectedArchive?.termName || ''} · ${viewingReportCard?.className || ''}`}
        maxWidthClass="max-w-xl"
        onClose={() => setViewingReportCard(null)}
      >
        {viewingReportCard && selectedArchive && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  {viewingReportCard.studentName}
                </div>
                <div className="text-[11px] text-slate-500">
                  {viewingReportCard.className}
                  {viewingReportCard.admissionNo ? ` · ${viewingReportCard.admissionNo}` : ''}
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="font-black text-sm text-[#0E6A33] dark:text-emerald-400">
                  Position #{viewingReportCard.position || '-'}
                </div>
                <div className="text-[11px] text-slate-500">
                  Avg {viewingReportCard.averageScore}% · Grade {viewingReportCard.grade || '-'}
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {viewingReportCard.subjectBreakdown.map((row, i) => (
                <div
                  key={`${row.subject}-${i}`}
                  className="px-3 py-2 flex items-center justify-between gap-2 bg-white dark:bg-slate-900"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{row.subject}</div>
                    <div className="text-[10.5px] text-slate-500">{row.examType}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-black text-slate-900 dark:text-white mr-2">
                      {row.score}%
                    </span>
                    <SchoolBadge label={row.grade} tone="emerald" />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setViewingReportCard(null)}
                className={schoolSecondaryBtnCls}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() =>
                  exportArchivedReportCardPdf(selectedArchive, viewingReportCard, business)
                }
                className={schoolPrimaryBtnCls}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Report PDF</span>
              </button>
            </div>
          </div>
        )}
      </SchoolModal>

      {/* Student Cross-Term History Modal */}
      <SchoolModal
        open={Boolean(inspectingStudent)}
        title={`Permanent Profile · ${inspectingStudent?.title || ''}`}
        subtitle={`${inspectingStudent?.subtitle || 'Unassigned'}${
          inspectingStudent?.codeOrRef ? ` · ${inspectingStudent.codeOrRef}` : ''
        }`}
        onClose={() => setInspectingStudent(null)}
      >
        {inspectingStudent && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">
                Current Status: {String(inspectingStudent.schoolMeta?.enrollmentStatus || 'Active')}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Guardian: {inspectingStudent.partyName || '—'} ·{' '}
                {inspectingStudent.partyPhone || '—'}
              </div>
            </div>

            <div>
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 mb-1.5">
                Class Promotion History
              </h4>
              {Array.isArray(inspectingStudent.schoolMeta?.promotionHistory) &&
              inspectingStudent.schoolMeta!.promotionHistory.length > 0 ? (
                <div className="space-y-1.5">
                  {inspectingStudent.schoolMeta!.promotionHistory.map((p: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong>{p.fromClass}</strong> → <strong>{p.toClass}</strong>
                      </span>
                      <span className="text-[10.5px] text-slate-500">
                        {p.termName} · {String(p.promotedAt || '').slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500">No class promotions recorded yet.</p>
              )}
            </div>

            <div>
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 mb-1.5">
                Term Fee Snapshots & Archived Report Cards
              </h4>
              {archives
                .filter(
                  (a) =>
                    a.studentsSnapshot.some((s) => s.id === inspectingStudent.id) ||
                    a.exams.reportCards.some((r) => r.studentId === inspectingStudent.id)
                )
                .map((arch) => {
                  const snap = arch.studentsSnapshot.find((s) => s.id === inspectingStudent.id);
                  const rc = arch.exams.reportCards.find((r) => r.studentId === inspectingStudent.id);
                  return (
                    <div
                      key={arch.id}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 mb-1.5 space-y-1"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          {arch.termName} ({snap?.className || inspectingStudent.subtitle})
                        </span>
                        {rc && (
                          <span className="text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                            Avg {rc.averageScore}% (#{rc.position})
                          </span>
                        )}
                      </div>
                      {snap && (
                        <div className="text-[10.5px] text-slate-500 tabular-nums">
                          Fee Paid: {formatCurrency(snap.tuitionPaid, currency)} /{' '}
                          {formatCurrency(snap.tuitionAmount, currency)}
                        </div>
                      )}
                    </div>
                  );
                })}
              {archives.every(
                (a) =>
                  !a.studentsSnapshot.some((s) => s.id === inspectingStudent.id) &&
                  !a.exams.reportCards.some((r) => r.studentId === inspectingStudent.id)
              ) && (
                <p className="text-slate-500">No closed term snapshots yet for this student.</p>
              )}
            </div>
          </div>
        )}
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(reopenTarget)}
        title={`Reopen ${reopenTarget?.name || 'Term'}?`}
        message="This will make the selected archived term active again while keeping its existing Academic History snapshot."
        confirmLabel="Reopen Term"
        onConfirm={handleConfirmReopenTerm}
        onCancel={() => setReopenTarget(null)}
      />

      <ConfirmActionModal
        open={Boolean(deleteTermTarget)}
        title={`Delete ${deleteTermTarget?.name || 'Term'}?`}
        message="Only planned terms can be deleted. No students, staff, or archived history are affected."
        confirmLabel="Delete Term"
        onConfirm={handleConfirmDeleteTerm}
        onCancel={() => setDeleteTermTarget(null)}
      />
    </div>
  );
};
