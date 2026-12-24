import React, { useMemo, useState } from 'react';
import {
  Bus,
  CalendarRange,
  Check,
  CheckCircle2,
  ClipboardList,
  Compass,
  Edit3,
  FileCheck2,
  MapPin,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { PaymentMethod, SectorRecord } from '../../types';
import { StorageService } from '../../services/storage';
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
type ConsentStatus = 'Pending' | 'Signed' | 'Declined';
type TripAttendanceStatus = 'Registered' | 'Boarded' | 'Returned' | 'Absent';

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
  const vehicles = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.TR_VEHICLES), [tick]);

  const allTrips = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.TP_TRIPS), [tick]);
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
  const [tTeacherIds, setTTeacherIds] = useState<string[]>([]);
  const [tStatus, setTStatus] = useState<'Planned' | 'Ongoing' | 'Completed' | 'Cancelled'>(
    'Planned'
  );
  const [tTermId, setTTermId] = useState(defaultTerm.id);

  // Register Student / Class / Teacher modal
  const [regOpen, setRegOpen] = useState(false);
  const [regMode, setRegMode] = useState<'student' | 'class' | 'teacher'>('student');
  const [regStudentId, setRegStudentId] = useState('');
  const [regClassLabel, setRegClassLabel] = useState('');
  const [regStaffId, setRegStaffId] = useState('');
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
  const [payTarget, setPayTarget] = useState<SectorRecord | null>(null);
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

  // Printable Attendance & Consent Manifest Modal
  const [manifestOpen, setManifestOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const stats = useMemo(() => {
    const studentRegs = participants.filter((p) => p.schoolMeta?.role !== 'teacher');
    const consentsSigned = studentRegs.filter(
      (p) => p.schoolMeta?.consentStatus === 'Signed'
    ).length;
    const feesCollected = studentRegs.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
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
    setTCategory(tr?.category || TRIP_CATEGORIES[0]);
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
    setTBudget(String(tr?.amount ?? 0));
    setTTeacherIds(
      Array.isArray(tr?.schoolMeta?.teacherIds) ? tr.schoolMeta.teacherIds : []
    );
    setTStatus(
      (tr?.status as 'Planned' | 'Ongoing' | 'Completed' | 'Cancelled') || 'Planned'
    );
    setTTermId(tr?.schoolMeta?.termId || defaultTerm.id);
    setTripOpen(true);
  };

  const handleSaveTrip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim() || !tDestination.trim()) {
      showToast('Enter trip title and destination.');
      return;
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
    const budgetVal = Math.max(0, Number(tBudget) || 0);

    saveSchoolRecord(
      {
        id: tripId,
        sectionKey: SCHOOL_SECTION_KEYS.TP_TRIPS,
        title: tTitle.trim(),
        subtitle: tDestination.trim(),
        category: tCategory,
        amount: budgetVal,
        date: tDepDate || todayIsoDate(),
        dueOrExpiryDate: tRetDate || tDepDate || todayIsoDate(),
        partyName: teacherNames.join(', ') || undefined,
        status: tStatus,
        notes: tPurpose.trim() || undefined,
        schoolMeta: {
          purpose: tPurpose.trim(),
          transportMode: tTransportMode,
          vehicleId: bus?.id || '',
          transportDetails: transportSummary,
          driverInfo: driverSummary,
          feePerStudent: feeVal,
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
    method: PaymentMethod
  ): boolean => {
    const exists = allParticipants.some(
      (p) => p.schoolMeta?.tripId === trip.id && p.schoolMeta?.studentId === stu.id
    );
    if (exists) return false;

    const fee = Math.max(0, Number(trip.schoolMeta?.feePerStudent) || 0);
    const paid = Math.min(fee, Math.max(0, paidNow));
    const recId = makeSchoolRecordId('tppart');

    if (fee > 0) {
      syncSchoolFeeToFinance({
        sourceRefId: recId,
        categoryLabel: 'Trip Fee',
        studentName: stu.title,
        parentPhone: stu.partyPhone,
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
      partyName: stu.partyName,
      partyPhone: stu.partyPhone,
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
        consentGuardian: stu.partyName || '',
        consentPhone: stu.partyPhone || '',
        consentDate: consent === 'Signed' ? todayIsoDate() : '',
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
        regPayMethod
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
      const clsLower = regClassLabel.split('·')[0].trim().toLowerCase();
      const matchingStudents = students.filter((s) =>
        (s.subtitle || '').toLowerCase().includes(clsLower)
      );
      let added = 0;
      for (const stu of matchingStudents) {
        if (registerSingleStudent(stu, activeTrip, 'Pending', 0, 'Cash')) {
          added += 1;
        }
      }
      if (added === 0) {
        showToast('No new students from that class to add.');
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
    const rem = Math.max(0, total - prevPaid);
    const delta = Math.min(rem, Math.max(0, Number(payAmt) || 0));
    if (delta <= 0) {
      showToast('Enter a valid payment amount.');
      return;
    }
    const nextPaid = prevPaid + delta;
    syncSchoolFeeToFinance({
      sourceRefId: payTarget.id,
      categoryLabel: 'Trip Fee',
      studentName: payTarget.title,
      parentPhone: payTarget.partyPhone,
      itemLabel: payTarget.category || 'School Trip',
      totalAmount: total,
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
        amountPaid: nextPaid,
        status: nextPaid >= total ? 'Paid' : 'Partial',
      },
      {
        module: 'Trips',
        action: 'edited',
        summary: `Collected ${formatCurrency(delta, currency)} trip fee from ${payTarget.title}`,
      }
    );
    setPayTarget(null);
    setPayAmt('');
    showToast('Trip payment recorded & synced to Finance.');
    reload();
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
      `${p.title} ${p.subtitle || ''} ${p.partyName || ''}`.toLowerCase().includes(qLower)
    );
  }, [participants, activeTrip, qLower]);

  const activeTripFeeRoster = useMemo(
    () =>
      activeTripRoster.filter(
        (p) => p.schoolMeta?.role !== 'teacher' && (Number(p.amount) || 0) > 0
      ),
    [activeTripRoster]
  );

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
          {tab === 'trips' && adminPerms.add && (
            <button type="button" onClick={() => openTripModal()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>Plan New Trip</span>
            </button>
          )}
          {(tab === 'roster' || tab === 'payments') && activeTrip && adminPerms.add && (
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
                onClick={() => {
                  setRegMode('student');
                  setRegStudentId(students[0]?.id || '');
                  setRegClassLabel(classes[0] ? normalizeClassName(classes[0]) : '');
                  setRegStaffId(staff[0]?.id || '');
                  setRegOpen(true);
                }}
                className={schoolPrimaryBtnCls}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Participants</span>
              </button>
            </>
          )}
          {tab === 'expenses' && activeTrip && adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                setExpTripId(activeTrip.id);
                setExpOpen(true);
              }}
              className={schoolPrimaryBtnCls}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Trip Expense</span>
            </button>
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
            onChange={(e) => setSelectedTripId(e.target.value)}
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
              const signedCount = stuParts.filter(
                (p) => p.schoolMeta?.consentStatus === 'Signed'
              ).length;
              const boardedCount = tripParts.filter(
                (p) =>
                  p.schoolMeta?.attendanceStatus === 'Boarded' ||
                  p.schoolMeta?.attendanceStatus === 'Returned'
              ).length;
              const collectedAmt = stuParts.reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
              const spentAmt = tripExpenses
                .filter((e) => e.schoolMeta?.tripId === tr.id)
                .reduce((s, e) => s + (Number(e.amount) || 0), 0);
              const budgetAmt = Number(tr.amount) || 0;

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
                        Budget: <strong>{formatCurrency(budgetAmt, currency)}</strong> · Spent:{' '}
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
              onAction={() => {
                setRegMode('student');
                setRegStudentId(students[0]?.id || '');
                setRegClassLabel(classes[0] ? normalizeClassName(classes[0]) : '');
                setRegStaffId(staff[0]?.id || '');
                setRegOpen(true);
              }}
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
                            consent === 'Signed'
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
                        setPayTarget(part);
                        setPayAmt(String(bal));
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
          {activeTrip && (
            <div className={`${schoolCardCls} grid grid-cols-2 sm:grid-cols-4 gap-3 text-center`}>
              {(() => {
                const budget = Number(activeTrip.amount) || 0;
                const collected = participants
                  .filter(
                    (p) => p.schoolMeta?.tripId === activeTrip.id && p.schoolMeta?.role !== 'teacher'
                  )
                  .reduce((s, p) => s + (Number(p.amountPaid) || 0), 0);
                const spent = tripExpenses
                  .filter((e) => e.schoolMeta?.tripId === activeTrip.id)
                  .reduce((s, e) => s + (Number(e.amount) || 0), 0);
                const budgetRem = budget - spent;
                return (
                  <>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Trip Budget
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
                  </>
                );
              })()}
            </div>
          )}

          {activeTripExpenses.length === 0 ? (
            <SchoolEmptyState
              icon={ReceiptText}
              title="No Trip Expenses Recorded"
              description="Log transport, park entry tickets, meals, and accommodation expenses — all entries automatically sync to Briivu Expenses."
              actionLabel={activeTrip && adminPerms.add ? 'Log Trip Expense' : undefined}
              onAction={() => {
                if (activeTrip) setExpTripId(activeTrip.id);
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
              <label className={schoolLabelCls}>Trip Category</label>
              <select
                value={tCategory}
                onChange={(e) => setTCategory(e.target.value)}
                className={schoolInputCls}
              >
                {TRIP_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
              <label className={schoolLabelCls}>Estimated Trip Budget ({currency})</label>
              <input
                type="number"
                min={0}
                value={tBudget}
                onChange={(e) => setTBudget(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>

          {/* Supervising Teachers */}
          <div>
            <label className={schoolLabelCls}>
              Supervising Teachers / Staff ({tTeacherIds.length} selected)
            </label>
            {staff.length === 0 ? (
              <p className="text-[11px] text-slate-400">No active staff members registered yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {staff.map((w) => {
                  const selected = tTeacherIds.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() =>
                        setTTeacherIds((prev) =>
                          prev.includes(w.id) ? prev.filter((id) => id !== w.id) : [...prev, w.id]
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
                })}
              </div>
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
              <div>
                <label className={schoolLabelCls}>Student *</label>
                <select
                  value={regStudentId}
                  onChange={(e) => setRegStudentId(e.target.value)}
                  className={schoolInputCls}
                  required
                >
                  <option value="">-- Select student --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} {s.subtitle ? `(${s.subtitle})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className={schoolLabelCls}>Parent Consent</label>
                  <select
                    value={regConsent}
                    onChange={(e) => setRegConsent(e.target.value as ConsentStatus)}
                    className={schoolInputCls}
                  >
                    <option value="Pending">Pending</option>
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
            <div>
              <label className={schoolLabelCls}>Select Class to Register *</label>
              <select
                value={regClassLabel}
                onChange={(e) => setRegClassLabel(e.target.value)}
                className={schoolInputCls}
                required
              >
                <option value="">-- Select class --</option>
                {classes.map((c) => (
                  <option key={c.id} value={normalizeClassName(c)}>
                    {normalizeClassName(c)}
                  </option>
                ))}
              </select>
              <p className="text-[10.5px] text-slate-400 mt-1">
                Adds all students in that class with Pending consent and auto-billed trip fee.
              </p>
            </div>
          )}

          {regMode === 'teacher' && (
            <div>
              <label className={schoolLabelCls}>Teacher / Staff Member *</label>
              <select
                value={regStaffId}
                onChange={(e) => setRegStaffId(e.target.value)}
                className={schoolInputCls}
                required
              >
                <option value="">-- Select teacher/staff --</option>
                {staff.map((w) => (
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
        open={Boolean(payTarget)}
        title="Collect Trip Fee Payment"
        subtitle={payTarget ? `${payTarget.title} · ${payTarget.category}` : ''}
        onClose={() => setPayTarget(null)}
      >
        <form onSubmit={handleRecordTripPayment} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Amount ({currency}) *</label>
              <input
                type="number"
                min={1}
                value={payAmt}
                onChange={(e) => setPayAmt(e.target.value)}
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
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Payment
            </button>
          </div>
        </form>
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
