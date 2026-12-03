import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Printer,
  Share2,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { BusinessOrder, BusinessWorker, OrderPermissionKey, OrderStatus, PaymentMethod } from '../types';
import { StorageService } from '../services/storage';
import { OrderActor, OrderService } from '../services/orderService';
import { OrderReceiptService } from '../services/orderReceiptService';
import { formatCurrency } from '../utils/currencies';
import {
  formatOrderLocationSummary,
  getNextActionLabel,
  getNextRecommendedStatus,
  getVenueOrderCopy,
  ORDER_TYPE_META,
} from '../utils/orderHelpers';
import { PhoneInputField } from './PhoneInputField';

interface OrderDetailModalProps {
  order: BusinessOrder | null;
  currency: string;
  activeOperator: BusinessWorker | null;
  actor: OrderActor;
  onClose: () => void;
  onOrderUpdated: (updated: BusinessOrder) => void;
  onOrderDeleted: (orderId: string) => void;
  onRequestEdit: (order: BusinessOrder) => void;
  showToast: (msg: string) => void;
}

const STATUS_BADGE_MAP: Record<OrderStatus, string> = {
  Pending: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  Accepted: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  Preparing: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70',
  Ready: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/70',
  Served: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
  Completed: 'bg-emerald-600 text-white border-emerald-600',
  Cancelled: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
};

const PAYMENT_METHOD_OPTIONS: PaymentMethod[] = ['Cash', 'Mobile Money', 'Card', 'Bank', 'Check', 'Other'];

export const OrderDetailModal: React.FC<OrderDetailModalProps> = ({
  order,
  currency,
  activeOperator,
  actor,
  onClose,
  onOrderUpdated,
  onOrderDeleted,
  onRequestEdit,
  showToast,
}) => {
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showPaymentBox, setShowPaymentBox] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [payCustomerName, setPayCustomerName] = useState<string>('');
  const [payCustomerPhone, setPayCustomerPhone] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [actionError, setActionError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!order) return;
    setShowCancelBox(false);
    setCancelReason('');
    setShowPaymentBox(false);
    setPaymentMethod(order.paymentMethod || 'Cash');
    setAmountPaid(String(order.totalAmount || 0));
    setPayCustomerName(order.customerName || '');
    setPayCustomerPhone(order.customerPhone || '');
    setDueDate(new Date().toISOString().slice(0, 10));
    setActionError(null);
    setIsBusy(false);
  }, [order?.id, order?.status, order?.updatedAt]);

  if (!order) return null;

  const canDo = (perm: OrderPermissionKey) => StorageService.hasWorkerOrderPermission(activeOperator, perm);
  const venueCopy = getVenueOrderCopy(order.venueType);
  const nextStatus = getNextRecommendedStatus(order.status);
  const nextLabel = getNextActionLabel(order.status);
  const canEditOrder =
    (order.status === 'Pending' || order.status === 'Accepted') &&
    !order.stockDeducted &&
    !order.salesRecorded &&
    canDo('createOrders');

  const canAdvance =
    nextStatus !== null &&
    (nextStatus === 'Accepted'
      ? canDo('acceptOrders')
      : nextStatus === 'Completed'
      ? canDo('completePayments')
      : canDo('updateOrderStatus'));

  const canCompleteDirect =
    (order.status === 'Ready' || order.status === 'Served') && canDo('completePayments');

  const canCancel =
    order.status !== 'Completed' && order.status !== 'Cancelled' && canDo('cancelOrders');

  const handleAdvanceStatus = () => {
    if (!nextStatus || isBusy) return;
    if (nextStatus === 'Completed') {
      setShowPaymentBox(true);
      return;
    }
    setActionError(null);
    setIsBusy(true);
    try {
      const res = OrderService.transitionOrderStatus(order.id, nextStatus, actor);
      if (!res.success || !res.order) {
        setActionError(res.error || 'Failed to update order status.');
        return;
      }
      showToast(`Order #${res.order.orderNumber} marked ${res.order.status}`);
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmCancel = () => {
    if (isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      const res = OrderService.transitionOrderStatus(order.id, 'Cancelled', actor, {
        reason: cancelReason,
      });
      if (!res.success || !res.order) {
        setActionError(res.error || 'Could not cancel order.');
        return;
      }
      showToast(
        order.stockDeducted
          ? `Order #${res.order.orderNumber} cancelled & deducted stock restored`
          : `Order #${res.order.orderNumber} cancelled`
      );
      setShowCancelBox(false);
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmPayment = () => {
    if (isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      const parsedPaid = Math.max(0, parseFloat(amountPaid) || 0);
      const res = OrderService.completeOrderPayment(order.id, {
        amountPaid: parsedPaid,
        paymentMethod,
        customerId: order.customerId,
        customerName: payCustomerName.trim() || undefined,
        customerPhone: payCustomerPhone.trim() || undefined,
        dueDate,
        actor,
      });
      if (!res.success || !res.order) {
        setActionError(res.error || 'Could not complete order payment.');
        return;
      }
      showToast(`Order #${res.order.orderNumber} completed & receipt issued!`);
      setShowPaymentBox(false);
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteOrder = () => {
    if (order.status === 'Completed' || order.salesRecorded) return;
    const ok = StorageService.deleteOrder(order.id);
    if (ok) {
      showToast(`Removed order #${order.orderNumber}`);
      onOrderDeleted(order.id);
      onClose();
    }
  };

  const handlePrintTicket = async () => {
    if (!canDo('printTicketsAndReceipts')) {
      showToast('Permission required: Print Tickets & Receipts');
      return;
    }
    const res = await OrderReceiptService.printKitchenTicket(order);
    showToast(res.message);
  };

  const handlePrintReceipt = async () => {
    if (!canDo('printTicketsAndReceipts')) {
      showToast('Permission required: Print Tickets & Receipts');
      return;
    }
    const res = await OrderReceiptService.printCustomerReceipt(order);
    showToast(res.message);
  };

  const handleDownloadPdf = async () => {
    if (!canDo('printTicketsAndReceipts')) {
      showToast('Permission required: Print Tickets & Receipts');
      return;
    }
    const res = await OrderReceiptService.downloadOrderReceiptPdf(order);
    showToast(res.message);
  };

  const handleShareReceipt = async () => {
    if (!canDo('printTicketsAndReceipts')) {
      showToast('Permission required: Print Tickets & Receipts');
      return;
    }
    const res = await OrderReceiptService.shareOrderReceipt(order);
    if (res.message) showToast(res.message);
  };

  const paidNum = Math.max(0, parseFloat(amountPaid) || 0);
  const previewBalanceDue = Math.max(0, (order.totalAmount || 0) - paidNum);

  return (
    <div className="fixed inset-0 z-[115] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 w-full sm:max-w-2xl max-h-[94dvh] sm:rounded-2xl rounded-t-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-slate-900 dark:text-white tabular-nums">
                #{order.orderNumber}
              </h3>
              <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold ${STATUS_BADGE_MAP[order.status]}`}>
                {order.status}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold">
                {ORDER_TYPE_META[order.orderType]?.label || order.orderType}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {formatOrderLocationSummary(order)} · {new Date(order.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order details"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-slate-50/70 dark:bg-slate-950/40">
          {actionError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {actionError}
            </div>
          )}

          {/* Customer, Staff & Stock Integrity Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Guest / Customer
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{order.customerName || 'Walk-in Guest'}</span>
              </div>
              {order.customerPhone && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{order.customerPhone}</div>
              )}
              {order.deliveryAddress && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Address: {order.deliveryAddress}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Handling & Stock Status
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {order.staffName || 'Owner / Admin'}
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    order.stockDeducted
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {order.stockDeducted ? 'Stock Deducted' : 'Stock Pending Prep'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    order.salesRecorded
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {order.salesRecorded ? 'Sales Recorded' : 'Unbilled'}
                </span>
              </div>
            </div>
          </div>

          {/* Items Breakdown */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Order Items ({order.items.length})
              </span>
              {canEditOrder && (
                <button
                  type="button"
                  onClick={() => onRequestEdit(order)}
                  className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Items</span>
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {order.items.map((item) => (
                <div key={item.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      <span className="tabular-nums">{item.quantity}</span>{' '}
                      {item.unitName || 'x'} · {item.itemName}
                      {item.variant ? ` (${item.variant})` : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {formatCurrency(item.unitPrice, currency)} per {item.unitName || 'unit'}
                      {item.productId && item.baseUnitsDeducted
                        ? ` · ${item.baseUnitsDeducted} base units`
                        : ''}
                    </div>
                    {item.specialInstructions && (
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 mt-1">
                        Prep Note: {item.specialInstructions}
                      </div>
                    )}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatCurrency(item.subtotal, currency)}
                  </div>
                </div>
              ))}
            </div>

            {/* Totals Summary */}
            <div className="px-3.5 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums">{formatCurrency(order.subtotal, currency)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Discount</span>
                  <span className="font-semibold tabular-nums">-{formatCurrency(order.discountAmount, currency)}</span>
                </div>
              )}
              {order.additionalCharges > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Service / Packaging Charges</span>
                  <span className="font-semibold tabular-nums">+{formatCurrency(order.additionalCharges, currency)}</span>
                </div>
              )}
              {order.deliveryFee > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Delivery Fee</span>
                  <span className="font-semibold tabular-nums">+{formatCurrency(order.deliveryFee, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-slate-900 dark:text-white pt-1.5 border-t border-slate-200 dark:border-slate-700">
                <span>Total Amount</span>
                <span className="tabular-nums">{formatCurrency(order.totalAmount, currency)}</span>
              </div>
              {order.status === 'Completed' && (
                <>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300 pt-1">
                    <span>Paid ({order.paymentMethod || 'Cash'})</span>
                    <span className="font-bold tabular-nums">{formatCurrency(order.amountPaid, currency)}</span>
                  </div>
                  {order.balanceDue > 0 && (
                    <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                      <span>Balance Recorded as Debt</span>
                      <span className="tabular-nums">{formatCurrency(order.balanceDue, currency)}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {order.notes && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-700 dark:text-slate-300">
              <span className="font-bold text-slate-900 dark:text-white">Notes: </span>
              {order.notes}
            </div>
          )}

          {order.cancellationReason && (
            <div className="bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200 dark:border-rose-800/70 p-3 text-xs text-rose-800 dark:text-rose-200">
              <span className="font-bold">Cancellation Reason: </span>
              {order.cancellationReason}
            </div>
          )}

          {/* Complete & Collect Payment Form */}
          {showPaymentBox && order.status !== 'Completed' && order.status !== 'Cancelled' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-emerald-300 dark:border-emerald-700 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#0E6A33]" />
                  <span>Complete Order & Record Payment</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowPaymentBox(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Payment Method
                  </label>
                  <select
                    aria-label="Order Payment Method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {PAYMENT_METHOD_OPTIONS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Amount Paid ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Customer Name {previewBalanceDue > 0 ? <span className="text-rose-500">*</span> : null}
                  </label>
                  <input
                    type="text"
                    value={payCustomerName}
                    onChange={(e) => setPayCustomerName(e.target.value)}
                    placeholder="Walk-in or guest name"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Customer Phone
                  </label>
                  <PhoneInputField
                    value={payCustomerPhone}
                    onChange={setPayCustomerPhone}
                    placeholder="Phone number"
                  />
                </div>
              </div>
              {previewBalanceDue > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-800 dark:text-amber-200 tabular-nums">
                    Remaining balance {formatCurrency(previewBalanceDue, currency)} will be saved to Debts.
                  </span>
                  <input
                    type="date"
                    aria-label="Debt Due Date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  />
                </div>
              )}
              <button
                type="button"
                disabled={isBusy}
                onClick={handleConfirmPayment}
                className="w-full min-h-[42px] rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm Payment & Generate Receipt</span>
              </button>
            </div>
          )}

          {/* Cancel Order Reason Prompt */}
          {showCancelBox && canCancel && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-rose-300 dark:border-rose-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Cancel Order #{order.orderNumber}</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowCancelBox(false)}
                  className="text-xs font-bold text-slate-500 cursor-pointer"
                >
                  Close
                </button>
              </div>
              {order.stockDeducted && (
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Stock deducted for preparation will automatically be restored upon cancellation.
                </p>
              )}
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancelling (e.g. Guest changed mind, Out of item)"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={isBusy || !cancelReason.trim()}
                onClick={handleConfirmCancel}
                className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          )}

          {/* Printing, Receipt, PDF & Share Actions */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Tickets, Receipts & Sharing
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={handlePrintTicket}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                title={venueCopy.ticketTitle}
              >
                <ClipboardList className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
                <span>Prep Ticket</span>
              </button>
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={handlePrintReceipt}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={handleDownloadPdf}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>Save PDF</span>
              </button>
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={handleShareReceipt}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>Share</span>
              </button>
            </div>
          </div>

          {/* Status History Timeline */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Order Status Timeline</span>
            </span>
            <div className="space-y-2">
              {(order.statusHistory || []).map((entry, idx) => (
                <div key={`${entry.status}-${entry.at}-${idx}`} className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{entry.status}</span>
                    {entry.staffName && (
                      <span className="text-slate-500 dark:text-slate-400"> · {entry.staffName}</span>
                    )}
                    {entry.note && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{entry.note}</div>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                    {new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Primary Workflow Actions */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {canCancel && !showCancelBox && (
              <button
                type="button"
                onClick={() => setShowCancelBox(true)}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                <span>Cancel Order</span>
              </button>
            )}
            {order.status !== 'Completed' && !order.salesRecorded && order.status === 'Cancelled' && (
              <button
                type="button"
                onClick={handleDeleteOrder}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
            {canCompleteDirect && nextStatus !== 'Completed' && (
              <button
                type="button"
                onClick={() => setShowPaymentBox(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#0E6A33] text-[#0E6A33] dark:text-emerald-400 dark:border-emerald-600 text-xs font-extrabold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
              >
                Collect Payment
              </button>
            )}
            {canAdvance && nextStatus && nextLabel && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleAdvanceStatus}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{nextLabel}</span>
              </button>
            )}
            {order.status === 'Completed' && (
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>View / Print Receipt</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
