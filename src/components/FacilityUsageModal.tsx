import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import {
  BusinessWorker,
  Customer,
  FacilityPaymentStatus,
  FacilitySelectedAdditionalFee,
  FacilityUsageRecord,
  GuestVisit,
  HotelFacility,
} from '../types';
import { formatCurrency } from '../utils/currencies';
import { StorageService } from '../services/storage';
import { FacilityService } from '../services/facilityService';

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getNowTimeString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export interface FacilityUsageModalProps {
  isOpen: boolean;
  onClose: () => void;
  currency: string;
  facilities: HotelFacility[];
  workers: BusinessWorker[];
  customers: Customer[];
  guestVisits?: GuestVisit[];
  initialFacilityId?: string;
  initialExtraFeeId?: string;
  editingUsage?: FacilityUsageRecord | null;
  onSaved?: (usage: FacilityUsageRecord) => void;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const FacilityUsageModal: React.FC<FacilityUsageModalProps> = ({
  isOpen,
  onClose,
  currency,
  facilities,
  workers,
  customers,
  guestVisits,
  initialFacilityId,
  initialExtraFeeId,
  editingUsage = null,
  onSaved,
  notify,
}) => {
  const [uFacilityId, setUFacilityId] = useState('');
  const [uCustomerType, setUCustomerType] = useState<'resident' | 'external'>('resident');
  const [uResidentQuery, setUResidentQuery] = useState('');
  const [uCustomerId, setUCustomerId] = useState<string | undefined>(undefined);
  const [uGuestVisitId, setUGuestVisitId] = useState<string | undefined>(undefined);
  const [uCustomerName, setUCustomerName] = useState('');
  const [uCustomerPhone, setUCustomerPhone] = useState('');
  const [uRoomNumber, setURoomNumber] = useState('');
  const [uUnitPrice, setUUnitPrice] = useState('');
  const [uUnitsCount, setUUnitsCount] = useState('1');
  const [uExtraQtyById, setUExtraQtyById] = useState<Record<string, number>>({});
  const [uCustomExtras, setUCustomExtras] = useState<
    Array<{ id: string; name: string; price: string; quantity: number }>
  >([]);
  const [uNewExtraName, setUNewExtraName] = useState('');
  const [uNewExtraPrice, setUNewExtraPrice] = useState('');
  const [uDate, setUDate] = useState(() => getTodayDateString());
  const [uTime, setUTime] = useState(() => getNowTimeString());
  const [uAssignedWorkerId, setUAssignedWorkerId] = useState('');
  const [uPaymentStatus, setUPaymentStatus] = useState<FacilityPaymentStatus>('paid');
  const [uAmountPaid, setUAmountPaid] = useState('');
  const [uPaymentMethod, setUPaymentMethod] = useState('Cash');
  const [uNotes, setUNotes] = useState('');
  const [savingUsage, setSavingUsage] = useState(false);

  const actor = StorageService.getActiveActorContext();
  const canOverridePrice = actor.isOwner || Boolean(actor.permissions.overridePrices);

  const activeWorkers = useMemo(
    () => workers.filter((w) => w && w.isActive !== false),
    [workers]
  );

  useEffect(() => {
    if (!isOpen) return;

    if (editingUsage) {
      const matchedFac = facilities.find((f) => f.id === editingUsage.facilityId);
      const configuredFeeIds = new Set((matchedFac?.additionalFees || []).map((f) => f.id));
      const nextQtyMap: Record<string, number> = {};
      const nextCustomExtras: Array<{ id: string; name: string; price: string; quantity: number }> = [];
      for (const sel of editingUsage.selectedAdditionalFees || []) {
        if (configuredFeeIds.has(sel.id)) {
          nextQtyMap[sel.id] = Math.max(0, Math.round(Number(sel.quantity) || 0));
        } else {
          nextCustomExtras.push({
            id: sel.id,
            name: sel.name,
            price: String(sel.unitPrice),
            quantity: Math.max(1, Math.round(Number(sel.quantity) || 1)),
          });
        }
      }

      setUFacilityId(editingUsage.facilityId);
      setUCustomerType(editingUsage.customerType);
      setUResidentQuery('');
      setUCustomerId(editingUsage.customerId);
      setUGuestVisitId(editingUsage.guestVisitId);
      setUCustomerName(editingUsage.customerName);
      setUCustomerPhone(editingUsage.customerPhone || '');
      setURoomNumber(editingUsage.roomNumber || '');
      setUUnitPrice(String(editingUsage.unitPrice));
      setUUnitsCount(String(editingUsage.unitsCount));
      setUExtraQtyById(nextQtyMap);
      setUCustomExtras(nextCustomExtras);
      setUNewExtraName('');
      setUNewExtraPrice('');
      setUDate(editingUsage.usageDate || getTodayDateString());
      setUTime(editingUsage.usageTime || getNowTimeString());
      setUAssignedWorkerId(editingUsage.assignedWorkerId || '');
      setUPaymentStatus(editingUsage.paymentStatus);
      setUAmountPaid(editingUsage.amountPaid > 0 ? String(editingUsage.amountPaid) : '');
      setUPaymentMethod(editingUsage.paymentMethod || 'Cash');
      setUNotes(editingUsage.notes || '');
      return;
    }

    const availableFacs = facilities.filter((f) => f.isAvailable !== false);
    const chosenFac =
      (initialFacilityId && facilities.find((f) => f.id === initialFacilityId)) ||
      availableFacs[0] ||
      facilities[0];

    setUFacilityId(chosenFac?.id || '');
    setUCustomerType('resident');
    setUResidentQuery('');
    setUCustomerId(undefined);
    setUGuestVisitId(undefined);
    setUCustomerName('');
    setUCustomerPhone('');
    setURoomNumber('');
    setUUnitPrice(chosenFac ? String(chosenFac.price) : '0');
    setUUnitsCount('1');
    setUExtraQtyById(
      initialExtraFeeId && chosenFac?.additionalFees?.some((f) => f.id === initialExtraFeeId)
        ? { [initialExtraFeeId]: 1 }
        : {}
    );
    setUCustomExtras([]);
    setUNewExtraName('');
    setUNewExtraPrice('');
    setUDate(getTodayDateString());
    setUTime(getNowTimeString());
    setUAssignedWorkerId(
      chosenFac?.assignedWorkerIds?.[0] || (!actor.isOwner ? actor.actorId : activeWorkers[0]?.id || '')
    );
    setUPaymentStatus('paid');
    setUAmountPaid('');
    setUPaymentMethod('Cash');
    setUNotes('');
  }, [isOpen, editingUsage, initialFacilityId, initialExtraFeeId, facilities, activeWorkers, actor.isOwner, actor.actorId]);

  const resolvedGuestVisits = useMemo(
    () => (guestVisits ? guestVisits : isOpen ? StorageService.getGuestVisits() : []),
    [guestVisits, isOpen]
  );

  // Resident options combining checked-in / active guest visits + hotel customers
  const residentOptions = useMemo(() => {
    if (!isOpen) return [];
    const list: Array<{
      key: string;
      customerId?: string;
      guestVisitId?: string;
      name: string;
      phone?: string;
      roomNumber?: string;
      statusLabel: string;
    }> = [];
    const seenNames = new Set<string>();

    const roomAssignments = StorageService.getGuestRoomAssignments();
    const roomByVisitId = new Map<string, string>();
    for (const r of roomAssignments) {
      if (r.visitId && (r.roomNumber || r.assignedRoom)) {
        roomByVisitId.set(r.visitId, r.roomNumber || r.assignedRoom || '');
      }
    }

    for (const v of resolvedGuestVisits) {
      if (!v || !v.guestNameSnapshot) continue;
      if (v.status === 'Checked Out' || v.status === 'Cancelled' || v.status === 'No Show') continue;
      const key = `visit_${v.id}`;
      const room = roomByVisitId.get(v.id) || '';
      seenNames.add(`${v.guestNameSnapshot.toLowerCase()}::${room.toLowerCase()}`);
      list.push({
        key,
        customerId: v.guestId,
        guestVisitId: v.id,
        name: v.guestNameSnapshot,
        phone: v.guestPhoneSnapshot,
        roomNumber: room || undefined,
        statusLabel: v.status === 'Checked In' ? 'Checked In' : 'Reserved',
      });
    }
    for (const c of customers) {
      if (!c || !c.name) continue;
      const dedupeKey = `${c.name.toLowerCase()}::`;
      if (seenNames.has(dedupeKey)) continue;
      list.push({
        key: `cust_${c.id}`,
        customerId: c.id,
        name: c.name,
        phone: c.contact,
        statusLabel: 'Saved Guest',
      });
    }
    const q = uResidentQuery.trim().toLowerCase();
    if (!q) return list.slice(0, 20);
    return list
      .filter((r) =>
        `${r.name} ${r.roomNumber || ''} ${r.phone || ''}`.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [isOpen, resolvedGuestVisits, customers, uResidentQuery]);

  if (!isOpen) return null;

  const currentModalFacility = facilities.find((f) => f.id === uFacilityId);
  const modalUnitPrice = Number(uUnitPrice) || 0;
  const modalUnits = Math.max(0.5, Number(uUnitsCount) || 1);
  const modalBaseTotal = Math.round(modalUnitPrice * modalUnits * 100) / 100;
  const modalConfiguredExtras: FacilitySelectedAdditionalFee[] = (currentModalFacility?.additionalFees || [])
    .map((fee) => {
      const qty = Math.max(0, Math.round(Number(uExtraQtyById[fee.id] || 0)));
      const unitPrice = Math.max(0, Number(fee.price || 0));
      return {
        id: fee.id,
        name: fee.name,
        unitPrice,
        quantity: qty,
        subtotal: Math.round(unitPrice * qty * 100) / 100,
      };
    })
    .filter((fee) => fee.quantity > 0);
  const modalCustomExtrasList: FacilitySelectedAdditionalFee[] = uCustomExtras
    .map((fee) => {
      const qty = Math.max(0, Math.round(Number(fee.quantity) || 0));
      const unitPrice = Math.max(0, Number(fee.price) || 0);
      return {
        id: fee.id,
        name: fee.name.trim(),
        unitPrice,
        quantity: qty,
        subtotal: Math.round(unitPrice * qty * 100) / 100,
      };
    })
    .filter((fee) => fee.name.length > 0 && fee.quantity > 0);
  const modalSelectedAdditionalFees: FacilitySelectedAdditionalFee[] = [
    ...modalConfiguredExtras,
    ...modalCustomExtrasList,
  ];
  const modalExtrasTotal =
    Math.round(modalSelectedAdditionalFees.reduce((sum, fee) => sum + fee.subtotal, 0) * 100) / 100;
  const modalTotal = Math.round((modalBaseTotal + modalExtrasTotal) * 100) / 100;
  const modalPaidPreview =
    uPaymentStatus === 'paid'
      ? modalTotal
      : uPaymentStatus === 'partial'
      ? Math.min(modalTotal, Math.max(0, Number(uAmountPaid) || 0))
      : 0;
  const modalBalancePreview = Math.max(0, modalTotal - modalPaidPreview);

  const handleSaveUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingUsage) return;
    setSavingUsage(true);
    try {
      const res = await FacilityService.recordOrUpdateUsage({
        id: editingUsage?.id,
        facilityId: uFacilityId,
        customerType: uCustomerType,
        customerId: uCustomerType === 'resident' ? uCustomerId : undefined,
        guestVisitId: uCustomerType === 'resident' ? uGuestVisitId : undefined,
        customerName: uCustomerName,
        customerPhone: uCustomerPhone,
        roomNumber: uCustomerType === 'resident' ? uRoomNumber : undefined,
        unitPrice: Number(uUnitPrice) || 0,
        unitsCount: Math.max(0.5, Number(uUnitsCount) || 1),
        selectedAdditionalFees: modalSelectedAdditionalFees,
        usageDate: uDate,
        usageTime: uTime,
        assignedWorkerId: uAssignedWorkerId || undefined,
        paymentStatus: uPaymentStatus,
        amountPaid: uPaymentStatus === 'partial' ? Number(uAmountPaid) || 0 : undefined,
        paymentMethod: uPaymentMethod,
        notes: uNotes,
      });

      if (!res.ok || !res.usage) {
        notify?.('error', res.error || 'Could not save customer usage.');
        return;
      }

      onClose();
      onSaved?.(res.usage);
      if (res.usage.paymentStatus === 'paid') {
        notify?.('success', `Recorded payment for ${res.usage.customerName} in Sales & Paid Users.`);
      } else {
        notify?.('info', `Recorded usage for ${res.usage.customerName}. Balance tracked in Debts.`);
      }
    } finally {
      setSavingUsage(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[10050] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {editingUsage ? 'Update Facility Usage & Payment' : 'Record Customer Facility Usage'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveUsage} className="p-5 space-y-4">
          {/* Customer Type Switch */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Customer Type
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setUCustomerType('resident')}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  uCustomerType === 'resident'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Hotel Resident / Guest
              </button>
              <button
                type="button"
                onClick={() => {
                  setUCustomerType('external');
                  setUCustomerId(undefined);
                  setUGuestVisitId(undefined);
                  setURoomNumber('');
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  uCustomerType === 'external'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                External Customer
              </button>
            </div>
          </div>

          {/* Resident Picker */}
          {uCustomerType === 'resident' && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Select Existing Hotel Guest (or enter manually below)
              </label>
              <input
                type="text"
                value={uResidentQuery}
                onChange={(e) => setUResidentQuery(e.target.value)}
                placeholder="Filter guests by name, room #, or phone..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              {residentOptions.length > 0 && (
                <div className="max-h-32 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900">
                  {residentOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setUCustomerId(opt.customerId);
                        setUGuestVisitId(opt.guestVisitId);
                        setUCustomerName(opt.name);
                        setUCustomerPhone(opt.phone || '');
                        setURoomNumber(opt.roomNumber || '');
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {opt.name}
                        {opt.roomNumber ? ` · Room ${opt.roomNumber}` : ''}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {opt.statusLabel}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={uCustomerName}
                onChange={(e) => setUCustomerName(e.target.value)}
                placeholder="Full name"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            {uCustomerType === 'resident' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Room #
                </label>
                <input
                  type="text"
                  value={uRoomNumber}
                  onChange={(e) => setURoomNumber(e.target.value)}
                  placeholder="e.g. 204"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Phone (Optional)
                </label>
                <input
                  type="text"
                  value={uCustomerPhone}
                  onChange={(e) => setUCustomerPhone(e.target.value)}
                  placeholder="+256..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          {/* Facility & Rate */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Facility Used *
              </label>
              <select
                required
                value={uFacilityId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setUFacilityId(nextId);
                  setUExtraQtyById({});
                  const f = facilities.find((fac) => fac.id === nextId);
                  if (f) {
                    setUUnitPrice(String(f.price));
                    if (f.assignedWorkerIds?.[0]) {
                      setUAssignedWorkerId(f.assignedWorkerIds[0]);
                    }
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id} disabled={!f.isAvailable && f.id !== uFacilityId}>
                    {f.name} {!f.isAvailable ? '(Paused)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Unit Price ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={uUnitPrice}
                disabled={!canOverridePrice}
                onChange={(e) => setUUnitPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:bg-slate-100 dark:disabled:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {currentModalFacility?.pricingMethod === 'per_hour'
                  ? 'Hours'
                  : currentModalFacility?.pricingMethod === 'per_person'
                  ? 'People'
                  : 'Sessions'}
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                required
                value={uUnitsCount}
                onChange={(e) => setUUnitsCount(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums font-mono"
              />
            </div>
          </div>

          {/* Additional Fees / Extra Payments Selection */}
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Additional Fees & Extra Payments (Optional)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select extras like swimming costume or add another one-off charge.
                </div>
              </div>
              {modalExtrasTotal > 0 && (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
                  +{formatCurrency(modalExtrasTotal, currency)}
                </span>
              )}
            </div>

            {currentModalFacility?.additionalFees && currentModalFacility.additionalFees.length > 0 && (
              <div className="space-y-1.5">
                {currentModalFacility.additionalFees.map((fee) => {
                  const qty = Math.max(0, Math.round(Number(uExtraQtyById[fee.id] || 0)));
                  return (
                    <div
                      key={fee.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                        qty > 0
                          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {fee.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums font-mono">
                          {formatCurrency(fee.price, currency)} each
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setUExtraQtyById((prev) => ({
                              ...prev,
                              [fee.id]: Math.max(0, (prev[fee.id] || 0) - 1),
                            }))
                          }
                          className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center font-semibold tabular-nums font-mono text-slate-900 dark:text-slate-100">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setUExtraQtyById((prev) => ({
                              ...prev,
                              [fee.id]: (prev[fee.id] || 0) + 1,
                            }))
                          }
                          className="w-7 h-7 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {uCustomExtras.length > 0 && (
              <div className="space-y-1.5">
                {uCustomExtras.map((extra, idx) => (
                  <div
                    key={extra.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900 dark:text-slate-100">{extra.name}</span>{' '}
                      <span className="text-slate-600 dark:text-slate-400 tabular-nums font-mono">
                        ({formatCurrency(Number(extra.price) || 0, currency)} × {extra.quantity})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setUCustomExtras((prev) => prev.filter((_, rowIdx) => rowIdx !== idx))
                      }
                      className="p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                      title="Remove custom extra"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-12 gap-2 items-center pt-0.5">
              <input
                type="text"
                value={uNewExtraName}
                onChange={(e) => setUNewExtraName(e.target.value)}
                placeholder="Other extra payment (e.g. Towel)"
                className="col-span-6 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                min="0"
                step="any"
                value={uNewExtraPrice}
                onChange={(e) => setUNewExtraPrice(e.target.value)}
                placeholder={`Amount (${currency})`}
                className="col-span-4 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const cleanName = uNewExtraName.trim();
                  if (!cleanName) return;
                  setUCustomExtras((prev) => [
                    ...prev,
                    {
                      id: `customfee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      name: cleanName,
                      price: String(Math.max(0, Number(uNewExtraPrice) || 0)),
                      quantity: 1,
                    },
                  ]);
                  setUNewExtraName('');
                  setUNewExtraPrice('');
                }}
                className="col-span-2 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-emerald-500"
              >
                + Add
              </button>
            </div>
          </div>

          {/* Date, Time & Assigned Worker */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={uDate}
                onChange={(e) => setUDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Time
              </label>
              <input
                type="time"
                required
                value={uTime}
                onChange={(e) => setUTime(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Assigned Worker
              </label>
              <select
                value={uAssignedWorkerId}
                onChange={(e) => setUAssignedWorkerId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="">Unassigned / Current Staff</option>
                {activeWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.role ? `(${w.role})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Payment Status & Accounting Integration */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Payment Status
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'paid', label: 'Paid (Sales)' },
                  { id: 'unpaid', label: 'Unpaid (Debt)' },
                  { id: 'partial', label: 'Partial (Debt)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setUPaymentStatus(opt.id)}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-colors ${
                    uPaymentStatus === opt.id
                      ? opt.id === 'paid'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-amber-600 text-white border-amber-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {(uPaymentStatus === 'paid' || uPaymentStatus === 'partial') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {uPaymentStatus === 'partial' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Amount Paid Now ({currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={modalTotal}
                      step="any"
                      value={uAmountPaid}
                      onChange={(e) => setUAmountPaid(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums font-mono"
                    />
                  </div>
                )}
                <div className={uPaymentStatus === 'paid' ? 'sm:col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={uPaymentMethod}
                    onChange={(e) => setUPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Mobile Money">Mobile Money</option>
                    <option value="Card / POS">Card / POS</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    {uCustomerType === 'resident' && <option value="Room Bill">Room Settlement</option>}
                  </select>
                </div>
              </div>
            )}

            {uCustomerType === 'resident' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Guest Phone (Optional, helpful for Debts)
                </label>
                <input
                  type="text"
                  value={uCustomerPhone}
                  onChange={(e) => setUCustomerPhone(e.target.value)}
                  placeholder="+256..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={uNotes}
                onChange={(e) => setUNotes(e.target.value)}
                placeholder="Locker #, towel pass, session notes..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Summary Footer */}
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs gap-3">
            <div>
              <div className="text-slate-600 dark:text-slate-400">
                Total Charge:{' '}
                <strong className="text-slate-900 dark:text-slate-100 font-mono">
                  {formatCurrency(modalTotal, currency)}
                </strong>
                {modalExtrasTotal > 0 && (
                  <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    (Base {formatCurrency(modalBaseTotal, currency)} + Extras{' '}
                    {formatCurrency(modalExtrasTotal, currency)})
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {uPaymentStatus === 'paid'
                  ? 'Automatically records in Briivu Sales & Paid Users.'
                  : `Outstanding ${formatCurrency(modalBalancePreview, currency)} automatically tracked in Briivu Debts.`}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingUsage}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
              >
                {savingUsage ? 'Saving...' : editingUsage ? 'Update Record' : 'Save Record'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
