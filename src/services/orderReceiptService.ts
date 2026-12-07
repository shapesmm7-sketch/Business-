import { BusinessOrder, OrderItem, PaymentMethod, Receipt, ReceiptItem } from '../types';
import {
  formatMenuLocationName,
  formatOrderLocationSummary,
  getOrderSourceLabel,
  getOrderTypeDisplayLabel,
  isCustomerOrder,
  sanitizeMenuOrderReceiptText,
} from '../utils/orderHelpers';
import { roundCurrency } from '../utils/unitConversion';
import { BluetoothPrinterService } from './bluetoothPrinterService';
import { PdfGenerator } from './pdfGenerator';
import { StorageService } from './storage';

function normalizeReceiptPaymentMethod(raw?: string): PaymentMethod {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'mobile money' || clean === 'momo') return 'Mobile Money';
  if (clean === 'bank' || clean === 'bank transfer') return 'Bank';
  if (clean === 'card' || clean === 'pos card') return 'Card';
  if (clean === 'check' || clean === 'cheque') return 'Check';
  if (clean === 'cash' || !clean) return 'Cash';
  return 'Other';
}

export function buildReceiptFromOrder(order: BusinessOrder): Receipt {
  const isRoomOrder =
    order.orderKind === 'room' || order.orderType === 'room_booking' || Boolean(order.roomBooking);

  if (order.receiptId) {
    const existing = StorageService.getReceiptById(order.receiptId);
    if (existing) {
      if (!isRoomOrder) {
        const cleanNotes = sanitizeMenuOrderReceiptText(existing.notes);
        const cleanCustomer =
          sanitizeMenuOrderReceiptText(existing.customerName) ||
          formatMenuLocationName(order.tableNumber || order.roomNumber) ||
          'Walk-in Guest';
        return {
          ...existing,
          customerName: cleanCustomer,
          notes: cleanNotes,
        };
      }
      return existing;
    }
  }

  const profile = StorageService.getProfile();
  const settings = StorageService.getSettings();
  const extraFee = roundCurrency((order.additionalCharges || 0) + (order.deliveryFee || 0));

  const items: ReceiptItem[] = (order.items || []).map((item) => ({
    id: item.id,
    name: [item.itemName, item.variant ? `(${item.variant})` : '', item.unitName ? `[${item.unitName}]` : '']
      .filter(Boolean)
      .join(' '),
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    subtotal: item.subtotal,
    inventoryProductId: item.productId,
    unitId: item.unitId,
    unitName: item.unitName,
    conversionToBase: item.conversionToBase,
    baseUnitsDeducted: item.baseUnitsDeducted,
  }));

  const staySummary = order.roomBooking
    ? `Stay: ${order.roomBooking.pricingRuleApplied || order.roomBooking.stayType} | In: ${new Date(
        order.roomBooking.actualCheckInAt || order.roomBooking.checkInAt
      ).toLocaleString()} | Exp Out: ${new Date(order.roomBooking.expectedCheckoutAt).toLocaleString()}${
        order.roomBooking.actualCheckoutAt
          ? ` | Checked Out: ${new Date(order.roomBooking.actualCheckoutAt).toLocaleString()}`
          : ''
      }`
    : '';

  const paymentBreakdown =
    Array.isArray(order.paymentEntries) && order.paymentEntries.length > 0
      ? `Installments: ${order.paymentEntries
          .map((p) => `${p.method} ${Number(p.amount).toLocaleString()}`)
          .join(', ')}`
      : '';

  const sourceLabel = getOrderSourceLabel(order);
  const typeLabel = getOrderTypeDisplayLabel(order);
  const locationSummary = formatOrderLocationSummary(order);
  const orderLocationHeader =
    locationSummary && locationSummary !== typeLabel
      ? `${sourceLabel} · ${typeLabel} (${locationSummary})`
      : `${sourceLabel} · ${typeLabel}`;
  const cleanMenuLoc = formatMenuLocationName(order.tableNumber || order.roomNumber);

  return {
    id: order.receiptId || `ord-bill-${order.id}`,
    currency: profile.currency || settings.currency || 'UGX',
    documentType: order.status === 'Completed' ? 'receipt' : 'invoice',
    receiptNumber: order.orderNumber,
    createdAt: order.completedAt || order.createdAt || new Date().toISOString(),
    customerName:
      order.customerName ||
      (isRoomOrder && order.roomNumber
        ? `Room ${order.roomNumber.replace(/^room\s+/i, '')}`
        : cleanMenuLoc || (isCustomerOrder(order) ? 'Customer (QR)' : 'Walk-in Guest')),
    customerPhone: order.customerPhone,
    servedByWorkerId: order.assignedAttendantId || order.staffId,
    servedByName: order.assignedAttendantName || order.staffName,
    items,
    subtotal: order.subtotal,
    discount: order.discountAmount || 0,
    discountType: 'fixed',
    discountAmount: order.discountAmount || 0,
    shippingFee: extraFee > 0 ? extraFee : undefined,
    total: order.totalAmount,
    amountPaid: order.amountPaid || 0,
    balance: roundCurrency((order.amountPaid || 0) - order.totalAmount),
    paymentStatus: order.paymentStatus === 'refunded' ? 'partial' : order.paymentStatus || 'unpaid',
    paymentMethod: normalizeReceiptPaymentMethod(order.paymentMethod),
    notes: [orderLocationHeader, staySummary, paymentBreakdown, order.notes || '']
      .filter(Boolean)
      .join(' · '),
    template: settings.defaultTemplate || 'modern',
    businessSnapshot: { ...profile },
  };
}

export const OrderReceiptService = {
  buildDepartmentPrepHtml(
    order: BusinessOrder,
    opts?: { departmentId?: string; departmentName?: string; itemsOverride?: OrderItem[] }
  ): string {
    return BluetoothPrinterService.buildKitchenTicketPrintableHtml(
      order,
      StorageService.getProfile(),
      false,
      opts
    );
  },

  async printDepartmentPrepTicket(
    order: BusinessOrder,
    departmentId: string,
    departmentName: string
  ): Promise<{ success: boolean; message: string; needsPrinterSetup?: boolean }> {
    const task = (order.departmentTasks || []).find((t) => t.departmentId === departmentId);
    const itemsOverride =
      task?.itemsSnapshot && task.itemsSnapshot.length > 0
        ? task.itemsSnapshot
        : (order.items || []).filter((i) => i.departmentId === departmentId);
    return this.printKitchenTicket(order, { departmentId, departmentName, itemsOverride });
  },

  async printKitchenTicket(
    order: BusinessOrder,
    deptOptions?: { departmentId?: string; departmentName?: string; itemsOverride?: OrderItem[] }
  ): Promise<{ success: boolean; message: string; needsPrinterSetup?: boolean }> {
    const settings = StorageService.getSettings();
    const business = StorageService.getProfile();
    const printer = settings.defaultPrinter;

    if (!printer || !printer.id || printer.id === 'system-default') {
      return {
        success: false,
        needsPrinterSetup: true,
        message: 'No thermal printer connected. Connect a Bluetooth, USB, Wi-Fi, or LAN printer to print.',
      };
    }

    const res = await BluetoothPrinterService.printOrderKitchenTicket(printer, order, business, deptOptions);
    if (!res.success) {
      return { success: false, needsPrinterSetup: true, message: res.message };
    }
    return res;
  },

  async printCustomerReceipt(
    order: BusinessOrder
  ): Promise<{ success: boolean; message: string; needsPrinterSetup?: boolean }> {
    const receipt = buildReceiptFromOrder(order);
    const settings = StorageService.getSettings();
    const printer = settings.defaultPrinter;

    if (!printer || !printer.id || printer.id === 'system-default') {
      return {
        success: false,
        needsPrinterSetup: true,
        message: 'No thermal printer connected. Connect a Bluetooth, USB, Wi-Fi, or LAN printer to print.',
      };
    }

    const res = await BluetoothPrinterService.printReceipt(printer, receipt);
    if (!res.success) {
      return { success: false, needsPrinterSetup: true, message: res.message };
    }
    return res;
  },

  async downloadOrderReceiptPdf(order: BusinessOrder): Promise<{ success: boolean; message: string }> {
    const receipt = buildReceiptFromOrder(order);
    const result = await PdfGenerator.downloadPdf(receipt);
    return {
      success: result.success,
      message: result.message || (result.success ? `Saved ${receipt.receiptNumber}.pdf` : 'Failed to save PDF receipt.'),
    };
  },

  async shareOrderReceipt(order: BusinessOrder): Promise<{ shared: boolean; method: string; message: string }> {
    const receipt = buildReceiptFromOrder(order);
    return await PdfGenerator.shareReceiptPdf(receipt);
  },
};
