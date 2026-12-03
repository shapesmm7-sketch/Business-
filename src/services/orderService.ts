import {
  BusinessOrder,
  HospitalityVenueType,
  InventoryProduct,
  OrderAppliedStockDeduction,
  OrderItem,
  OrderStatus,
  OrderStatusHistoryEntry,
  OrderType,
  PaymentMethod,
  Receipt,
  ReceiptItem,
} from '../types';
import {
  calculateOrderTotals,
  canTransitionOrderStatus,
  generateUniqueOrderNumber,
  ORDER_TYPE_META,
} from '../utils/orderHelpers';
import {
  formatInventoryStockLabel,
  getCostPerBaseUnit,
  getProductBaseUnit,
  roundCurrency,
  roundStockQty,
  toBaseUnits,
} from '../utils/unitConversion';
import { CloudflareService } from './cloudflareService';
import { StorageService } from './storage';

export interface OrderActor {
  staffId?: string;
  staffName?: string;
}

export interface CreateOrderInput {
  venueType: HospitalityVenueType;
  orderType: OrderType;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  tableNumber?: string;
  roomNumber?: string;
  deliveryAddress?: string;
  items: Omit<OrderItem, 'id' | 'orderId' | 'subtotal' | 'stockDeducted' | 'baseUnitsDeducted'>[];
  discountAmount?: number;
  additionalCharges?: number;
  deliveryFee?: number;
  paymentMethod?: string;
  notes?: string;
  actor?: OrderActor;
}

export interface CompleteOrderPaymentInput {
  amountPaid: number;
  paymentMethod: PaymentMethod | string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  dueDate?: string;
  notes?: string;
  actor?: OrderActor;
}

function buildOrderItemsWithSubtotals(
  orderId: string,
  rawItems: CreateOrderInput['items'],
  products: InventoryProduct[]
): OrderItem[] {
  return (rawItems || [])
    .filter((item) => item && String(item.itemName || '').trim() && Number(item.quantity) > 0)
    .map((item, idx) => {
      const qty = roundStockQty(Number(item.quantity) || 0);
      const unitPrice = roundCurrency(Math.max(0, Number(item.unitPrice) || 0));
      const conv = item.conversionToBase && item.conversionToBase > 0 ? roundStockQty(item.conversionToBase) : 1;
      const prod = item.productId ? products.find((p) => p.id === item.productId) : undefined;
      const costPerBase =
        item.costPerBase !== undefined
          ? roundCurrency(item.costPerBase)
          : prod
          ? getCostPerBaseUnit(prod)
          : 0;
      return {
        id: `oitem-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        orderId,
        productId: item.productId || undefined,
        menuItemId: item.menuItemId || undefined,
        itemName: String(item.itemName || '').trim(),
        quantity: qty,
        unitId: item.unitId || undefined,
        unitName: item.unitName || (prod ? getProductBaseUnit(prod) : undefined),
        conversionToBase: conv,
        unitPrice,
        costPerBase,
        variant: item.variant ? String(item.variant).trim() : undefined,
        specialInstructions: item.specialInstructions ? String(item.specialInstructions).trim() : undefined,
        subtotal: roundCurrency(qty * unitPrice),
        isCustom: Boolean(item.isCustom || (!item.productId && !item.menuItemId)),
        stockDeducted: false,
        baseUnitsDeducted: item.productId ? toBaseUnits(qty, conv) : undefined,
      };
    });
}

function validateOrderItemsStock(items: OrderItem[]): { ok: boolean; error?: string } {
  const products = StorageService.getInventoryProducts();
  const settings = StorageService.getSettings();
  const allowGlobalNeg = Boolean(settings.allowNegativeInventory);

  const groupedNeeded = new Map<string, number>();
  for (const item of items) {
    if (!item.productId) continue;
    const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
    const needed = toBaseUnits(item.quantity, conv);
    if (needed <= 0) continue;
    groupedNeeded.set(item.productId, roundStockQty((groupedNeeded.get(item.productId) || 0) + needed));
  }

  for (const [productId, neededBase] of groupedNeeded.entries()) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) continue;
    const allowNeg = allowGlobalNeg || Boolean(prod.allowNegativeStock);
    const available = roundStockQty(prod.quantity || 0);
    if (!allowNeg && roundStockQty(available - neededBase) < -1e-6) {
      const baseUnit = getProductBaseUnit(prod);
      return {
        ok: false,
        error: `Insufficient stock for "${prod.name}". Available: ${formatInventoryStockLabel(prod, 'both')} (requires ${neededBase} ${baseUnit}).`,
      };
    }
  }

  return { ok: true };
}

function validateLocationRequirements(
  orderType: OrderType,
  tableNumber?: string,
  roomNumber?: string,
  deliveryAddress?: string
): { ok: boolean; error?: string } {
  if (orderType === 'room_service' && !String(roomNumber || '').trim()) {
    return { ok: false, error: 'Please select or enter a room number for Room Service orders.' };
  }
  if (orderType === 'delivery' && !String(deliveryAddress || '').trim()) {
    return { ok: false, error: 'Please enter a delivery address or landmark for Delivery orders.' };
  }
  if (orderType === 'dine_in' && !String(tableNumber || '').trim()) {
    return { ok: false, error: 'Please enter a table number for Dine-in orders.' };
  }
  return { ok: true };
}

function mapPaymentMethodToReceiptMethod(rawMethod?: string): PaymentMethod {
  const m = String(rawMethod || '').trim().toLowerCase();
  if (m === 'mobile money' || m === 'momo') return 'Mobile Money';
  if (m === 'bank' || m === 'bank transfer') return 'Bank';
  if (m === 'card' || m === 'pos card') return 'Card';
  if (m === 'check' || m === 'cheque') return 'Check';
  if (m === 'cash') return 'Cash';
  if (!m) return 'Cash';
  return 'Other';
}

export const OrderService = {
  createOrder(input: CreateOrderInput): { success: boolean; order?: BusinessOrder; error?: string } {
    const locCheck = validateLocationRequirements(
      input.orderType,
      input.tableNumber,
      input.roomNumber,
      input.deliveryAddress
    );
    if (!locCheck.ok) {
      return { success: false, error: locCheck.error };
    }

    const orderId = `ord-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const products = StorageService.getInventoryProducts();
    const items = buildOrderItemsWithSubtotals(orderId, input.items, products);

    if (items.length === 0) {
      return { success: false, error: 'Add at least one valid item to create an order.' };
    }

    const stockCheck = validateOrderItemsStock(items);
    if (!stockCheck.ok) {
      return { success: false, error: stockCheck.error };
    }

    const totals = calculateOrderTotals({
      items,
      discountAmount: input.discountAmount,
      additionalCharges: input.additionalCharges,
      deliveryFee: input.deliveryFee,
      orderType: input.orderType,
      amountPaid: 0,
    });

    const existing = StorageService.getOrders();
    const orderNumber = generateUniqueOrderNumber(existing);
    const now = new Date().toISOString();

    const historyEntry: OrderStatusHistoryEntry = {
      status: 'Pending',
      at: now,
      staffId: input.actor?.staffId,
      staffName: input.actor?.staffName || 'Owner / Admin',
      note: `${ORDER_TYPE_META[input.orderType]?.label || input.orderType} order created`,
    };

    const order: BusinessOrder = {
      id: orderId,
      orderNumber,
      venueType: input.venueType,
      orderType: input.orderType,
      status: 'Pending',
      customerId: input.customerId || undefined,
      customerName: input.customerName ? String(input.customerName).trim() : undefined,
      customerPhone: input.customerPhone ? String(input.customerPhone).trim() : undefined,
      tableNumber:
        input.orderType === 'dine_in' || input.orderType === 'bar_counter'
          ? String(input.tableNumber || '').trim() || undefined
          : undefined,
      roomNumber:
        input.orderType === 'room_service'
          ? String(input.roomNumber || '').trim() || undefined
          : undefined,
      deliveryAddress:
        input.orderType === 'delivery'
          ? String(input.deliveryAddress || '').trim() || undefined
          : undefined,
      staffId: input.actor?.staffId,
      staffName: input.actor?.staffName || 'Owner / Admin',
      items,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      additionalCharges: totals.additionalCharges,
      deliveryFee: totals.deliveryFee,
      totalAmount: totals.totalAmount,
      amountPaid: 0,
      balanceDue: totals.totalAmount,
      paymentMethod: input.paymentMethod || undefined,
      paymentStatus: totals.totalAmount <= 0 ? 'paid' : 'unpaid',
      notes: input.notes ? String(input.notes).trim() : undefined,
      stockDeducted: false,
      salesRecorded: false,
      statusHistory: [historyEntry],
      createdAt: now,
      updatedAt: now,
    };

    const saved = StorageService.saveOrder(order);
    if (!saved) {
      return { success: false, error: 'Could not save order to device storage.' };
    }

    CloudflareService.syncOrderToD1(order).catch(() => {});
    return { success: true, order };
  },

  updatePendingOrder(
    orderId: string,
    updates: CreateOrderInput
  ): { success: boolean; order?: BusinessOrder; error?: string } {
    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) {
      return { success: false, error: 'Order not found.' };
    }
    if (existing.status !== 'Pending' && existing.status !== 'Accepted') {
      return {
        success: false,
        error: 'Only Pending or Accepted orders before preparation can be edited.',
      };
    }
    if (existing.stockDeducted || existing.salesRecorded) {
      return {
        success: false,
        error: 'Order stock or sales have already been committed and cannot be edited directly.',
      };
    }

    const locCheck = validateLocationRequirements(
      updates.orderType,
      updates.tableNumber,
      updates.roomNumber,
      updates.deliveryAddress
    );
    if (!locCheck.ok) {
      return { success: false, error: locCheck.error };
    }

    const products = StorageService.getInventoryProducts();
    const items = buildOrderItemsWithSubtotals(existing.id, updates.items, products);
    if (items.length === 0) {
      return { success: false, error: 'Order must contain at least one item.' };
    }

    const stockCheck = validateOrderItemsStock(items);
    if (!stockCheck.ok) {
      return { success: false, error: stockCheck.error };
    }

    const totals = calculateOrderTotals({
      items,
      discountAmount: updates.discountAmount,
      additionalCharges: updates.additionalCharges,
      deliveryFee: updates.deliveryFee,
      orderType: updates.orderType,
      amountPaid: existing.amountPaid || 0,
    });

    const now = new Date().toISOString();
    const updatedOrder: BusinessOrder = {
      ...existing,
      venueType: updates.venueType || existing.venueType,
      orderType: updates.orderType,
      customerId: updates.customerId || undefined,
      customerName: updates.customerName ? String(updates.customerName).trim() : undefined,
      customerPhone: updates.customerPhone ? String(updates.customerPhone).trim() : undefined,
      tableNumber:
        updates.orderType === 'dine_in' || updates.orderType === 'bar_counter'
          ? String(updates.tableNumber || '').trim() || undefined
          : undefined,
      roomNumber:
        updates.orderType === 'room_service'
          ? String(updates.roomNumber || '').trim() || undefined
          : undefined,
      deliveryAddress:
        updates.orderType === 'delivery'
          ? String(updates.deliveryAddress || '').trim() || undefined
          : undefined,
      items,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      additionalCharges: totals.additionalCharges,
      deliveryFee: totals.deliveryFee,
      totalAmount: totals.totalAmount,
      balanceDue: totals.balanceDue,
      paymentStatus: totals.paymentStatus,
      paymentMethod: updates.paymentMethod || existing.paymentMethod,
      notes: updates.notes ? String(updates.notes).trim() : undefined,
      statusHistory: [
        ...(existing.statusHistory || []),
        {
          status: existing.status,
          at: now,
          staffId: updates.actor?.staffId,
          staffName: updates.actor?.staffName || 'Owner / Admin',
          note: 'Order items/details updated before preparation',
        },
      ],
      updatedAt: now,
    };

    const ok = StorageService.saveOrder(updatedOrder);
    if (!ok) {
      return { success: false, error: 'Failed to update order.' };
    }

    CloudflareService.syncOrderToD1(updatedOrder).catch(() => {});
    return { success: true, order: updatedOrder };
  },

  deductOrderStockOnce(
    order: BusinessOrder,
    actor?: OrderActor
  ): { success: boolean; order: BusinessOrder; error?: string } {
    if (order.stockDeducted) {
      return { success: true, order };
    }

    const stockCheck = validateOrderItemsStock(order.items);
    if (!stockCheck.ok) {
      return { success: false, order, error: stockCheck.error };
    }

    const products = StorageService.getInventoryProducts();
    const groupedByProduct = new Map<
      string,
      {
        productName: string;
        unitId?: string;
        unitName?: string;
        unitQuantity: number;
        conversionToBase: number;
        baseUnitsDeducted: number;
      }
    >();

    for (const item of order.items) {
      if (!item.productId) continue;
      const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
      const baseUnits = toBaseUnits(item.quantity, conv);
      if (baseUnits <= 0) continue;
      const prod = products.find((p) => p.id === item.productId);
      const prev = groupedByProduct.get(item.productId);
      if (prev) {
        prev.baseUnitsDeducted = roundStockQty(prev.baseUnitsDeducted + baseUnits);
        prev.unitQuantity = roundStockQty(prev.unitQuantity + item.quantity);
      } else {
        groupedByProduct.set(item.productId, {
          productName: prod?.name || item.itemName,
          unitId: item.unitId,
          unitName: item.unitName || (prod ? getProductBaseUnit(prod) : undefined),
          unitQuantity: item.quantity,
          conversionToBase: conv,
          baseUnitsDeducted: baseUnits,
        });
      }
    }

    const appliedDeductions: OrderAppliedStockDeduction[] = [];
    const dateStr = new Date().toISOString().slice(0, 10);

    for (const [productId, ded] of groupedByProduct.entries()) {
      const adj = StorageService.tryAdjustInventoryProductStock(productId, -ded.baseUnitsDeducted);
      if (!adj.success) {
        // Roll back any earlier product deductions in this loop so operation remains atomic
        for (const prevDed of appliedDeductions) {
          StorageService.adjustInventoryProductStock(prevDed.productId, prevDed.baseUnitsDeducted);
        }
        return {
          success: false,
          order,
          error: adj.error || `Insufficient stock for "${ded.productName}".`,
        };
      }

      const prod = StorageService.getInventoryProducts().find((p) => p.id === productId);
      StorageService.addStockMovement({
        productId,
        productName: ded.productName,
        type: 'order_fulfilment',
        unitName: ded.unitName || (prod ? getProductBaseUnit(prod) : 'unit'),
        unitQuantity: ded.unitQuantity,
        conversionToBase: ded.conversionToBase,
        baseDelta: roundStockQty(adj.stockAfter - adj.stockBefore),
        stockBeforeBase: adj.stockBefore,
        stockAfterBase: adj.stockAfter,
        unitCostPerBase: prod ? getCostPerBaseUnit(prod) : 0,
        partyName: order.customerName,
        referenceId: order.id,
        reason: `Order ${order.orderNumber} (${ORDER_TYPE_META[order.orderType]?.label || order.orderType})${
          actor?.staffName ? ` · ${actor.staffName}` : ''
        }`,
        date: dateStr,
      });

      appliedDeductions.push({
        productId,
        productName: ded.productName,
        unitId: ded.unitId,
        unitName: ded.unitName,
        unitQuantity: ded.unitQuantity,
        conversionToBase: ded.conversionToBase,
        baseUnitsDeducted: ded.baseUnitsDeducted,
      });
    }

    const updatedItems = order.items.map((item) => {
      if (!item.productId) return item;
      const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
      return {
        ...item,
        stockDeducted: true,
        baseUnitsDeducted: toBaseUnits(item.quantity, conv),
      };
    });

    return {
      success: true,
      order: {
        ...order,
        items: updatedItems,
        stockDeducted: true,
        appliedStockDeductions: appliedDeductions,
      },
    };
  },

  restoreOrderStockIfDeducted(order: BusinessOrder, reason?: string): BusinessOrder {
    if (!order.stockDeducted) {
      return order;
    }

    const deductions = Array.isArray(order.appliedStockDeductions) ? order.appliedStockDeductions : [];
    const dateStr = new Date().toISOString().slice(0, 10);

    for (const ded of deductions) {
      if (!ded?.productId || !(ded.baseUnitsDeducted > 0)) continue;
      const prodBefore = StorageService.getInventoryProducts().find((p) => p.id === ded.productId);
      const stockBefore = roundStockQty(prodBefore?.quantity || 0);
      StorageService.adjustInventoryProductStock(ded.productId, ded.baseUnitsDeducted);
      const prodAfter = StorageService.getInventoryProducts().find((p) => p.id === ded.productId);
      const stockAfter = roundStockQty(prodAfter?.quantity ?? stockBefore + ded.baseUnitsDeducted);

      StorageService.addStockMovement({
        productId: ded.productId,
        productName: ded.productName,
        type: 'order_cancel_restore',
        unitName: ded.unitName || (prodAfter ? getProductBaseUnit(prodAfter) : 'unit'),
        unitQuantity: ded.unitQuantity || ded.baseUnitsDeducted,
        conversionToBase: ded.conversionToBase || 1,
        baseDelta: ded.baseUnitsDeducted,
        stockBeforeBase: stockBefore,
        stockAfterBase: stockAfter,
        unitCostPerBase: prodAfter ? getCostPerBaseUnit(prodAfter) : 0,
        partyName: order.customerName,
        referenceId: order.id,
        reason: `Cancelled Order ${order.orderNumber}${reason ? `: ${reason}` : ''}`,
        date: dateStr,
      });
    }

    return {
      ...order,
      stockDeducted: false,
      items: order.items.map((item) => ({
        ...item,
        stockDeducted: false,
      })),
    };
  },

  transitionOrderStatus(
    orderId: string,
    targetStatus: OrderStatus,
    actor?: OrderActor,
    options?: { reason?: string }
  ): { success: boolean; order?: BusinessOrder; error?: string } {
    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) {
      return { success: false, error: 'Order not found.' };
    }

    if (targetStatus === 'Completed') {
      return {
        success: false,
        error: 'Use Complete & Collect Payment to finalize an order.',
      };
    }

    if (!canTransitionOrderStatus(existing.status, targetStatus)) {
      return {
        success: false,
        error: `Cannot move order from ${existing.status} to ${targetStatus}.`,
      };
    }

    if (targetStatus === 'Cancelled' && !String(options?.reason || '').trim()) {
      return {
        success: false,
        error: 'Please enter a cancellation reason.',
      };
    }

    let workingOrder: BusinessOrder = { ...existing };

    // Deduct linked stock once when preparation begins (Preparing / Ready / Served)
    if (targetStatus === 'Preparing' || targetStatus === 'Ready' || targetStatus === 'Served') {
      const stockResult = this.deductOrderStockOnce(workingOrder, actor);
      if (!stockResult.success) {
        return { success: false, error: stockResult.error };
      }
      workingOrder = stockResult.order;
    }

    // Restore stock if an active prepared order is cancelled before completion
    if (targetStatus === 'Cancelled') {
      workingOrder = this.restoreOrderStockIfDeducted(workingOrder, options?.reason);
    }

    const now = new Date().toISOString();
    const noteText =
      targetStatus === 'Cancelled'
        ? String(options?.reason || '').trim()
        : targetStatus === 'Preparing' && !existing.stockDeducted
        ? 'Preparation started and linked stock deducted'
        : undefined;

    const updatedOrder: BusinessOrder = {
      ...workingOrder,
      status: targetStatus,
      cancellationReason:
        targetStatus === 'Cancelled' ? String(options?.reason || '').trim() : workingOrder.cancellationReason,
      acceptedAt: targetStatus === 'Accepted' ? now : workingOrder.acceptedAt,
      preparingAt: targetStatus === 'Preparing' ? now : workingOrder.preparingAt,
      readyAt: targetStatus === 'Ready' ? now : workingOrder.readyAt,
      servedAt: targetStatus === 'Served' ? now : workingOrder.servedAt,
      cancelledAt: targetStatus === 'Cancelled' ? now : workingOrder.cancelledAt,
      statusHistory: [
        ...(workingOrder.statusHistory || []),
        {
          status: targetStatus,
          at: now,
          staffId: actor?.staffId,
          staffName: actor?.staffName || 'Owner / Admin',
          ...(noteText ? { note: noteText } : {}),
        },
      ],
      updatedAt: now,
    };

    const ok = StorageService.saveOrder(updatedOrder);
    if (!ok) {
      return { success: false, error: 'Failed to update order status.' };
    }

    CloudflareService.transitionOrderInD1(updatedOrder, targetStatus, options?.reason).catch(() => {});
    return { success: true, order: updatedOrder };
  },

  completeOrderPayment(
    orderId: string,
    input: CompleteOrderPaymentInput
  ): { success: boolean; order?: BusinessOrder; receipt?: Receipt; error?: string } {
    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) {
      return { success: false, error: 'Order not found.' };
    }
    if (existing.status === 'Completed' || existing.salesRecorded) {
      return { success: false, error: 'Payment for this order has already been completed.' };
    }
    if (existing.status === 'Cancelled') {
      return { success: false, error: 'Cancelled orders cannot be completed.' };
    }

    let workingOrder: BusinessOrder = { ...existing };

    // Ensure stock is deducted exactly once before recording revenue
    const stockResult = this.deductOrderStockOnce(workingOrder, input.actor);
    if (!stockResult.success) {
      return { success: false, error: stockResult.error };
    }
    workingOrder = stockResult.order;

    const now = new Date().toISOString();
    const saleDate = now.slice(0, 10);
    const customerName =
      String(input.customerName || workingOrder.customerName || '').trim() ||
      (workingOrder.roomNumber
        ? `Room ${workingOrder.roomNumber.replace(/^room\s+/i, '')} Guest`
        : workingOrder.tableNumber
        ? `${workingOrder.tableNumber}`
        : 'Walk-in Guest');
    const customerPhone = String(input.customerPhone || workingOrder.customerPhone || '').trim() || undefined;
    const customerId = input.customerId || workingOrder.customerId;
    const servedByWorkerId = input.actor?.staffId || workingOrder.staffId;
    const servedByName = input.actor?.staffName || workingOrder.staffName || 'Owner / Admin';

    const amountPaid = roundCurrency(Math.max(0, Number(input.amountPaid) || 0));
    const totalAmount = roundCurrency(Math.max(0, workingOrder.totalAmount));
    const balanceDue = roundCurrency(Math.max(0, totalAmount - amountPaid));
    const paymentStatus =
      totalAmount <= 0 || amountPaid >= totalAmount
        ? 'paid'
        : amountPaid > 0
        ? 'partial'
        : 'unpaid';

    if (balanceDue > 0 && !customerName) {
      return {
        success: false,
        error: 'Customer name is required when completing an order with an unpaid balance.',
      };
    }

    const salesTransactionIds: string[] = [];
    const products = StorageService.getInventoryProducts();

    // Distribute discount proportionally across line items so recorded InventorySales sum matches final revenue
    const rawSubtotal = Math.max(0, workingOrder.subtotal || 0);
    const discountAmount = Math.min(rawSubtotal, Math.max(0, workingOrder.discountAmount || 0));
    let remainingDiscount = discountAmount;

    workingOrder.items.forEach((item, index) => {
      const isLast = index === workingOrder.items.length - 1;
      const proportionalDiscount =
        rawSubtotal > 0 && discountAmount > 0
          ? isLast
            ? roundCurrency(remainingDiscount)
            : roundCurrency((item.subtotal / rawSubtotal) * discountAmount)
          : 0;
      remainingDiscount = roundCurrency(Math.max(0, remainingDiscount - proportionalDiscount));

      const lineTotal = roundCurrency(Math.max(0, item.subtotal - proportionalDiscount));
      const effectiveUnitSelling = item.quantity > 0 ? roundCurrency(lineTotal / item.quantity) : item.unitPrice;
      const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
      const baseDeducted = item.productId ? toBaseUnits(item.quantity, conv) : 0;
      const linkedProduct = item.productId ? products.find((p) => p.id === item.productId) : undefined;
      const costPerBase = item.costPerBase ?? (linkedProduct ? getCostPerBaseUnit(linkedProduct) : 0);

      const sale = StorageService.recordCompletedOrderSale({
        skipStockAdjustment: true,
        productId: item.productId,
        productName: item.variant ? `${item.itemName} (${item.variant})` : item.itemName,
        quantity: item.quantity,
        unitId: item.unitId,
        unitName: item.unitName || (linkedProduct ? getProductBaseUnit(linkedProduct) : 'pcs'),
        conversionToBase: conv,
        baseUnitsDeducted: baseDeducted,
        costPerBaseUnit: costPerBase,
        costPrice: roundCurrency(costPerBase * conv),
        sellingPrice: effectiveUnitSelling,
        totalPrice: lineTotal,
        profit: roundCurrency(lineTotal - baseDeducted * costPerBase),
        date: saleDate,
        customerName,
        servedByWorkerId,
        servedByName,
        categoryId: linkedProduct?.categoryId,
        sourceOrderId: workingOrder.id,
        sourceOrderNumber: workingOrder.orderNumber,
      });
      salesTransactionIds.push(sale.id);
    });

    // Record any extra charges or delivery fee so total Sales & Reports equal totalAmount
    const extraFeeTotal = roundCurrency((workingOrder.additionalCharges || 0) + (workingOrder.deliveryFee || 0));
    if (extraFeeTotal > 0) {
      const feeSale = StorageService.recordCompletedOrderSale({
        skipStockAdjustment: true,
        productName: `Service & Delivery Charges (${workingOrder.orderNumber})`,
        quantity: 1,
        unitName: 'charge',
        conversionToBase: 1,
        baseUnitsDeducted: 0,
        costPerBaseUnit: 0,
        costPrice: 0,
        sellingPrice: extraFeeTotal,
        totalPrice: extraFeeTotal,
        profit: extraFeeTotal,
        date: saleDate,
        customerName,
        servedByWorkerId,
        servedByName,
        sourceOrderId: workingOrder.id,
        sourceOrderNumber: workingOrder.orderNumber,
      });
      salesTransactionIds.push(feeSale.id);
    }

    // Create debt record if balance remains unpaid
    let debtId: string | undefined;
    if (balanceDue > 0) {
      const debt = StorageService.recordInventoryDebt({
        customerName,
        phone: customerPhone || '',
        productTaken: `Order ${workingOrder.orderNumber} (${workingOrder.items.length} item${workingOrder.items.length === 1 ? '' : 's'})`,
        amount: totalAmount,
        paidAmount: amountPaid,
        status: amountPaid > 0 ? 'partial' : 'unpaid',
        date: saleDate,
        dueDate: input.dueDate || saleDate,
        description: `Balance from ${ORDER_TYPE_META[workingOrder.orderType]?.label || 'Order'} ${workingOrder.orderNumber}`,
        sourceOrderId: workingOrder.id,
        sourceOrderNumber: workingOrder.orderNumber,
      });
      debtId = debt.id;
    }

    // Generate & save linked Brivu Receipt with skipStockDeduction: true (stock was already deducted once)
    const profile = StorageService.getProfile();
    const settings = StorageService.getSettings();
    const receiptId = `rec-ord-${workingOrder.id.replace(/^ord-/, '')}`;
    const receiptItems: ReceiptItem[] = workingOrder.items.map((item) => ({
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

    const receipt: Receipt = {
      id: receiptId,
      currency: profile.currency || settings.currency || 'UGX',
      documentType: 'receipt',
      receiptNumber: workingOrder.orderNumber,
      createdAt: now,
      customerName,
      customerPhone,
      servedByWorkerId,
      servedByName,
      items: receiptItems,
      subtotal: workingOrder.subtotal,
      discount: workingOrder.discountAmount,
      discountType: 'fixed',
      discountAmount: workingOrder.discountAmount,
      shippingFee: extraFeeTotal > 0 ? extraFeeTotal : undefined,
      total: totalAmount,
      amountPaid,
      balance: roundCurrency(amountPaid - totalAmount),
      paymentStatus: paymentStatus === 'paid' ? 'paid' : paymentStatus === 'partial' ? 'partial' : 'unpaid',
      paymentMethod: mapPaymentMethodToReceiptMethod(input.paymentMethod || workingOrder.paymentMethod),
      notes: [
        `${ORDER_TYPE_META[workingOrder.orderType]?.label || workingOrder.orderType}`,
        workingOrder.roomNumber ? `Room ${workingOrder.roomNumber.replace(/^room\s+/i, '')}` : '',
        workingOrder.tableNumber ? `Table ${workingOrder.tableNumber.replace(/^table\s+/i, '')}` : '',
        workingOrder.deliveryAddress ? `Address: ${workingOrder.deliveryAddress}` : '',
        input.notes || workingOrder.notes || '',
      ]
        .filter(Boolean)
        .join(' · '),
      template: settings.defaultTemplate || 'modern',
      businessSnapshot: { ...profile },
      appliedStockDeductions: (workingOrder.appliedStockDeductions || []).map((d) => ({
        productId: d.productId,
        productName: d.productName,
        unitName: d.unitName,
        unitQuantity: d.unitQuantity,
        baseUnitsDeducted: d.baseUnitsDeducted,
      })),
    };

    StorageService.saveReceipt(receipt, { skipStockDeduction: true });

    const finalOrder: BusinessOrder = {
      ...workingOrder,
      status: 'Completed',
      customerId,
      customerName: customerName || workingOrder.customerName,
      customerPhone: customerPhone || workingOrder.customerPhone,
      amountPaid,
      balanceDue,
      paymentMethod: String(input.paymentMethod || workingOrder.paymentMethod || 'Cash'),
      paymentStatus,
      salesRecorded: true,
      salesTransactionIds,
      receiptId,
      debtId,
      completedAt: now,
      statusHistory: [
        ...(workingOrder.statusHistory || []),
        {
          status: 'Completed',
          at: now,
          staffId: servedByWorkerId,
          staffName: servedByName,
          note: `Payment recorded (${paymentStatus.toUpperCase()}) · Receipt ${receipt.receiptNumber}`,
        },
      ],
      updatedAt: now,
    };

    const ok = StorageService.saveOrder(finalOrder);
    if (!ok) {
      return { success: false, error: 'Failed to finalize completed order.' };
    }

    CloudflareService.completeOrderPaymentInD1(finalOrder).catch(() => {});
    return { success: true, order: finalOrder, receipt };
  },
};
