import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRightLeft, Check, X } from 'lucide-react';
import { BusinessDepartment, BusinessOrder, BusinessWorker } from '../types';
import { OrderService } from '../services/orderService';

interface ForwardOrderModalProps {
  isOpen: boolean;
  order: BusinessOrder | null;
  workers: BusinessWorker[];
  departments: BusinessDepartment[];
  allOrders: BusinessOrder[];
  taskId?: string;
  onClose: () => void;
  onForwarded: (updated: BusinessOrder) => void;
  showToast: (msg: string) => void;
}

export const ForwardOrderModal: React.FC<ForwardOrderModalProps> = ({
  isOpen,
  order,
  workers,
  departments,
  allOrders,
  taskId,
  onClose,
  onForwarded,
  showToast,
}) => {
  const [toAttendantId, setToAttendantId] = useState<string>('');
  const [toDepartmentId, setToDepartmentId] = useState<string>('');
  const [reason, setReason] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const activeWorkloadByWorker = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of allOrders) {
      if (['Completed', 'Cancelled', 'Checked Out', 'No Show'].includes(o.status)) continue;
      if (o.assignedAttendantId) {
        map.set(o.assignedAttendantId, (map.get(o.assignedAttendantId) || 0) + 1);
      }
    }
    return map;
  }, [allOrders]);

  const eligibleWorkers = useMemo(() => {
    if (!order) return [];
    return workers.filter(
      (w) =>
        w.isActive !== false &&
        (!order.branchId || !w.branchId || w.branchId === 'all' || w.branchId === order.branchId)
    );
  }, [workers, order]);

  if (!isOpen || !order) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    if (!toAttendantId && !toDepartmentId) {
      showToast('Select an attendant or department to forward to.');
      return;
    }
    setIsBusy(true);
    try {
      const targetWorker = eligibleWorkers.find((w) => w.id === toAttendantId);
      const targetDept = departments.find((d) => d.id === toDepartmentId);
      const res = await OrderService.forwardOrder(order.id, {
        toAttendantId: targetWorker?.id,
        toAttendantName: targetWorker?.name,
        toDepartmentId: targetDept?.id,
        toDepartmentName: targetDept?.name,
        taskId,
        reason: reason.trim() || undefined,
      });
      if (!res.success || !res.order) {
        showToast(res.error || 'Failed to forward order.');
        return;
      }
      showToast(
        `Forwarded #${res.order.orderNumber} to ${targetWorker?.name || targetDept?.name || 'target'}`
      );
      onForwarded(res.order);
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-[#0E6A33]" />
            <span>Forward Order #{order.orderNumber}</span>
          </h4>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          {order.assignedAttendantName && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300">
              Currently assigned to: <strong className="text-slate-900 dark:text-white">{order.assignedAttendantName}</strong>
            </div>
          )}

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Forward to Attendant / Cashier (Shows Active Load)
            </label>
            <select
              value={toAttendantId}
              onChange={(e) => setToAttendantId(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="">Keep current / Choose attendant...</option>
              {eligibleWorkers.map((w) => {
                const load = activeWorkloadByWorker.get(w.id) || 0;
                return (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role || 'Staff'}) · {load} open order{load === 1 ? '' : 's'}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Or Reassign Department Workstation (Optional)
            </label>
            <select
              value={toDepartmentId}
              onChange={(e) => setToDepartmentId(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="">No department change</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Reason / Handover Note
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Shift handover, Cashier busy, Transfer to Lounge"
              className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="min-h-[38px] px-4 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Forward Order</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
