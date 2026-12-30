import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  Plus,
  Search,
  Edit3,
  Trash2,
  Receipt as ReceiptIcon,
  FileText,
  Phone,
  Calendar,
  X,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { AdditionalFeeItem, BusinessProfile, PaymentMethod, SectorRecord } from '../types';
import { StorageService } from '../services/storage';
import { getBusinessTypeConfig, SectorTabSpec } from '../utils/businessTypeConfig';
import { CategoryPhotoIcon } from './CategoryPhotoIcon';
import { SetDefaultPageButton } from './SetDefaultPageButton';
import { t, formatNumber } from '../utils/i18n';
import { AdMobNativeAd } from './AdMobNativeAd';
import { ADMOB_UNITS } from '../services/admobService';
import { SchoolTermBar, useSchoolTerms, isDateInSchoolTerm } from './SchoolTermBar';
import { YearFilterBar, getYearFilterOptions, matchesYearFilter } from './YearFilterButton';
import { BodaBodaSection } from './BodaBodaSection';
import { SchoolClassesSection } from './SchoolClassesSection';
import { SchoolSubjectsSection } from './school/SchoolSubjectsSection';
import { normalizeClassName } from './school/schoolShared';
import { PharmacyBatchExpirySection } from './PharmacyBatchExpirySection';
import { PhoneInputField } from './PhoneInputField';

interface BusinessSectorWorkspaceScreenProps {
  business: BusinessProfile;
  initialSectionKey?: string;
  onNavigateHome: () => void;
  onCreateReceiptWithItem?: (item: {
    name: string;
    unitPrice: number;
    quantity: number;
    customerName?: string;
    customerPhone?: string;
  }) => void;
  onCreateInvoiceWithItem?: (item: {
    name: string;
    unitPrice: number;
    quantity: number;
    customerName?: string;
    customerPhone?: string;
  }) => void;
}

export const BusinessSectorWorkspaceScreen: React.FC<BusinessSectorWorkspaceScreenProps> = ({
  business,
  initialSectionKey,
  onNavigateHome,
  onCreateReceiptWithItem,
  onCreateInvoiceWithItem,
}) => {
  const lang = business?.language;
  const currency = business?.currency || 'UGX';
  const typeConfig = useMemo(() => getBusinessTypeConfig(business.businessType), [business.businessType]);
  const tabs = typeConfig.workspaceTabs;

  const [activeTabKey, setActiveTabKey] = useState<string>(() => {
    if (initialSectionKey && tabs.some((tb) => tb.key === initialSectionKey)) {
      return initialSectionKey;
    }
    return tabs[0]?.key || 'tasks';
  });

  useEffect(() => {
    if (initialSectionKey && tabs.some((tb) => tb.key === initialSectionKey)) {
      setActiveTabKey(initialSectionKey);
    }
  }, [initialSectionKey, tabs]);

  useEffect(() => {
    if (!tabs.some((tb) => tb.key === activeTabKey)) {
      setActiveTabKey(tabs[0]?.key || 'tasks');
    }
  }, [tabs, activeTabKey]);

  const activeSpec: SectorTabSpec = useMemo(
    () => tabs.find((tb) => tb.key === activeTabKey) || tabs[0],
    [tabs, activeTabKey]
  );

  const [records, setRecords] = useState<SectorRecord[]>(() =>
    StorageService.getSectorRecords(typeConfig.id)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>(() => localStorage.getItem('brivu_global_year') || 'all');

  const handleYearChange = (yr: string) => {
    setYearFilter(yr);
    localStorage.setItem('brivu_global_year', yr);
    window.dispatchEvent(new CustomEvent('brivu_global_year_changed', { detail: { year: yr } }));
  };

  useEffect(() => {
    const handleGlobalYear = (e: any) => {
      const yr = e?.detail?.year || localStorage.getItem('brivu_global_year') || 'all';
      setYearFilter(yr);
    };
    window.addEventListener('brivu_global_year_changed', handleGlobalYear);
    return () => window.removeEventListener('brivu_global_year_changed', handleGlobalYear);
  }, []);

  // Form modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SectorRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SectorRecord | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [expandedRecordIds, setExpandedRecordIds] = useState<Record<string, boolean>>({});

  const toggleRecordExpand = (id: string) => {
    setExpandedRecordIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const [formTitle, setFormTitle] = useState('');
  const [formSubtitle, setFormSubtitle] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formPartyName, setFormPartyName] = useState('');
  const [formPartyPhone, setFormPartyPhone] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formAmountPaid, setFormAmountPaid] = useState('');
  const [formPaymentMethod, setFormPaymentMethod] = useState<PaymentMethod>('Cash');
  const [formAdditionalFees, setFormAdditionalFees] = useState<Array<{ id: string; label: string; amount: string }>>([]);
  const [formQuantity, setFormQuantity] = useState('');
  const [formUnit, setFormUnit] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formDueDate, setFormDueDate] = useState('');
  const [formStatus, setFormStatus] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const isSchoolSector = typeConfig.id === 'school';
  const isSchoolStudentSection = isSchoolSector && activeSpec.key === 'students';
  const { terms: schoolTerms, activeTerm: activeSchoolTerm, setActiveTerm: setActiveSchoolTerm } = useSchoolTerms();
  const ADDITIONAL_FEE_PRESETS = ['Registration', 'Admission', 'Uniform Fee', 'Exam Fee', 'Development'];

  const addAdditionalFeeRow = (presetLabel = '') => {
    setFormAdditionalFees((prev) => [
      ...prev,
      {
        id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: presetLabel,
        amount: '',
      },
    ]);
  };

  const applyAdditionalFeePreset = (preset: string) => {
    setFormAdditionalFees((prev) => {
      const emptyIdx = prev.findIndex((item) => !item.label.trim());
      if (emptyIdx !== -1) {
        return prev.map((item, idx) => (idx === emptyIdx ? { ...item, label: preset } : item));
      }
      return [
        ...prev,
        {
          id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: preset,
          amount: '',
        },
      ];
    });
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  };

  useEffect(() => {
    const syncRecords = () => {
      setRecords(StorageService.getSectorRecords(typeConfig.id));
    };
    syncRecords();
    window.addEventListener('brivu_data_refreshed', syncRecords);
    window.addEventListener('storage', syncRecords);
    return () => {
      window.removeEventListener('brivu_data_refreshed', syncRecords);
      window.removeEventListener('storage', syncRecords);
    };
  }, [typeConfig.id]);

  const allTabRecords = useMemo(
    () => records.filter((r) => r.sectionKey === activeSpec.key),
    [records, activeSpec.key]
  );

  const isBodaBodaSection = typeConfig.id === 'transport-logistics' && activeSpec.key === 'bodaboda';
  const isSchoolClassesSection = isSchoolSector && activeSpec.key === 'notices';
  const isSchoolSubjectsSection = isSchoolSector && activeSpec.key === 'subjects';
  const isPharmacyBatchesSection = typeConfig.id === 'pharmacy-drug-shop' && activeSpec.key === 'batches';

  const schoolClassRecords = useMemo(
    () => (isSchoolSector ? records.filter((r) => r.sectionKey === 'notices') : []),
    [isSchoolSector, records]
  );
  const schoolClassOptions = useMemo(
    () =>
      schoolClassRecords
        .map((c) => normalizeClassName(c))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [schoolClassRecords]
  );

  const availableYears = useMemo(
    () =>
      getYearFilterOptions([
        ...allTabRecords.map((r) => r.date || r.createdAt),
        ...allTabRecords.flatMap((r) => (r.bodaLogs || []).map((l) => l.date)),
        ...allTabRecords.flatMap((r) => (r.teacherLessonLogs || []).map((l) => l.date)),
      ]),
    [allTabRecords]
  );

  const tabRecords = useMemo(() => {
    return allTabRecords.filter((r) => {
      if (isSchoolSector && activeSchoolTerm !== 'all') {
        if (isSchoolClassesSection) {
          return true;
        }
        if (isSchoolStudentSection) {
          const enrolledIds = Array.isArray(r.schoolMeta?.enrolledTermIds)
            ? (r.schoolMeta?.enrolledTermIds as string[])
            : [];
          const enrollmentStatus = String(r.schoolMeta?.enrollmentStatus || 'Active');
          if (enrolledIds.length > 0) {
            if (!enrolledIds.includes(activeSchoolTerm) && r.schoolMeta?.currentTermId !== activeSchoolTerm) {
              return false;
            }
          } else {
            if (enrollmentStatus === 'Graduated' || enrollmentStatus === 'Inactive' || enrollmentStatus === 'Withdrawn') {
              return false;
            }
            const dateMatch = isDateInSchoolTerm(r.date || r.createdAt?.slice(0, 10), activeSchoolTerm, schoolTerms);
            if (!dateMatch) return false;
          }
        } else {
          const classTermMatch = isDateInSchoolTerm(r.date || r.createdAt?.slice(0, 10), activeSchoolTerm, schoolTerms);
          if (!classTermMatch) {
            return false;
          }
        }
      }
      if (yearFilter !== 'all') {
        const recMatches = matchesYearFilter(yearFilter, r.date, r.createdAt);
        const bodaLogMatches =
          isBodaBodaSection &&
          Array.isArray(r.bodaLogs) &&
          r.bodaLogs.some((l) => matchesYearFilter(yearFilter, l.date, l.createdAt));
        const teacherLogMatches =
          isSchoolClassesSection &&
          Array.isArray(r.teacherLessonLogs) &&
          r.teacherLessonLogs.some((l) => matchesYearFilter(yearFilter, l.date, l.createdAt));
        if (!recMatches && !bodaLogMatches && !teacherLogMatches) return false;
      }
      return true;
    });
  }, [allTabRecords, isSchoolSector, isSchoolStudentSection, isBodaBodaSection, isSchoolClassesSection, activeSchoolTerm, schoolTerms, yearFilter]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tabRecords.filter((rec) => {
      if (statusFilter !== 'ALL' && (rec.status || '') !== statusFilter) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        (rec.subtitle || '').toLowerCase().includes(q) ||
        (rec.codeOrRef || '').toLowerCase().includes(q) ||
        (rec.partyName || '').toLowerCase().includes(q) ||
        (rec.category || '').toLowerCase().includes(q) ||
        (rec.notes || '').toLowerCase().includes(q)
      );
    });
  }, [tabRecords, searchQuery, statusFilter]);

  const summaryStats = useMemo(() => {
    const totalCount = tabRecords.length;
    const totalAmount = tabRecords.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
    const totalPaid = tabRecords.reduce((acc, r) => acc + (Number(r.amountPaid) || 0), 0);
    const balance = Math.max(0, totalAmount - totalPaid);
    return { totalCount, totalAmount, totalPaid, balance };
  }, [tabRecords]);

  const openCreateModal = () => {
    const today = new Date().toISOString().split('T')[0];
    setEditingRecord(null);
    setFormTitle('');
    setFormSubtitle('');
    setFormCode('');
    setFormCategory(activeSpec.categoryOptions?.[0] || '');
    setFormPartyName('');
    setFormPartyPhone('');
    setFormAmount('');
    setFormAmountPaid('');
    setFormPaymentMethod('Cash');
    setFormAdditionalFees([]);
    setFormQuantity('');
    setFormUnit(activeSpec.unitPlaceholder || '');
    setFormDate(today);
    setFormDueDate('');
    setFormStatus(activeSpec.statusOptions[0] || 'Active');
    setFormNotes('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (rec: SectorRecord) => {
    const existingExtras = (rec.additionalFees || []).map((f) => ({
      id: f.id,
      label: f.label,
      amount: String(f.amount || ''),
    }));
    const existingExtrasSum = (rec.additionalFees || []).reduce(
      (sum, f) => sum + (Number(f.amount) || 0),
      0
    );
    const baseAmount =
      rec.amount !== undefined ? Math.max(0, (Number(rec.amount) || 0) - existingExtrasSum) : undefined;

    setEditingRecord(rec);
    setFormTitle(rec.title || '');
    setFormSubtitle(rec.subtitle || '');
    setFormCode(rec.codeOrRef || '');
    setFormCategory(rec.category || activeSpec.categoryOptions?.[0] || '');
    setFormPartyName(rec.partyName || '');
    setFormPartyPhone(rec.partyPhone || '');
    setFormAmount(baseAmount !== undefined ? String(baseAmount) : '');
    setFormAmountPaid(rec.amountPaid !== undefined ? String(rec.amountPaid) : '');
    setFormPaymentMethod(rec.paymentMethod || 'Cash');
    setFormAdditionalFees(existingExtras);
    setFormQuantity(rec.quantity !== undefined ? String(rec.quantity) : '');
    setFormUnit(rec.unit || '');
    setFormDate(rec.date || '');
    setFormDueDate(rec.dueOrExpiryDate || '');
    setFormStatus(rec.status || activeSpec.statusOptions[0] || 'Active');
    setFormNotes(rec.notes || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError(`Please enter ${activeSpec.titleLabel.toLowerCase()}.`);
      return;
    }
    if (isSchoolStudentSection) {
      if (schoolClassOptions.length === 0) {
        setFormError('Please first create a class in Classes & Teachers, then come back and choose this student\'s class here.');
        return;
      }
      if (!formSubtitle.trim()) {
        setFormError('Please select a class for this student.');
        return;
      }
    }

    const validAdditionalFees: AdditionalFeeItem[] = isSchoolStudentSection
      ? formAdditionalFees
          .map((f) => ({
            id: f.id,
            label: f.label.trim() || 'Additional Fee',
            amount: Math.max(0, Number(f.amount) || 0),
          }))
          .filter((f) => f.amount > 0)
      : [];
    const additionalTotal = validAdditionalFees.reduce((sum, f) => sum + f.amount, 0);
    const baseAmount = formAmount !== '' ? Math.max(0, Number(formAmount) || 0) : 0;
    const combinedAmount =
      formAmount !== '' || additionalTotal > 0 ? baseAmount + additionalTotal : undefined;

    const now = new Date().toISOString();
    const nextRecord: SectorRecord = {
      id: editingRecord?.id || `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      businessType: typeConfig.id,
      sectionKey: activeSpec.key,
      title: formTitle.trim(),
      subtitle: formSubtitle.trim() || undefined,
      codeOrRef: formCode.trim() || undefined,
      category: formCategory.trim() || undefined,
      partyName: formPartyName.trim() || undefined,
      partyPhone: formPartyPhone.trim() || undefined,
      amount: combinedAmount,
      amountPaid: formAmountPaid !== '' ? Math.max(0, Number(formAmountPaid) || 0) : undefined,
      paymentMethod: formAmountPaid !== '' ? formPaymentMethod : undefined,
      additionalFees: validAdditionalFees.length > 0 ? validAdditionalFees : undefined,
      quantity: formQuantity !== '' ? Math.max(0, Number(formQuantity) || 0) : undefined,
      unit: formUnit.trim() || undefined,
      date: formDate || undefined,
      dueOrExpiryDate: formDueDate || undefined,
      status: formStatus || activeSpec.statusOptions[0],
      notes: formNotes.trim() || undefined,
      createdAt: editingRecord?.createdAt || now,
      updatedAt: now,
    };

    StorageService.saveSectorRecord(nextRecord);
    if (isSchoolStudentSection && (nextRecord.partyName || nextRecord.partyPhone)) {
      StorageService.syncStudentParentToCustomers({
        studentName: nextRecord.title,
        studentClass: nextRecord.subtitle,
        parentName: nextRecord.partyName,
        parentPhone: nextRecord.partyPhone,
      });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    setRecords(StorageService.getSectorRecords(typeConfig.id));
    setIsModalOpen(false);
    showToast(`${activeSpec.singularLabel} ${editingRecord ? 'updated' : 'added'}`);
  };

  const canDeleteSectorRecords = StorageService.canAdminDelete();

  const handleConfirmDelete = () => {
    if (!pendingDelete || !StorageService.canAdminDelete()) {
      setPendingDelete(null);
      return;
    }
    StorageService.deleteSectorRecord(pendingDelete.id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    setRecords(StorageService.getSectorRecords(typeConfig.id));
    setPendingDelete(null);
    showToast(`${activeSpec.singularLabel} removed`);
  };

  const handleBillAction = (rec: SectorRecord, mode: 'receipt' | 'invoice') => {
    const qty = rec.quantity && rec.quantity > 0 ? rec.quantity : 1;
    const rawAmount = Number(rec.amount) || 0;
    const unitPrice = qty > 1 && rawAmount > 0 ? Math.round((rawAmount / qty) * 100) / 100 : rawAmount;
    const itemName = rec.subtitle ? `${rec.title} (${rec.subtitle})` : rec.title;
    const payload = {
      name: itemName,
      unitPrice,
      quantity: qty,
      customerName: rec.partyName,
      customerPhone: rec.partyPhone,
    };
    if (mode === 'receipt' && onCreateReceiptWithItem) {
      onCreateReceiptWithItem(payload);
    } else if (mode === 'invoice' && onCreateInvoiceWithItem) {
      onCreateInvoiceWithItem(payload);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9F7] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-36 sm:pb-40 flex flex-col transition-colors">
      {/* Toast Notification */}
      {toastMsg &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[99999] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold shadow-xl border border-emerald-500/40 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>,
          document.body
        )}

      {/* STICKY HEADER BAR */}
      <div className="sticky top-0 z-30 bg-[#F7F9F7]/95 dark:bg-slate-950/95 backdrop-blur-md pt-3 pb-3 px-4 border-b border-slate-200/60 dark:border-slate-800/70">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              id="btn-sector-workspace-back"
              type="button"
              onClick={onNavigateHome}
              className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs text-slate-800 dark:text-slate-100 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition shrink-0 cursor-pointer"
              title={t('home', lang)}
              aria-label={t('home', lang)}
            >
              <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
            </button>

            <CategoryPhotoIcon
              kind={isSchoolSubjectsSection ? 'subjects' : typeConfig.workspaceIconKind}
              className="w-10 h-10 rounded-xl shrink-0"
              alt={isSchoolSubjectsSection ? 'Subjects' : typeConfig.workspaceTitle}
            />

            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-none truncate">
                {isSchoolSubjectsSection ? 'Subjects' : typeConfig.workspaceTitle}
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                {isSchoolSubjectsSection
                  ? 'Central subjects for classes, teachers, marks & exams'
                  : typeConfig.workspaceSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <SetDefaultPageButton
              variant="light"
              compact
              config={{
                screen: 'sector-workspace',
                label: isSchoolSubjectsSection ? 'Subjects' : typeConfig.workspaceTitle,
              }}
            />
            <button
              id="btn-sector-workspace-home"
              type="button"
              onClick={onNavigateHome}
              className="h-9 px-4 rounded-full bg-[#EAF6EC] dark:bg-emerald-950/80 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/80 text-[#0E6A33] dark:text-emerald-300 text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer"
            >
              {t('home', lang)}
            </button>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="max-w-xl mx-auto w-full px-4 pt-4 space-y-4 animate-fadeIn">
        {/* Sector Sub-Tabs (when sector has 2+ tools, hidden on standalone Boda Boda & School Students/Subjects pages) */}
        {tabs.length > 1 && !isBodaBodaSection && !isSchoolSector && (
          <div className="p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl flex items-center gap-1 border border-slate-200/80 dark:border-slate-700/80">
            {tabs.map((tb) => {
              const active = tb.key === activeSpec.key;
              return (
                <button
                  key={tb.key}
                  type="button"
                  onClick={() => {
                    setActiveTabKey(tb.key);
                    setStatusFilter('ALL');
                    setSearchQuery('');
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition whitespace-nowrap cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tb.label}
                </button>
              );
            })}
          </div>
        )}

        {/* School Terms Filter & Setup Bar */}
        {isSchoolSector && !isSchoolSubjectsSection && (
          <SchoolTermBar
            terms={schoolTerms}
            activeTerm={activeSchoolTerm}
            onSelectTerm={setActiveSchoolTerm}
          />
        )}

        {/* Year Filter Bar (All Businesses & Sections) */}
        {!isSchoolSubjectsSection && (
          <YearFilterBar
            id="sector-year-filter"
            selectedYear={yearFilter}
            years={availableYears}
            onChange={handleYearChange}
          />
        )}

        {isBodaBodaSection ? (
          <BodaBodaSection
            records={tabRecords}
            allTabRecords={allTabRecords}
            yearFilter={yearFilter}
            onResetYearFilter={() => handleYearChange('all')}
            currency={currency}
            lang={lang}
            onRecordsChanged={() => setRecords(StorageService.getSectorRecords(typeConfig.id))}
            showToast={showToast}
          />
        ) : isSchoolClassesSection ? (
          <SchoolClassesSection
            records={tabRecords}
            allTabRecords={allTabRecords}
            yearFilter={yearFilter}
            onResetYearFilter={() => handleYearChange('all')}
            activeSchoolTerm={activeSchoolTerm}
            schoolTerms={schoolTerms}
            onRecordsChanged={() => setRecords(StorageService.getSectorRecords(typeConfig.id))}
            showToast={showToast}
          />
        ) : isSchoolSubjectsSection ? (
          <SchoolSubjectsSection
            onRecordsChanged={() => setRecords(StorageService.getSectorRecords(typeConfig.id))}
            showToast={showToast}
          />
        ) : isPharmacyBatchesSection ? (
          <PharmacyBatchExpirySection
            records={allTabRecords}
            currency={currency}
            yearFilter={yearFilter}
            onRecordsChanged={() => setRecords(StorageService.getSectorRecords(typeConfig.id))}
            showToast={showToast}
          />
        ) : (
          <>
        {/* Top Summary Strip + Primary Add Action */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {typeConfig.label} · {activeSpec.label}
              </div>
              <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {summaryStats.totalCount} {summaryStats.totalCount === 1 ? activeSpec.singularLabel : `${activeSpec.singularLabel}s`}
              </div>
            </div>

            <button
              id="btn-sector-add-record"
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs active:scale-95 transition cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add {activeSpec.singularLabel}</span>
            </button>
          </div>

          {(summaryStats.totalAmount > 0 || summaryStats.totalPaid > 0) && (
            <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Total Value</div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {currency} {formatNumber(summaryStats.totalAmount, lang)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Paid</div>
                <div className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {currency} {formatNumber(summaryStats.totalPaid, lang)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Balance</div>
                <div className="text-xs sm:text-sm font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {currency} {formatNumber(summaryStats.balance, lang)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Search & Status Filters */}
        {tabRecords.length > 0 && (
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${activeSpec.label.toLowerCase()}...`}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {['ALL', ...activeSpec.statusOptions].map((st) => {
                const isActive = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                      isActive
                        ? 'bg-[#0E6A33] text-white shadow-2xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Records List or Empty State */}
        {filteredRecords.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF6EC] dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CategoryPhotoIcon
                kind={typeConfig.workspaceIconKind}
                className="w-10 h-10"
                alt={activeSpec.label}
              />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {allTabRecords.length === 0
                  ? activeSpec.emptyTitle
                  : tabRecords.length === 0
                  ? yearFilter !== 'all'
                    ? `No Records in ${yearFilter}`
                    : 'No Records in Selected Term'
                  : 'No Matching Records'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                {allTabRecords.length === 0
                  ? activeSpec.emptyDescription
                  : tabRecords.length === 0
                  ? yearFilter !== 'all'
                    ? `No ${activeSpec.label.toLowerCase()} recorded for ${yearFilter}.`
                    : 'Try switching to All Terms or adjusting your term dates.'
                  : 'Try clearing your search or status filter.'}
              </p>
            </div>
            {allTabRecords.length === 0 ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-bold text-xs shadow-xs active:scale-95 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add First {activeSpec.singularLabel}</span>
              </button>
            ) : tabRecords.length === 0 && yearFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => setYearFilter('all')}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Show All Years</span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredRecords.map((rec) => {
              const amount = Number(rec.amount) || 0;
              const paid = Number(rec.amountPaid) || 0;
              const balance = Math.max(0, amount - paid);
              const isAlertStatus =
                rec.status === 'Expired' ||
                rec.status === 'Expiring Soon' ||
                rec.status === 'Low Stock' ||
                rec.status === 'Out of Stock' ||
                rec.status === 'Cancelled';
              const isExpanded = Boolean(expandedRecordIds[rec.id]);

              return (
                <div
                  key={rec.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
                >
                  {/* Compact Top Header (Always Visible - Tap to Open Full Details) */}
                  <button
                    type="button"
                    onClick={() => toggleRecordExpand(rec.id)}
                    aria-expanded={isExpanded}
                    className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug truncate">
                          {rec.title}
                        </h3>
                        {rec.subtitle && (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            · {rec.subtitle}
                          </span>
                        )}
                      </div>
                      {rec.status && (
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                          <span
                            className={`font-bold ${
                              isAlertStatus
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[#0E6A33] dark:text-emerald-400'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {amount > 0 && (
                        <div className="text-right">
                          <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums">
                            {currency} {formatNumber(amount, lang)}
                          </div>
                          {activeSpec.amountPaidLabel && (
                            <div className="text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                              {balance > 0
                                ? `Bal: ${currency} ${formatNumber(balance, lang)}`
                                : 'Settled'}
                            </div>
                          )}
                        </div>
                      )}
                      <span className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </div>
                  </button>

                  {/* Expandable Full Details & Actions */}
                  {isExpanded && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5 animate-fadeIn">
                      {(rec.codeOrRef || rec.category || rec.partyName || rec.quantity !== undefined) && (
                        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {rec.codeOrRef && (
                            <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                              ID: {rec.codeOrRef}
                            </span>
                          )}
                          {rec.category && (
                            <span>· {rec.category}</span>
                          )}
                          {rec.partyName && (
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              · {rec.partyName}
                            </span>
                          )}
                          {rec.quantity !== undefined && (
                            <span className="tabular-nums font-semibold">
                              · {rec.quantity} {rec.unit || 'units'}
                            </span>
                          )}
                        </div>
                      )}

                      {(rec.date || rec.dueOrExpiryDate || rec.partyPhone || rec.notes) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                          <div className="flex items-center flex-wrap gap-x-4 gap-y-1">
                            {rec.date && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                <span>{activeSpec.dateLabel || 'Date'}: {rec.date}</span>
                              </span>
                            )}
                            {rec.dueOrExpiryDate && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3 h-3 text-amber-500" />
                                <span>{activeSpec.dueDateLabel || 'Due / Expiry'}: {rec.dueOrExpiryDate}</span>
                              </span>
                            )}
                            {rec.partyPhone && (
                              <a
                                href={`tel:${rec.partyPhone}`}
                                className="inline-flex items-center gap-1 font-semibold text-[#0E6A33] dark:text-emerald-400 hover:underline"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{rec.partyPhone}</span>
                              </a>
                            )}
                          </div>
                          {rec.additionalFees && rec.additionalFees.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {rec.additionalFees.map((extra) => (
                                <span
                                  key={extra.id}
                                  className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-[10px] font-bold text-[#0E6A33] dark:text-emerald-300 tabular-nums"
                                >
                                  {extra.label}: {currency} {formatNumber(extra.amount, lang)}
                                </span>
                              ))}
                            </div>
                          )}
                          {rec.notes && (
                            <p className="text-slate-600 dark:text-slate-300 leading-snug">
                              {rec.notes}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Row Actions */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {activeSpec.allowBilling && onCreateReceiptWithItem && (
                            <button
                              type="button"
                              onClick={() => handleBillAction(rec, 'receipt')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#EAF6EC] dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-300 text-[11px] font-bold hover:bg-[#DCF0DF] flex items-center gap-1 transition cursor-pointer"
                            >
                              <ReceiptIcon className="w-3 h-3" />
                              <span>Receipt</span>
                            </button>
                          )}
                          {activeSpec.allowBilling && onCreateInvoiceWithItem && (
                            <button
                              type="button"
                              onClick={() => handleBillAction(rec, 'invoice')}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1 transition cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Invoice</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1 transition cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          {canDeleteSectorRecords && (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(rec)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-[11px] font-bold hover:bg-rose-100 flex items-center gap-1 transition cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </>
        )}

        <div className="pt-2">
          <AdMobNativeAd
            context="home"
            variant="bottom"
            unitId={ADMOB_UNITS.NATIVE_ADVANCED}
          />
        </div>
      </div>

      {/* ADD / EDIT MODAL */}
      {isModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
            <form
              onSubmit={handleSaveRecord}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-auto"
            >
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {editingRecord ? `Edit ${activeSpec.singularLabel}` : `Add ${activeSpec.singularLabel}`}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {typeConfig.label} · {activeSpec.label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {activeSpec.titleLabel} *
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={activeSpec.titlePlaceholder}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    autoFocus
                  />
                </div>

                {activeSpec.subtitleLabel && (
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {activeSpec.subtitleLabel} {isSchoolStudentSection && <span className="text-rose-500">*</span>}
                    </label>
                    {isSchoolStudentSection ? (
                      schoolClassOptions.length === 0 ? (
                        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            Please first create the class in <strong>Classes &amp; Teachers</strong>, then come back and choose this student&apos;s class here.
                          </span>
                        </div>
                      ) : (
                        <select
                          value={formSubtitle}
                          onChange={(e) => {
                            setFormSubtitle(e.target.value);
                            if (formError) setFormError(null);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                          required
                        >
                          <option value="">Select class from list...</option>
                          {editingRecord &&
                            formSubtitle &&
                            !schoolClassOptions.some((c) => c.toLowerCase() === formSubtitle.trim().toLowerCase()) && (
                              <option value={formSubtitle}>{formSubtitle} (Legacy)</option>
                            )}
                          {schoolClassOptions.map((clsLabel) => (
                            <option key={clsLabel} value={clsLabel}>
                              {clsLabel}
                            </option>
                          ))}
                        </select>
                      )
                    ) : (
                      <input
                        type="text"
                        value={formSubtitle}
                        onChange={(e) => setFormSubtitle(e.target.value)}
                        placeholder={activeSpec.subtitlePlaceholder || ''}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeSpec.codeLabel && (
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        {activeSpec.codeLabel}
                      </label>
                      <input
                        type="text"
                        value={formCode}
                        onChange={(e) => setFormCode(e.target.value)}
                        placeholder={activeSpec.codePlaceholder || ''}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Status
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    >
                      {activeSpec.statusOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeSpec.categoryLabel && (
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {activeSpec.categoryLabel}
                    </label>
                    {activeSpec.categoryOptions && activeSpec.categoryOptions.length > 0 ? (
                      <select
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                      >
                        {activeSpec.categoryOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                        placeholder={activeSpec.categoryPlaceholder || `Enter ${activeSpec.categoryLabel.toLowerCase()}...`}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                      />
                    )}
                  </div>
                )}

                {(activeSpec.partyLabel || activeSpec.phoneLabel) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeSpec.partyLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.partyLabel}
                        </label>
                        <input
                          type="text"
                          value={formPartyName}
                          onChange={(e) => setFormPartyName(e.target.value)}
                          placeholder={activeSpec.partyPlaceholder || ''}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                    {activeSpec.phoneLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.phoneLabel}
                        </label>
                        <PhoneInputField
                          value={formPartyPhone}
                          onChange={setFormPartyPhone}
                          placeholder="e.g. 700 123456"
                        />
                      </div>
                    )}
                  </div>
                )}

                {(activeSpec.amountLabel || activeSpec.amountPaidLabel || activeSpec.quantityLabel) && (
                  <div className="grid grid-cols-2 gap-3">
                    {activeSpec.quantityLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.quantityLabel}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={formQuantity}
                          onChange={(e) => setFormQuantity(e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                    {activeSpec.unitLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.unitLabel}
                        </label>
                        <input
                          type="text"
                          value={formUnit}
                          onChange={(e) => setFormUnit(e.target.value)}
                          placeholder={activeSpec.unitPlaceholder || 'Units'}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                    {activeSpec.amountLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.amountLabel} ({currency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={formAmount}
                          onChange={(e) => setFormAmount(e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                    {activeSpec.amountPaidLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.amountPaidLabel} ({currency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={formAmountPaid}
                          onChange={(e) => setFormAmountPaid(e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                    {activeSpec.amountPaidLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Payment Method
                        </label>
                        <select
                          value={formPaymentMethod}
                          onChange={(e) => setFormPaymentMethod(e.target.value as PaymentMethod)}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="Cash">Cash</option>
                          <option value="Mobile Money">Mobile Money</option>
                          <option value="Momo Pay">Momo Pay</option>
                          <option value="Airtel Pay">Airtel Pay</option>
                          <option value="Bank">Bank</option>
                          <option value="Card">Card</option>
                          <option value="Check">Check</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {isSchoolStudentSection && (
                  <div className="space-y-2.5 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">
                        Other Fees (Registration, Admission, Uniform, etc.)
                      </span>
                      <button
                        id="btn-add-student-additional-fee"
                        type="button"
                        onClick={() => addAdditionalFeeRow()}
                        className="px-2.5 py-1.5 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/70 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/70 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1 transition active:scale-95 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Additional Fee</span>
                      </button>
                    </div>

                    {formAdditionalFees.length > 0 && (
                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ADDITIONAL_FEE_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => applyAdditionalFeePreset(preset)}
                              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-[#0E6A33] dark:hover:text-emerald-300 transition cursor-pointer"
                            >
                              + {preset}
                            </button>
                          ))}
                        </div>

                        <div className="space-y-2">
                          {formAdditionalFees.map((extra, idx) => (
                            <div key={extra.id} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={extra.label}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormAdditionalFees((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                                  );
                                }}
                                placeholder="e.g. Registration, Uniform"
                                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                              />
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={extra.amount}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormAdditionalFees((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, amount: val } : item))
                                  );
                                }}
                                placeholder={`0 (${currency})`}
                                className="w-28 sm:w-32 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-mono font-bold tabular-nums focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setFormAdditionalFees((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition shrink-0 cursor-pointer"
                                title="Remove additional fee"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        {(() => {
                          const tuition = Math.max(0, Number(formAmount) || 0);
                          const extrasSum = formAdditionalFees.reduce(
                            (sum, f) => sum + Math.max(0, Number(f.amount) || 0),
                            0
                          );
                          const total = tuition + extrasSum;
                          const paid = Math.max(0, Number(formAmountPaid) || 0);
                          const bal = Math.max(0, total - paid);
                          if (extrasSum <= 0 && tuition <= 0) return null;
                          return (
                            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-1 text-[11px]">
                              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                                <span>Tuition + Additional Fees</span>
                                <span className="font-mono font-semibold tabular-nums">
                                  {currency} {formatNumber(tuition, lang)} + {currency} {formatNumber(extrasSum, lang)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between font-extrabold text-slate-900 dark:text-white">
                                <span>Total School Fees</span>
                                <span className="font-mono text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                                  {currency} {formatNumber(total, lang)}
                                </span>
                              </div>
                              {formAmountPaid !== '' && (
                                <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 font-bold">
                                  <span>Remaining Balance</span>
                                  <span className="font-mono tabular-nums">
                                    {currency} {formatNumber(bal, lang)}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {(activeSpec.dateLabel || activeSpec.dueDateLabel) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeSpec.dateLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.dateLabel}
                        </label>
                        <input
                          type="date"
                          value={formDate}
                          onChange={(e) => setFormDate(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                    {activeSpec.dueDateLabel && (
                      <div>
                        <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                          {activeSpec.dueDateLabel}
                        </label>
                        <input
                          type="date"
                          value={formDueDate}
                          onChange={(e) => setFormDueDate(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder={activeSpec.notesPlaceholder || 'Additional details...'}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white resize-none focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-xs cursor-pointer"
                >
                  {editingRecord ? 'Save Changes' : `Save ${activeSpec.singularLabel}`}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* DELETE CONFIRM MODAL */}
      {pendingDelete &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Delete {activeSpec.singularLabel}?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Remove "{pendingDelete.title}" permanently?
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDelete(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
