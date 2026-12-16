import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Phone,
  Calendar,
  X,
  Check,
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Bike,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { BodaBodaLogEntry, SectorRecord } from '../types';
import { StorageService } from '../services/storage';
import { formatNumber } from '../utils/i18n';
import { CategoryPhotoIcon } from './CategoryPhotoIcon';
import { matchesYearFilter } from './YearFilterButton';

interface BodaBodaSectionProps {
  records: SectorRecord[];
  allTabRecords: SectorRecord[];
  yearFilter: string;
  onResetYearFilter: () => void;
  currency: string;
  lang?: string;
  onRecordsChanged: () => void;
  showToast: (msg: string) => void;
}

type LogModalMode = 'payment' | 'missed' | 'repair' | 'mistake';
type ManageTabSection = 'overview' | 'payment' | 'missed' | 'repair' | 'mistake';

const STATUS_OPTIONS = ['Active', 'In Repair', 'Idle / Parked'] as const;

export const BodaBodaSection: React.FC<BodaBodaSectionProps> = ({
  records,
  allTabRecords,
  yearFilter,
  onResetYearFilter,
  currency,
  lang,
  onRecordsChanged,
  showToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [managingBikeId, setManagingBikeId] = useState<string | null>(null);
  const [manageTab, setManageTab] = useState<ManageTabSection>('overview');

  // Add / Edit Motorcycle Modal
  const [isBikeModalOpen, setIsBikeModalOpen] = useState(false);
  const [editingBike, setEditingBike] = useState<SectorRecord | null>(null);
  const [bikeName, setBikeName] = useState('');
  const [bikePlate, setBikePlate] = useState('');
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');
  const [payFrequency, setPayFrequency] = useState<'daily' | 'weekly'>('daily');
  const [expectedRate, setExpectedRate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [bikeStatus, setBikeStatus] = useState<string>('Active');
  const [bikeNotes, setBikeNotes] = useState('');
  const [bikeFormError, setBikeFormError] = useState<string | null>(null);

  // Quick Log Modal (Payment / Missed / Repair)
  const [logModalTarget, setLogModalTarget] = useState<{
    bike: SectorRecord;
    mode: LogModalMode;
  } | null>(null);
  const [logDate, setLogDate] = useState('');
  const [logAmount, setLogAmount] = useState('');
  const [logTitle, setLogTitle] = useState('');
  const [logNotes, setLogNotes] = useState('');
  const [logError, setLogError] = useState<string | null>(null);

  // Delete Bike Confirmation
  const [pendingDeleteBike, setPendingDeleteBike] = useState<SectorRecord | null>(null);

  const managingBike = useMemo(
    () =>
      managingBikeId
        ? records.find((r) => r.id === managingBikeId) ||
          allTabRecords.find((r) => r.id === managingBikeId) ||
          null
        : null,
    [managingBikeId, records, allTabRecords]
  );

  const openManagePage = (bikeId: string, initialTab: ManageTabSection = 'overview') => {
    setManagingBikeId(bikeId);
    setManageTab(initialTab);
  };

  const getBikeStats = (rec: SectorRecord) => {
    const rawLogs = Array.isArray(rec.bodaLogs) ? rec.bodaLogs : [];
    const logs =
      yearFilter !== 'all'
        ? rawLogs.filter((entry) => matchesYearFilter(yearFilter, entry.date, entry.createdAt))
        : rawLogs;
    let collected = 0;
    let paidCount = 0;
    let missedUnpaid = 0;
    let missedCount = 0;
    let repairTotal = 0;
    let repairCount = 0;
    let mistakeTotal = 0;
    let mistakeCount = 0;

    for (const entry of logs) {
      const amt = Number(entry.amount) || 0;
      if (entry.type === 'payment') {
        collected += amt;
        paidCount += 1;
      } else if (entry.type === 'missed') {
        if (entry.settled) {
          collected += amt;
          paidCount += 1;
        } else {
          missedUnpaid += amt;
          missedCount += 1;
        }
      } else if (entry.type === 'repair') {
        repairTotal += amt;
        repairCount += 1;
      } else if (entry.type === 'mistake') {
        mistakeCount += 1;
        if (!entry.settled) {
          mistakeTotal += amt;
        }
      }
    }

    return {
      logs,
      collected,
      paidCount,
      missedUnpaid,
      missedCount,
      repairTotal,
      repairCount,
      mistakeTotal,
      mistakeCount,
    };
  };

  const fleetSummary = useMemo(() => {
    const totalBikes = records.length;
    let activeBikes = 0;
    let totalCollected = 0;
    let totalMissed = 0;
    let totalMissedCount = 0;
    let totalRepairs = 0;
    let totalRepairCount = 0;
    let totalMistakes = 0;
    let totalMistakeCount = 0;

    for (const rec of records) {
      if ((rec.status || 'Active') === 'Active') activeBikes += 1;
      const st = getBikeStats(rec);
      totalCollected += st.collected;
      totalMissed += st.missedUnpaid;
      totalMissedCount += st.missedCount;
      totalRepairs += st.repairTotal;
      totalRepairCount += st.repairCount;
      totalMistakes += st.mistakeTotal;
      totalMistakeCount += st.mistakeCount;
    }

    return {
      totalBikes,
      activeBikes,
      totalCollected,
      totalMissed,
      totalMissedCount,
      totalRepairs,
      totalRepairCount,
      totalMistakes,
      totalMistakeCount,
      netBalance: totalCollected - totalRepairs - totalMistakes,
    };
  }, [records, yearFilter]);

  const filteredBikes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      const st = getBikeStats(rec);
      if (statusFilter === 'HAS_MISSED') {
        if (st.missedCount === 0) return false;
      } else if (statusFilter !== 'ALL' && (rec.status || 'Active') !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        (rec.codeOrRef || '').toLowerCase().includes(q) ||
        (rec.partyName || '').toLowerCase().includes(q) ||
        (rec.partyPhone || '').toLowerCase().includes(q) ||
        (rec.notes || '').toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

  const openCreateBikeModal = () => {
    const today = new Date().toISOString().split('T')[0];
    setEditingBike(null);
    setBikeName('');
    setBikePlate('');
    setRiderName('');
    setRiderPhone('');
    setPayFrequency('daily');
    setExpectedRate('');
    setStartDate(today);
    setBikeStatus('Active');
    setBikeNotes('');
    setBikeFormError(null);
    setIsBikeModalOpen(true);
  };

  const openEditBikeModal = (rec: SectorRecord) => {
    setEditingBike(rec);
    setBikeName(rec.title || '');
    setBikePlate(rec.codeOrRef || '');
    setRiderName(rec.partyName || '');
    setRiderPhone(rec.partyPhone || '');
    setPayFrequency(rec.bodaFrequency === 'weekly' ? 'weekly' : 'daily');
    setExpectedRate(rec.amount !== undefined ? String(rec.amount) : '');
    setStartDate(rec.date || '');
    setBikeStatus(rec.status || 'Active');
    setBikeNotes(rec.notes || '');
    setBikeFormError(null);
    setIsBikeModalOpen(true);
  };

  const handleSaveBike = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bikeName.trim()) {
      setBikeFormError('Please enter the motorcycle name or model.');
      return;
    }
    const rateNum = Number(expectedRate);
    if (!expectedRate.trim() || !Number.isFinite(rateNum) || rateNum <= 0) {
      setBikeFormError('Please enter how much the rider pays per day or per week.');
      return;
    }

    const now = new Date().toISOString();
    const nextRecord: SectorRecord = {
      id: editingBike?.id || `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      businessType: 'transport-logistics',
      sectionKey: 'bodaboda',
      title: bikeName.trim(),
      codeOrRef: bikePlate.trim() || undefined,
      partyName: riderName.trim() || undefined,
      partyPhone: riderPhone.trim() || undefined,
      bodaFrequency: payFrequency,
      amount: rateNum,
      date: startDate || undefined,
      status: bikeStatus || 'Active',
      notes: bikeNotes.trim() || undefined,
      bodaLogs: editingBike?.bodaLogs || [],
      createdAt: editingBike?.createdAt || now,
      updatedAt: now,
    };

    StorageService.saveSectorRecord(nextRecord);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    setIsBikeModalOpen(false);
    showToast(editingBike ? 'Boda Boda updated' : 'Boda Boda added');
  };

  const canDeleteBoda = StorageService.canAdminDelete();

  const handleConfirmDeleteBike = () => {
    if (!pendingDeleteBike || !StorageService.canAdminDelete()) {
      setPendingDeleteBike(null);
      return;
    }
    const deletedId = pendingDeleteBike.id;
    StorageService.deleteSectorRecord(deletedId);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    if (managingBikeId === deletedId) {
      setManagingBikeId(null);
    }
    setPendingDeleteBike(null);
    showToast('Boda Boda removed');
  };

  const openLogModal = (bike: SectorRecord, mode: LogModalMode) => {
    const today = new Date().toISOString().split('T')[0];
    const defaultRate = Number(bike.amount) || 0;
    setLogModalTarget({ bike, mode });
    setLogDate(today);
    setLogAmount(
      mode === 'repair'
        ? ''
        : mode === 'mistake'
        ? '0'
        : defaultRate > 0
        ? String(defaultRate)
        : ''
    );
    setLogTitle('');
    setLogNotes('');
    setLogError(null);
  };

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logModalTarget) return;
    const { bike, mode } = logModalTarget;
    const rawAmt = logAmount.trim();
    const amt = mode === 'mistake' && rawAmt === '' ? 0 : Number(rawAmt);

    if (mode === 'repair' && !logTitle.trim()) {
      setLogError('Please enter what was repaired on the motorcycle.');
      return;
    }
    if (mode === 'mistake' && !logTitle.trim()) {
      setLogError('Please describe the mistake or loss.');
      return;
    }
    if ((mode !== 'mistake' && !rawAmt) || !Number.isFinite(amt) || amt < 0) {
      setLogError(
        mode === 'repair'
          ? 'Please enter the repair cost.'
          : mode === 'missed'
          ? 'Please enter the missed payment amount.'
          : mode === 'mistake'
          ? 'Please enter a valid loss amount (or 0).'
          : 'Please enter the amount paid.'
      );
      return;
    }

    const now = new Date().toISOString();
    const newEntry: BodaBodaLogEntry = {
      id: `boda-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: mode,
      date: logDate || now.slice(0, 10),
      amount: amt,
      title:
        mode === 'repair' || mode === 'mistake'
          ? logTitle.trim()
          : mode === 'missed'
          ? logTitle.trim() || 'Missed Payment (Did not pay)'
          : logTitle.trim() || (bike.bodaFrequency === 'weekly' ? 'Weekly Payment' : 'Daily Payment'),
      notes: logNotes.trim() || undefined,
      settled: mode === 'missed' || mode === 'mistake' ? false : undefined,
      createdAt: now,
    };

    const existingLogs = Array.isArray(bike.bodaLogs) ? bike.bodaLogs : [];
    const updatedBike: SectorRecord = {
      ...bike,
      bodaLogs: [newEntry, ...existingLogs],
      updatedAt: now,
    };

    StorageService.saveSectorRecord(updatedBike);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    if (managingBikeId === bike.id && manageTab !== 'overview') {
      setManageTab(mode);
    }
    setLogModalTarget(null);
    showToast(
      mode === 'payment'
        ? 'Payment recorded!'
        : mode === 'missed'
        ? 'Missed payment recorded'
        : mode === 'mistake'
        ? 'Mistake / loss recorded!'
        : 'Repair information saved!'
    );
  };

  const handleSettleEntry = (bike: SectorRecord, logId: string, toastMsg: string) => {
    const existingLogs = Array.isArray(bike.bodaLogs) ? bike.bodaLogs : [];
    const updatedLogs = existingLogs.map((entry) =>
      entry.id === logId ? { ...entry, settled: true } : entry
    );
    StorageService.saveSectorRecord({
      ...bike,
      bodaLogs: updatedLogs,
      updatedAt: new Date().toISOString(),
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    showToast(toastMsg);
  };

  const handleDeleteLogEntry = (bike: SectorRecord, logId: string) => {
    if (!StorageService.canAdminDelete()) {
      showToast('Permission required to delete entries');
      return;
    }
    const existingLogs = Array.isArray(bike.bodaLogs) ? bike.bodaLogs : [];
    const updatedLogs = existingLogs.filter((entry) => entry.id !== logId);
    StorageService.saveSectorRecord({
      ...bike,
      bodaLogs: updatedLogs,
      updatedAt: new Date().toISOString(),
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    showToast('Entry deleted');
  };

  const renderLogEntryCard = (bike: SectorRecord, entry: BodaBodaLogEntry) => {
    const isSettledMissed = entry.type === 'missed' && entry.settled;
    const isSettledMistake = entry.type === 'mistake' && entry.settled;

    const badgeClass =
      entry.type === 'payment' || isSettledMissed || isSettledMistake
        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-300'
        : entry.type === 'missed'
        ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
        : entry.type === 'mistake'
        ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
        : 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300';

    const badgeText =
      entry.type === 'payment'
        ? 'Paid'
        : isSettledMissed
        ? 'Missed · Paid Later'
        : entry.type === 'missed'
        ? 'Didn’t Pay'
        : isSettledMistake
        ? 'Mistake / Loss · Resolved'
        : entry.type === 'mistake'
        ? 'Mistake / Loss'
        : 'Repair';

    return (
      <div
        key={entry.id}
        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-2.5 text-xs"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${badgeClass}`}>
              {badgeText}
            </span>
            <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
              {entry.date}
            </span>
          </div>
          {entry.title && (
            <p className="font-bold text-slate-800 dark:text-slate-100 leading-snug">
              {entry.title}
            </p>
          )}
          {entry.notes && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {entry.notes}
            </p>
          )}
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span
            className={`font-black tabular-nums ${
              entry.type === 'missed' && !entry.settled
                ? 'text-rose-600 dark:text-rose-400'
                : entry.type === 'mistake' && !entry.settled
                ? 'text-amber-600 dark:text-amber-400'
                : entry.type === 'repair'
                ? 'text-sky-600 dark:text-sky-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {entry.type === 'mistake' && entry.amount === 0
              ? 'No cash loss'
              : `${currency} ${formatNumber(entry.amount, lang)}`}
          </span>
          <div className="flex items-center gap-1">
            {entry.type === 'missed' && !entry.settled && (
              <button
                type="button"
                onClick={() => handleSettleEntry(bike, entry.id, 'Missed payment marked as paid!')}
                className="px-2 py-1 rounded-md bg-[#EAF6EC] dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-300 text-[10px] font-extrabold hover:bg-[#DCF0DF] cursor-pointer"
              >
                Mark Paid
              </button>
            )}
            {entry.type === 'mistake' && !entry.settled && (
              <button
                type="button"
                onClick={() => handleSettleEntry(bike, entry.id, 'Mistake / loss marked as resolved!')}
                className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-300 text-[10px] font-extrabold hover:bg-emerald-100 cursor-pointer"
              >
                Mark Resolved
              </button>
            )}
            {canDeleteBoda && (
              <button
                type="button"
                onClick={() => handleDeleteLogEntry(bike, entry.id)}
                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                title="Delete entry"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderManagingPage = (bike: SectorRecord) => {
    const stats = getBikeStats(bike);
    const rate = Number(bike.amount) || 0;
    const freqLabel = bike.bodaFrequency === 'weekly' ? 'week' : 'day';
    const bikeStatusBadgeColor =
      (bike.status || 'Active') === 'In Repair'
        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
        : (bike.status || 'Active') === 'Idle / Parked'
        ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
        : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';

    const sectionLogs =
      manageTab === 'overview'
        ? stats.logs.slice(0, 4)
        : stats.logs.filter((entry) => entry.type === manageTab);

    const netRiderBalance = stats.collected - stats.repairTotal - stats.mistakeTotal;

    return (
      <div className="space-y-4 animate-fadeIn">
        {/* Top Back Navigation & Bike Actions */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setManagingBikeId(null)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Boda Bodas</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditBikeModal(bike)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            {canDeleteBoda && (
              <button
                type="button"
                onClick={() => setPendingDeleteBike(bike)}
                className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Rider & Motorcycle Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-black text-slate-900 dark:text-white leading-snug">
                  {bike.title}
                </h2>
                {bike.codeOrRef && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                    {bike.codeOrRef}
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${bikeStatusBadgeColor}`}>
                  {bike.status || 'Active'}
                </span>
              </div>

              <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold">
                  Rider: <strong className="text-slate-900 dark:text-white">{bike.partyName || 'Unassigned'}</strong>
                </span>
                {bike.partyPhone && (
                  <a
                    href={`tel:${bike.partyPhone}`}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline"
                  >
                    <Phone className="w-3 h-3" />
                    <span>{bike.partyPhone}</span>
                  </a>
                )}
                {bike.date && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    <span>Start: {bike.date}</span>
                  </span>
                )}
              </div>

              {bike.notes && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug pt-0.5">
                  {bike.notes}
                </p>
              )}
            </div>

            <div className="text-right shrink-0">
              <div className="text-sm font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                {currency} {formatNumber(rate, lang)}
              </div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">
                per {freqLabel}
              </div>
            </div>
          </div>

          {/* 4 Quick Action Buttons on Rider Manage Page */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => openLogModal(bike, 'payment')}
              className="py-2.5 px-2.5 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/70 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/70 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Mark Paid</span>
            </button>

            <button
              type="button"
              onClick={() => openLogModal(bike, 'missed')}
              className="py-2.5 px-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/70 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Mark Missed</span>
            </button>

            <button
              type="button"
              onClick={() => openLogModal(bike, 'repair')}
              className="py-2.5 px-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/70 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>+ Repair</span>
            </button>

            <button
              type="button"
              onClick={() => openLogModal(bike, 'mistake')}
              className="py-2.5 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>+ Mistake / Loss</span>
            </button>
          </div>
        </div>

        {/* Dedicated Rider Section Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'overview' as ManageTabSection, label: 'Overview' },
            { id: 'payment' as ManageTabSection, label: `Paid (${stats.paidCount})` },
            { id: 'missed' as ManageTabSection, label: `Missed (${stats.missedCount})` },
            { id: 'repair' as ManageTabSection, label: `Repairs (${stats.repairCount})` },
            { id: 'mistake' as ManageTabSection, label: `Mistakes & Losses (${stats.mistakeCount})` },
          ].map((tb) => {
            const isActive = manageTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setManageTab(tb.id)}
                className={`px-3 py-2 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300'
                }`}
              >
                {tb.label}
              </button>
            );
          })}
        </div>

        {/* Section Body */}
        {manageTab === 'overview' ? (
          <div className="space-y-4">
            {/* Clickable 4-Section Summary Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setManageTab('payment')}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left hover:border-emerald-300 transition cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span>Paid ({stats.paidCount})</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {currency} {formatNumber(stats.collected, lang)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setManageTab('missed')}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left hover:border-rose-300 transition cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span>Missed ({stats.missedCount})</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div className="text-sm font-black text-rose-600 dark:text-rose-400 tabular-nums">
                  {currency} {formatNumber(stats.missedUnpaid, lang)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setManageTab('repair')}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left hover:border-sky-300 transition cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span>Repairs ({stats.repairCount})</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div className="text-sm font-black text-sky-600 dark:text-sky-400 tabular-nums">
                  {currency} {formatNumber(stats.repairTotal, lang)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setManageTab('mistake')}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left hover:border-amber-300 transition cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span>Mistakes &amp; Losses ({stats.mistakeCount})</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div className="text-sm font-black text-amber-600 dark:text-amber-400 tabular-nums">
                  {currency} {formatNumber(stats.mistakeTotal, lang)}
                </div>
              </button>
            </div>

            {/* Net Balance Strip */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600 dark:text-slate-300">
                Net Income (Paid − Repairs − Losses)
              </span>
              <span
                className={`font-black tabular-nums ${
                  netRiderBalance >= 0
                    ? 'text-[#0E6A33] dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {currency} {formatNumber(netRiderBalance, lang)}
              </span>
            </div>

            {/* Recent Activity Preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Recent Activity
                </h3>
                <span className="text-[11px] font-semibold text-slate-400">
                  Select a tab above to view each section
                </span>
              </div>
              {sectionLogs.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                  No activity recorded yet. Use the buttons above to mark Paid, Missed, Repair, or Mistakes &amp; Losses.
                </div>
              ) : (
                <div className="space-y-2">
                  {sectionLogs.map((entry) => renderLogEntryCard(bike, entry))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Section Title + Add Button */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {manageTab === 'payment'
                    ? 'Paid Payments'
                    : manageTab === 'missed'
                    ? 'Missed Payments'
                    : manageTab === 'repair'
                    ? 'Motorcycle Repairs'
                    : 'Mistakes & Losses'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {manageTab === 'payment'
                    ? `Total collected: ${currency} ${formatNumber(stats.collected, lang)}`
                    : manageTab === 'missed'
                    ? `Outstanding unpaid: ${currency} ${formatNumber(stats.missedUnpaid, lang)}`
                    : manageTab === 'repair'
                    ? `Total repairs: ${currency} ${formatNumber(stats.repairTotal, lang)}`
                    : `Unresolved losses: ${currency} ${formatNumber(stats.mistakeTotal, lang)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openLogModal(bike, manageTab)}
                className={`px-3.5 py-2 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-2xs cursor-pointer shrink-0 ${
                  manageTab === 'missed'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : manageTab === 'repair'
                    ? 'bg-sky-600 hover:bg-sky-700'
                    : manageTab === 'mistake'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[#0E6A33] hover:bg-[#0B592B]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {manageTab === 'payment'
                    ? 'Add Paid'
                    : manageTab === 'missed'
                    ? 'Add Missed'
                    : manageTab === 'repair'
                    ? 'Add Repair'
                    : 'Add Mistake / Loss'}
                </span>
              </button>
            </div>

            {sectionLogs.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {manageTab === 'payment'
                    ? 'No payments recorded yet'
                    : manageTab === 'missed'
                    ? 'No missed payments recorded'
                    : manageTab === 'repair'
                    ? 'No repairs recorded yet'
                    : 'No mistakes or losses recorded yet'}
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  {manageTab === 'mistake'
                    ? 'Use "+ Add Mistake / Loss" to record rider mistakes, fines, damages, or cash shortages.'
                    : 'Tap the add button above to record an entry for this rider.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {sectionLogs.map((entry) => renderLogEntryCard(bike, entry))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {managingBike ? (
        renderManagingPage(managingBike)
      ) : (
        <>
          {/* Fleet Summary Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Transport &amp; Logistics · Boda Boda
                </div>
                <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {fleetSummary.totalBikes} {fleetSummary.totalBikes === 1 ? 'Boda Boda' : 'Boda Bodas'}
                  {fleetSummary.totalBikes > 0 && (
                    <span className="ml-2 text-xs font-bold text-[#0E6A33] dark:text-emerald-400">
                      ({fleetSummary.activeBikes} Active)
                    </span>
                  )}
                </div>
              </div>

              <button
                id="btn-add-bodaboda"
                type="button"
                onClick={openCreateBikeModal}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs active:scale-95 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add Boda Boda</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Collected</div>
                <div className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {currency} {formatNumber(fleetSummary.totalCollected, lang)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Missed ({fleetSummary.totalMissedCount})
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                  {currency} {formatNumber(fleetSummary.totalMissed, lang)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Repairs ({fleetSummary.totalRepairCount})
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">
                  {currency} {formatNumber(fleetSummary.totalRepairs, lang)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Losses ({fleetSummary.totalMistakeCount})
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {currency} {formatNumber(fleetSummary.totalMistakes, lang)}
                </div>
              </div>
            </div>
          </div>

          {/* Search & Status Filters */}
          {records.length > 0 && (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search motorcycle, plate, or rider..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'Active', label: 'Active' },
                  { id: 'HAS_MISSED', label: 'Missed Pay' },
                  { id: 'In Repair', label: 'In Repair' },
                  { id: 'Idle / Parked', label: 'Idle / Parked' },
                ].map((st) => {
                  const isActive = statusFilter === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                        isActive
                          ? 'bg-[#0E6A33] text-white shadow-2xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Boda Boda List or Empty State */}
          {filteredBikes.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#EAF6EC] dark:bg-emerald-950/60 flex items-center justify-center mx-auto">
                <CategoryPhotoIcon
                  kind="sector-bodaboda"
                  className="w-12 h-12"
                  alt="Boda Boda"
                />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {allTabRecords.length === 0
                    ? 'No Boda Bodas Added Yet'
                    : records.length === 0
                    ? `No Boda Bodas in ${yearFilter}`
                    : 'No Matching Boda Bodas'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  {allTabRecords.length === 0
                    ? 'Register your motorcycles, assign riders, set daily or weekly payments (e.g. 10,000/day), track missed days, repairs, and rider mistakes & losses.'
                    : records.length === 0
                    ? `No boda bodas recorded for ${yearFilter}.`
                    : 'Try clearing your search or status filter.'}
                </p>
              </div>
              {allTabRecords.length === 0 ? (
                <button
                  type="button"
                  onClick={openCreateBikeModal}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-bold text-xs shadow-xs active:scale-95 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Boda Boda</span>
                </button>
              ) : records.length === 0 && yearFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={onResetYearFilter}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Show All Years</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredBikes.map((bike) => {
                const stats = getBikeStats(bike);
                const rate = Number(bike.amount) || 0;
                const freqLabel = bike.bodaFrequency === 'weekly' ? 'week' : 'day';
                const bikeStatusBadgeColor =
                  (bike.status || 'Active') === 'In Repair'
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    : (bike.status || 'Active') === 'Idle / Parked'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';

                return (
                  <div
                    key={bike.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug truncate">
                          {bike.title}
                        </h3>
                        {bike.codeOrRef && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                            {bike.codeOrRef}
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${bikeStatusBadgeColor}`}>
                          {bike.status || 'Active'}
                        </span>
                        {stats.missedCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[10px] font-extrabold text-rose-600 dark:text-rose-400">
                            {stats.missedCount} missed
                          </span>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-semibold">
                        <span className="truncate">
                          Rider: <strong className="text-slate-800 dark:text-slate-200">{bike.partyName || 'Unassigned'}</strong>
                        </span>
                        <span className="text-[#0E6A33] dark:text-emerald-400 font-extrabold tabular-nums">
                          {currency} {formatNumber(rate, lang)} / {freqLabel}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openManagePage(bike.id)}
                      className="px-3.5 py-2 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/70 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/70 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 text-xs font-extrabold inline-flex items-center gap-1 transition active:scale-95 cursor-pointer shrink-0"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Manage</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ADD / EDIT BODA BODA MODAL */}
      {isBikeModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
            <form
              onSubmit={handleSaveBike}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-auto"
            >
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center">
                    <Bike className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {editingBike ? 'Edit Boda Boda' : 'Add Boda Boda'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Motorcycle, rider &amp; daily/weekly payment rate
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBikeModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs">
                {bikeFormError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{bikeFormError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Motorcycle Name / Model *
                    </label>
                    <input
                      type="text"
                      value={bikeName}
                      onChange={(e) => {
                        setBikeName(e.target.value);
                        if (bikeFormError) setBikeFormError(null);
                      }}
                      placeholder="e.g. Bajaj Boxer #1"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                      autoFocus
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Number Plate / Stage (Optional)
                    </label>
                    <input
                      type="text"
                      value={bikePlate}
                      onChange={(e) => setBikePlate(e.target.value)}
                      placeholder="e.g. UFL 412T · Kireka"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Rider Name
                    </label>
                    <input
                      type="text"
                      value={riderName}
                      onChange={(e) => setRiderName(e.target.value)}
                      placeholder="e.g. John Ssemakula"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Rider Phone (Optional)
                    </label>
                    <input
                      type="tel"
                      value={riderPhone}
                      onChange={(e) => setRiderPhone(e.target.value)}
                      placeholder="e.g. +256 700 123456"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {/* Payment Plan: Per Day vs Per Week + Amount */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Payment Schedule *
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => setPayFrequency('daily')}
                        className={`py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                          payFrequency === 'daily'
                            ? 'bg-white dark:bg-slate-800 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Per Day (Daily)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayFrequency('weekly')}
                        className={`py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                          payFrequency === 'weekly'
                            ? 'bg-white dark:bg-slate-800 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Per Week (Weekly)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Amount Paying {payFrequency === 'weekly' ? 'Per Week' : 'Per Day'} ({currency}) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={expectedRate}
                      onChange={(e) => {
                        setExpectedRate(e.target.value);
                        if (bikeFormError) setBikeFormError(null);
                      }}
                      placeholder={payFrequency === 'weekly' ? 'e.g. 70000' : 'e.g. 10000'}
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Handover / Start Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Status
                    </label>
                    <select
                      value={bikeStatus}
                      onChange={(e) => setBikeStatus(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={bikeNotes}
                    onChange={(e) => setBikeNotes(e.target.value)}
                    placeholder="Stage location, agreement terms, helmet/reflector given..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white resize-none focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsBikeModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-xs cursor-pointer"
                >
                  {editingBike ? 'Save Changes' : 'Save Boda Boda'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* QUICK LOG MODAL: RECORD PAYMENT / MARK MISSED / ADD REPAIR */}
      {logModalTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
            <form
              onSubmit={handleSaveLog}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-auto"
            >
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {logModalTarget.mode === 'payment'
                      ? 'Record Rider Payment'
                      : logModalTarget.mode === 'missed'
                      ? 'Mark Missed Payment (Didn’t Pay)'
                      : logModalTarget.mode === 'mistake'
                      ? 'Add Mistake or Loss'
                      : 'Add Motorcycle Repair'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {logModalTarget.bike.title}
                    {logModalTarget.bike.partyName ? ` · ${logModalTarget.bike.partyName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLogModalTarget(null)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5 text-xs">
                {logError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{logError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {logModalTarget.mode === 'repair'
                        ? `Repair Cost (${currency}) *`
                        : logModalTarget.mode === 'missed'
                        ? `Missed Amount (${currency}) *`
                        : logModalTarget.mode === 'mistake'
                        ? `Loss / Cost Amount (${currency})`
                        : `Amount Paid (${currency}) *`}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={logAmount}
                      onChange={(e) => {
                        setLogAmount(e.target.value);
                        if (logError) setLogError(null);
                      }}
                      placeholder={
                        logModalTarget.mode === 'repair'
                          ? 'e.g. 35000'
                          : logModalTarget.mode === 'mistake'
                          ? '0 if no cash loss'
                          : 'e.g. 10000'
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                      autoFocus={logModalTarget.mode === 'payment' || logModalTarget.mode === 'missed'}
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {logModalTarget.mode === 'repair'
                      ? 'What Was Repaired / Parts Changed *'
                      : logModalTarget.mode === 'mistake'
                      ? 'Mistake or Loss Description *'
                      : logModalTarget.mode === 'missed'
                      ? 'Reason Rider Missed (Optional)'
                      : 'Payment Note / Label (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={logTitle}
                    onChange={(e) => {
                      setLogTitle(e.target.value);
                      if (logError) setLogError(null);
                    }}
                    placeholder={
                      logModalTarget.mode === 'repair'
                        ? 'e.g. Chain & Sprocket, Engine Oil Service'
                        : logModalTarget.mode === 'mistake'
                        ? 'e.g. Traffic fine, Broken mirror, Late return, Cash shortage'
                        : logModalTarget.mode === 'missed'
                        ? 'e.g. Rider did not pay today / Bike off-road'
                        : 'e.g. Daily payment via Mobile Money'
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                    autoFocus={logModalTarget.mode === 'repair' || logModalTarget.mode === 'mistake'}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {logModalTarget.mode === 'repair'
                      ? 'Mechanic / Additional Details (Optional)'
                      : logModalTarget.mode === 'mistake'
                      ? 'Action Taken / Details (Optional)'
                      : 'Additional Notes (Optional)'}
                  </label>
                  <textarea
                    rows={2}
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder={
                      logModalTarget.mode === 'repair'
                        ? 'e.g. Repaired at Kireka Stage garage, paid cash'
                        : logModalTarget.mode === 'mistake'
                        ? 'e.g. Warned rider / To be recovered from next payment'
                        : 'Any extra notes...'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white resize-none focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setLogModalTarget(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2.5 rounded-xl text-white text-xs font-extrabold shadow-xs cursor-pointer inline-flex items-center gap-1.5 ${
                    logModalTarget.mode === 'missed'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : logModalTarget.mode === 'repair'
                      ? 'bg-sky-600 hover:bg-sky-700'
                      : logModalTarget.mode === 'mistake'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-[#0E6A33] hover:bg-[#0B592B]'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {logModalTarget.mode === 'payment'
                      ? 'Save Payment'
                      : logModalTarget.mode === 'missed'
                      ? 'Save Missed Pay'
                      : logModalTarget.mode === 'mistake'
                      ? 'Save Mistake / Loss'
                      : 'Save Repair'}
                  </span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* DELETE BODA BODA CONFIRMATION */}
      {pendingDeleteBike &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Delete Boda Boda?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Remove &quot;{pendingDeleteBike.title}&quot; and all its payment/repair logs permanently?
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteBike(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteBike}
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
