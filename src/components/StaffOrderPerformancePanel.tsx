import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { BusinessBranch, BusinessOrder, BusinessWorker } from '../types';
import { StorageService } from '../services/storage';
import { formatCurrency } from '../utils/currencies';

interface StaffOrderPerformancePanelProps {
  currency: string;
  orders: BusinessOrder[];
  workers: BusinessWorker[];
}

export const StaffOrderPerformancePanel: React.FC<StaffOrderPerformancePanelProps> = ({
  currency,
  orders,
  workers,
}) => {
  const [branches] = useState<BusinessBranch[]>(() => StorageService.getBranches());
  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'all' | 'custom'>('month');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [workerFilter, setWorkerFilter] = useState<string>('all');

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 7 * 86400000).getTime();
    const monthPrefix = todayStr.slice(0, 7);

    return orders.filter((o) => {
      if (branchFilter !== 'all' && o.branchId !== branchFilter) return false;
      if (workerFilter !== 'all') {
        const involved =
          o.createdByWorkerId === workerFilter ||
          o.staffId === workerFilter ||
          o.assignedAttendantId === workerFilter ||
          o.claimedByWorkerId === workerFilter ||
          o.paymentVerifiedById === workerFilter;
        if (!involved) return false;
      }

      const dStr = (o.completedAt || o.createdAt || '').slice(0, 10);
      const dMs = new Date(o.createdAt || 0).getTime();
      if (dateRange === 'today') return dStr === todayStr;
      if (dateRange === 'week') return dMs >= weekAgo;
      if (dateRange === 'month') return dStr.startsWith(monthPrefix);
      if (dateRange === 'custom') {
        if (startDate && dStr < startDate) return false;
        if (endDate && dStr > endDate) return false;
      }
      return true;
    });
  }, [orders, branchFilter, workerFilter, dateRange, startDate, endDate]);

  const summary = useMemo(() => {
    let realizedMenuRevenue = 0;
    let realizedRoomCollected = 0;
    let futureReservedRoomPipeline = 0;
    let totalCollected = 0;
    let outstandingBalance = 0;
    let activeCount = 0;
    let completedCount = 0;

    for (const o of filteredOrders) {
      const isRoom = o.orderKind === 'room' || o.orderType === 'room_booking';
      if (o.status === 'Cancelled' || o.status === 'No Show') continue;

      const netPaid = Math.max(0, (o.amountPaid || 0) - (o.refundedAmount || 0));
      totalCollected += netPaid;

      if (o.status === 'Completed' || o.salesRecorded) {
        completedCount++;
        if (isRoom) realizedRoomCollected += netPaid;
        else realizedMenuRevenue += o.totalAmount || 0;
      } else {
        activeCount++;
        if (isRoom) {
          realizedRoomCollected += netPaid;
          if (o.status === 'Reserved') {
            futureReservedRoomPipeline += Math.max(0, (o.totalAmount || 0) - netPaid);
          }
        }
        outstandingBalance += Math.max(0, (o.totalAmount || 0) - netPaid);
      }
    }

    return {
      realizedMenuRevenue,
      realizedRoomCollected,
      futureReservedRoomPipeline,
      totalCollected,
      outstandingBalance,
      activeCount,
      completedCount,
    };
  }, [filteredOrders]);

  const perWorkerStats = useMemo(() => {
    const actorIds = new Map<string, { id: string; name: string; role: string }>();
    workers.forEach((w) => actorIds.set(w.id, { id: w.id, name: w.name, role: w.role || 'Staff' }));
    filteredOrders.forEach((o) => {
      const cid = o.createdByWorkerId || o.staffId;
      if (cid && !actorIds.has(cid)) {
        actorIds.set(cid, { id: cid, name: o.createdByWorkerName || o.staffName || 'Owner / Admin', role: cid === 'owner' ? 'Owner' : 'Staff' });
      }
    });

    return Array.from(actorIds.values()).map((w) => {
      let created = 0;
      let completed = 0;
      let active = 0;
      let cancelled = 0;
      let menuSales = 0;
      let roomCollected = 0;
      let roomFutureReserved = 0;
      let paymentsCollected = 0;
      let outstanding = 0;

      for (const o of filteredOrders) {
        const isCreator = (o.createdByWorkerId || o.staffId) === w.id;
        const isAttendant = o.assignedAttendantId === w.id || o.claimedByWorkerId === w.id;
        if (!isCreator && !isAttendant) continue;

        if (isCreator) created++;
        if (o.status === 'Cancelled' || o.status === 'No Show') {
          if (isCreator) cancelled++;
          continue;
        }
        const isRoom = o.orderKind === 'room' || o.orderType === 'room_booking';
        const netPaid = Math.max(0, (o.amountPaid || 0) - (o.refundedAmount || 0));

        if (o.status === 'Completed' || o.salesRecorded) {
          completed++;
          if (isRoom) roomCollected += netPaid;
          else menuSales += o.totalAmount || 0;
        } else {
          active++;
          outstanding += Math.max(0, (o.totalAmount || 0) - netPaid);
          if (isRoom && o.status === 'Reserved') {
            roomFutureReserved += Math.max(0, (o.totalAmount || 0) - netPaid);
          }
        }

        // Attribute installment collections received directly by this worker
        const workerEntryPaid = (o.paymentEntries || [])
          .filter((pe) => pe.receivedById === w.id)
          .reduce((s, pe) => s + Number(pe.amount || 0), 0);
        if (workerEntryPaid > 0) {
          paymentsCollected += workerEntryPaid;
        } else if (o.paymentVerifiedById === w.id || (isAttendant && o.status === 'Completed')) {
          paymentsCollected += netPaid;
        }
      }

      return {
        ...w,
        created,
        completed,
        active,
        cancelled,
        menuSales,
        roomCollected,
        roomFutureReserved,
        paymentsCollected,
        outstanding,
      };
    });
  }, [filteredOrders, workers]);

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0E6A33]" />
            <span>Staff Order Performance & Revenue Integrity</span>
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(['today', 'week', 'month', 'all', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setDateRange(p)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize border cursor-pointer ${
                  dateRange === p
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <select
            aria-label="Filter performance by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
          >
            <option value="all">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter performance by worker"
            value={workerFilter}
            onChange={(e) => setWorkerFilter(e.target.value)}
            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
          >
            <option value="all">All Workers</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          {dateRange === 'custom' && (
            <>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              />
            </>
          )}
        </div>
      </div>

      {/* KPI Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Realized Menu Sales</div>
          <div className="text-sm sm:text-base font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums mt-0.5">
            {formatCurrency(summary.realizedMenuRevenue, currency)}
          </div>
          <div className="text-[10px] text-slate-400">{summary.completedCount} completed orders</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Collected Room Payments</div>
          <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
            {formatCurrency(summary.realizedRoomCollected, currency)}
          </div>
          <div className="text-[10px] text-slate-400">Cash / deposits received</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Future Reserved Pipeline</div>
          <div className="text-sm sm:text-base font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
            {formatCurrency(summary.futureReservedRoomPipeline, currency)}
          </div>
          <div className="text-[10px] text-slate-400">Excluded from realized sales</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Open Unpaid Balances</div>
          <div className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
            {formatCurrency(summary.outstandingBalance, currency)}
          </div>
          <div className="text-[10px] text-slate-400">{summary.activeCount} active orders</div>
        </div>
      </div>

      {/* Per-Worker Breakdown */}
      <div className="space-y-2">
        {perWorkerStats.map((w) => (
          <div
            key={w.id}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-black text-slate-900 dark:text-white">{w.name}</span>
                <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  {w.role}
                </span>
              </div>
              <span className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                Collected: {formatCurrency(w.paymentsCollected, currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              <div>
                <span className="text-slate-400 block">Created / Done</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {w.created} / {w.completed}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Active / Cancelled</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {w.active} / {w.cancelled}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Menu Sales</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(w.menuSales, currency)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Room Paid / Reserved</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(w.roomCollected, currency)} / {formatCurrency(w.roomFutureReserved, currency)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Outstanding</span>
                <span className="font-bold text-rose-600 tabular-nums">
                  {formatCurrency(w.outstanding, currency)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
