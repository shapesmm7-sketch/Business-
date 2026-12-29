import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRightLeft,
  BedDouble,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  Edit3,
  FileText,
  History,
  Layers,
  LogIn,
  LogOut,
  Printer,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  BusinessDepartment,
  BusinessOrder,
  BusinessWorker,
  OrderDepartmentTask,
  OrderPermissionKey,
  OrderStatus,
  PaymentMethod,
} from '../types';
import { StorageService } from '../services/storage';
import { OrderActor, OrderService } from '../services/orderService';
import { OrderReceiptService } from '../services/orderReceiptService';
import { formatCurrency } from '../utils/currencies';
import {
  formatOrderLocationSummary,
  getNextActionLabel,
  getNextRecommendedStatus,
  getOrderSourceLabel,
  getOrderTypeDisplayLabel,
  getVenueOrderCopy,
  isCustomerOrder,
  isOrderPreparingOrLater,
} from '../utils/orderHelpers';
import { ForwardOrderModal } from './ForwardOrderModal';
import { PhoneInputField } from './PhoneInputField';
import { ThermalPrinterSetupModal } from './BluetoothPrinterSettings';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface OrderDetailModalProps {
  order: BusinessOrder | null;
  currency: string;
  activeOperator: BusinessWorker | null;
  actor: OrderActor;
  workers?: BusinessWorker[];
  departments?: BusinessDepartment[];
  allOrders?: BusinessOrder[];
  onClose: () => void;
  onOrderUpdated: (updated: BusinessOrder) => void;
  onOrderDeleted: (orderId: string) => void;
  onRequestEdit: (order: BusinessOrder) => void;
  showToast: (msg: string) => void;
  showConfirm?: (title: string, message: string, onConfirm: () => void) => void;
}

export const ORDER_STATUS_BADGE_MAP: Record<OrderStatus, string> = {
  Pending: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  New: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  Assigned: 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800/70',
  Accepted: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  Preparing: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70',
  Ready: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/70',
  Served: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
  'Awaiting Payment Confirmation': 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/70',
  Completed: 'bg-[#0E6A33] text-white border-[#0E6A33]',
  Cancelled: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
  Reserved: 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/70',
  'Checked In': 'bg-sky-600 text-white border-sky-600',
  'Checked Out': 'bg-slate-600 text-white border-slate-600',
  'No Show': 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

const PAYMENT_METHOD_OPTIONS: PaymentMethod[] = ['Cash', 'Mobile Money', 'Momo Pay', 'Airtel Pay', 'Card', 'Bank', 'Check', 'Other'];

export const OrderDetailModal: React.FC<OrderDetailModalProps> = ({
  order,
  currency,
  activeOperator,
  actor,
  workers,
  departments,
  allOrders,
  onClose,
  onOrderUpdated,
  onOrderDeleted,
  onRequestEdit,
  showToast,
  showConfirm,
}) => {
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showPaymentBox, setShowPaymentBox] = useState(false);
  const [showInstallmentBox, setShowInstallmentBox] = useState(false);
  const [showRefundBox, setShowRefundBox] = useState(false);
  const [showForwardModal, setShowForwardModal] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [payCustomerName, setPayCustomerName] = useState<string>('');
  const [payCustomerPhone, setPayCustomerPhone] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  // Installment inputs
  const [instAmount, setInstAmount] = useState<string>('');
  const [instMethod, setInstMethod] = useState<string>('Cash');
  const [instRef, setInstRef] = useState<string>('');
  const [instSubmitVerify, setInstSubmitVerify] = useState<boolean>(false);

  // Refund inputs
  const [refundAmount, setRefundAmount] = useState<string>('');
  const [refundMethod, setRefundMethod] = useState<string>('Cash');
  const [refundReason, setRefundReason] = useState<string>('');

  const [actionError, setActionError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [printerSetupState, setPrinterSetupState] = useState<{
    open: boolean;
    error?: string;
    retryAction?: () => Promise<{ success: boolean; message: string; needsPrinterSetup?: boolean }>;
  }>({ open: false });
  const [showConfirmDelete, setShowConfirmDelete] = useState<boolean>(false);
  const [showRoomCheckInBox, setShowRoomCheckInBox] = useState<boolean>(false);
  const [roomCheckInExpectedOut, setRoomCheckInExpectedOut] = useState<string>('');

  useEffect(() => {
    if (!order) return;
    setShowCancelBox(false);
    setCancelReason('');
    setShowPaymentBox(false);
    setShowInstallmentBox(false);
    setShowRefundBox(false);
    setShowConfirmDelete(false);
    setShowRoomCheckInBox(false);
    const expIso = order.roomBooking?.expectedCheckoutAt;
    const baseDate = expIso ? new Date(expIso) : new Date(Date.now() + 86400000);
    const validDate = Number.isNaN(baseDate.getTime()) ? new Date(Date.now() + 86400000) : baseDate;
    if (!expIso) validDate.setHours(11, 0, 0, 0);
    setRoomCheckInExpectedOut(
      new Date(validDate.getTime() - validDate.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    );
    setPaymentMethod(order.paymentMethod || 'Cash');
    const remaining = Math.max(0, (order.totalAmount || 0) - Math.max(0, (order.amountPaid || 0) - (order.refundedAmount || 0)));
    setAmountPaid(String(order.amountPaid > 0 ? order.amountPaid : order.totalAmount || 0));
    setInstAmount(String(remaining > 0 ? remaining : order.totalAmount || 0));
    setInstMethod(order.paymentMethod || 'Cash');
    setInstRef('');
    setInstSubmitVerify(false);
    setRefundAmount(String(Math.max(0, (order.amountPaid || 0) - (order.refundedAmount || 0))));
    setRefundMethod(order.paymentMethod || 'Cash');
    setRefundReason('');
    setPayCustomerName(order.customerName || '');
    setPayCustomerPhone(order.customerPhone || '');
    setDueDate(new Date().toISOString().slice(0, 10));
    setActionError(null);
    setIsBusy(false);
  }, [order?.id, order?.status, order?.updatedAt]);

  if (!order) return null;

  const actorCtx = StorageService.getActiveActorContext();
  const canDo = (perm: OrderPermissionKey) =>
    actorCtx.isOwner ||
    (activeOperator
      ? StorageService.hasWorkerOrderPermission(activeOperator, perm)
      : StorageService.hasCurrentActorPermission(perm));

  const isAdminActor = actorCtx.isOwner && !activeOperator;
  const lockedByPreparing = !isAdminActor && isOrderPreparingOrLater(order.status);

  const isOrderClosed =
    ['Completed', 'Checked Out', 'Cancelled', 'No Show'].includes(order.status) ||
    Boolean(order.salesRecorded);
  const isOrderServedOrClosed = isOrderClosed || order.status === 'Served';

  const venueCopy = getVenueOrderCopy(order.venueType);
  const isRoomOrder = order.orderKind === 'room' || order.orderType === 'room_booking';
  const nextStatus = isOrderClosed ? null : getNextRecommendedStatus(order.status, order.orderKind);
  const nextLabel = isOrderClosed ? null : getNextActionLabel(order.status, order.orderKind);

  const canEditOrder =
    !isOrderClosed &&
    ((isAdminActor && !order.salesRecorded) ||
      (!lockedByPreparing &&
        ['Pending', 'New', 'Assigned', 'Accepted'].includes(order.status) &&
        !order.stockDeducted &&
        !order.salesRecorded &&
        canDo('createOrders')));

  const canAdvance =
    !isOrderClosed &&
    nextStatus !== null &&
    (nextStatus === 'Accepted'
      ? canDo('acceptOrders') || canDo('updateOrderStatus')
      : nextStatus === 'Completed'
      ? canDo('completePayments') || canDo('confirmPaymentVerification')
      : nextStatus === 'Awaiting Payment Confirmation'
      ? canDo('recordPayments') || canDo('updateOrderStatus')
      : canDo('updateOrderStatus'));

  const canRecordInstallment =
    !isOrderClosed &&
    (canDo('recordPayments') || canDo('completePayments'));

  const canCompleteDirect =
    !isOrderClosed &&
    !order.salesRecorded &&
    (canDo('completePayments') || canDo('confirmPaymentVerification'));

  const canRefund =
    (order.amountPaid || 0) > (order.refundedAmount || 0) && canDo('refundOrders');

  const canCancel =
    (isAdminActor || !lockedByPreparing) &&
    !isOrderClosed &&
    (isAdminActor || canDo('cancelOrders'));

  const canDeleteOrder =
    !activeOperator && actorCtx.isAssignedAdmin
      ? StorageService.canAdminDelete()
      : isAdminActor ||
        (!lockedByPreparing &&
          order.status !== 'Completed' &&
          order.status !== 'Checked Out' &&
          !order.salesRecorded &&
          canDo('deleteOrders'));

  const canForward =
    !['Completed', 'Cancelled', 'Checked Out'].includes(order.status) && canDo('forwardOrders');

  const resolvedWorkers = workers || StorageService.getWorkers();
  const resolvedDepts = departments || StorageService.getDepartments();
  const resolvedOrders = allOrders || StorageService.getOrders();

  const handleAdvanceStatus = async () => {
    if (!nextStatus || isBusy) return;
    if (nextStatus === 'Completed') {
      setShowPaymentBox(true);
      return;
    }
    const executeAdvance = async () => {
      setActionError(null);
      setIsBusy(true);
      try {
        const res = await OrderService.transitionOrderStatus(order.id, nextStatus, actor);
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

    if (showConfirm) {
      showConfirm(
        'Confirm Order Status Change',
        `Are you sure you want to change this order to ${nextStatus}?`,
        () => {
          void executeAdvance();
        }
      );
    } else {
      await executeAdvance();
    }
  };

  const handleRoomTransition = async (
    target: 'Checked In' | 'Checked Out' | 'No Show',
    expectedCheckoutAtOverride?: string
  ) => {
    if (isBusy) return;
    const executeTransition = async () => {
      setActionError(null);
      setIsBusy(true);
      try {
        const res = await OrderService.transitionOrderStatus(order.id, target, actor, {
          expectedCheckoutAt: expectedCheckoutAtOverride,
        });
        if (!res.success || !res.order) {
          setActionError(res.error || `Could not mark ${target}.`);
          return;
        }
        setShowRoomCheckInBox(false);
        showToast(`Room ${order.roomBooking?.roomNumber || order.roomNumber || ''} → ${res.order.status}`);
        onOrderUpdated(res.order);
      } finally {
        setIsBusy(false);
      }
    };

    if (showConfirm && target !== 'Checked In') {
      showConfirm(
        'Confirm Room Status Change',
        `Are you sure you want to change this room order to ${target}?`,
        () => {
          void executeTransition();
        }
      );
    } else {
      await executeTransition();
    }
  };

  const handleClaimTask = async (taskId: string) => {
    if (isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      const res = await OrderService.claimDepartmentTask(order.id, taskId);
      if (!res.success || !res.order) {
        setActionError(res.error || 'Could not claim department task.');
        return;
      }
      showToast('Task claimed');
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const handleTaskStatus = async (taskId: string, status: OrderDepartmentTask['status']) => {
    if (isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      const res = await OrderService.updateDepartmentTaskStatus(order.id, taskId, status);
      if (!res.success || !res.order) {
        setActionError(res.error || 'Could not update task progress.');
        return;
      }
      showToast(`Department task marked ${status}`);
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      const res = await OrderService.transitionOrderStatus(order.id, 'Cancelled', actor, {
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

  const handleRecordInstallment = async () => {
    if (isBusy) return;
    const amt = Math.max(0, parseFloat(instAmount) || 0);
    if (amt <= 0) {
      setActionError('Enter a valid installment amount greater than 0.');
      return;
    }
    setActionError(null);
    setIsBusy(true);
    try {
      const res = await OrderService.recordOrderPayment(order.id, {
        amount: amt,
        method: instMethod,
        reference: instRef.trim() || undefined,
        submitForVerification: instSubmitVerify,
      });
      if (!res.success || !res.order) {
        setActionError(res.error || 'Could not record payment installment.');
        return;
      }
      showToast(
        instSubmitVerify
          ? `Payment recorded & sent for confirmation (#${res.order.orderNumber})`
          : `Recorded payment installment (${formatCurrency(amt, currency)})`
      );
      setShowInstallmentBox(false);
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      const parsedPaid = Math.max(0, parseFloat(amountPaid) || 0);
      const res = await OrderService.completeOrderPayment(order.id, {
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
      showToast(`Order #${res.order.orderNumber} verified, completed & receipt issued!`);
      setShowPaymentBox(false);
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmRefund = async () => {
    if (isBusy) return;
    const amt = Math.max(0, parseFloat(refundAmount) || 0);
    if (amt <= 0 || !refundReason.trim()) {
      setActionError('Enter a valid refund amount and reason.');
      return;
    }
    setActionError(null);
    setIsBusy(true);
    try {
      const res = await OrderService.refundOrder(order.id, {
        amount: amt,
        method: refundMethod,
        reason: refundReason.trim(),
      });
      if (!res.success || !res.order) {
        setActionError(res.error || 'Could not process refund.');
        return;
      }
      showToast(`Refund of ${formatCurrency(amt, currency)} recorded.`);
      setShowRefundBox(false);
      onOrderUpdated(res.order);
    } finally {
      setIsBusy(false);
    }
  };

  const executeDeleteOrder = async () => {
    if (!canDeleteOrder || isBusy) return;
    setActionError(null);
    setIsBusy(true);
    try {
      const res = await OrderService.deleteOrder(order.id);
      if (!res.success) {
        setActionError(res.error || 'Could not delete order.');
        return;
      }
      showToast(`Deleted order #${order.orderNumber}`);
      onOrderDeleted(order.id);
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteOrder = () => {
    if (!canDeleteOrder || isBusy) return;
    setShowConfirmDelete(true);
  };

  const handlePrintTicket = async () => {
    if (!canDo('printTicketsAndReceipts')) {
      showToast('Permission required: Print Tickets & Receipts');
      return;
    }
    const runPrint = () => OrderReceiptService.printKitchenTicket(order);
    const res = await runPrint();
    if (res.needsPrinterSetup || !res.success) {
      setPrinterSetupState({ open: true, error: res.message, retryAction: runPrint });
      return;
    }
    showToast(res.message);
  };

  const handlePrintReceipt = async () => {
    if (!canDo('printTicketsAndReceipts')) {
      showToast('Permission required: Print Tickets & Receipts');
      return;
    }
    const runPrint = () => OrderReceiptService.printCustomerReceipt(order);
    const res = await runPrint();
    if (res.needsPrinterSetup || !res.success) {
      setPrinterSetupState({ open: true, error: res.message, retryAction: runPrint });
      return;
    }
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

  const modalContent = (
    <div className="fixed inset-0 z-[9995] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 w-full sm:max-w-2xl max-h-[92dvh] sm:rounded-2xl rounded-t-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-slate-900 dark:text-white tabular-nums">
                #{order.orderNumber}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold ${
                  ORDER_STATUS_BADGE_MAP[order.status] || ORDER_STATUS_BADGE_MAP.Pending
                }`}
              >
                {order.status}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold">
                {getOrderTypeDisplayLabel(order)}
              </span>
              <span
                className={`px-2 py-0.5 rounded-lg text-[11px] font-black tracking-wide ${
                  isCustomerOrder(order)
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {getOrderSourceLabel(order)}
              </span>
              {order.branchName && (
                <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                  {order.branchName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {formatOrderLocationSummary(order)} ·{' '}
              {new Date(order.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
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

          {/* Customer, Assignment & Stock Integrity Bar */}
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

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Handling & Dispatch
                </span>
                {canForward && (
                  <button
                    type="button"
                    onClick={() => setShowForwardModal(true)}
                    className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    <span>Forward</span>
                  </button>
                )}
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {isCustomerOrder(order)
                  ? `Placed by: Customer via QR${order.qrLabel ? ` (${order.qrLabel})` : ''}`
                  : `Created by: ${order.createdByWorkerName || order.staffName || 'Owner / Admin'}`}
              </div>
              {order.assignedAttendantName && (
                <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  Assigned Attendant: {order.assignedAttendantName}
                </div>
              )}
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    order.stockDeducted
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {order.stockDeducted ? 'Stock Deducted' : 'Stock Pending Completion'}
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

          {/* Room Booking Details Card */}
          {isRoomOrder && order.roomBooking && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-indigo-200 dark:border-indigo-900/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    Room {order.roomBooking.roomNumber} ·{' '}
                    {order.roomBooking.pricingRuleApplied || order.roomBooking.stayType}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {order.status === 'Reserved' && canDo('updateOrderStatus') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setShowRoomCheckInBox((prev) => !prev)}
                      className="px-2.5 py-1 rounded-lg bg-[#0E6A33] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <LogIn className="w-3 h-3" />
                      <span>Check In</span>
                    </button>
                  )}
                  {order.status === 'Checked In' && canDo('updateOrderStatus') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRoomTransition('Checked Out')}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Check Out</span>
                    </button>
                  )}
                </div>
              </div>
              {showRoomCheckInBox && order.status === 'Reserved' && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-sky-900 dark:text-sky-200">
                      Set Scheduled Checkout Time (Auto-Checkout Enabled)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRoomCheckInBox(false)}
                      className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="datetime-local"
                      value={roomCheckInExpectedOut}
                      onChange={(e) => setRoomCheckInExpectedOut(e.target.value)}
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        const parsed = roomCheckInExpectedOut ? new Date(roomCheckInExpectedOut) : null;
                        const iso = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : undefined;
                        void handleRoomTransition('Checked In', iso);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {isBusy ? 'Checking In...' : 'Confirm Check-In'}
                    </button>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-400 font-semibold">Scheduled In</div>
                  <div className="font-bold text-slate-800 dark:text-white tabular-nums">
                    {new Date(order.roomBooking.checkInAt).toLocaleString([], {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-400 font-semibold">Expected Out</div>
                  <div className="font-bold text-slate-800 dark:text-white tabular-nums">
                    {new Date(order.roomBooking.expectedCheckoutAt).toLocaleString([], {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-400 font-semibold">Actual Check-In</div>
                  <div className="font-bold text-slate-800 dark:text-white tabular-nums">
                    {order.roomBooking.actualCheckInAt
                      ? new Date(order.roomBooking.actualCheckInAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Pending'}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-400 font-semibold">Actual Check-Out</div>
                  <div className="font-bold text-slate-800 dark:text-white tabular-nums">
                    {order.roomBooking.actualCheckoutAt
                      ? new Date(order.roomBooking.actualCheckoutAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Still in stay'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Department Tasks Breakdown */}
          {Array.isArray(order.departmentTasks) && order.departmentTasks.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0E6A33]" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Department Stations ({order.departmentTasks.length})
                </span>
              </div>
              <div className="space-y-2">
                {order.departmentTasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          {task.departmentName}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                          {task.status}
                        </span>
                        {task.claimedByWorkerName && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Claimed by {task.claimedByWorkerName}
                          </span>
                        )}
                      </div>
                      {task.itemsSnapshot && task.itemsSnapshot.length > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {task.itemsSnapshot.map((it) => `${it.quantity}x ${it.itemName}`).join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      {!isOrderServedOrClosed &&
                        !task.claimedByWorkerId &&
                        task.status === 'Pending' &&
                        (canDo('acceptOrders') || canDo('prepareItems')) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleClaimTask(task.id)}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Claim
                          </button>
                        )}
                      {!isOrderServedOrClosed &&
                        (task.status === 'Pending' || task.status === 'Claimed') &&
                        (canDo('prepareItems') || canDo('updateOrderStatus')) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleTaskStatus(task.id, 'Preparing')}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Prep
                          </button>
                        )}
                      {!isOrderServedOrClosed &&
                        task.status === 'Preparing' &&
                        (canDo('prepareItems') || canDo('updateOrderStatus')) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleTaskStatus(task.id, 'Ready')}
                            className="px-2.5 py-1 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Mark Ready
                          </button>
                        )}
                      <button
                        type="button"
                        disabled={!canDo('printTicketsAndReceipts')}
                        onClick={async () => {
                          const runPrint = () =>
                            OrderReceiptService.printDepartmentPrepTicket(
                              order,
                              task.departmentId,
                              task.departmentName
                            );
                          const r = await runPrint();
                          if (r.needsPrinterSetup || !r.success) {
                            setPrinterSetupState({ open: true, error: r.message, retryAction: runPrint });
                            return;
                          }
                          showToast(r.message);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Print Ticket
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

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
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.photoUrl && (
                      <img
                        src={item.photoUrl}
                        alt={item.itemName}
                        className="w-10 h-10 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0 mt-0.5"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        <span className="tabular-nums">{item.quantity}</span>{' '}
                        {item.unitName || 'x'} · {item.itemName}
                        {item.variant ? ` (${item.variant})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {formatCurrency(item.unitPrice, currency)} per {item.unitName || 'unit'}
                        {item.departmentName ? ` · ${item.departmentName}` : ''}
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
              {order.amountPaid > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400 pt-1">
                  <span>Collected So Far ({order.paymentMethod || 'Installments'})</span>
                  <span className="font-bold tabular-nums">{formatCurrency(order.amountPaid, currency)}</span>
                </div>
              )}
              {(order.refundedAmount || 0) > 0 && (
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>Refunded</span>
                  <span className="font-bold tabular-nums">-{formatCurrency(order.refundedAmount || 0, currency)}</span>
                </div>
              )}
              {order.balanceDue > 0 && (
                <div className="flex justify-between text-amber-700 dark:text-amber-300 font-bold">
                  <span>{order.status === 'Completed' ? 'Balance Recorded as Debt' : 'Remaining Balance'}</span>
                  <span className="tabular-nums">{formatCurrency(order.balanceDue, currency)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Payment Installments & Refund History + Quick Buttons */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Payments & Verification ({order.paymentStatus.toUpperCase()})
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {canRecordInstallment && !showInstallmentBox && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowInstallmentBox(true);
                      setShowPaymentBox(false);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                  >
                    + Add Installment
                  </button>
                )}
                {canRefund && !showRefundBox && (
                  <button
                    type="button"
                    onClick={() => setShowRefundBox(true)}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-[11px] font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Refund</span>
                  </button>
                )}
              </div>
            </div>

            {Array.isArray(order.paymentEntries) && order.paymentEntries.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-100 dark:border-slate-800">
                {order.paymentEntries.map((pe) => (
                  <div key={pe.id} className="px-2.5 py-2 flex items-center justify-between text-[11px]">
                    <div>
                      <span className="font-bold text-slate-800 dark:text-white">{pe.method}</span>
                      {pe.reference && <span className="text-slate-400"> · Ref {pe.reference}</span>}
                      {pe.receivedByName && <span className="text-slate-500"> · by {pe.receivedByName}</span>}
                    </div>
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatCurrency(pe.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(order.refundEntries) && order.refundEntries.length > 0 && (
              <div className="divide-y divide-rose-100 dark:divide-rose-900/40 rounded-lg border border-rose-200 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/20">
                {order.refundEntries.map((rf) => (
                  <div key={rf.id} className="px-2.5 py-2 flex items-center justify-between text-[11px]">
                    <div>
                      <span className="font-bold text-rose-700 dark:text-rose-300">Refund ({rf.method})</span>
                      <span className="text-slate-600 dark:text-slate-300"> · {rf.reason}</span>
                    </div>
                    <span className="font-extrabold text-rose-700 dark:text-rose-300 tabular-nums">
                      -{formatCurrency(rf.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Record Partial / Installment Payment Form */}
          {showInstallmentBox && canRecordInstallment && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-sky-300 dark:border-sky-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-sky-600" />
                  <span>Record Installment / Deposit Payment</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowInstallmentBox(false)}
                  className="text-xs font-bold text-slate-500 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={instAmount}
                  onChange={(e) => setInstAmount(e.target.value)}
                  placeholder="Amount"
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                />
                <select
                  value={instMethod}
                  onChange={(e) => setInstMethod(e.target.value)}
                  className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {PAYMENT_METHOD_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={instRef}
                  onChange={(e) => setInstRef(e.target.value)}
                  placeholder="Txn Reference (Optional)"
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={instSubmitVerify}
                  onChange={(e) => setInstSubmitVerify(e.target.checked)}
                />
                <span>Move order to "Awaiting Payment Confirmation" for manager/cashier verification</span>
              </label>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRecordInstallment()}
                className="w-full min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                Save Payment Entry
              </button>
            </div>
          )}

          {/* Complete & Verify Payment Form */}
          {showPaymentBox && canCompleteDirect && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-emerald-300 dark:border-emerald-700 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0E6A33]" />
                  <span>Verify Payment & Complete Order</span>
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
                    Total Amount Paid ({currency})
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
                onClick={() => void handleConfirmPayment()}
                className="w-full min-h-[42px] rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isBusy ? 'Processing...' : 'Verify Payment & Complete Order'}</span>
              </button>
            </div>
          )}

          {/* Refund Form */}
          {showRefundBox && canRefund && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-rose-300 dark:border-rose-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <RotateCcw className="w-4 h-4" />
                  <span>Issue Refund</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowRefundBox(false)}
                  className="text-xs font-bold text-slate-500 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="Refund amount"
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                />
                <select
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value)}
                  className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {PAYMENT_METHOD_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Required refund reason..."
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
              />
              <button
                type="button"
                disabled={isBusy || !refundReason.trim()}
                onClick={() => void handleConfirmRefund()}
                className="w-full min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                Confirm Refund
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
                  Stock deducted will automatically be restored upon cancellation.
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
                onClick={() => void handleConfirmCancel()}
                className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          )}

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

          {/* Printing, Receipt, PDF & Share Actions */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Tickets, Receipts & Sharing
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={() => void handlePrintTicket()}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                title={venueCopy.ticketTitle}
              >
                <ClipboardList className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
                <span>Prep Ticket</span>
              </button>
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={() => void handlePrintReceipt()}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={() => void handleDownloadPdf()}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>Save PDF</span>
              </button>
              <button
                type="button"
                disabled={!canDo('printTicketsAndReceipts')}
                onClick={() => void handleShareReceipt()}
                className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-400 disabled:opacity-50 text-[11px] font-bold text-slate-800 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>Share</span>
              </button>
            </div>
          </div>

          {/* Forwarding History */}
          {Array.isArray(order.forwardingHistory) && order.forwardingHistory.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Forwarding History</span>
              </span>
              <div className="space-y-1.5">
                {order.forwardingHistory.map((fw) => (
                  <div key={fw.id} className="text-xs flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-800 dark:text-white">
                        {fw.fromAttendantName || 'Queue'} → {fw.toAttendantName || fw.toDepartmentName}
                      </span>
                      {fw.reason && <span className="text-slate-500"> · {fw.reason}</span>}
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(fw.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Audit & Status History Timeline */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Order Audit & Status Timeline</span>
            </span>
            <div className="space-y-2">
              {(order.activityHistory && order.activityHistory.length > 0
                ? order.activityHistory
                : (order.statusHistory || []).map((s, idx) => ({
                    id: `sh-${idx}`,
                    at: s.at,
                    action: s.status,
                    summary: `${s.status}${s.staffName ? ` · ${s.staffName}` : ''}${s.note ? ` (${s.note})` : ''}`,
                  }))
              ).map((entry, idx) => (
                <div key={`${entry.id}-${idx}`} className="flex items-start justify-between gap-2 text-xs">
                  <div className="text-slate-700 dark:text-slate-200">{entry.summary}</div>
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
            {canDeleteOrder && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDeleteOrder()}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 flex items-center gap-1 cursor-pointer"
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
                onClick={() => {
                  setShowPaymentBox(true);
                  setShowInstallmentBox(false);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#0E6A33] text-[#0E6A33] dark:text-emerald-400 dark:border-emerald-600 text-xs font-extrabold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
              >
                Verify & Complete
              </button>
            )}
            {canAdvance && nextStatus && nextLabel && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleAdvanceStatus()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{nextLabel}</span>
              </button>
            )}
            {order.status === 'Completed' && (
              <button
                type="button"
                onClick={() => void handlePrintReceipt()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>View / Print Receipt</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <ForwardOrderModal
        isOpen={showForwardModal}
        order={order}
        workers={resolvedWorkers}
        departments={resolvedDepts}
        allOrders={resolvedOrders}
        onClose={() => setShowForwardModal(false)}
        onForwarded={(updated) => onOrderUpdated(updated)}
        showToast={showToast}
      />

      <ThermalPrinterSetupModal
        isOpen={printerSetupState.open}
        initialError={printerSetupState.error}
        onClose={() => setPrinterSetupState({ open: false })}
        onPrinterConnected={async () => {
          const retry = printerSetupState.retryAction;
          setPrinterSetupState({ open: false });
          if (retry) {
            const res = await retry();
            showToast(res.message);
          }
        }}
      />

      <ConfirmDeleteModal
        isOpen={showConfirmDelete}
        title="Delete Order"
        message={`Are you sure you want to permanently delete order #${order.orderNumber}?`}
        onConfirm={() => void executeDeleteOrder()}
        onClose={() => setShowConfirmDelete(false)}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
