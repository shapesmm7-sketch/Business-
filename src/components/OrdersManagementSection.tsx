import React, { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Check,
  ClipboardList,
  Download,
  Eye,
  Plus,
  Printer,
  Search,
  Share2,
  ShieldCheck,
  Utensils,
  Wine,
} from 'lucide-react';
import {
  BusinessOrder,
  BusinessProfile,
  BusinessWorker,
  Customer,
  HospitalityVenueType,
  InventoryProduct,
  OrderPermissionKey,
  OrderStatus,
  OrderType,
} from '../types';
import { StorageService } from '../services/storage';
import { OrderService } from '../services/orderService';
import { OrderReceiptService } from '../services/orderReceiptService';
import { formatCurrency } from '../utils/currencies';
import { HOSPITALITY_VENUES, resolveHospitalityVenueType } from '../utils/guestHelpers';
import {
  formatOrderLocationSummary,
  getNextActionLabel,
  getNextRecommendedStatus,
  getVenueOrderCopy,
  getVenueOrderTypeOptions,
  ORDER_TYPE_META,
} from '../utils/orderHelpers';
import { CreateOrderModal } from './CreateOrderModal';
import { OrderDetailModal } from './OrderDetailModal';

type OrderTabFilter = 'all' | 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled';

interface OrdersManagementSectionProps {
  business: BusinessProfile;
  currency: string;
  products: InventoryProduct[];
  customers: Customer[];
  workers: BusinessWorker[];
  onBusinessUpdated: (updated: BusinessProfile) => void;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

const ACTIVE_ORDER_OPERATOR_KEY = 'brivu_active_order_operator_id_v1';

const STATUS_BADGE_MAP: Record<OrderStatus, string> = {
  Pending: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  Accepted: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  Preparing: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70',
  Ready: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/70',
  Served: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
  Completed: 'bg-[#0E6A33] text-white border-[#0E6A33]',
  Cancelled: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
};

export const OrdersManagementSection: React.FC<OrdersManagementSectionProps> = ({
  business,
  currency,
  products,
  customers,
  workers,
  onBusinessUpdated,
  onDataChanged,
  showToast,
}) => {
  const venueType: HospitalityVenueType = useMemo(() => resolveHospitalityVenueType(business), [business]);
  const venueCopy = useMemo(() => getVenueOrderCopy(venueType), [venueType]);
  const venueOrderTypes = useMemo(() => getVenueOrderTypeOptions(venueType), [venueType]);

  const [orders, setOrders] = useState<BusinessOrder[]>(() => StorageService.getOrders());
  const [activeTab, setActiveTab] = useState<OrderTabFilter>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<OrderType | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeOperatorId, setActiveOperatorId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_ORDER_OPERATOR_KEY) || 'owner';
    } catch {
      return 'owner';
    }
  });

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState<BusinessOrder | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<BusinessOrder | null>(null);

  const refreshOrders = () => {
    const fresh = StorageService.getOrders();
    setOrders(fresh);
    if (selectedOrder) {
      const updatedSel = fresh.find((o) => o.id === selectedOrder.id);
      if (updatedSel) setSelectedOrder(updatedSel);
    }
    onDataChanged();
  };

  useEffect(() => {
    const syncOrders = () => {
      setOrders(StorageService.getOrders());
    };
    window.addEventListener('brivu_orders_changed', syncOrders);
    window.addEventListener('brivu_data_refreshed', syncOrders);
    return () => {
      window.removeEventListener('brivu_orders_changed', syncOrders);
      window.removeEventListener('brivu_data_refreshed', syncOrders);
    };
  }, []);

  const activeOperator: BusinessWorker | null = useMemo(() => {
    if (!activeOperatorId || activeOperatorId === 'owner') return null;
    return workers.find((w) => w.id === activeOperatorId) || null;
  }, [activeOperatorId, workers]);

  const actor = useMemo(
    () => ({
      staffId: activeOperator?.id,
      staffName: activeOperator?.name || 'Owner / Admin',
    }),
    [activeOperator]
  );

  const canDo = (perm: OrderPermissionKey) =>
    StorageService.hasWorkerOrderPermission(activeOperator, perm);

  const handleOperatorChange = (id: string) => {
    setActiveOperatorId(id);
    try {
      localStorage.setItem(ACTIVE_ORDER_OPERATOR_KEY, id);
    } catch {}
  };

  // Counts per workflow bucket
  const counts = useMemo(() => {
    let pending = 0;
    let preparing = 0;
    let ready = 0;
    let completed = 0;
    let cancelled = 0;
    const todayStr = new Date().toISOString().slice(0, 10);
    let completedTodayRevenue = 0;
    let openBillTotal = 0;

    for (const o of orders) {
      if (o.status === 'Pending' || o.status === 'Accepted') pending++;
      else if (o.status === 'Preparing') preparing++;
      else if (o.status === 'Ready' || o.status === 'Served') ready++;
      else if (o.status === 'Completed') completed++;
      else if (o.status === 'Cancelled') cancelled++;

      if (o.status === 'Completed') {
        if ((o.completedAt || o.updatedAt || o.createdAt || '').slice(0, 10) === todayStr) {
          completedTodayRevenue += Number(o.totalAmount) || 0;
        }
      } else if (o.status !== 'Cancelled') {
        openBillTotal += Number(o.totalAmount) || 0;
      }
    }

    return {
      all: orders.length,
      pending,
      preparing,
      ready,
      completed,
      cancelled,
      activeCount: pending + preparing + ready,
      completedTodayRevenue,
      openBillTotal,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...orders]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .filter((o) => {
        if (activeTab === 'pending' && o.status !== 'Pending' && o.status !== 'Accepted') return false;
        if (activeTab === 'preparing' && o.status !== 'Preparing') return false;
        if (activeTab === 'ready' && o.status !== 'Ready' && o.status !== 'Served') return false;
        if (activeTab === 'completed' && o.status !== 'Completed') return false;
        if (activeTab === 'cancelled' && o.status !== 'Cancelled') return false;

        if (orderTypeFilter !== 'all' && o.orderType !== orderTypeFilter) return false;

        if (q) {
          const itemNames = (o.items || []).map((i) => i.itemName.toLowerCase()).join(' ');
          const match =
            o.orderNumber.toLowerCase().includes(q) ||
            (o.customerName && o.customerName.toLowerCase().includes(q)) ||
            (o.customerPhone && o.customerPhone.toLowerCase().includes(q)) ||
            (o.tableNumber && o.tableNumber.toLowerCase().includes(q)) ||
            (o.roomNumber && o.roomNumber.toLowerCase().includes(q)) ||
            (o.deliveryAddress && o.deliveryAddress.toLowerCase().includes(q)) ||
            itemNames.includes(q);
          if (!match) return false;
        }
        return true;
      });
  }, [orders, activeTab, orderTypeFilter, searchQuery]);

  const handleQuickAdvance = (order: BusinessOrder, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextStatus = getNextRecommendedStatus(order.status);
    if (!nextStatus) return;

    if (nextStatus === 'Completed') {
      if (!canDo('completePayments')) {
        showToast('Permission required: Complete Payments');
        return;
      }
      setSelectedOrder(order);
      return;
    }

    const permNeeded: OrderPermissionKey =
      nextStatus === 'Accepted' ? 'acceptOrders' : 'updateOrderStatus';
    if (!canDo(permNeeded)) {
      showToast(`Permission required: ${permNeeded === 'acceptOrders' ? 'Accept Orders' : 'Update Order Status'}`);
      return;
    }

    const res = OrderService.transitionOrderStatus(order.id, nextStatus, actor);
    if (!res.success || !res.order) {
      showToast(res.error || 'Could not update order status.');
      return;
    }
    showToast(`Order #${res.order.orderNumber} -> ${res.order.status}`);
    refreshOrders();
  };

  if (!canDo('viewOrders')) {
    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Active Staff:</span>
          </div>
          <select
            aria-label="Select Active Staff Operator"
            value={activeOperatorId}
            onChange={(e) => handleOperatorChange(e.target.value)}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
          >
            <option value="owner">Owner / Admin (Full Access)</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}{w.role ? ` (${w.role})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">Orders View Restricted</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {activeOperator?.name || 'This staff profile'} does not have permission to view orders. Update Order Permissions in Staff Management.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8 animate-fadeIn">
      {/* Venue Header, Staff Operator & Add Order CTA */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {venueCopy.stationLabel}
              </h2>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-extrabold text-[#0E6A33] dark:text-emerald-300 uppercase">
                {venueType}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{venueCopy.subtitle}</p>
          </div>
          <button
            type="button"
            disabled={!canDo('createOrders')}
            onClick={() => {
              if (!canDo('createOrders')) {
                showToast('Permission required: Create Orders');
                return;
              }
              setEditingOrder(null);
              setShowCreateModal(true);
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Order</span>
          </button>
        </div>

        {/* Active Staff Selector */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Operator:
            </span>
            <select
              aria-label="Active Orders Operator"
              value={activeOperatorId}
              onChange={(e) => handleOperatorChange(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-900 dark:text-white"
            >
              <option value="owner">Owner / Admin</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}{w.role ? ` (${w.role})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Active Queue</div>
          <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
            {counts.activeCount}
          </div>
          <div className="text-[10px] text-slate-400 tabular-nums">
            {counts.pending} pending · {counts.preparing} prep
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ready / Served</div>
          <div className="text-lg font-black text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
            {counts.ready}
          </div>
          <div className="text-[10px] text-slate-400">Awaiting settlement</div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Open Orders Total</div>
          <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
            {formatCurrency(counts.openBillTotal, currency)}
          </div>
          <div className="text-[10px] text-slate-400">Unbilled active tabs</div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Completed Today</div>
          <div className="text-sm sm:text-base font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums mt-0.5 truncate">
            {formatCurrency(counts.completedTodayRevenue, currency)}
          </div>
          <div className="text-[10px] text-slate-400 tabular-nums">{counts.completed} total completed</div>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {(
          [
            { id: 'all', label: 'All Orders', count: counts.all },
            { id: 'pending', label: 'Pending', count: counts.pending },
            { id: 'preparing', label: 'Preparing', count: counts.preparing },
            { id: 'ready', label: 'Ready', count: counts.ready },
            { id: 'completed', label: 'Completed', count: counts.completed },
            { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
          ] as { id: OrderTabFilter; label: string; count: number }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                active
                  ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Venue Order Type Filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, guest, table, room or item..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <select
          aria-label="Filter by Order Type"
          value={orderTypeFilter}
          onChange={(e) => setOrderTypeFilter(e.target.value as OrderType | 'all')}
          className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
        >
          <option value="all">All Order Types</option>
          {venueOrderTypes.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <ClipboardList className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
            {orders.length === 0 ? `No ${venueCopy.stationLabel} Yet` : 'No Orders Match Your Filters'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {orders.length === 0
              ? 'Create your first order using stock-linked units, digital menu items, or custom dishes and drinks.'
              : 'Try clearing the search bar or switching order status tabs.'}
          </p>
          {orders.length === 0 && canDo('createOrders') && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingOrder(null);
                  setShowCreateModal(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add First Order</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredOrders.map((order) => {
            const nextStatus = getNextRecommendedStatus(order.status);
            const nextLabel = getNextActionLabel(order.status);
            const itemsSummary = (order.items || [])
              .slice(0, 3)
              .map((it) => `${it.quantity}${it.unitName ? ` ${it.unitName}` : 'x'} ${it.itemName}`)
              .join(', ');
            const moreCount = Math.max(0, (order.items || []).length - 3);

            return (
              <div
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 p-3.5 space-y-2.5 transition cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                        #{order.orderNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${STATUS_BADGE_MAP[order.status]}`}
                      >
                        {order.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                        {ORDER_TYPE_META[order.orderType]?.label || order.orderType}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1 truncate">
                      {formatOrderLocationSummary(order)}
                      {order.customerName ? ` · ${order.customerName}` : ''}
                      {order.staffName ? ` · ${order.staffName}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(order.totalAmount, currency)}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {itemsSummary}
                  {moreCount > 0 ? ` +${moreCount} more` : ''}
                </div>

                {/* Compact Action Strip */}
                <div
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!canDo('printTicketsAndReceipts')}
                      onClick={async () => {
                        const res = await OrderReceiptService.printKitchenTicket(order);
                        showToast(res.message);
                      }}
                      title="Print Kitchen/Bar Ticket"
                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                      <span>Ticket</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canDo('printTicketsAndReceipts')}
                      onClick={async () => {
                        const res = await OrderReceiptService.printCustomerReceipt(order);
                        showToast(res.message);
                      }}
                      title="Print Receipt"
                      className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canDo('printTicketsAndReceipts')}
                      onClick={async () => {
                        const res = await OrderReceiptService.downloadOrderReceiptPdf(order);
                        showToast(res.message);
                      }}
                      title="Download PDF Receipt"
                      className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canDo('printTicketsAndReceipts')}
                      onClick={async () => {
                        const res = await OrderReceiptService.shareOrderReceipt(order);
                        if (res.message) showToast(res.message);
                      }}
                      title="Share Receipt"
                      className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Details</span>
                    </button>
                    {nextStatus && nextLabel && (
                      <button
                        type="button"
                        onClick={(e) => handleQuickAdvance(order, e)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{nextLabel}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CreateOrderModal
        isOpen={showCreateModal}
        venueType={venueType}
        currency={currency}
        customers={customers}
        products={products}
        editingOrder={editingOrder}
        actor={actor}
        onClose={() => {
          setShowCreateModal(false);
          setEditingOrder(null);
        }}
        onSaved={() => {
          refreshOrders();
        }}
        showToast={showToast}
      />

      <OrderDetailModal
        order={selectedOrder}
        currency={currency}
        activeOperator={activeOperator}
        actor={actor}
        onClose={() => setSelectedOrder(null)}
        onOrderUpdated={(updated) => {
          setSelectedOrder(updated);
          refreshOrders();
        }}
        onOrderDeleted={() => {
          setSelectedOrder(null);
          refreshOrders();
        }}
        onRequestEdit={(ord) => {
          setSelectedOrder(null);
          setEditingOrder(ord);
          setShowCreateModal(true);
        }}
        showToast={showToast}
      />
    </div>
  );
};
