import { BusinessOrder, PaymentMethod, Receipt, ReceiptItem } from '../types';
import { formatOrderLocationSummary, ORDER_TYPE_META } from '../utils/orderHelpers';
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
  if (order.receiptId) {
    const existing = StorageService.getReceiptById(order.receiptId);
    if (existing) {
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

  return {
    id: order.receiptId || `ord-bill-${order.id}`,
    currency: profile.currency || settings.currency || 'UGX',
    documentType: order.status === 'Completed' ? 'receipt' : 'invoice',
    receiptNumber: order.orderNumber,
    createdAt: order.completedAt || order.createdAt || new Date().toISOString(),
    customerName:
      order.customerName ||
      (order.roomNumber
        ? `Room ${order.roomNumber.replace(/^room\s+/i, '')}`
        : order.tableNumber
        ? order.tableNumber
        : 'Walk-in Guest'),
    customerPhone: order.customerPhone,
    servedByWorkerId: order.staffId,
    servedByName: order.staffName,
    items,
    subtotal: order.subtotal,
    discount: order.discountAmount || 0,
    discountType: 'fixed',
    discountAmount: order.discountAmount || 0,
    shippingFee: extraFee > 0 ? extraFee : undefined,
    total: order.totalAmount,
    amountPaid: order.amountPaid || 0,
    balance: roundCurrency((order.amountPaid || 0) - order.totalAmount),
    paymentStatus: order.paymentStatus || 'unpaid',
    paymentMethod: normalizeReceiptPaymentMethod(order.paymentMethod),
    notes: [
      `${ORDER_TYPE_META[order.orderType]?.label || order.orderType} (${formatOrderLocationSummary(order)})`,
      order.notes || '',
    ]
      .filter(Boolean)
      .join(' · '),
    template: settings.defaultTemplate || 'modern',
    businessSnapshot: { ...profile },
  };
}

export const OrderReceiptService = {
  async printKitchenTicket(order: BusinessOrder): Promise<{ success: boolean; message: string }> {
    const settings = StorageService.getSettings();
    const business = StorageService.getProfile();
    const printer = settings.defaultPrinter;

    if (printer && printer.id && printer.id !== 'system-default') {
      const btRes = await BluetoothPrinterService.printOrderKitchenTicket(printer, order, business);
      if (btRes.success) return btRes;
    }

    const sysRes = await BluetoothPrinterService.systemPrintOrderKitchenTicket(order, business);
    return { success: sysRes.success, message: sysRes.message };
  },

  async printCustomerReceipt(order: BusinessOrder): Promise<{ success: boolean; message: string }> {
    const receipt = buildReceiptFromOrder(order);
    const settings = StorageService.getSettings();
    const printer = settings.defaultPrinter;

    if (printer && printer.id && printer.id !== 'system-default') {
      const btRes = await BluetoothPrinterService.printReceipt(printer, receipt);
      if (btRes.success) return btRes;
    }

    const sysRes = await BluetoothPrinterService.printWithSystemDialog(receipt);
    return { success: sysRes.success, message: sysRes.message };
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
