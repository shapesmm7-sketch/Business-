import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Bus,
  CalendarRange,
  Check,
  CheckCircle2,
  ClipboardList,
  Compass,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  MapPin,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { PaymentMethod, SectorRecord } from '../../types';
import { StorageService } from '../../services/storage';
import { saveFile, saveJsPdf } from '../../services/fileSaver';
import { PdfGenerator } from '../../services/pdfGenerator';
import { formatCurrency } from '../../utils/currencies';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { SchoolTermBar, useSchoolTerms } from '../SchoolTermBar';
import {
  SCHOOL_PAYMENT_METHODS,
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolClasses,
  getSchoolRecords,
  getSchoolStaff,
  getSchoolStudents,
  makeSchoolRecordId,
  normalizeClassName,
  recordSchoolExpense,
  saveSchoolRecord,
  syncSchoolFeeToFinance,
  todayIsoDate,
} from './schoolShared';
import {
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

type TripsTab = 'trips' | 'roster' | 'payments' | 'expenses';
type ConsentStatus = 'Pending' | 'Accepted' | 'Signed' | 'Declined';
type TripAttendanceStatus = 'Registered' | 'Boarded' | 'Returned' | 'Absent';

const isConsentApproved = (status?: string) => status === 'Signed' || status === 'Accepted';

interface TripBudgetItem {
  id: string;
  title: string;
  qty: number;
  unitPrice: number;
  total: number;
}

const normalizeBudgetItems = (raw: unknown): TripBudgetItem[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry: any, idx: number) => {
      const title = String(entry?.title ?? entry?.item ?? entry?.name ?? '').trim();
      const qty = Math.max(1, Number(entry?.qty ?? entry?.quantity) || 1);
      const unitPrice = Math.max(0, Number(entry?.unitPrice ?? entry?.price ?? entry?.amount) || 0);
      const total = Math.max(0, Number(entry?.total) || qty * unitPrice);
      if (!title) return null;
      return {
        id: String(entry?.id || `tb_${idx}_${Date.now()}`),
        title,
        qty,
        unitPrice,
        total: qty * unitPrice || total,
      };
    })
    .filter((item): item is TripBudgetItem => Boolean(item));
};

const calcBudgetItemsTotal = (items: TripBudgetItem[]): number =>
  items.reduce((sum, it) => sum + Math.max(0, Number(it.total) || 0), 0);

const TRIP_CATEGORIES = [
  'Educational Trip',
  'Science Excursion',
  'Field Study',
  'Cultural Outing',
  'Sports / Academic Tour',
  'Community Outreach',
] as const;

const TRIP_EXPENSE_CATEGORIES = [
  'Transport & Fuel',
  'Entry & Park Tickets',
  'Meals & Refreshments',
  'Accommodation',
  'First Aid & Safety',
  'Guide & Other Costs',
] as const;

export const SchoolTripsPanel: React.FC<SchoolModuleProps> = ({
  currency,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const { terms, activeTerm, setActiveTerm } = useSchoolTerms();
  const [tab, setTab] = useState<TripsTab>('trips');
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  const defaultTerm = useMemo(
    () =>
      terms.find((t) => t.id === activeTerm) ||
      terms.find((t) => t.status === 'active') ||
      terms[0] || { id: 'term1', name: 'Term 1', academicYear: String(new Date().getFullYear()) },
    [terms, activeTerm]
  );

  // Existing Briivu school records (zero duplicates)
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const staff = useMemo(() => getSchoolStaff(), [tick]);
  const classes = useMemo(() => getSchoolClasses(), [tick]);
  const customers = useMemo(() => StorageService.getCustomers(), [tick]);
  const vehicles = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.TR_VEHICLES), [tick]);

  const allTripCategories = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.TP_CATEGORIES),
    [tick]
  );
  const allTrips = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.TP_TRIPS), [tick]);

  const tripCategoryOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addUnique = (val?: string) => {
      const clean = (val || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    TRIP_CATEGORIES.forEach(addUnique);
    allTripCategories.forEach((c) => addUnique(c.title));
    allTrips.forEach((t) => addUnique(t.category));
    return list;
  }, [allTripCategories, allTrips]);
  const allParticipants = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.TP_PARTICIPANTS),
    [tick]
  );
  const allTripExpenses = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.TP_EXPENSES),
    [tick]
  );

  const matchesTerm = (rec: SectorRecord) => {
    if (activeTerm === 'all') return true;
    const tid = rec.schoolMeta?.termId;
    return !tid || tid === activeTerm;
  };

  const trips = useMemo(
    () =>
      allTrips
        .filter(matchesTerm)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [allTrips, activeTerm]
  );
  const participants = useMemo(
    () => allParticipants.filter(matchesTerm),
    [allParticipants, activeTerm]
  );
  const tripExpenses = useMemo(
    () => allTripExpenses.filter(matchesTerm),
    [allTripExpenses, activeTerm]
  );

  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const activeTrip = useMemo(
    () => trips.find((t) => t.id === selectedTripId) || trips[0] || null,
    [trips, selectedTripId]
  );

  // Trip Create/Edit modal
  const [tripOpen, setTripOpen] = useState(false);
  const [editTrip, setEditTrip] = useState<SectorRecord | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tCategory, setTCategory] = useState<string>(TRIP_CATEGORIES[0]);
  const [customCatOpen, setCustomCatOpen] = useState(false);
  const [customCatInput, setCustomCatInput] = useState('');
  const [tDestination, setTDestination] = useState('');
  const [tPurpose, setTPurpose] = useState('');
  const [tDepDate, setTDepDate] = useState(todayIsoDate());
  const [tRetDate, setTRetDate] = useState(todayIsoDate());
  const [tTransportMode, setTTransportMode] = useState<'school_bus' | 'hired'>('school_bus');
  const [tVehicleId, setTVehicleId] = useState('');
  const [tTransportDetails, setTTransportDetails] = useState('');
  const [tDriverInfo, setTDriverInfo] = useState('');
  const [tFeePerStudent, setTFeePerStudent] = useState('0');
  const [tBudget, setTBudget] = useState('0');
  const [tBudgetItems, setTBudgetItems] = useState<TripBudgetItem[]>([]);
  const [tBudgetItemTitle, setTBudgetItemTitle] = useState('');
  const [tBudgetItemQty, setTBudgetItemQty] = useState('1');
  const [tBudgetItemPrice, setTBudgetItemPrice] = useState('');
  const [tTeacherIds, setTTeacherIds] = useState<string[]>([]);
  const [tStatus, setTStatus] = useState<'Planned' | 'Ongoing' | 'Completed' | 'Cancelled'>(
    'Planned'
  );
  const [tTermId, setTTermId] = useState(defaultTerm.id);
  const [tTeacherSearch, setTTeacherSearch] = useState('');

  // Register Student / Class / Teacher modal
  const [regOpen, setRegOpen] = useState(false);
  const [regMode, setRegMode] = useState<'student' | 'class' | 'teacher'>('student');
  const [regStudentId, setRegStudentId] = useState('');
  const [regStudentSearch, setRegStudentSearch] = useState('');
  const [regParentName, setRegParentName] = useState('');
  const [regParentPhone, setRegParentPhone] = useState('');
  const [regClassLabel, setRegClassLabel] = useState('');
  const [regClassSearch, setRegClassSearch] = useState('');
  const [regClassExcludedIds, setRegClassExcludedIds] = useState<Record<string, boolean>>({});
  const [regClassParentOverrides, setRegClassParentOverrides] = useState<
    Record<string, { parentName: string; parentPhone: string }>
  >({});
  const [regStaffId, setRegStaffId] = useState('');
  const [regStaffSearch, setRegStaffSearch] = useState('');
  const [regConsent, setRegConsent] = useState<ConsentStatus>('Pending');
  const [regPaidNow, setRegPaidNow] = useState('0');
  const [regPayMethod, setRegPayMethod] = useState<PaymentMethod>('Cash');

  // Consent Update Modal
  const [consentTarget, setConsentTarget] = useState<SectorRecord | null>(null);
  const [consentState, setConsentState] = useState<ConsentStatus>('Signed');
  const [consentGuardian, setConsentGuardian] = useState('');
  const [consentPhone, setConsentPhone] = useState('');
  const [consentDate, setConsentDate] = useState(todayIsoDate());
  const [consentNote, setConsentNote] = useState('');

  // Fee Payment Modal
  const [payOpen, setPayOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<SectorRecord | null>(null);
  const [payPickerSearch, setPayPickerSearch] = useState('');
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payDate, setPayDate] = useState(todayIsoDate());

  // Expense Modal
  const [expOpen, setExpOpen] = useState(false);
  const [expTripId, setExpTripId] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<string>(TRIP_EXPENSE_CATEGORIES[0]);
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<PaymentMethod>('Cash');
  const [expDate, setExpDate] = useState(todayIsoDate());
  const [expNotes, setExpNotes] = useState('');

  // Tab Budget Breakdown quick-add & edit state
  const [tabBudgetItemTitle, setTabBudgetItemTitle] = useState('');
  const [tabBudgetItemQty, setTabBudgetItemQty] = useState('1');
  const [tabBudgetItemPrice, setTabBudgetItemPrice] = useState('');
  const [editingBudgetItemId, setEditingBudgetItemId] = useState<string | null>(null);
  const [editBudgetTitle, setEditBudgetTitle] = useState('');
  const [editBudgetQty, setEditBudgetQty] = useState('1');
  const [editBudgetPrice, setEditBudgetPrice] = useState('');

  // Dedicated Add Budget Page Modal (Tab 4)
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [budgetTripId, setBudgetTripId] = useState('');
  const [budgetDraftRows, setBudgetDraftRows] = useState<
    Array<{ id: string; title: string; qty: string; unitPrice: string }>
  >([]);
  const [budgetExporting, setBudgetExporting] = useState<'pdf' | 'image' | null>(null);

  // Plan/Edit Trip "Add Budget" 2-Option Modal (Choose Existing vs Create New)
  const [planBudgetOpen, setPlanBudgetOpen] = useState(false);
  const [planBudgetMode, setPlanBudgetMode] = useState<'choose' | 'existing' | 'new'>('choose');
  const [planBudgetSearch, setPlanBudgetSearch] = useState('');
  const [planBudgetRows, setPlanBudgetRows] = useState<
    Array<{ id: string; title: string; qty: string; unitPrice: string }>
  >([]);
  const [planBudgetSourceLabel, setPlanBudgetSourceLabel] = useState('');

  // Printable Attendance & Consent Manifest Modal
  const [manifestOpen, setManifestOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const stats = useMemo(() => {
    const studentRegs = participants.filter((p) => p.schoolMeta?.role !== 'teacher');
    const consentsSigned = studentRegs.filter((p) =>
      isConsentApproved(p.schoolMeta?.consentStatus)
    ).length;
    const feesCollected = participants.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
    const totalExpenses = tripExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return {
      trips: trips.length,
      participants: participants.length,
      consentsSigned,
      studentRegsCount: studentRegs.length,
      feesCollected,
      totalExpenses,
    };
  }, [trips, participants, tripExpenses]);

  // =========================================================================
  // TRIPS CRUD
  // =========================================================================
  const openTripModal = (tr?: SectorRecord) => {
    setEditTrip(tr || null);
    setTTitle(tr?.title || '');
    setTCategory(tr?.category || tripCategoryOptions[0] || TRIP_CATEGORIES[0]);
    setCustomCatOpen(false);
    setCustomCatInput('');
    setTDestination(tr?.subtitle || '');
    setTPurpose(tr?.notes || '');
    setTDepDate(tr?.date || todayIsoDate());
    setTRetDate(tr?.dueOrExpiryDate || tr?.date || todayIsoDate());
    setTTransportMode(
      tr?.schoolMeta?.transportMode === 'hired' || (vehicles.length === 0 && !tr?.schoolMeta?.vehicleId)
        ? 'hired'
        : 'school_bus'
    );
    setTVehicleId(tr?.schoolMeta?.vehicleId || vehicles[0]?.id || '');
    setTTransportDetails(tr?.schoolMeta?.transportDetails || '');
    setTDriverInfo(tr?.schoolMeta?.driverInfo || '');
    setTFeePerStudent(String(tr?.schoolMeta?.feePerStudent ?? 0));
    const loadedItems = normalizeBudgetItems(tr?.schoolMeta?.budgetItems);
    setTBudgetItems(loadedItems);
    setTBudget(
      String(loadedItems.length > 0 ? calcBudgetItemsTotal(loadedItems) : (tr?.amount ?? 0))
    );
    setTBudgetItemTitle('');
    setTBudgetItemQty('1');
    setTBudgetItemPrice('');
    setPlanBudgetOpen(false);
    setPlanBudgetMode('choose');
    setPlanBudgetSearch('');
    setPlanBudgetSourceLabel('');
    setTTeacherIds(
      Array.isArray(tr?.schoolMeta?.teacherIds) ? tr.schoolMeta.teacherIds : []
    );
    setTStatus(
      (tr?.status as 'Planned' | 'Ongoing' | 'Completed' | 'Cancelled') || 'Planned'
    );
    setTTermId(tr?.schoolMeta?.termId || defaultTerm.id);
    setTTeacherSearch('');
    setTripOpen(true);
  };

  const handleAddModalBudgetItem = () => {
    const title = tBudgetItemTitle.trim();
    const qty = Math.max(1, Number(tBudgetItemQty) || 1);
    const unitPrice = Math.max(0, Number(tBudgetItemPrice) || 0);
    if (!title) {
      showToast('Enter a budget item name.');
      return;
    }
    if (unitPrice <= 0) {
      showToast('Enter a valid price greater than 0.');
      return;
    }
    const nextItem: TripBudgetItem = {
      id: makeSchoolRecordId('tbi'),
      title,
      qty,
      unitPrice,
      total: qty * unitPrice,
    };
    const nextList = [...tBudgetItems, nextItem];
    setTBudgetItems(nextList);
    setTBudget(String(calcBudgetItemsTotal(nextList)));
    setTBudgetItemTitle('');
    setTBudgetItemQty('1');
    setTBudgetItemPrice('');
  };

  const handleUpdateModalBudgetItem = (
    itemId: string,
    patch: Partial<{ title: string; qty: number; unitPrice: number }>
  ) => {
    const nextList = tBudgetItems.map((it) => {
      if (it.id !== itemId) return it;
      const qty = patch.qty !== undefined ? Math.max(1, patch.qty) : it.qty;
      const unitPrice = patch.unitPrice !== undefined ? Math.max(0, patch.unitPrice) : it.unitPrice;
      const title = patch.title !== undefined ? patch.title : it.title;
      return {
        ...it,
        title,
        qty,
        unitPrice,
        total: qty * unitPrice,
      };
    });
    setTBudgetItems(nextList);
    setTBudget(String(calcBudgetItemsTotal(nextList)));
  };

  const handleRemoveModalBudgetItem = (itemId: string) => {
    const nextList = tBudgetItems.filter((it) => it.id !== itemId);
    setTBudgetItems(nextList);
    setTBudget(String(nextList.length > 0 ? calcBudgetItemsTotal(nextList) : 0));
  };

  const resolveStudentParentInfo = (
    stu?: SectorRecord | null
  ): { parentName: string; parentPhone: string; hasRegisteredParent: boolean } => {
    if (!stu) return { parentName: '', parentPhone: '', hasRegisteredParent: false };
    const directName = String(
      stu.partyName || stu.schoolMeta?.parentName || stu.schoolMeta?.guardianName || ''
    ).trim();
    const directPhone = String(
      stu.partyPhone || stu.schoolMeta?.parentPhone || stu.schoolMeta?.guardianPhone || ''
    ).trim();
    if (directName || directPhone) {
      return {
        parentName: directName,
        parentPhone: directPhone,
        hasRegisteredParent: true,
      };
    }
    const stuNameLower = stu.title.trim().toLowerCase();
    const linkedCustomer = customers.find((c) => {
      if (!stuNameLower) return false;
      const notes = `${c.notes || ''}`.toLowerCase();
      return notes.includes(stuNameLower);
    });
    const custName = (linkedCustomer?.name || '').trim();
    const custPhone = (linkedCustomer?.contact || '').trim();
    return {
      parentName: custName,
      parentPhone: custPhone,
      hasRegisteredParent: Boolean(custName || custPhone),
    };
  };

  const matchesClassLabel = (studentClassRaw: string | undefined, selectedClassLabel: string): boolean => {
    const cleanSel = selectedClassLabel.replace(/·/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!cleanSel) return false;
    const cleanStu = (studentClassRaw || '').replace(/·/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!cleanStu) return false;
    if (cleanStu === cleanSel) return true;
    const hasStream = selectedClassLabel.includes('·');
    if (hasStream) {
      return cleanStu.startsWith(`${cleanSel} `);
    }
    const baseLower = selectedClassLabel.split('·')[0].trim().toLowerCase();
    return cleanStu === baseLower || cleanStu.startsWith(`${baseLower} `);
  };

  const selectedRegStudent = useMemo(
    () => students.find((s) => s.id === regStudentId) || null,
    [students, regStudentId]
  );

  const selectedRegStudentResolvedParent = useMemo(
    () => resolveStudentParentInfo(selectedRegStudent),
    [selectedRegStudent, customers]
  );

  useEffect(() => {
    if (!regOpen || regMode !== 'student') return;
    const info = resolveStudentParentInfo(selectedRegStudent);
    setRegParentName(info.parentName);
    setRegParentPhone(info.parentPhone);
  }, [regOpen, regMode, selectedRegStudent?.id]);

  const classPreviewStudents = useMemo(() => {
    if (!regClassLabel) return [];
    return students.filter((s) => matchesClassLabel(s.subtitle, regClassLabel));
  }, [students, regClassLabel]);

  const openRegModal = (initialMode: 'student' | 'class' | 'teacher' = 'student') => {
    setRegMode(initialMode);
    setRegStudentSearch('');
    setRegClassSearch('');
    setRegStaffSearch('');
    const firstStu = students[0] || null;
    setRegStudentId(firstStu?.id || '');
    const firstParent = resolveStudentParentInfo(firstStu);
    setRegParentName(firstParent.parentName);
    setRegParentPhone(firstParent.parentPhone);
    setRegClassLabel(classes[0] ? normalizeClassName(classes[0]) : '');
    setRegClassExcludedIds({});
    setRegClassParentOverrides({});
    setRegStaffId(staff[0]?.id || '');
    setRegOpen(true);
  };

  const persistCustomTripCategory = (rawName: string): string | null => {
    const clean = rawName.trim();
    if (!clean) return null;
    const existing = tripCategoryOptions.find((c) => c.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('tpcat'),
        sectionKey: SCHOOL_SECTION_KEYS.TP_CATEGORIES,
        title: clean,
        status: 'Active',
      },
      {
        module: 'Trips',
        action: 'added',
        summary: `Added custom trip category "${clean}"`,
      }
    );
    return clean;
  };

  const handleAddCustomCategory = () => {
    const clean = customCatInput.trim();
    if (!clean) {
      showToast('Enter a custom category name.');
      return;
    }
    const existing = tripCategoryOptions.find((c) => c.toLowerCase() === clean.toLowerCase());
    const chosen = persistCustomTripCategory(clean);
    if (chosen) {
      setTCategory(chosen);
      setCustomCatInput('');
      setCustomCatOpen(false);
      if (existing) {
        showToast(`Selected existing category "${existing}".`);
      } else {
        showToast(`Added trip category "${chosen}".`);
        reload();
      }
    }
  };

  const handleSaveTrip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim() || !tDestination.trim()) {
      showToast('Enter trip title and destination.');
      return;
    }

    let finalCategory = tCategory;
    if (customCatOpen && customCatInput.trim()) {
      const savedCat = persistCustomTripCategory(customCatInput);
      if (savedCat) finalCategory = savedCat;
    }

    const termObj = terms.find((t) => t.id === tTermId) || defaultTerm;
    const bus = tTransportMode === 'school_bus' ? vehicles.find((v) => v.id === tVehicleId) : null;
    const transportSummary = bus
      ? `${bus.title}${bus.codeOrRef ? ` (${bus.codeOrRef})` : ''}`
      : tTransportDetails.trim() || 'Arranged Transport';
    const driverSummary = bus
      ? [bus.partyName, bus.partyPhone].filter(Boolean).join(' · ')
      : tDriverInfo.trim();

    const teacherNames = staff
      .filter((w) => tTeacherIds.includes(w.id))
      .map((w) => w.name);

    const tripId = editTrip?.id || makeSchoolRecordId('trip');
    const feeVal = Math.max(0, Number(tFeePerStudent) || 0);

    // Include an unadded draft item if the user typed one before saving
    let finalBudgetItems = tBudgetItems
      .map((it) => ({
        ...it,
        title: it.title.trim(),
        qty: Math.max(1, Number(it.qty) || 1),
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
        total: Math.max(1, Number(it.qty) || 1) * Math.max(0, Number(it.unitPrice) || 0),
      }))
      .filter((it) => it.title.length > 0);

    if (tBudgetItemTitle.trim() && (Number(tBudgetItemPrice) || 0) > 0) {
      const draftQty = Math.max(1, Number(tBudgetItemQty) || 1);
      const draftPrice = Math.max(0, Number(tBudgetItemPrice) || 0);
      finalBudgetItems = [
        ...finalBudgetItems,
        {
          id: makeSchoolRecordId('tbi'),
          title: tBudgetItemTitle.trim(),
          qty: draftQty,
          unitPrice: draftPrice,
          total: draftQty * draftPrice,
        },
      ];
    }

    const budgetVal =
      finalBudgetItems.length > 0
        ? calcBudgetItemsTotal(finalBudgetItems)
        : Math.max(0, Number(tBudget) || 0);

    saveSchoolRecord(
      {
        id: tripId,
        sectionKey: SCHOOL_SECTION_KEYS.TP_TRIPS,
        title: tTitle.trim(),
        subtitle: tDestination.trim(),
        category: finalCategory,
        amount: budgetVal,
        date: tDepDate || todayIsoDate(),
        dueOrExpiryDate: tRetDate || tDepDate || todayIsoDate(),
        partyName: teacherNames.join(', ') || undefined,
        status: tStatus,
        notes: tPurpose.trim() || undefined,
        schoolMeta: {
          ...editTrip?.schoolMeta,
          purpose: tPurpose.trim(),
          transportMode: tTransportMode,
          vehicleId: bus?.id || '',
          transportDetails: transportSummary,
          driverInfo: driverSummary,
          feePerStudent: feeVal,
          budgetItems: finalBudgetItems,
          teacherIds: tTeacherIds,
          teacherNames,
          termId: termObj.id,
          termName: termObj.name,
          academicYear: termObj.academicYear,
        },
        createdAt: editTrip?.createdAt,
      },
      {
        module: 'Trips',
        action: editTrip ? 'edited' : 'added',
        summary: `${editTrip ? 'Updated' : 'Created'} trip "${tTitle.trim()}" to ${tDestination.trim()}`,
      }
    );

    // Ensure assigned supervising teachers appear on the trip attendance roster
    for (const wid of tTeacherIds) {
      const w = staff.find((st) => st.id === wid);
      if (!w) continue;
      const already = allParticipants.find(
        (p) => p.schoolMeta?.tripId === tripId && p.schoolMeta?.staffId === w.id
      );
      if (!already) {
        saveSchoolRecord({
          id: makeSchoolRecordId('tppart'),
          sectionKey: SCHOOL_SECTION_KEYS.TP_PARTICIPANTS,
          title: w.name,
          subtitle: w.role || 'Supervising Teacher',
          category: tTitle.trim(),
          partyPhone: w.phone,
          status: 'Registered',
          date: tDepDate || todayIsoDate(),
          schoolMeta: {
            tripId,
            tripTitle: tTitle.trim(),
            role: 'teacher',
            staffId: w.id,
            consentStatus: 'Signed',
            attendanceStatus: 'Registered' as TripAttendanceStatus,
            termId: termObj.id,
            termName: termObj.name,
          },
        });
      }
    }

    setSelectedTripId(tripId);
    setTripOpen(false);
    showToast(editTrip ? 'Trip updated.' : 'Trip created.');
    reload();
  };

  // =========================================================================
  // PARTICIPANT REGISTRATION (STUDENT / CLASS / TEACHER)
  // =========================================================================
  const registerSingleStudent = (
    stu: SectorRecord,
    trip: SectorRecord,
    consent: ConsentStatus,
    paidNow: number,
    method: PaymentMethod,
    parentOverride?: { parentName?: string; parentPhone?: string }
  ): boolean => {
    const exists = allParticipants.some(
      (p) => p.schoolMeta?.tripId === trip.id && p.schoolMeta?.studentId === stu.id
    );
    if (exists) return false;

    const resolved = resolveStudentParentInfo(stu);
    const finalParentName = (parentOverride?.parentName ?? resolved.parentName ?? '').trim();
    const finalParentPhone = (parentOverride?.parentPhone ?? resolved.parentPhone ?? '').trim();

    // If the student was originally registered without parent details and user supplied them now, enrich their profile too
    if ((!stu.partyName && finalParentName) || (!stu.partyPhone && finalParentPhone)) {
      StorageService.saveSectorRecord({
        ...stu,
        partyName: stu.partyName || finalParentName || undefined,
        partyPhone: stu.partyPhone || finalParentPhone || undefined,
        updatedAt: new Date().toISOString(),
      });
      if (finalParentName || finalParentPhone) {
        StorageService.syncStudentParentToCustomers({
          studentName: stu.title,
          studentClass: stu.subtitle,
          parentName: finalParentName,
          parentPhone: finalParentPhone,
        });
      }
    }

    const fee = Math.max(0, Number(trip.schoolMeta?.feePerStudent) || 0);
    const paid = Math.min(fee, Math.max(0, paidNow));
    const recId = makeSchoolRecordId('tppart');

    if (fee > 0) {
      syncSchoolFeeToFinance({
        sourceRefId: recId,
        categoryLabel: 'Trip Fee',
        studentName: stu.title,
        parentPhone: finalParentPhone || undefined,
        itemLabel: `${trip.title} (${trip.subtitle || 'Excursion'})`,
        totalAmount: fee,
        totalPaid: paid,
        paymentDelta: paid,
        paymentMethod: method,
        date: todayIsoDate(),
        syncDebt: true,
        syncMoneyTx: paid > 0,
      });
    }

    saveSchoolRecord({
      id: recId,
      sectionKey: SCHOOL_SECTION_KEYS.TP_PARTICIPANTS,
      title: stu.title,
      subtitle: stu.subtitle || 'Student',
      category: trip.title,
      codeOrRef: stu.codeOrRef,
      partyName: finalParentName || undefined,
      partyPhone: finalParentPhone || undefined,
      amount: fee,
      amountPaid: paid,
      status: fee <= 0 ? 'Sponsored' : paid >= fee ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid',
      date: trip.date || todayIsoDate(),
      schoolMeta: {
        tripId: trip.id,
        tripTitle: trip.title,
        role: 'student',
        studentId: stu.id,
        className: stu.subtitle || '',
        consentStatus: consent,
        consentGuardian: finalParentName,
        consentPhone: finalParentPhone,
        consentDate: isConsentApproved(consent) ? todayIsoDate() : '',
        attendanceStatus: 'Registered' as TripAttendanceStatus,
        termId: trip.schoolMeta?.termId || defaultTerm.id,
        termName: trip.schoolMeta?.termName || defaultTerm.name,
      },
    });
    return true;
  };

  const handleSaveParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) {
      showToast('Create or select a trip first.');
      return;
    }

    if (regMode === 'student') {
      const stu = students.find((s) => s.id === regStudentId);
      if (!stu) {
        showToast('Select a student.');
        return;
      }
      const ok = registerSingleStudent(
        stu,
        activeTrip,
        regConsent,
        Number(regPaidNow) || 0,
        regPayMethod,
        {
          parentName: regParentName,
          parentPhone: regParentPhone,
        }
      );
      if (!ok) {
        showToast(`${stu.title} is already registered for ${activeTrip.title}.`);
        return;
      }
      StorageService.logActivity({
        module: 'Trips',
        action: 'added',
        summary: `Registered ${stu.title} for trip "${activeTrip.title}"`,
      });
      showToast(`${stu.title} registered for ${activeTrip.title}.`);
    } else if (regMode === 'class') {
      if (!regClassLabel) {
        showToast('Select a class.');
        return;
      }
      const selectedStudents = classPreviewStudents.filter((stu) => !regClassExcludedIds[stu.id]);
      let added = 0;
      for (const stu of selectedStudents) {
        const override = regClassParentOverrides[stu.id];
        if (
          registerSingleStudent(stu, activeTrip, 'Pending', 0, 'Cash', override)
        ) {
          added += 1;
        }
      }
      if (added === 0) {
        showToast('No new students selected from that class to add.');
        return;
      }
      StorageService.logActivity({
        module: 'Trips',
        action: 'added',
        summary: `Registered ${added} students from ${regClassLabel} for trip "${activeTrip.title}"`,
      });
      showToast(`Registered ${added} students from ${regClassLabel}.`);
    } else {
      const w = staff.find((st) => st.id === regStaffId);
      if (!w) {
        showToast('Select a teacher or staff member.');
        return;
      }
      const exists = allParticipants.some(
        (p) => p.schoolMeta?.tripId === activeTrip.id && p.schoolMeta?.staffId === w.id
      );
      if (exists) {
        showToast(`${w.name} is already assigned to this trip.`);
        return;
      }
      saveSchoolRecord(
        {
          id: makeSchoolRecordId('tppart'),
          sectionKey: SCHOOL_SECTION_KEYS.TP_PARTICIPANTS,
          title: w.name,
          subtitle: w.role || 'Supervising Teacher',
          category: activeTrip.title,
          partyPhone: w.phone,
          status: 'Staff',
          date: activeTrip.date || todayIsoDate(),
          schoolMeta: {
            tripId: activeTrip.id,
            tripTitle: activeTrip.title,
            role: 'teacher',
            staffId: w.id,
            consentStatus: 'Signed',
            attendanceStatus: 'Registered' as TripAttendanceStatus,
            termId: activeTrip.schoolMeta?.termId || defaultTerm.id,
            termName: activeTrip.schoolMeta?.termName || defaultTerm.name,
          },
        },
        {
          module: 'Trips',
          action: 'added',
          summary: `Assigned teacher ${w.name} to trip "${activeTrip.title}"`,
        }
      );
      showToast(`${w.name} added as supervising staff.`);
    }

    setRegOpen(false);
    setRegPaidNow('0');
    reload();
  };

  const handleSaveConsent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentTarget) return;
    saveSchoolRecord(
      {
        ...consentTarget,
        partyName: consentGuardian.trim() || consentTarget.partyName,
        partyPhone: consentPhone.trim() || consentTarget.partyPhone,
        schoolMeta: {
          ...consentTarget.schoolMeta,
          consentStatus: consentState,
          consentGuardian: consentGuardian.trim(),
          consentPhone: consentPhone.trim(),
          consentDate,
          consentNote: consentNote.trim(),
        },
      },
      {
        module: 'Trips',
        action: 'edited',
        summary: `Updated guardian consent (${consentState}) for ${consentTarget.title}`,
      }
    );
    setConsentTarget(null);
    showToast(`Parent consent marked as ${consentState}.`);
    reload();
  };

  const updateParticipantAttendance = (part: SectorRecord, nextAtt: TripAttendanceStatus) => {
    saveSchoolRecord({
      ...part,
      schoolMeta: {
        ...part.schoolMeta,
        attendanceStatus: nextAtt,
      },
    });
    reload();
  };

  const handleRecordTripPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const total = Number(payTarget.amount) || 0;
    const prevPaid = Number(payTarget.amountPaid) || 0;
    const rawAmt = Math.max(0, Number(payAmt) || 0);
    const rem = Math.max(0, total - prevPaid);
    const delta = total > 0 ? Math.min(rem, rawAmt) : rawAmt;
    if (delta <= 0) {
      showToast('Enter a valid payment amount.');
      return;
    }
    const nextPaid = prevPaid + delta;
    const nextTotal = total > 0 ? total : nextPaid;
    syncSchoolFeeToFinance({
      sourceRefId: payTarget.id,
      categoryLabel: 'Trip Fee',
      studentName: payTarget.title,
      parentPhone: payTarget.partyPhone,
      itemLabel: payTarget.category || 'School Trip',
      totalAmount: nextTotal,
      totalPaid: nextPaid,
      paymentDelta: delta,
      paymentMethod: payMethod,
      date: payDate,
      syncDebt: true,
      syncMoneyTx: true,
    });
    saveSchoolRecord(
      {
        ...payTarget,
        amount: nextTotal,
        amountPaid: nextPaid,
        status: nextPaid >= nextTotal ? 'Paid' : 'Partial',
      },
      {
        module: 'Trips',
        action: 'edited',
        summary: `Collected ${formatCurrency(delta, currency)} trip payment from ${payTarget.title}`,
      }
    );
    setPayOpen(false);
    setPayTarget(null);
    setPayAmt('');
    showToast('Trip payment recorded & synced to Finance.');
    reload();
  };

  const openAddPaymentModal = () => {
    if (!activeTrip) return;
    if (activeTripPaymentParticipants.length === 0) {
      showToast('Add students or staff to this trip first before recording payments.');
      return;
    }
    const firstUnpaid =
      activeTripPaymentParticipants.find(
        (p) => Math.max(0, (Number(p.amount) || 0) - (Number(p.amountPaid) || 0)) > 0
      ) || activeTripPaymentParticipants[0];
    const rem = Math.max(0, (Number(firstUnpaid.amount) || 0) - (Number(firstUnpaid.amountPaid) || 0));
    setPayPickerSearch('');
    setPayTarget(firstUnpaid);
    setPayAmt(rem > 0 ? String(rem) : '');
    setPayOpen(true);
  };

  const handleSaveTripExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const targetTrip = trips.find((t) => t.id === (expTripId || activeTrip?.id));
    const amt = Math.max(0, Number(expAmount) || 0);
    if (!targetTrip || !expTitle.trim() || amt <= 0) {
      showToast('Select trip, enter description, and enter valid amount.');
      return;
    }
    const id = makeSchoolRecordId('tpexp');
    recordSchoolExpense({
      title: `Trip (${targetTrip.title}) · ${expTitle.trim()}`,
      category: `Trips · ${expCategory}`,
      amount: amt,
      date: expDate || todayIsoDate(),
      paymentMethod: expMethod,
      notes: expNotes.trim() || targetTrip.subtitle,
      referenceNumber: id,
      alsoLogMoneyTx: true,
    });

    saveSchoolRecord(
      {
        id,
        sectionKey: SCHOOL_SECTION_KEYS.TP_EXPENSES,
        title: expTitle.trim(),
        subtitle: targetTrip.title,
        category: expCategory,
        amount: amt,
        date: expDate || todayIsoDate(),
        notes: expNotes.trim() || undefined,
        status: 'Recorded',
        schoolMeta: {
          tripId: targetTrip.id,
          tripTitle: targetTrip.title,
          paymentMethod: expMethod,
          termId: targetTrip.schoolMeta?.termId || defaultTerm.id,
          termName: targetTrip.schoolMeta?.termName || defaultTerm.name,
        },
      },
      {
        module: 'Trips',
        action: 'added',
        summary: `Logged ${formatCurrency(amt, currency)} trip expense for "${targetTrip.title}"`,
      }
    );
    setExpOpen(false);
    setExpTitle('');
    setExpAmount('');
    setExpNotes('');
    showToast('Trip expense recorded & synced to Briivu Expenses.');
    reload();
  };

  const persistActiveTripBudgetItems = (
    tripRec: SectorRecord,
    nextItems: TripBudgetItem[],
    actionSummary: string
  ) => {
    const nextTotal = calcBudgetItemsTotal(nextItems);
    saveSchoolRecord(
      {
        ...tripRec,
        amount: nextTotal,
        schoolMeta: {
          ...tripRec.schoolMeta,
          budgetItems: nextItems,
        },
      },
      {
        module: 'Trips',
        action: 'edited',
        summary: actionSummary,
      }
    );
    reload();
  };

  const handleAddTabBudgetItem = () => {
    if (!activeTrip) return;
    const title = tabBudgetItemTitle.trim();
    const qty = Math.max(1, Number(tabBudgetItemQty) || 1);
    const unitPrice = Math.max(0, Number(tabBudgetItemPrice) || 0);
    if (!title) {
      showToast('Enter an item needed for the trip budget.');
      return;
    }
    if (unitPrice <= 0) {
      showToast('Enter a valid price greater than 0.');
      return;
    }
    const existing = normalizeBudgetItems(activeTrip.schoolMeta?.budgetItems);
    const nextItems: TripBudgetItem[] = [
      ...existing,
      {
        id: makeSchoolRecordId('tbi'),
        title,
        qty,
        unitPrice,
        total: qty * unitPrice,
      },
    ];
    persistActiveTripBudgetItems(
      activeTrip,
      nextItems,
      `Added budget item "${title}" (${formatCurrency(qty * unitPrice, currency)}) to "${activeTrip.title}"`
    );
    setTabBudgetItemTitle('');
    setTabBudgetItemQty('1');
    setTabBudgetItemPrice('');
    showToast(`Added "${title}" to trip budget.`);
  };

  const handleSaveEditedTabBudgetItem = (itemId: string) => {
    if (!activeTrip) return;
    const title = editBudgetTitle.trim();
    const qty = Math.max(1, Number(editBudgetQty) || 1);
    const unitPrice = Math.max(0, Number(editBudgetPrice) || 0);
    if (!title || unitPrice <= 0) {
      showToast('Enter a valid item name and price.');
      return;
    }
    const existing = normalizeBudgetItems(activeTrip.schoolMeta?.budgetItems);
    const nextItems = existing.map((it) =>
      it.id === itemId
        ? { ...it, title, qty, unitPrice, total: qty * unitPrice }
        : it
    );
    persistActiveTripBudgetItems(
      activeTrip,
      nextItems,
      `Updated budget item "${title}" in "${activeTrip.title}"`
    );
    setEditingBudgetItemId(null);
    showToast('Budget item updated.');
  };

  const handleRemoveTabBudgetItem = (item: TripBudgetItem) => {
    if (!activeTrip) return;
    const existing = normalizeBudgetItems(activeTrip.schoolMeta?.budgetItems);
    const nextItems = existing.filter((it) => it.id !== item.id);
    persistActiveTripBudgetItems(
      activeTrip,
      nextItems,
      `Removed budget item "${item.title}" from "${activeTrip.title}"`
    );
    if (editingBudgetItemId === item.id) setEditingBudgetItemId(null);
    showToast(`Removed "${item.title}" from budget.`);
  };

  const makeBlankBudgetRow = () => ({
    id: makeSchoolRecordId('tbi'),
    title: '',
    qty: '1',
    unitPrice: '',
  });

  const openBudgetBuilderModal = (targetTrip?: SectorRecord | null) => {
    const chosen = targetTrip || activeTrip || trips[0] || null;
    if (!chosen) {
      showToast('Plan a trip first before creating a budget.');
      return;
    }
    const existing = normalizeBudgetItems(chosen.schoolMeta?.budgetItems);
    setBudgetTripId(chosen.id);
    setBudgetDraftRows(
      existing.length > 0
        ? existing.map((it) => ({
            id: it.id,
            title: it.title,
            qty: String(it.qty),
            unitPrice: String(it.unitPrice),
          }))
        : [makeBlankBudgetRow(), makeBlankBudgetRow(), makeBlankBudgetRow()]
    );
    setBudgetOpen(true);
  };

  const draftRowsToBudgetItems = (
    rows: Array<{ id: string; title: string; qty: string; unitPrice: string }>
  ): TripBudgetItem[] =>
    rows
      .map((r) => {
        const title = r.title.trim();
        const qty = Math.max(1, Number(r.qty) || 1);
        const unitPrice = Math.max(0, Number(r.unitPrice) || 0);
        if (!title) return null;
        return {
          id: r.id || makeSchoolRecordId('tbi'),
          title,
          qty,
          unitPrice,
          total: qty * unitPrice,
        };
      })
      .filter((it): it is TripBudgetItem => Boolean(it));

  const handleSaveBudgetBuilder = (e: React.FormEvent) => {
    e.preventDefault();
    const targetTrip = trips.find((t) => t.id === (budgetTripId || activeTrip?.id)) || activeTrip;
    if (!targetTrip) {
      showToast('Select a trip first.');
      return;
    }
    const validItems = draftRowsToBudgetItems(budgetDraftRows);
    if (validItems.length === 0) {
      showToast('Enter at least one budget item with a name and price.');
      return;
    }
    const hasInvalidPrice = validItems.some((it) => it.unitPrice <= 0);
    if (hasInvalidPrice) {
      showToast('Each budget item must have a price greater than 0.');
      return;
    }
    const nextTotal = calcBudgetItemsTotal(validItems);
    persistActiveTripBudgetItems(
      targetTrip,
      validItems,
      `Saved ${validItems.length} trip budget items (${formatCurrency(nextTotal, currency)}) for "${targetTrip.title}"`
    );
    setSelectedTripId(targetTrip.id);
    setBudgetOpen(false);
    showToast(`Trip budget saved (${formatCurrency(nextTotal, currency)}).`);
  };

  const buildTripBudgetPdf = (tripRec: SectorRecord, items: TripBudgetItem[]): jsPDF => {
    const business = StorageService.getProfile();
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    let y = 16;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(14, 106, 51);
    doc.text(business.name || 'Briivu School Manager', pageW / 2, y, { align: 'center' });
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(90, 90, 90);
    const contactLine = [business.address, business.phone].filter(Boolean).join(' · ');
    if (contactLine) {
      doc.text(contactLine, pageW / 2, y, { align: 'center' });
      y += 5.5;
    }

    doc.setDrawColor(14, 106, 51);
    doc.setLineWidth(0.6);
    doc.line(14, y, pageW - 14, y);
    y += 7;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(20, 20, 20);
    doc.text('SCHOOL TRIP BUDGET BREAKDOWN', pageW / 2, y, { align: 'center' });
    y += 8;

    // Trip details summary box
    doc.setFillColor(246, 249, 247);
    doc.setDrawColor(215, 226, 220);
    doc.roundedRect(14, y - 4, pageW - 28, 22, 2, 2, 'FD');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 30, 30);
    doc.setFont('helvetica', 'bold');
    doc.text(`Trip: ${tripRec.title}`, 18, y + 1);
    doc.setFont('helvetica', 'normal');
    doc.text(`Category: ${tripRec.category || 'Excursion'}`, pageW - 18, y + 1, { align: 'right' });
    y += 6;
    doc.text(`Destination: ${tripRec.subtitle || '—'}`, 18, y + 1);
    doc.text(
      `Date: ${tripRec.date}${
        tripRec.dueOrExpiryDate && tripRec.dueOrExpiryDate !== tripRec.date
          ? ` -> ${tripRec.dueOrExpiryDate}`
          : ''
      }`,
      pageW - 18,
      y + 1,
      { align: 'right' }
    );
    y += 6;
    doc.text(
      `Term: ${tripRec.schoolMeta?.termName || defaultTerm.name} (${
        tripRec.schoolMeta?.academicYear || defaultTerm.academicYear
      })`,
      18,
      y + 1
    );
    doc.text(`Transport: ${tripRec.schoolMeta?.transportDetails || '—'}`, pageW - 18, y + 1, {
      align: 'right',
    });
    y += 12;

    const drawTableHeader = () => {
      doc.setFillColor(14, 106, 51);
      doc.rect(14, y - 5, pageW - 28, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      doc.text('#', 17, y);
      doc.text('Budget Item / Description', 26, y);
      doc.text('Qty', 124, y, { align: 'right' });
      doc.text(`Unit Price`, 156, y, { align: 'right' });
      doc.text(`Total`, pageW - 17, y, { align: 'right' });
      y += 6;
    };

    drawTableHeader();

    const itemsTotal = calcBudgetItemsTotal(items);
    const totalBudget = items.length > 0 ? itemsTotal : Number(tripRec.amount) || 0;
    const collectedAmt = participants
      .filter((p) => p.schoolMeta?.tripId === tripRec.id)
      .reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
    const spentAmt = tripExpenses
      .filter((e) => e.schoolMeta?.tripId === tripRec.id)
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);

    if (items.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(80, 80, 80);
      doc.text('Lump-sum budget estimate (no itemized rows added).', 18, y + 2);
      y += 9;
    } else {
      items.forEach((it, idx) => {
        if (y > pageH - 42) {
          doc.addPage();
          y = 18;
          drawTableHeader();
        }
        if (idx % 2 === 0) {
          doc.setFillColor(248, 250, 252);
          doc.rect(14, y - 4.5, pageW - 28, 7, 'F');
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(25, 25, 25);
        const titleWrapped = doc.splitTextToSize(it.title, 88);
        doc.text(String(idx + 1), 17, y);
        doc.text(titleWrapped[0] || it.title, 26, y);
        doc.text(String(it.qty), 124, y, { align: 'right' });
        doc.text(formatCurrency(it.unitPrice, currency), 156, y, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.text(formatCurrency(it.total, currency), pageW - 17, y, { align: 'right' });
        y += 7;
      });
    }

    y += 2;
    doc.setFillColor(234, 246, 236);
    doc.setDrawColor(14, 106, 51);
    doc.roundedRect(14, y - 4, pageW - 28, 10, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(14, 106, 51);
    doc.text(`TOTAL TRIP BUDGET (${items.length} items)`, 18, y + 2.5);
    doc.text(formatCurrency(totalBudget, currency), pageW - 18, y + 2.5, { align: 'right' });
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(65, 65, 65);
    doc.text(
      `Fees Collected: ${formatCurrency(collectedAmt, currency)}   |   Actual Spent: ${formatCurrency(
        spentAmt,
        currency
      )}   |   Budget Remaining: ${formatCurrency(totalBudget - spentAmt, currency)}`,
      14,
      y
    );
    y += 14;

    doc.setDrawColor(180, 180, 180);
    doc.line(14, y, 76, y);
    doc.line(pageW - 76, y, pageW - 14, y);
    doc.setFontSize(8.5);
    doc.setTextColor(100, 100, 100);
    doc.text('Prepared By (Signature & Date)', 14, y + 4.5);
    doc.text('Approved By (Headteacher / Bursar)', pageW - 76, y + 4.5);

    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text(`Generated on ${todayIsoDate()}`, 14, pageH - 10);
    return doc;
  };

  const renderBudgetFallbackCanvas = (
    tripRec: SectorRecord,
    items: TripBudgetItem[]
  ): HTMLCanvasElement | null => {
    const business = StorageService.getProfile();
    const width = 1200;
    const rowH = 54;
    const height = Math.max(820, 460 + Math.max(1, items.length) * rowH);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#0E6A33';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(business.name || 'Briivu School Manager', width / 2, 68);

    ctx.fillStyle = '#475569';
    ctx.font = '20px sans-serif';
    ctx.fillText('SCHOOL TRIP BUDGET BREAKDOWN', width / 2, 108);

    ctx.strokeStyle = '#0E6A33';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 130);
    ctx.lineTo(width - 60, 130);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`Trip: ${tripRec.title}`, 64, 174);
    ctx.font = '19px sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(`Destination: ${tripRec.subtitle || '—'}   ·   Date: ${tripRec.date}`, 64, 208);

    let cy = 248;
    ctx.fillStyle = '#0E6A33';
    ctx.fillRect(60, cy, width - 120, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('#', 78, cy + 31);
    ctx.fillText('Item Needed', 130, cy + 31);
    ctx.textAlign = 'right';
    ctx.fillText('Qty', 760, cy + 31);
    ctx.fillText('Unit Price', 940, cy + 31);
    ctx.fillText('Total', width - 78, cy + 31);
    cy += 48;

    items.forEach((it, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      ctx.fillRect(60, cy, width - 120, rowH);
      ctx.fillStyle = '#0f172a';
      ctx.font = '19px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(idx + 1), 78, cy + 34);
      ctx.fillText(it.title.slice(0, 48), 130, cy + 34);
      ctx.textAlign = 'right';
      ctx.fillText(String(it.qty), 760, cy + 34);
      ctx.fillText(formatCurrency(it.unitPrice, currency), 940, cy + 34);
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(formatCurrency(it.total, currency), width - 78, cy + 34);
      cy += rowH;
    });

    const total = items.length > 0 ? calcBudgetItemsTotal(items) : Number(tripRec.amount) || 0;
    cy += 16;
    ctx.fillStyle = '#eaf6ec';
    ctx.fillRect(60, cy, width - 120, 58);
    ctx.fillStyle = '#0E6A33';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`TOTAL BUDGET (${items.length} items)`, 80, cy + 38);
    ctx.textAlign = 'right';
    ctx.fillText(formatCurrency(total, currency), width - 80, cy + 38);

    return canvas;
  };

  const handleDownloadBudgetPdf = async (tripRec: SectorRecord, items: TripBudgetItem[]) => {
    try {
      setBudgetExporting('pdf');
      const doc = buildTripBudgetPdf(tripRec, items);
      const safeName = tripRec.title.replace(/[^a-zA-Z0-9_-]+/g, '_');
      const res = await saveJsPdf(doc, `Trip_Budget_${safeName}.pdf`, `${tripRec.title} Budget`);
      showToast(res.message || 'Trip budget PDF downloaded.');
    } catch (err) {
      console.error('Budget PDF export error:', err);
      showToast('Could not generate trip budget PDF.');
    } finally {
      setBudgetExporting(null);
    }
  };

  const handleDownloadBudgetImage = async (tripRec: SectorRecord, items: TripBudgetItem[]) => {
    try {
      setBudgetExporting('image');
      const doc = buildTripBudgetPdf(tripRec, items);
      let canvas = await PdfGenerator.convertPdfDocToCanvas(doc, 3.0);
      if (!canvas) {
        canvas = renderBudgetFallbackCanvas(tripRec, items);
      }
      if (!canvas) {
        showToast('Could not generate trip budget image.');
        return;
      }
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const safeName = tripRec.title.replace(/[^a-zA-Z0-9_-]+/g, '_');
      const res = await saveFile({
        data: dataUrl,
        filename: `Trip_Budget_${safeName}.png`,
        mimeType: 'image/png',
        title: `${tripRec.title} Budget`,
        destination: 'photos',
      });
      showToast(res.message || 'Trip budget image downloaded.');
    } catch (err) {
      console.error('Budget image export error:', err);
      showToast('Could not generate trip budget image.');
    } finally {
      setBudgetExporting(null);
    }
  };

  const existingBudgetSources = useMemo(() => {
    return allTrips
      .filter((tr) => tr.id !== editTrip?.id)
      .map((tr) => {
        const items = normalizeBudgetItems(tr.schoolMeta?.budgetItems);
        const total = items.length > 0 ? calcBudgetItemsTotal(items) : Number(tr.amount) || 0;
        return { trip: tr, items, total };
      })
      .filter((entry) => entry.items.length > 0 || entry.total > 0)
      .sort((a, b) => (b.trip.date || '').localeCompare(a.trip.date || ''));
  }, [allTrips, editTrip?.id]);

  const openPlanTripBudgetModal = () => {
    setPlanBudgetMode('choose');
    setPlanBudgetSearch('');
    setPlanBudgetRows(
      tBudgetItems.length > 0
        ? tBudgetItems.map((it) => ({
            id: it.id,
            title: it.title,
            qty: String(it.qty),
            unitPrice: String(it.unitPrice),
          }))
        : [makeBlankBudgetRow(), makeBlankBudgetRow(), makeBlankBudgetRow()]
    );
    setPlanBudgetOpen(true);
  };

  const handleApplyExistingBudgetToPlan = (source: {
    trip: SectorRecord;
    items: TripBudgetItem[];
    total: number;
  }) => {
    const clonedItems: TripBudgetItem[] =
      source.items.length > 0
        ? source.items.map((it) => ({
            ...it,
            id: makeSchoolRecordId('tbi'),
          }))
        : [
            {
              id: makeSchoolRecordId('tbi'),
              title: `${source.trip.title} Budget`,
              qty: 1,
              unitPrice: source.total,
              total: source.total,
            },
          ];
    const nextTotal = calcBudgetItemsTotal(clonedItems);
    setTBudgetItems(clonedItems);
    setTBudget(String(nextTotal));
    setPlanBudgetSourceLabel(`Copied from "${source.trip.title}"`);
    setPlanBudgetOpen(false);
    showToast(`Applied budget from "${source.trip.title}" (${formatCurrency(nextTotal, currency)}).`);
  };

  const handleApplyNewPlanBudget = () => {
    const validItems = draftRowsToBudgetItems(planBudgetRows);
    if (validItems.length === 0) {
      showToast('Enter at least one budget item with a name and price.');
      return;
    }
    if (validItems.some((it) => it.unitPrice <= 0)) {
      showToast('Each budget item must have a price greater than 0.');
      return;
    }
    const nextTotal = calcBudgetItemsTotal(validItems);
    setTBudgetItems(validItems);
    setTBudget(String(nextTotal));
    setPlanBudgetSourceLabel('Custom trip budget');
    setPlanBudgetOpen(false);
    showToast(`Applied ${validItems.length} budget items (${formatCurrency(nextTotal, currency)}).`);
  };

  // =========================================================================
  // FILTERED VIEWS
  // =========================================================================
  const qLower = search.trim().toLowerCase();
  const filteredTrips = trips.filter((tr) => {
    if (!qLower) return true;
    return `${tr.title} ${tr.subtitle || ''} ${tr.category || ''} ${tr.partyName || ''}`
      .toLowerCase()
      .includes(qLower);
  });

  const activeTripRoster = useMemo(() => {
    const base = activeTrip
      ? participants.filter((p) => p.schoolMeta?.tripId === activeTrip.id)
      : participants;
    if (!qLower) return base;
    return base.filter((p) =>
      `${p.title} ${p.subtitle || ''} ${p.partyName || ''} ${p.partyPhone || ''} ${
        p.schoolMeta?.attendanceStatus || ''
      } ${p.schoolMeta?.consentStatus || ''}`
        .toLowerCase()
        .includes(qLower)
    );
  }, [participants, activeTrip, qLower]);

  const filteredModalStudents = useMemo(() => {
    const q = regStudentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      `${s.title} ${s.subtitle || ''} ${s.codeOrRef || ''} ${s.partyName || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [students, regStudentSearch]);

  const filteredModalClasses = useMemo(() => {
    const q = regClassSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) => normalizeClassName(c).toLowerCase().includes(q));
  }, [classes, regClassSearch]);

  const filteredModalStaff = useMemo(() => {
    const q = regStaffSearch.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((w) =>
      `${w.name} ${w.role || ''} ${w.phone || ''}`.toLowerCase().includes(q)
    );
  }, [staff, regStaffSearch]);

  const filteredPlanTeachers = useMemo(() => {
    const q = tTeacherSearch.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((w) =>
      `${w.name} ${w.role || ''} ${w.phone || ''}`.toLowerCase().includes(q)
    );
  }, [staff, tTeacherSearch]);

  const activeTripFeeRoster = useMemo(
    () =>
      activeTripRoster.filter(
        (p) => (Number(p.amount) || 0) > 0 || (Number(p.amountPaid) || 0) > 0
      ),
    [activeTripRoster]
  );

  const activeTripPaymentParticipants = useMemo(() => {
    const base = activeTrip
      ? participants.filter((p) => p.schoolMeta?.tripId === activeTrip.id)
      : participants;
    return [...base].sort((a, b) => {
      const aBal = Math.max(0, (Number(a.amount) || 0) - (Number(a.amountPaid) || 0));
      const bBal = Math.max(0, (Number(b.amount) || 0) - (Number(b.amountPaid) || 0));
      if (aBal > 0 && bBal <= 0) return -1;
      if (bBal > 0 && aBal <= 0) return 1;
      const aTeacher = a.schoolMeta?.role === 'teacher' ? 1 : 0;
      const bTeacher = b.schoolMeta?.role === 'teacher' ? 1 : 0;
      if (aTeacher !== bTeacher) return aTeacher - bTeacher;
      return a.title.localeCompare(b.title);
    });
  }, [participants, activeTrip]);

  const activeTripExpenses = useMemo(() => {
    const base = activeTrip
      ? tripExpenses.filter((e) => e.schoolMeta?.tripId === activeTrip.id)
      : tripExpenses;
    if (!qLower) return base;
    return base.filter((e) =>
      `${e.title} ${e.category || ''} ${e.subtitle || ''}`.toLowerCase().includes(qLower)
    );
  }, [tripExpenses, activeTrip, qLower]);

  return (
    <div className="space-y-4">
      <SchoolTermBar terms={terms} activeTerm={activeTerm} onSelectTerm={setActiveTerm} compact />

      {adminPerms.add && (
        <div className="flex items-center justify-end">
          <button type="button" onClick={() => openTripModal()} className={schoolPrimaryBtnCls}>
            <Plus className="w-3.5 h-3.5" />
            <span>Plan New Trip</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Trips" value={stats.trips} sub="In selected term" tone="emerald" />
        <SchoolStatCard
          label="Participants"
          value={stats.participants}
          sub={`${stats.consentsSigned}/${stats.studentRegsCount} consents`}
          tone="blue"
        />
        <SchoolStatCard
          label="Trip Fees Paid"
          value={formatCurrency(stats.feesCollected, currency)}
          sub="Synced to Finance"
          tone="indigo"
        />
        <SchoolStatCard
          label="Trip Expenses"
          value={formatCurrency(stats.totalExpenses, currency)}
          sub="Synced to Expenses"
          tone="amber"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs<TripsTab>
          active={tab}
          onChange={setTab}
          tabs={[
            { key: 'trips', label: 'Trips & Outings', count: trips.length },
            { key: 'roster', label: 'Consent & Attendance', count: activeTripRoster.length },
            { key: 'payments', label: 'Trip Payments' },
            { key: 'expenses', label: 'Budget & Expenses', count: activeTripExpenses.length },
          ]}
        />

        <div className="flex flex-wrap gap-1.5">
          {tab === 'roster' && activeTrip && adminPerms.add && (
            <>
              <button
                type="button"
                onClick={() => setManifestOpen(true)}
                className={schoolSecondaryBtnCls}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print List</span>
              </button>
              <button
                type="button"
                onClick={() => openRegModal('student')}
                className={schoolPrimaryBtnCls}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Participants</span>
              </button>
            </>
          )}
          {tab === 'payments' && activeTrip && (adminPerms.add || adminPerms.edit) && (
            <>
              <button
                type="button"
                onClick={() => setManifestOpen(true)}
                className={schoolSecondaryBtnCls}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print List</span>
              </button>
              <button
                type="button"
                onClick={openAddPaymentModal}
                className={schoolPrimaryBtnCls}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Add Payments</span>
              </button>
            </>
          )}
          {tab === 'expenses' && activeTrip && (adminPerms.add || adminPerms.edit) && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {adminPerms.add && (
                <button
                  type="button"
                  onClick={() => {
                    setExpTripId(activeTrip.id);
                    setExpTitle('');
                    setExpAmount('');
                    setExpNotes('');
                    setExpOpen(true);
                  }}
                  className={schoolSecondaryBtnCls}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Expense</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openBudgetBuilderModal(activeTrip)}
                className={schoolPrimaryBtnCls}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Add Budget</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search destination, student, teacher or expense..."
            className={`${schoolInputCls} pl-8`}
          />
        </div>
        {tab !== 'trips' && trips.length > 0 && (
          <select
            value={activeTrip?.id || ''}
            onChange={(e) => {
              setSelectedTripId(e.target.value);
              setEditingBudgetItemId(null);
            }}
            className={`${schoolInputCls} sm:w-64`}
          >
            {trips.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.title} — {tr.subtitle}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: TRIPS & EXCURSIONS                                           */}
      {/* =================================================================== */}
      {tab === 'trips' && (
        <div className="space-y-2.5">
          {filteredTrips.length === 0 ? (
            <SchoolEmptyState
              icon={Compass}
              title="No Trips Planned Yet"
              description="Organize educational trips and outings with destination, transport, student & teacher lists, parent consent, attendance, budgets, and expenses."
              actionLabel={adminPerms.add ? 'Plan First Trip' : undefined}
              onAction={() => openTripModal()}
            />
          ) : (
            filteredTrips.map((tr) => {
              const tripParts = participants.filter((p) => p.schoolMeta?.tripId === tr.id);
              const stuParts = tripParts.filter((p) => p.schoolMeta?.role !== 'teacher');
              const signedCount = stuParts.filter((p) =>
                isConsentApproved(p.schoolMeta?.consentStatus)
              ).length;
              const boardedCount = tripParts.filter(
                (p) =>
                  p.schoolMeta?.attendanceStatus === 'Boarded' ||
                  p.schoolMeta?.attendanceStatus === 'Returned'
              ).length;
              const collectedAmt = tripParts.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
              const spentAmt = tripExpenses
                .filter((e) => e.schoolMeta?.tripId === tr.id)
                .reduce((s, e) => s + (Number(e.amount) || 0), 0);
              const trBudgetItems = normalizeBudgetItems(tr.schoolMeta?.budgetItems);
              const budgetAmt =
                trBudgetItems.length > 0
                  ? calcBudgetItemsTotal(trBudgetItems)
                  : Number(tr.amount) || 0;

              return (
                <div key={tr.id} className={`${schoolCardCls} space-y-2.5`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {tr.title}
                        </h4>
                        <SchoolBadge
                          label={tr.status || 'Planned'}
                          tone={
                            tr.status === 'Completed'
                              ? 'emerald'
                              : tr.status === 'Cancelled'
                              ? 'rose'
                              : tr.status === 'Ongoing'
                              ? 'blue'
                              : 'amber'
                          }
                        />
                        <SchoolBadge label={tr.category || 'Excursion'} tone="indigo" />
                        {tr.schoolMeta?.termName && (
                          <SchoolBadge label={tr.schoolMeta.termName} tone="slate" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 font-bold">
                          <MapPin className="w-3.5 h-3.5 text-[#0E6A33]" />
                          {tr.subtitle || 'Destination N/A'}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarRange className="w-3.5 h-3.5 text-slate-400" />
                          {tr.date}
                          {tr.dueOrExpiryDate && tr.dueOrExpiryDate !== tr.date
                            ? ` → ${tr.dueOrExpiryDate}`
                            : ''}
                        </span>
                        {tr.schoolMeta?.transportDetails && (
                          <span className="inline-flex items-center gap-1">
                            <Bus className="w-3.5 h-3.5 text-amber-600" />
                            {tr.schoolMeta.transportDetails}
                          </span>
                        )}
                      </div>

                      {tr.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Purpose: {tr.notes}
                        </p>
                      )}

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Supervisors: {tr.partyName || 'Unassigned'} · Students: {stuParts.length} ·{' '}
                        Consents: {signedCount}/{stuParts.length} · Attendance: {boardedCount}/
                        {tripParts.length}
                      </p>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Fee/Student:{' '}
                        <strong>
                          {Number(tr.schoolMeta?.feePerStudent) > 0
                            ? formatCurrency(Number(tr.schoolMeta.feePerStudent), currency)
                            : 'Sponsored'}
                        </strong>{' '}
                        · Collected: <strong>{formatCurrency(collectedAmt, currency)}</strong> ·{' '}
                        Budget: <strong>{formatCurrency(budgetAmt, currency)}</strong>
                        {trBudgetItems.length > 0 ? ` (${trBudgetItems.length} items)` : ''} · Spent:{' '}
                        <strong>{formatCurrency(spentAmt, currency)}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTripId(tr.id);
                          setTab('roster');
                        }}
                        className={schoolPrimaryBtnCls}
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>Roster &amp; Consent</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTripId(tr.id);
                          setTab('expenses');
                        }}
                        className={schoolSecondaryBtnCls}
                      >
                        <ReceiptText className="w-3.5 h-3.5" />
                        <span>Budget</span>
                      </button>
                      {adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() => openTripModal(tr)}
                          className={schoolSecondaryBtnCls}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {adminPerms.delete && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ id: tr.id, label: `trip "${tr.title}"` })
                          }
                          className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: PARTICIPANTS, GUARDIAN CONSENT & ATTENDANCE LIST             */}
      {/* =================================================================== */}
      {tab === 'roster' && (
        <div className="space-y-2.5">
          {!activeTrip ? (
            <SchoolEmptyState
              icon={Users}
              title="Select or Plan a Trip"
              description="Plan a trip first to register students and teachers, track parent/guardian consent, and manage trip attendance."
              actionLabel={adminPerms.add ? 'Plan New Trip' : undefined}
              onAction={() => openTripModal()}
            />
          ) : activeTripRoster.length === 0 ? (
            <SchoolEmptyState
              icon={Users}
              title={`No Participants in ${activeTrip.title}`}
              description="Register individual students, add an entire class at once, or assign supervising teachers."
              actionLabel={adminPerms.add ? 'Add Participants' : undefined}
              onAction={() => openRegModal('student')}
            />
          ) : (
            activeTripRoster.map((part) => {
              const isTeacher = part.schoolMeta?.role === 'teacher';
              const consent = (part.schoolMeta?.consentStatus as ConsentStatus) || 'Pending';
              const att =
                (part.schoolMeta?.attendanceStatus as TripAttendanceStatus) || 'Registered';
              return (
                <div
                  key={part.id}
                  className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {part.title}
                      </h4>
                      <SchoolBadge
                        label={isTeacher ? 'Teacher / Staff' : part.subtitle || 'Student'}
                        tone={isTeacher ? 'indigo' : 'slate'}
                      />
                      {!isTeacher && (
                        <SchoolBadge
                          label={`Consent: ${consent}`}
                          tone={
                            isConsentApproved(consent)
                              ? 'emerald'
                              : consent === 'Declined'
                              ? 'rose'
                              : 'amber'
                          }
                        />
                      )}
                      <SchoolBadge
                        label={att}
                        tone={
                          att === 'Returned'
                            ? 'emerald'
                            : att === 'Boarded'
                            ? 'blue'
                            : att === 'Absent'
                            ? 'rose'
                            : 'slate'
                        }
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isTeacher
                        ? `Phone: ${part.partyPhone || '—'}`
                        : `Parent/Guardian: ${part.partyName || '—'} ${
                            part.partyPhone ? `(${part.partyPhone})` : ''
                          }`}
                      {part.schoolMeta?.consentNote ? ` · Note: ${part.schoolMeta.consentNote}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {!isTeacher && (adminPerms.add || adminPerms.edit) && (
                      <button
                        type="button"
                        onClick={() => {
                          setConsentTarget(part);
                          setConsentState(consent);
                          setConsentGuardian(part.schoolMeta?.consentGuardian || part.partyName || '');
                          setConsentPhone(part.schoolMeta?.consentPhone || part.partyPhone || '');
                          setConsentDate(part.schoolMeta?.consentDate || todayIsoDate());
                          setConsentNote(part.schoolMeta?.consentNote || '');
                        }}
                        className={schoolSecondaryBtnCls}
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Consent</span>
                      </button>
                    )}

                    {(adminPerms.add || adminPerms.edit) && (
                      <select
                        value={att}
                        onChange={(e) =>
                          updateParticipantAttendance(
                            part,
                            e.target.value as TripAttendanceStatus
                          )
                        }
                        aria-label="Attendance Status"
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <option value="Registered">Registered</option>
                        <option value="Boarded">Boarded / Present</option>
                        <option value="Returned">Returned Safely</option>
                        <option value="Absent">Absent</option>
                      </select>
                    )}

                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ id: part.id, label: `participant "${part.title}"` })
                        }
                        className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: TRIP PAYMENTS & FEES                                         */}
      {/* =================================================================== */}
      {tab === 'payments' && (
        <div className="space-y-2.5">
          {activeTripFeeRoster.length === 0 ? (
            <SchoolEmptyState
              icon={Wallet}
              title="No Trip Fees Configured"
              description="Trips with a Student Fee greater than 0 automatically appear here with student balances synced to Finance & Debts."
            />
          ) : (
            activeTripFeeRoster.map((part) => {
              const fee = Number(part.amount) || 0;
              const paid = Number(part.amountPaid) || 0;
              const bal = Math.max(0, fee - paid);
              return (
                <div
                  key={part.id}
                  className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {part.title}
                      </h4>
                      <SchoolBadge label={part.subtitle || 'Student'} tone="slate" />
                      <SchoolBadge
                        label={bal === 0 ? 'Paid Full' : paid > 0 ? 'Partial' : 'Unpaid'}
                        tone={bal === 0 ? 'emerald' : paid > 0 ? 'amber' : 'rose'}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Fee: <strong>{formatCurrency(fee, currency)}</strong> · Paid:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(paid, currency)}
                      </strong>{' '}
                      · Balance: <strong className="text-rose-600">{formatCurrency(bal, currency)}</strong>
                    </p>
                  </div>
                  {bal > 0 && (adminPerms.add || adminPerms.edit) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayPickerSearch('');
                        setPayTarget(part);
                        setPayAmt(String(bal));
                        setPayOpen(true);
                      }}
                      className={schoolPrimaryBtnCls}
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>Collect Fee</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: BUDGET & EXPENSE TRACKING                                    */}
      {/* =================================================================== */}
      {tab === 'expenses' && (
        <div className="space-y-3">
          {activeTrip && (() => {
            const activeBudgetItems = normalizeBudgetItems(activeTrip.schoolMeta?.budgetItems);
            const itemsSum = calcBudgetItemsTotal(activeBudgetItems);
            const budget = activeBudgetItems.length > 0 ? itemsSum : Number(activeTrip.amount) || 0;
            const collected = participants
              .filter(
                (p) => p.schoolMeta?.tripId === activeTrip.id && p.schoolMeta?.role !== 'teacher'
              )
              .reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
            const spent = tripExpenses
              .filter((e) => e.schoolMeta?.tripId === activeTrip.id)
              .reduce((s, e) => s + (Number(e.amount) || 0), 0);
            const budgetRem = budget - spent;
            const canEditBudget = adminPerms.add || adminPerms.edit;
            const draftLineTotal =
              Math.max(1, Number(tabBudgetItemQty) || 1) *
              Math.max(0, Number(tabBudgetItemPrice) || 0);

            return (
              <>
                <div className={`${schoolCardCls} grid grid-cols-2 sm:grid-cols-4 gap-3 text-center`}>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Total Trip Budget
                    </span>
                    <strong className="text-sm font-black tabular-nums">
                      {formatCurrency(budget, currency)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Fees Collected
                    </span>
                    <strong className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatCurrency(collected, currency)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Actual Spent
                    </span>
                    <strong className="text-sm font-black text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatCurrency(spent, currency)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Budget Remaining
                    </span>
                    <strong
                      className={`text-sm font-black tabular-nums ${
                        budgetRem < 0
                          ? 'text-rose-600'
                          : 'text-[#0E6A33] dark:text-emerald-400'
                      }`}
                    >
                      {formatCurrency(budgetRem, currency)}
                    </strong>
                  </div>
                </div>

                {/* Trip Budget Breakdown Section */}
                <div className={`${schoolCardCls} space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Wallet className="w-4 h-4 text-[#0E6A33]" />
                        <span>Trip Budget Breakdown</span>
                        <SchoolBadge label={`${activeBudgetItems.length} items`} tone="emerald" />
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        List the items needed and their prices — Total Budget updates automatically.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={budgetExporting !== null}
                        onClick={() => handleDownloadBudgetPdf(activeTrip, activeBudgetItems)}
                        className={schoolSecondaryBtnCls}
                        title="Download Budget PDF"
                      >
                        <FileText className="w-3.5 h-3.5 text-rose-600" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        disabled={budgetExporting !== null}
                        onClick={() => handleDownloadBudgetImage(activeTrip, activeBudgetItems)}
                        className={schoolSecondaryBtnCls}
                        title="Download Budget Image"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                        <span>Image</span>
                      </button>
                      {canEditBudget && (
                        <button
                          type="button"
                          onClick={() => openBudgetBuilderModal(activeTrip)}
                          className={schoolSecondaryBtnCls}
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#0E6A33]" />
                          <span>Budget Sheet</span>
                        </button>
                      )}
                      <div className="text-right pl-1">
                        <span className="block text-[10px] font-bold uppercase text-slate-400">
                          Calculated Total
                        </span>
                        <strong className="text-base font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                          {formatCurrency(budget, currency)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {canEditBudget && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                        <div className="sm:col-span-5">
                          <label className={schoolLabelCls}>Item Needed *</label>
                          <input
                            type="text"
                            value={tabBudgetItemTitle}
                            onChange={(e) => setTabBudgetItemTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddTabBudgetItem();
                              }
                            }}
                            placeholder="e.g. Bus Fuel, Entry Tickets, Lunch"
                            className={schoolInputCls}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className={schoolLabelCls}>Qty</label>
                          <input
                            type="number"
                            min={1}
                            value={tabBudgetItemQty}
                            onChange={(e) => setTabBudgetItemQty(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddTabBudgetItem();
                              }
                            }}
                            className={schoolInputCls}
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className={schoolLabelCls}>Price ({currency}) *</label>
                          <input
                            type="number"
                            min={0}
                            value={tabBudgetItemPrice}
                            onChange={(e) => setTabBudgetItemPrice(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddTabBudgetItem();
                              }
                            }}
                            placeholder="0"
                            className={schoolInputCls}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <button
                            type="button"
                            onClick={handleAddTabBudgetItem}
                            className={`${schoolPrimaryBtnCls} w-full justify-center`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                      {(tabBudgetItemTitle.trim() || Number(tabBudgetItemPrice) > 0) && (
                        <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          Item Total: {formatCurrency(draftLineTotal, currency)}
                        </div>
                      )}
                    </div>
                  )}

                  {activeBudgetItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      {budget > 0
                        ? `Current lump-sum estimate is ${formatCurrency(
                            budget,
                            currency
                          )}. Add itemized needs above to break down this trip budget automatically.`
                        : 'No budget items added yet. Enter items and prices above to automatically calculate your total trip budget.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      {activeBudgetItems.map((item, idx) => {
                        const isEditing = editingBudgetItemId === item.id;
                        return (
                          <div
                            key={item.id}
                            className="p-2.5 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            {isEditing ? (
                              <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <input
                                  type="text"
                                  value={editBudgetTitle}
                                  onChange={(e) => setEditBudgetTitle(e.target.value)}
                                  className={`${schoolInputCls} sm:col-span-5`}
                                />
                                <input
                                  type="number"
                                  min={1}
                                  value={editBudgetQty}
                                  onChange={(e) => setEditBudgetQty(e.target.value)}
                                  className={`${schoolInputCls} sm:col-span-2`}
                                />
                                <input
                                  type="number"
                                  min={0}
                                  value={editBudgetPrice}
                                  onChange={(e) => setEditBudgetPrice(e.target.value)}
                                  className={`${schoolInputCls} sm:col-span-3`}
                                />
                                <div className="sm:col-span-2 flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEditedTabBudgetItem(item.id)}
                                    className={`${schoolPrimaryBtnCls} flex-1 justify-center`}
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingBudgetItemId(null)}
                                    className={schoolSecondaryBtnCls}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                                    {idx + 1}. {item.title}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    Qty {item.qty} × {formatCurrency(item.unitPrice, currency)}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <strong className="text-xs font-black text-slate-900 dark:text-white tabular-nums mr-1">
                                    {formatCurrency(item.total, currency)}
                                  </strong>
                                  {adminPerms.add && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setExpTripId(activeTrip.id);
                                        setExpTitle(item.title);
                                        setExpAmount(String(item.total));
                                        setExpNotes(`Budgeted: ${item.qty} × ${item.unitPrice}`);
                                        setExpOpen(true);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-400 text-[10.5px] font-bold cursor-pointer"
                                    >
                                      Log Expense
                                    </button>
                                  )}
                                  {adminPerms.edit && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingBudgetItemId(item.id);
                                        setEditBudgetTitle(item.title);
                                        setEditBudgetQty(String(item.qty));
                                        setEditBudgetPrice(String(item.unitPrice));
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                                      aria-label={`Edit ${item.title}`}
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {adminPerms.delete && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveTabBudgetItem(item)}
                                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                                      aria-label={`Delete ${item.title}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                      <div className="px-3 py-2 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between text-xs font-black">
                        <span className="text-slate-700 dark:text-slate-200">
                          Total Budget ({activeBudgetItems.length}{' '}
                          {activeBudgetItems.length === 1 ? 'item' : 'items'})
                        </span>
                        <span className="text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                          {formatCurrency(itemsSum, currency)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </>
            );
          })()}

          <div className="flex items-center justify-between pt-1">
            <h4 className="text-xs font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Actual Expenses Recorded ({activeTripExpenses.length})
            </h4>
          </div>

          {activeTripExpenses.length === 0 ? (
            <SchoolEmptyState
              icon={ReceiptText}
              title="No Trip Expenses Recorded"
              description="Log transport, park entry tickets, meals, and accommodation expenses — all entries automatically sync to Briivu Expenses."
              actionLabel={activeTrip && adminPerms.add ? 'Log Trip Expense' : undefined}
              onAction={() => {
                if (activeTrip) setExpTripId(activeTrip.id);
                setExpTitle('');
                setExpAmount('');
                setExpNotes('');
                setExpOpen(true);
              }}
            />
          ) : (
            activeTripExpenses.map((ex) => (
              <div
                key={ex.id}
                className={`${schoolCardCls} flex items-center justify-between gap-2.5`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {ex.title}
                    </h4>
                    <SchoolBadge label={ex.category || 'Expense'} tone="amber" />
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {ex.subtitle} · {ex.date}
                    {ex.notes ? ` · ${ex.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <strong className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(Number(ex.amount) || 0, currency)}
                  </strong>
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ id: ex.id, label: `expense "${ex.title}"` })
                      }
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODALS                                                              */}
      {/* =================================================================== */}
      <SchoolModal
        open={tripOpen}
        title={editTrip ? 'Edit School Trip' : 'Plan New School Trip / Excursion'}
        maxWidthClass="max-w-xl"
        onClose={() => setTripOpen(false)}
      >
        <form onSubmit={handleSaveTrip} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Trip Title *</label>
              <input
                type="text"
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
                placeholder="e.g. Lake Victoria Science Tour"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                  Trip Category
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCustomCatOpen((prev) => !prev);
                    setCustomCatInput('');
                  }}
                  className="text-[10.5px] font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{customCatOpen ? 'Close' : 'Custom'}</span>
                </button>
              </div>
              <select
                value={tCategory}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__add_custom__') {
                    setCustomCatOpen(true);
                    setCustomCatInput('');
                    return;
                  }
                  setTCategory(val);
                  setCustomCatOpen(false);
                }}
                className={schoolInputCls}
              >
                {tripCategoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__add_custom__">+ Add Custom Category...</option>
              </select>

              {customCatOpen && (
                <div className="flex items-center gap-1.5 mt-1.5">
                  <input
                    type="text"
                    value={customCatInput}
                    onChange={(e) => setCustomCatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomCategory();
                      }
                    }}
                    placeholder="Enter custom category (e.g. Geography Fieldwork)"
                    className={schoolInputCls}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCategory}
                    className={`${schoolPrimaryBtnCls} shrink-0`}
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Destination *</label>
              <input
                type="text"
                value={tDestination}
                onChange={(e) => setTDestination(e.target.value)}
                placeholder="e.g. Uganda Wildlife Education Centre"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Academic Term</label>
              <select
                value={tTermId}
                onChange={(e) => setTTermId(e.target.value)}
                className={schoolInputCls}
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.academicYear})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={schoolLabelCls}>Purpose / Learning Objectives</label>
            <textarea
              rows={2}
              value={tPurpose}
              onChange={(e) => setTPurpose(e.target.value)}
              placeholder="Educational objectives, itinerary highlights..."
              className={schoolInputCls}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Departure Date</label>
              <input
                type="date"
                value={tDepDate}
                onChange={(e) => setTDepDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Return Date</label>
              <input
                type="date"
                value={tRetDate}
                onChange={(e) => setTRetDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Status</label>
              <select
                value={tStatus}
                onChange={(e) =>
                  setTStatus(
                    e.target.value as 'Planned' | 'Ongoing' | 'Completed' | 'Cancelled'
                  )
                }
                className={schoolInputCls}
              >
                <option value="Planned">Planned</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {/* Transport Arrangement */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                Transport Arrangement
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setTTransportMode('school_bus')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    tTransportMode === 'school_bus'
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  School Vehicle ({vehicles.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTTransportMode('hired')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    tTransportMode === 'hired'
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Hired / Other
                </button>
              </div>
            </div>

            {tTransportMode === 'school_bus' && vehicles.length > 0 ? (
              <select
                value={tVehicleId}
                onChange={(e) => setTVehicleId(e.target.value)}
                className={schoolInputCls}
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} {v.codeOrRef ? `(${v.codeOrRef})` : ''} · {v.quantity || 30} seats
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={tTransportDetails}
                  onChange={(e) => setTTransportDetails(e.target.value)}
                  placeholder="e.g. 2 Hired Coaster Buses (60 seats)"
                  className={schoolInputCls}
                />
                <input
                  type="text"
                  value={tDriverInfo}
                  onChange={(e) => setTDriverInfo(e.target.value)}
                  placeholder="Driver name & phone"
                  className={schoolInputCls}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Fee per Student ({currency})</label>
              <input
                type="number"
                min={0}
                value={tFeePerStudent}
                onChange={(e) => setTFeePerStudent(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>
                Total Trip Budget ({currency})
                {tBudgetItems.length > 0 ? ' · Auto' : ''}
              </label>
              <input
                type="number"
                min={0}
                value={
                  tBudgetItems.length > 0
                    ? String(calcBudgetItemsTotal(tBudgetItems))
                    : tBudget
                }
                onChange={(e) => {
                  if (tBudgetItems.length === 0) setTBudget(e.target.value);
                }}
                readOnly={tBudgetItems.length > 0}
                className={`${schoolInputCls} ${
                  tBudgetItems.length > 0
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-black text-[#0E6A33] dark:text-emerald-400'
                    : ''
                }`}
              />
            </div>
          </div>

          {/* Itemized Trip Budget Breakdown */}
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                    Trip Budget Breakdown ({tBudgetItems.length} items)
                  </span>
                  {planBudgetSourceLabel && (
                    <SchoolBadge label={planBudgetSourceLabel} tone="emerald" />
                  )}
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Add items directly or click Add Budget to choose an existing budget or create a new one.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openPlanTripBudgetModal}
                  className={schoolPrimaryBtnCls}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Add Budget</span>
                </button>
                <span className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                  {formatCurrency(
                    tBudgetItems.length > 0
                      ? calcBudgetItemsTotal(tBudgetItems)
                      : Math.max(0, Number(tBudget) || 0),
                    currency
                  )}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-5">
                <label className={schoolLabelCls}>Item Needed</label>
                <input
                  type="text"
                  value={tBudgetItemTitle}
                  onChange={(e) => setTBudgetItemTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddModalBudgetItem();
                    }
                  }}
                  placeholder="e.g. Fuel, Park Entry, Meals"
                  className={schoolInputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={schoolLabelCls}>Qty</label>
                <input
                  type="number"
                  min={1}
                  value={tBudgetItemQty}
                  onChange={(e) => setTBudgetItemQty(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddModalBudgetItem();
                    }
                  }}
                  className={schoolInputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className={schoolLabelCls}>Price ({currency})</label>
                <input
                  type="number"
                  min={0}
                  value={tBudgetItemPrice}
                  onChange={(e) => setTBudgetItemPrice(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddModalBudgetItem();
                    }
                  }}
                  placeholder="0"
                  className={schoolInputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddModalBudgetItem}
                  className={`${schoolPrimaryBtnCls} w-full justify-center`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {tBudgetItems.length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {tBudgetItems.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        handleUpdateModalBudgetItem(item.id, { title: e.target.value })
                      }
                      className={`${schoolInputCls} sm:col-span-5 text-xs py-1.5`}
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      onChange={(e) =>
                        handleUpdateModalBudgetItem(item.id, {
                          qty: Number(e.target.value) || 1,
                        })
                      }
                      className={`${schoolInputCls} sm:col-span-2 text-xs py-1.5`}
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.unitPrice}
                      onChange={(e) =>
                        handleUpdateModalBudgetItem(item.id, {
                          unitPrice: Number(e.target.value) || 0,
                        })
                      }
                      className={`${schoolInputCls} sm:col-span-3 text-xs py-1.5`}
                    />
                    <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-1.5">
                      <span className="text-[11px] font-black text-slate-700 dark:text-slate-200 tabular-nums">
                        {formatCurrency(item.total, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveModalBudgetItem(item.id)}
                        className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer shrink-0"
                        aria-label={`Remove ${item.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Supervising Teachers */}
          <div className="space-y-1.5">
            <label className={schoolLabelCls}>
              Supervising Teachers / Staff ({tTeacherIds.length} selected)
            </label>
            {staff.length === 0 ? (
              <p className="text-[11px] text-slate-400">No active staff members registered yet.</p>
            ) : (
              <>
                {staff.length > 4 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tTeacherSearch}
                      onChange={(e) => setTTeacherSearch(e.target.value)}
                      placeholder="Search teacher or staff name..."
                      className={`${schoolInputCls} pl-8 pr-8`}
                    />
                    {tTeacherSearch && (
                      <button
                        type="button"
                        onClick={() => setTTeacherSearch('')}
                        className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {filteredPlanTeachers.length === 0 ? (
                    <span className="text-[11px] text-slate-400">No matching staff found.</span>
                  ) : (
                    filteredPlanTeachers.map((w) => {
                      const selected = tTeacherIds.includes(w.id);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() =>
                            setTTeacherIds((prev) =>
                              prev.includes(w.id)
                                ? prev.filter((id) => id !== w.id)
                                : [...prev, w.id]
                            )
                          }
                          className={`px-2.5 py-1 rounded-xl text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                            selected
                              ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                          <span>{w.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setTripOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              {editTrip ? 'Update Trip' : 'Save Trip'}
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Add Participant Modal */}
      <SchoolModal
        open={regOpen}
        title="Add Trip Participants"
        subtitle={activeTrip ? `${activeTrip.title} · ${activeTrip.subtitle}` : ''}
        onClose={() => setRegOpen(false)}
      >
        <form onSubmit={handleSaveParticipant} className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['student', 'Single Student'],
                ['class', 'Whole Class'],
                ['teacher', 'Teacher / Staff'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setRegMode(mode)}
                className={`py-2 px-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                  regMode === mode
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {regMode === 'student' && (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                    Student *
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                    {filteredModalStudents.length} of {students.length}
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={regStudentSearch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRegStudentSearch(val);
                      const q = val.trim().toLowerCase();
                      const matches = q
                        ? students.filter((s) =>
                            `${s.title} ${s.subtitle || ''} ${s.codeOrRef || ''} ${s.partyName || ''}`
                              .toLowerCase()
                              .includes(q)
                          )
                        : students;
                      if (matches.length > 0 && !matches.some((m) => m.id === regStudentId)) {
                        setRegStudentId(matches[0].id);
                      } else if (matches.length === 0) {
                        setRegStudentId('');
                      }
                    }}
                    placeholder="Search student name, class or ID..."
                    className={`${schoolInputCls} pl-8 pr-8`}
                  />
                  {regStudentSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setRegStudentSearch('');
                        if (!regStudentId && students[0]) setRegStudentId(students[0].id);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                      aria-label="Clear student search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <select
                  value={regStudentId}
                  onChange={(e) => setRegStudentId(e.target.value)}
                  className={schoolInputCls}
                  required
                >
                  <option value="">
                    {filteredModalStudents.length === 0
                      ? '-- No matching students --'
                      : '-- Select student --'}
                  </option>
                  {filteredModalStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} {s.subtitle ? `(${s.subtitle})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Auto-filled Student & Parent / Guardian Details */}
              {selectedRegStudent && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {selectedRegStudent.title}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        {[
                          selectedRegStudent.subtitle || 'Unassigned Class',
                          selectedRegStudent.codeOrRef ? `ID: ${selectedRegStudent.codeOrRef}` : null,
                          selectedRegStudent.category || null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <SchoolBadge
                      label={
                        selectedRegStudentResolvedParent.hasRegisteredParent
                          ? 'Parent Auto-Filled'
                          : 'No Parent on File'
                      }
                      tone={selectedRegStudentResolvedParent.hasRegisteredParent ? 'emerald' : 'amber'}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className={schoolLabelCls}>
                        Parent / Guardian Name
                        {!selectedRegStudentResolvedParent.hasRegisteredParent && ' (enter now)'}
                      </label>
                      <input
                        type="text"
                        value={regParentName}
                        onChange={(e) => setRegParentName(e.target.value)}
                        placeholder={
                          selectedRegStudentResolvedParent.hasRegisteredParent
                            ? 'Parent name'
                            : 'Student registered without parent — enter name'
                        }
                        className={schoolInputCls}
                      />
                    </div>
                    <div>
                      <label className={schoolLabelCls}>Parent / Guardian Phone</label>
                      <input
                        type="tel"
                        value={regParentPhone}
                        onChange={(e) => setRegParentPhone(e.target.value)}
                        placeholder="Phone number"
                        className={schoolInputCls}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className={schoolLabelCls}>Parent Consent</label>
                  <select
                    value={regConsent}
                    onChange={(e) => setRegConsent(e.target.value as ConsentStatus)}
                    className={schoolInputCls}
                  >
                    <option value="Pending">Pending</option>
                    <option value="Accepted">Accepted</option>
                    <option value="Signed">Signed</option>
                    <option value="Declined">Declined</option>
                  </select>
                </div>
                <div>
                  <label className={schoolLabelCls}>Fee Paid Now</label>
                  <input
                    type="number"
                    min={0}
                    value={regPaidNow}
                    onChange={(e) => setRegPaidNow(e.target.value)}
                    className={schoolInputCls}
                  />
                </div>
                <div>
                  <label className={schoolLabelCls}>Method</label>
                  <select
                    value={regPayMethod}
                    onChange={(e) => setRegPayMethod(e.target.value as PaymentMethod)}
                    className={schoolInputCls}
                  >
                    {SCHOOL_PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {regMode === 'class' && (
            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                    Select Class to Register *
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                    {filteredModalClasses.length} of {classes.length}
                  </span>
                </div>
                {classes.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={regClassSearch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRegClassSearch(val);
                        const q = val.trim().toLowerCase();
                        const matches = q
                          ? classes.filter((c) => normalizeClassName(c).toLowerCase().includes(q))
                          : classes;
                        if (
                          matches.length > 0 &&
                          !matches.some((c) => normalizeClassName(c) === regClassLabel)
                        ) {
                          setRegClassLabel(normalizeClassName(matches[0]));
                          setRegClassExcludedIds({});
                          setRegClassParentOverrides({});
                        } else if (matches.length === 0) {
                          setRegClassLabel('');
                        }
                      }}
                      placeholder="Search class name..."
                      className={`${schoolInputCls} pl-8 pr-8`}
                    />
                    {regClassSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setRegClassSearch('');
                          if (!regClassLabel && classes[0]) setRegClassLabel(normalizeClassName(classes[0]));
                        }}
                        className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="Clear class search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
                <select
                  value={regClassLabel}
                  onChange={(e) => {
                    setRegClassLabel(e.target.value);
                    setRegClassExcludedIds({});
                    setRegClassParentOverrides({});
                  }}
                  className={schoolInputCls}
                  required
                >
                  <option value="">
                    {filteredModalClasses.length === 0 ? '-- No matching classes --' : '-- Select class --'}
                  </option>
                  {filteredModalClasses.map((c) => (
                    <option key={c.id} value={normalizeClassName(c)}>
                      {normalizeClassName(c)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Automatically picked students in the selected class & their parent details */}
              {regClassLabel && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                      Picked Students ({classPreviewStudents.filter((s) => !regClassExcludedIds[s.id]).length}/{classPreviewStudents.length})
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Parent details auto-filled
                    </span>
                  </div>

                  {classPreviewStudents.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      No students found in {regClassLabel}.
                    </p>
                  ) : (
                    <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                      {classPreviewStudents.map((stu) => {
                        const parentInfo = resolveStudentParentInfo(stu);
                        const alreadyOnTrip = Boolean(
                          activeTrip &&
                            allParticipants.some(
                              (p) => p.schoolMeta?.tripId === activeTrip.id && p.schoolMeta?.studentId === stu.id
                            )
                        );
                        const isChecked = !alreadyOnTrip && !regClassExcludedIds[stu.id];
                        const override = regClassParentOverrides[stu.id] || {
                          parentName: parentInfo.parentName,
                          parentPhone: parentInfo.parentPhone,
                        };

                        return (
                          <div
                            key={stu.id}
                            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5"
                          >
                            <label className="flex items-center justify-between gap-2 cursor-pointer">
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={alreadyOnTrip}
                                  checked={isChecked}
                                  onChange={(e) =>
                                    setRegClassExcludedIds((prev) => ({
                                      ...prev,
                                      [stu.id]: !e.target.checked,
                                    }))
                                  }
                                  className="rounded border-slate-300 text-[#0E6A33]"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                    {stu.title}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate">
                                    {stu.subtitle || regClassLabel}
                                    {stu.codeOrRef ? ` · ${stu.codeOrRef}` : ''}
                                  </div>
                                </div>
                              </div>

                              {alreadyOnTrip ? (
                                <SchoolBadge label="Already Added" tone="slate" />
                              ) : parentInfo.hasRegisteredParent ? (
                                <SchoolBadge
                                  label={`Parent: ${parentInfo.parentName || parentInfo.parentPhone}`}
                                  tone="emerald"
                                />
                              ) : (
                                <SchoolBadge label="Add Parent Below" tone="amber" />
                              )}
                            </label>

                            {!alreadyOnTrip && !parentInfo.hasRegisteredParent && isChecked && (
                              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                                <input
                                  type="text"
                                  value={override.parentName}
                                  onChange={(e) =>
                                    setRegClassParentOverrides((prev) => ({
                                      ...prev,
                                      [stu.id]: {
                                        ...override,
                                        parentName: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Parent / Guardian name"
                                  className={`${schoolInputCls} py-1.5 text-[11px]`}
                                />
                                <input
                                  type="tel"
                                  value={override.parentPhone}
                                  onChange={(e) =>
                                    setRegClassParentOverrides((prev) => ({
                                      ...prev,
                                      [stu.id]: {
                                        ...override,
                                        parentPhone: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Parent phone"
                                  className={`${schoolInputCls} py-1.5 text-[11px]`}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <p className="text-[10.5px] text-slate-400">
                Student &amp; parent details auto-fill from registered profiles and auto-bill the trip fee.
              </p>
            </div>
          )}

          {regMode === 'teacher' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                  Teacher / Staff Member *
                </label>
                <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                  {filteredModalStaff.length} of {staff.length}
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={regStaffSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRegStaffSearch(val);
                    const q = val.trim().toLowerCase();
                    const matches = q
                      ? staff.filter((w) =>
                          `${w.name} ${w.role || ''} ${w.phone || ''}`.toLowerCase().includes(q)
                        )
                      : staff;
                    if (matches.length > 0 && !matches.some((m) => m.id === regStaffId)) {
                      setRegStaffId(matches[0].id);
                    } else if (matches.length === 0) {
                      setRegStaffId('');
                    }
                  }}
                  placeholder="Search teacher or staff name, role..."
                  className={`${schoolInputCls} pl-8 pr-8`}
                />
                {regStaffSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setRegStaffSearch('');
                      if (!regStaffId && staff[0]) setRegStaffId(staff[0].id);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Clear staff search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={regStaffId}
                onChange={(e) => setRegStaffId(e.target.value)}
                className={schoolInputCls}
                required
              >
                <option value="">
                  {filteredModalStaff.length === 0
                    ? '-- No matching staff --'
                    : '-- Select teacher/staff --'}
                </option>
                {filteredModalStaff.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.role ? `(${w.role})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRegOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Add to Trip
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Parent / Guardian Consent Modal */}
      <SchoolModal
        open={Boolean(consentTarget)}
        title="Parent / Guardian Consent"
        subtitle={consentTarget?.title || ''}
        onClose={() => setConsentTarget(null)}
      >
        <form onSubmit={handleSaveConsent} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Consent Status</label>
              <select
                value={consentState}
                onChange={(e) => setConsentState(e.target.value as ConsentStatus)}
                className={schoolInputCls}
              >
                <option value="Accepted">Accepted / Approved</option>
                <option value="Signed">Signed / Approved</option>
                <option value="Pending">Pending</option>
                <option value="Declined">Declined</option>
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Consent Date</label>
              <input
                type="date"
                value={consentDate}
                onChange={(e) => setConsentDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Parent / Guardian Name</label>
              <input
                type="text"
                value={consentGuardian}
                onChange={(e) => setConsentGuardian(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Guardian Phone</label>
              <input
                type="text"
                value={consentPhone}
                onChange={(e) => setConsentPhone(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Medical / Dietary / Consent Notes</label>
            <input
              type="text"
              value={consentNote}
              onChange={(e) => setConsentNote(e.target.value)}
              placeholder="e.g. Signed slip #42 returned, allergic to peanuts"
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConsentTarget(null)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Save Consent</span>
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Collect Trip Fee Payment Modal */}
      <SchoolModal
        open={payOpen && Boolean(payTarget)}
        title="Add Trip Fee Payment"
        subtitle={payTarget ? `${payTarget.title} · ${payTarget.category}` : ''}
        onClose={() => {
          setPayOpen(false);
          setPayTarget(null);
        }}
      >
        {payTarget && (() => {
          const totalFee = Number(payTarget.amount) || 0;
          const paidSoFar = Number(payTarget.amountPaid) || 0;
          const remBal = Math.max(0, totalFee - paidSoFar);
          const isTeacher = payTarget.schoolMeta?.role === 'teacher';
          const isPaidInFull = totalFee > 0 && remBal <= 0;
          const pq = payPickerSearch.trim().toLowerCase();
          const filteredPayRoster = pq
            ? activeTripPaymentParticipants.filter((p) => {
                const roleLabel = p.schoolMeta?.role === 'teacher' ? 'teacher staff' : 'student';
                return `${p.title} ${p.subtitle || ''} ${p.partyName || ''} ${p.partyPhone || ''} ${roleLabel}`
                  .toLowerCase()
                  .includes(pq);
              })
            : activeTripPaymentParticipants;

          return (
            <form onSubmit={handleRecordTripPayment} className="space-y-3">
              {activeTripPaymentParticipants.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                      Student or Staff *
                    </label>
                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                      {filteredPayRoster.length} of {activeTripPaymentParticipants.length}
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={payPickerSearch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPayPickerSearch(val);
                        const q = val.trim().toLowerCase();
                        const matches = q
                          ? activeTripPaymentParticipants.filter((p) => {
                              const roleLabel =
                                p.schoolMeta?.role === 'teacher' ? 'teacher staff' : 'student';
                              return `${p.title} ${p.subtitle || ''} ${p.partyName || ''} ${
                                p.partyPhone || ''
                              } ${roleLabel}`
                                .toLowerCase()
                                .includes(q);
                            })
                          : activeTripPaymentParticipants;
                        if (matches.length > 0 && !matches.some((p) => p.id === payTarget.id)) {
                          const first = matches[0];
                          const nextRem = Math.max(
                            0,
                            (Number(first.amount) || 0) - (Number(first.amountPaid) || 0)
                          );
                          setPayTarget(first);
                          setPayAmt(nextRem > 0 ? String(nextRem) : '');
                        }
                      }}
                      placeholder="Search student or staff name, class..."
                      className={`${schoolInputCls} pl-8 pr-8`}
                    />
                    {payPickerSearch && (
                      <button
                        type="button"
                        onClick={() => setPayPickerSearch('')}
                        className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="Clear participant search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    value={filteredPayRoster.some((p) => p.id === payTarget.id) ? payTarget.id : ''}
                    onChange={(e) => {
                      const next = activeTripPaymentParticipants.find(
                        (p) => p.id === e.target.value
                      );
                      if (next) {
                        const nextRem = Math.max(
                          0,
                          (Number(next.amount) || 0) - (Number(next.amountPaid) || 0)
                        );
                        setPayTarget(next);
                        setPayAmt(nextRem > 0 ? String(nextRem) : '');
                      }
                    }}
                    className={schoolInputCls}
                  >
                    {filteredPayRoster.length === 0 ? (
                      <option value="">-- No matching student or staff --</option>
                    ) : (
                      filteredPayRoster.map((p) => {
                        const pTotal = Number(p.amount) || 0;
                        const pPaid = Number(p.amountPaid) || 0;
                        const pBal = Math.max(0, pTotal - pPaid);
                        const pTeacher = p.schoolMeta?.role === 'teacher';
                        const statusText =
                          pTotal <= 0
                            ? pTeacher
                              ? 'Staff · No fee set'
                              : 'Sponsored · No fee'
                            : pBal > 0
                            ? `Bal: ${formatCurrency(pBal, currency)}`
                            : 'Paid Full';
                        return (
                          <option key={p.id} value={p.id}>
                            {p.title} ({pTeacher ? 'Teacher / Staff' : p.subtitle || 'Student'}) —{' '}
                            {statusText}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span>
                  {totalFee > 0 ? 'Fee:' : isTeacher ? 'Role:' : 'Fee:'}{' '}
                  <strong>
                    {totalFee > 0
                      ? formatCurrency(totalFee, currency)
                      : isTeacher
                      ? 'Staff'
                      : 'Sponsored'}
                  </strong>
                </span>
                <span>
                  Paid:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(paidSoFar, currency)}
                  </strong>
                </span>
                <span>
                  Balance:{' '}
                  <strong
                    className={
                      remBal > 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'
                    }
                  >
                    {formatCurrency(remBal, currency)}
                  </strong>
                </span>
              </div>

              {isPaidInFull ? (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-[#0E6A33] dark:text-emerald-300">
                  {payTarget.title} has already paid the full trip fee.
                </div>
              ) : (
                <>
                  {totalFee <= 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      No fixed fee is assigned to this {isTeacher ? 'staff member' : 'student'}. Enter
                      an amount below to record a trip contribution or payment.
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className={schoolLabelCls}>Amount ({currency}) *</label>
                      <input
                        type="number"
                        min={1}
                        max={totalFee > 0 ? remBal : undefined}
                        value={payAmt}
                        onChange={(e) => setPayAmt(e.target.value)}
                        placeholder="0"
                        className={schoolInputCls}
                        required
                      />
                    </div>
                    <div>
                      <label className={schoolLabelCls}>Date</label>
                      <input
                        type="date"
                        value={payDate}
                        onChange={(e) => setPayDate(e.target.value)}
                        className={schoolInputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={schoolLabelCls}>Payment Method</label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                      className={schoolInputCls}
                    >
                      {SCHOOL_PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPayOpen(false);
                    setPayTarget(null);
                  }}
                  className={`${schoolSecondaryBtnCls} flex-1`}
                >
                  {isPaidInFull ? 'Close' : 'Cancel'}
                </button>
                {!isPaidInFull && (
                  <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
                    Save Payment
                  </button>
                )}
              </div>
            </form>
          );
        })()}
      </SchoolModal>

      {/* Log Trip Expense Modal */}
      <SchoolModal
        open={expOpen}
        title="Log Trip Expense"
        subtitle="Syncs automatically with Expenses & Cash Flow"
        onClose={() => setExpOpen(false)}
      >
        <form onSubmit={handleSaveTripExpense} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Trip *</label>
            <select
              value={expTripId || activeTrip?.id || ''}
              onChange={(e) => setExpTripId(e.target.value)}
              className={schoolInputCls}
              required
            >
              {trips.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.title} ({tr.subtitle})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Expense Item *</label>
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="e.g. Fuel for School Bus"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Category</label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className={schoolInputCls}
              >
                {TRIP_EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Amount ({currency}) *</label>
              <input
                type="number"
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Method</label>
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                className={schoolInputCls}
              >
                {SCHOOL_PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Receipt number, supplier or driver details"
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setExpOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Expense
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Printable Attendance & Consent Manifest */}
      <SchoolModal
        open={manifestOpen && Boolean(activeTrip)}
        title="Trip Attendance & Consent List"
        subtitle={activeTrip ? `${activeTrip.title} · ${activeTrip.subtitle}` : ''}
        maxWidthClass="max-w-2xl"
        allowPrint
        onClose={() => setManifestOpen(false)}
      >
        {activeTrip && (
          <div className="space-y-3">
            <div className="text-xs space-y-1 border-b border-slate-200 dark:border-slate-800 pb-2">
              <div className="font-black text-sm">{activeTrip.title}</div>
              <div className="text-slate-500">
                Destination: {activeTrip.subtitle} · Date: {activeTrip.date} · Transport:{' '}
                {activeTrip.schoolMeta?.transportDetails || '—'}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    <th className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-left">
                      #
                    </th>
                    <th className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-left">
                      Name
                    </th>
                    <th className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-left">
                      Role / Class
                    </th>
                    <th className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-left">
                      Guardian / Contact
                    </th>
                    <th className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-center">
                      Consent
                    </th>
                    <th className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-center">
                      Check
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeTripRoster.map((part, idx) => (
                    <tr key={part.id}>
                      <td className="border border-slate-300 dark:border-slate-700 px-2 py-1.5">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 font-bold">
                        {part.title}
                      </td>
                      <td className="border border-slate-300 dark:border-slate-700 px-2 py-1.5">
                        {part.schoolMeta?.role === 'teacher' ? 'Staff' : part.subtitle || 'Student'}
                      </td>
                      <td className="border border-slate-300 dark:border-slate-700 px-2 py-1.5">
                        {[part.partyName, part.partyPhone].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-center">
                        {part.schoolMeta?.consentStatus || 'Pending'}
                      </td>
                      <td className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-center">
                        {part.schoolMeta?.attendanceStatus || 'Registered'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className={schoolPrimaryBtnCls}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print List</span>
              </button>
            </div>
          </div>
        )}
      </SchoolModal>

      {/* Dedicated Multi-Item Trip Budget Page Modal */}
      <SchoolModal
        open={budgetOpen}
        title="Trip Budget Sheet"
        subtitle="Add all budget items needed and their prices on one page, save, or export for printing"
        maxWidthClass="max-w-2xl"
        allowPrint
        onClose={() => setBudgetOpen(false)}
      >
        {(() => {
          const targetTrip =
            trips.find((t) => t.id === (budgetTripId || activeTrip?.id)) || activeTrip;
          const draftValidItems = draftRowsToBudgetItems(budgetDraftRows);
          const draftTotal = calcBudgetItemsTotal(draftValidItems);
          const exportItems =
            draftValidItems.length > 0
              ? draftValidItems
              : normalizeBudgetItems(targetTrip?.schoolMeta?.budgetItems);

          return (
            <form onSubmit={handleSaveBudgetBuilder} className="space-y-3">
              {targetTrip && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end print:hidden">
                  <div>
                    <label className={schoolLabelCls}>Select Trip *</label>
                    <select
                      value={targetTrip.id}
                      onChange={(e) => {
                        const nextTrip = trips.find((t) => t.id === e.target.value);
                        if (nextTrip) {
                          setBudgetTripId(nextTrip.id);
                          const existing = normalizeBudgetItems(nextTrip.schoolMeta?.budgetItems);
                          setBudgetDraftRows(
                            existing.length > 0
                              ? existing.map((it) => ({
                                  id: it.id,
                                  title: it.title,
                                  qty: String(it.qty),
                                  unitPrice: String(it.unitPrice),
                                }))
                              : [makeBlankBudgetRow(), makeBlankBudgetRow(), makeBlankBudgetRow()]
                          );
                        }
                      }}
                      className={schoolInputCls}
                    >
                      {trips.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.title} — {tr.subtitle}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Total Budget ({draftValidItems.length}{' '}
                      {draftValidItems.length === 1 ? 'item' : 'items'})
                    </span>
                    <strong className="text-sm font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                      {formatCurrency(draftTotal, currency)}
                    </strong>
                  </div>
                </div>
              )}

              {/* Interactive multi-row budget sheet (screen) */}
              <div className="space-y-2 print:hidden">
                <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-1 text-[10px] font-bold uppercase text-slate-400">
                  <span className="sm:col-span-5">Item Needed *</span>
                  <span className="sm:col-span-2">Qty</span>
                  <span className="sm:col-span-3">Price ({currency}) *</span>
                  <span className="sm:col-span-2 text-right">Line Total</span>
                </div>

                <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-0.5">
                  {budgetDraftRows.map((row, idx) => {
                    const rowQty = Math.max(1, Number(row.qty) || 1);
                    const rowPrice = Math.max(0, Number(row.unitPrice) || 0);
                    const rowTotal = rowQty * rowPrice;
                    return (
                      <div
                        key={row.id}
                        className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-5 flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-400 w-5 shrink-0 tabular-nums">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) => {
                              const val = e.target.value;
                              setBudgetDraftRows((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, title: val } : r))
                              );
                            }}
                            placeholder="e.g. Bus Fuel, Park Entry, Lunch"
                            className={schoolInputCls}
                          />
                        </div>
                        <div className="grid grid-cols-2 sm:contents gap-2">
                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              min={1}
                              value={row.qty}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBudgetDraftRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, qty: val } : r))
                                );
                              }}
                              aria-label="Quantity"
                              className={schoolInputCls}
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <input
                              type="number"
                              min={0}
                              value={row.unitPrice}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBudgetDraftRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, unitPrice: val } : r))
                                );
                              }}
                              placeholder="0"
                              aria-label="Unit Price"
                              className={schoolInputCls}
                            />
                          </div>
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-1.5">
                          <span className="text-xs font-black text-slate-800 dark:text-slate-100 tabular-nums">
                            {formatCurrency(rowTotal, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setBudgetDraftRows((prev) =>
                                prev.length > 1
                                  ? prev.filter((r) => r.id !== row.id)
                                  : [makeBlankBudgetRow()]
                              )
                            }
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer shrink-0"
                            aria-label="Remove budget row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setBudgetDraftRows((prev) => [...prev, makeBlankBudgetRow()])}
                    className={schoolSecondaryBtnCls}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item Row</span>
                  </button>
                  <div className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                    Total Budget: {formatCurrency(draftTotal, currency)}
                  </div>
                </div>
              </div>

              {/* Clean formatted view when printing */}
              {targetTrip && (
                <div className="hidden print:block space-y-3">
                  <div className="border-b border-slate-300 pb-2">
                    <div className="text-base font-black">{targetTrip.title} — Trip Budget</div>
                    <div className="text-xs text-slate-600">
                      Destination: {targetTrip.subtitle} · Date: {targetTrip.date} · Term:{' '}
                      {targetTrip.schoolMeta?.termName || defaultTerm.name}
                    </div>
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 px-2 py-1.5 text-left">#</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">
                          Item Needed
                        </th>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">Qty</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">
                          Unit Price
                        </th>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exportItems.map((it, idx) => (
                        <tr key={it.id}>
                          <td className="border border-slate-300 px-2 py-1.5">{idx + 1}</td>
                          <td className="border border-slate-300 px-2 py-1.5 font-bold">
                            {it.title}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 text-right">
                            {it.qty}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 text-right">
                            {formatCurrency(it.unitPrice, currency)}
                          </td>
                          <td className="border border-slate-300 px-2 py-1.5 text-right font-bold">
                            {formatCurrency(it.total, currency)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-emerald-50 font-black">
                        <td
                          colSpan={4}
                          className="border border-slate-300 px-2 py-2 text-right uppercase"
                        >
                          Total Trip Budget
                        </td>
                        <td className="border border-slate-300 px-2 py-2 text-right">
                          {formatCurrency(calcBudgetItemsTotal(exportItems), currency)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {/* Export + Save Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 print:hidden">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!targetTrip || budgetExporting !== null}
                    onClick={() => targetTrip && handleDownloadBudgetPdf(targetTrip, exportItems)}
                    className={schoolSecondaryBtnCls}
                  >
                    <Download className="w-3.5 h-3.5 text-rose-600" />
                    <span>{budgetExporting === 'pdf' ? 'Saving PDF...' : 'Download PDF'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!targetTrip || budgetExporting !== null}
                    onClick={() => targetTrip && handleDownloadBudgetImage(targetTrip, exportItems)}
                    className={schoolSecondaryBtnCls}
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                    <span>{budgetExporting === 'image' ? 'Saving Image...' : 'Download Image'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className={schoolSecondaryBtnCls}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setBudgetOpen(false)}
                    className={schoolSecondaryBtnCls}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={schoolPrimaryBtnCls}>
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Budget</span>
                  </button>
                </div>
              </div>
            </form>
          );
        })()}
      </SchoolModal>

      {/* Plan/Edit Trip: 2-Option Add Budget Modal (Choose Existing or Create New) */}
      <SchoolModal
        open={planBudgetOpen}
        title="Add Trip Budget"
        subtitle={
          planBudgetMode === 'choose'
            ? 'Choose from an existing trip budget or create a new budget breakdown'
            : planBudgetMode === 'existing'
            ? 'Select a saved trip budget to copy into this trip'
            : 'Create a new itemized trip budget on one page'
        }
        maxWidthClass="max-w-2xl"
        allowPrint={planBudgetMode === 'new'}
        onClose={() => setPlanBudgetOpen(false)}
      >
        {(() => {
          const nowIso = new Date().toISOString();
          const draftTripSnapshot: SectorRecord = {
            id: editTrip?.id || 'draft_trip',
            businessType: 'school',
            sectionKey: SCHOOL_SECTION_KEYS.TP_TRIPS,
            title: tTitle.trim() || 'New School Trip',
            subtitle: tDestination.trim() || '—',
            category: tCategory,
            date: tDepDate || todayIsoDate(),
            dueOrExpiryDate: tRetDate || tDepDate || todayIsoDate(),
            amount: 0,
            createdAt: editTrip?.createdAt || nowIso,
            updatedAt: nowIso,
            schoolMeta: {
              termName:
                terms.find((t) => t.id === tTermId)?.name || defaultTerm.name,
              academicYear:
                terms.find((t) => t.id === tTermId)?.academicYear || defaultTerm.academicYear,
              transportDetails: tTransportDetails.trim() || '—',
            },
          };
          const newPlanValidItems = draftRowsToBudgetItems(planBudgetRows);
          const newPlanTotal = calcBudgetItemsTotal(newPlanValidItems);
          const pq = planBudgetSearch.trim().toLowerCase();
          const filteredExistingBudgets = pq
            ? existingBudgetSources.filter(({ trip: sTrip, items }) =>
                `${sTrip.title} ${sTrip.subtitle || ''} ${sTrip.category || ''} ${items
                  .map((i) => i.title)
                  .join(' ')}`
                  .toLowerCase()
                  .includes(pq)
              )
            : existingBudgetSources;

          return (
            <div className="space-y-3">
              {/* Two Option Chooser Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 print:hidden">
                <button
                  type="button"
                  onClick={() => setPlanBudgetMode('existing')}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                    planBudgetMode === 'existing'
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-[#0E6A33] ring-2 ring-emerald-500/25'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <ClipboardList className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>Choose Existing Budget</span>
                      <SchoolBadge label={`${existingBudgetSources.length}`} tone="emerald" />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      Reuse items and prices from a previous trip budget.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPlanBudgetMode('new')}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                    planBudgetMode === 'new'
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-[#0E6A33] ring-2 ring-emerald-500/25'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      Create New Budget
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      Enter all budget items and prices on one page.
                    </p>
                  </div>
                </button>
              </div>

              {planBudgetMode === 'choose' && (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Select one of the two options above to either reuse an existing trip budget or
                  create a new budget breakdown.
                </div>
              )}

              {/* Option 1: Choose from Existing Budget */}
              {planBudgetMode === 'existing' && (
                <div className="space-y-2.5 print:hidden">
                  {existingBudgetSources.length > 0 && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={planBudgetSearch}
                        onChange={(e) => setPlanBudgetSearch(e.target.value)}
                        placeholder="Search saved trip budget by trip or item..."
                        className={`${schoolInputCls} pl-8 pr-8`}
                      />
                      {planBudgetSearch && (
                        <button
                          type="button"
                          onClick={() => setPlanBudgetSearch('')}
                          className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                          aria-label="Clear search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {filteredExistingBudgets.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-5 text-center space-y-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {existingBudgetSources.length === 0
                          ? 'No existing trip budgets saved yet.'
                          : 'No existing budgets match your search.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPlanBudgetMode('new')}
                        className={schoolPrimaryBtnCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create New Budget Instead</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-0.5">
                      {filteredExistingBudgets.map((src) => (
                        <div
                          key={src.trip.id}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                                  {src.trip.title}
                                </span>
                                <SchoolBadge
                                  label={
                                    src.items.length > 0
                                      ? `${src.items.length} items`
                                      : 'Lump Sum'
                                  }
                                  tone="emerald"
                                />
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {src.trip.subtitle || '—'} · {src.trip.date}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <strong className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                                {formatCurrency(src.total, currency)}
                              </strong>
                              <button
                                type="button"
                                onClick={() => handleApplyExistingBudgetToPlan(src)}
                                className={schoolPrimaryBtnCls}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Use Budget</span>
                              </button>
                            </div>
                          </div>

                          {src.items.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {src.items.map((it) => (
                                <span
                                  key={it.id}
                                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums"
                                >
                                  {it.title} ({it.qty} × {formatCurrency(it.unitPrice, currency)})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Option 2: Create a New Budget */}
              {planBudgetMode === 'new' && (
                <>
                  <div className="space-y-2 print:hidden">
                    <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-1 text-[10px] font-bold uppercase text-slate-400">
                      <span className="sm:col-span-5">Item Needed *</span>
                      <span className="sm:col-span-2">Qty</span>
                      <span className="sm:col-span-3">Price ({currency}) *</span>
                      <span className="sm:col-span-2 text-right">Line Total</span>
                    </div>

                    <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-0.5">
                      {planBudgetRows.map((row, idx) => {
                        const rowQty = Math.max(1, Number(row.qty) || 1);
                        const rowPrice = Math.max(0, Number(row.unitPrice) || 0);
                        const rowTotal = rowQty * rowPrice;
                        return (
                          <div
                            key={row.id}
                            className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                          >
                            <div className="sm:col-span-5 flex items-center gap-1.5">
                              <span className="text-[11px] font-bold text-slate-400 w-5 shrink-0 tabular-nums">
                                {idx + 1}.
                              </span>
                              <input
                                type="text"
                                value={row.title}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPlanBudgetRows((prev) =>
                                    prev.map((r) => (r.id === row.id ? { ...r, title: val } : r))
                                  );
                                }}
                                placeholder="e.g. Bus Fuel, Park Entry, Lunch"
                                className={schoolInputCls}
                              />
                            </div>
                            <div className="grid grid-cols-2 sm:contents gap-2">
                              <div className="sm:col-span-2">
                                <input
                                  type="number"
                                  min={1}
                                  value={row.qty}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPlanBudgetRows((prev) =>
                                      prev.map((r) => (r.id === row.id ? { ...r, qty: val } : r))
                                    );
                                  }}
                                  aria-label="Quantity"
                                  className={schoolInputCls}
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <input
                                  type="number"
                                  min={0}
                                  value={row.unitPrice}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPlanBudgetRows((prev) =>
                                      prev.map((r) =>
                                        r.id === row.id ? { ...r, unitPrice: val } : r
                                      )
                                    );
                                  }}
                                  placeholder="0"
                                  aria-label="Unit Price"
                                  className={schoolInputCls}
                                />
                              </div>
                            </div>
                            <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-1.5">
                              <span className="text-xs font-black text-slate-800 dark:text-slate-100 tabular-nums">
                                {formatCurrency(rowTotal, currency)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPlanBudgetRows((prev) =>
                                    prev.length > 1
                                      ? prev.filter((r) => r.id !== row.id)
                                      : [makeBlankBudgetRow()]
                                  )
                                }
                                className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer shrink-0"
                                aria-label="Remove budget row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPlanBudgetRows((prev) => [...prev, makeBlankBudgetRow()])}
                        className={schoolSecondaryBtnCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Item Row</span>
                      </button>
                      <div className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                        Total Budget: {formatCurrency(newPlanTotal, currency)}
                      </div>
                    </div>
                  </div>

                  {/* Clean print view */}
                  <div className="hidden print:block space-y-3">
                    <div className="border-b border-slate-300 pb-2">
                      <div className="text-base font-black">
                        {draftTripSnapshot.title} — Trip Budget
                      </div>
                      <div className="text-xs text-slate-600">
                        Destination: {draftTripSnapshot.subtitle} · Date: {draftTripSnapshot.date}
                      </div>
                    </div>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-300 px-2 py-1.5 text-left">#</th>
                          <th className="border border-slate-300 px-2 py-1.5 text-left">
                            Item Needed
                          </th>
                          <th className="border border-slate-300 px-2 py-1.5 text-right">Qty</th>
                          <th className="border border-slate-300 px-2 py-1.5 text-right">
                            Unit Price
                          </th>
                          <th className="border border-slate-300 px-2 py-1.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {newPlanValidItems.map((it, idx) => (
                          <tr key={it.id}>
                            <td className="border border-slate-300 px-2 py-1.5">{idx + 1}</td>
                            <td className="border border-slate-300 px-2 py-1.5 font-bold">
                              {it.title}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-right">
                              {it.qty}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-right">
                              {formatCurrency(it.unitPrice, currency)}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 text-right font-bold">
                              {formatCurrency(it.total, currency)}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-emerald-50 font-black">
                          <td
                            colSpan={4}
                            className="border border-slate-300 px-2 py-2 text-right uppercase"
                          >
                            Total Trip Budget
                          </td>
                          <td className="border border-slate-300 px-2 py-2 text-right">
                            {formatCurrency(newPlanTotal, currency)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 print:hidden">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={newPlanValidItems.length === 0 || budgetExporting !== null}
                        onClick={() =>
                          handleDownloadBudgetPdf(draftTripSnapshot, newPlanValidItems)
                        }
                        className={schoolSecondaryBtnCls}
                      >
                        <Download className="w-3.5 h-3.5 text-rose-600" />
                        <span>{budgetExporting === 'pdf' ? 'Saving PDF...' : 'Download PDF'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={newPlanValidItems.length === 0 || budgetExporting !== null}
                        onClick={() =>
                          handleDownloadBudgetImage(draftTripSnapshot, newPlanValidItems)
                        }
                        className={schoolSecondaryBtnCls}
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                        <span>
                          {budgetExporting === 'image' ? 'Saving Image...' : 'Download Image'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={newPlanValidItems.length === 0}
                        onClick={() => window.print()}
                        className={schoolSecondaryBtnCls}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => setPlanBudgetOpen(false)}
                        className={schoolSecondaryBtnCls}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyNewPlanBudget}
                        className={schoolPrimaryBtnCls}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Budget</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {planBudgetMode !== 'new' && (
                <div className="flex justify-end pt-1 print:hidden">
                  <button
                    type="button"
                    onClick={() => setPlanBudgetOpen(false)}
                    className={schoolSecondaryBtnCls}
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Trip Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Trips',
            action: 'deleted',
            summary: `Deleted ${deleteTarget.label}`,
          });
          setDeleteTarget(null);
          showToast('Deleted.');
          reload();
        }}
      />
    </div>
  );
};
