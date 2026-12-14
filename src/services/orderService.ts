import {
  BusinessOrder,
  HospitalityVenueType,
  InventoryProduct,
  OrderActivityEntry,
  OrderAppliedStockDeduction,
  OrderAssignmentMode,
  OrderDepartmentTask,
  OrderForwardingEntry,
  OrderItem,
  OrderKind,
  OrderNotificationItem,
  OrderPaymentEntry,
  OrderRefundEntry,
  OrderStatus,
  OrderStatusHistoryEntry,
  OrderType,
  PaymentMethod,
  PriceOverrideInfo,
  PriceOverrideRecord,
  Receipt,
  ReceiptItem,
  RoomBookingDetails,
  SalePriceTier,
} from '../types';
import {
  calculateOrderTotals,
  calculateRoomBookingCharge,
  canTransitionOrderStatus,
  formatMenuLocationName,
  formatOrderLocationSummary,
  generateUniqueOrderNumber,
  getOrderTypeDisplayLabel,
  isOrderPreparingOrLater,
  resolveItemDepartment,
} from '../utils/orderHelpers';
import {
  formatInventoryStockLabel,
  getCostPerBaseUnit,
  getProductBaseUnit,
  getProductSellingPriceBounds,
  getUnexpiredAvailableStockBase,
  roundCurrency,
  roundStockQty,
  roundUnitCost,
  toBaseUnits,
  validateProductSellingPrice,
} from '../utils/unitConversion';
import { CloudflareService } from './cloudflareService';
import { PushNotificationService } from './pushNotificationService';
import { StorageService } from './storage';
import {
  buildDeterministicOrderNotificationId,
  buildLiveOrderNotificationPayload,
  getOrderNotificationTag,
  isImportantOrderStatusEvent,
} from '../utils/notificationHelpers';
import { syncHotelOrderToGuests, syncHotelOrdersToGuests } from '../utils/hotelGuestSync';

let isAutoCheckoutRunning = false;

export interface OrderActor {
  staffId?: string;
  staffName?: string;
}

function upsertLocalOrderNotification(
  order: BusinessOrder,
  eventType: OrderNotificationItem['eventType'],
  actorCtx: { actorId: string; actorName: string; isOwner: boolean; branchName?: string },
  options?: {
    previousStatus?: string;
    reason?: string;
    departmentName?: string;
    forwardTargetName?: string;
    triggerPushAlert?: boolean;
  }
): void {
  const recipientId = actorCtx.isOwner ? 'owner' : actorCtx.actorId || 'owner';
  const payload = buildLiveOrderNotificationPayload({
    order,
    eventType,
    actorName: actorCtx.actorName,
    actorId: actorCtx.actorId,
    reason: options?.reason,
    departmentName: options?.departmentName,
    forwardTargetName: options?.forwardTargetName,
    previousStatus: options?.previousStatus,
  });
  const nowIso = new Date().toISOString();
  const profile = StorageService.getProfile();
  const detId = buildDeterministicOrderNotificationId(profile?.email || 'local', order.id, recipientId);
  const tag = getOrderNotificationTag(order.id);
  const workerIds = [order.createdByWorkerId, order.assignedAttendantId, order.claimedByWorkerId].filter(
    Boolean
  ) as string[];
  const deptIds = (order.departmentTasks || []).map((t) => t.departmentId).filter(Boolean);

  const notif: OrderNotificationItem = {
    id: detId,
    orderId: order.id,
    orderNumber: order.orderNumber,
    eventType,
    orderStatus: payload.orderStatus,
    previousStatus: options?.previousStatus,
    title: payload.title,
    message: payload.message,
    recipientId,
    recipientName: actorCtx.actorName,
    recipientRole: actorCtx.isOwner ? 'owner' : 'staff',
    targetWorkerIds: Array.from(new Set(workerIds)),
    targetDepartmentIds: Array.from(new Set(deptIds)),
    targetOwner: true,
    branchId: order.branchId,
    branchName: order.branchName || actorCtx.branchName,
    businessName: profile?.name || undefined,
    isRead: false,
    readByActorIds: [],
    lastActionById: actorCtx.actorId,
    lastActionByName: actorCtx.actorName,
    lastEventKey: payload.eventKey,
    notificationTag: tag,
    createdAt: order.createdAt || nowIso,
    updatedAt: nowIso,
  };
  StorageService.upsertOrderNotification(notif);

  if (options?.triggerPushAlert && isImportantOrderStatusEvent(eventType, order.status)) {
    void PushNotificationService.triggerBusinessAlert({
      title: notif.title,
      body: notif.message,
      type: 'qr_order',
      orderId: order.id,
      tag,
      actionUrl: '/orders',
    });
  }
}

export interface CreateOrderInput {
  venueType: HospitalityVenueType;
  orderKind?: OrderKind;
  orderType: OrderType;
  branchId?: string;
  branchName?: string;
  assignmentMode?: OrderAssignmentMode;
  assignedAttendantId?: string;
  assignedAttendantName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  tableNumber?: string;
  roomNumber?: string;
  deliveryAddress?: string;
  items: Omit<OrderItem, 'id' | 'orderId' | 'subtotal' | 'stockDeducted' | 'baseUnitsDeducted'>[];
  roomBooking?: RoomBookingDetails;
  discountAmount?: number;
  additionalCharges?: number;
  deliveryFee?: number;
  paymentMethod?: string;
  notes?: string;
  clientRequestId?: string;
  initialStatus?: OrderStatus;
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

export function playOrderAlertSound(): void {
  if (typeof window === 'undefined') return;
  try {
    const pref = localStorage.getItem('brivu_order_sound_enabled');
    if (pref === 'false') return;
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(784, now);
    osc.frequency.setValueAtTime(988, now + 0.12);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
    setTimeout(() => ctx.close?.().catch(() => {}), 500);
  } catch {}
}

function broadcastOrdersDelta(orderId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('brivu_orders_sync');
      ch.postMessage({ type: 'order_updated', orderId, at: Date.now() });
      ch.close();
    }
  } catch {}
}

function mapPaymentMethodToReceiptMethod(rawMethod?: string): PaymentMethod {
  const m = String(rawMethod || '').trim().toLowerCase();
  if (m === 'mobile money' || m === 'momo') return 'Mobile Money';
  if (m === 'bank' || m === 'bank transfer') return 'Bank';
  if (m === 'card' || m === 'pos card') return 'Card';
  if (m === 'check' || m === 'cheque') return 'Check';
  if (m === 'cash' || !m) return 'Cash';
  return 'Other';
}

function buildOrderItemsWithOfficialPricing(
  orderId: string,
  rawItems: CreateOrderInput['items'],
  products: InventoryProduct[],
  canOverridePrices: boolean,
  actorCtx?: { actorId: string; actorName: string; actorRole: string; isOwner?: boolean }
): {
  items: OrderItem[];
  unresolvedRouting: boolean;
  priceErrors: string[];
  priceOverrides: Omit<PriceOverrideRecord, 'id' | 'createdAt' | 'referenceId' | 'referenceNumber'>[];
} {
  const menuItems = StorageService.getMenuItems();
  const menuCategories = StorageService.getMenuCategories();
  const departments = StorageService.getDepartments();
  const profile = StorageService.getProfile();
  const currency = profile?.currency || 'UGX';
  const defaultTier: SalePriceTier = profile?.businessType === 'wholesale' ? 'wholesale' : 'retail';
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));
  let unresolvedRouting = false;
  const priceErrors: string[] = [];
  const priceOverrides: Omit<PriceOverrideRecord, 'id' | 'createdAt' | 'referenceId' | 'referenceNumber'>[] = [];
  const nowIso = new Date().toISOString();

  const facilities = StorageService.getHotelFacilities();
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));

  const built = (rawItems || [])
    .filter((item) => item && String(item.itemName || '').trim() && Number(item.quantity) > 0)
    .map((item, idx) => {
      const qty = roundStockQty(Number(item.quantity) || 0);
      const menuMatch = item.menuItemId ? menuMap.get(item.menuItemId) : undefined;
      const facilityMatch = !menuMatch && item.menuItemId ? facilityMap.get(item.menuItemId) : undefined;
      const variantMatch =
        menuMatch && item.variant && Array.isArray(menuMatch.variants)
          ? menuMatch.variants.find((v) => v.name === item.variant)
          : undefined;
      const prodId = item.productId || variantMatch?.linkedProductId || menuMatch?.linkedProductId;
      const prod = prodId ? products.find((p) => p.id === prodId) : undefined;

      const deductionMultiplier =
        variantMatch?.stockDeductionQty && variantMatch.stockDeductionQty > 0
          ? variantMatch.stockDeductionQty
          : 1;

      const baseConv =
        item.conversionToBase && item.conversionToBase > 0
          ? roundStockQty(item.conversionToBase)
          : variantMatch?.conversionToBase && variantMatch.conversionToBase > 0
          ? roundStockQty(variantMatch.conversionToBase)
          : menuMatch?.conversionToBase && menuMatch.conversionToBase > 0
          ? roundStockQty(menuMatch.conversionToBase)
          : 1;

      const conv = roundStockQty(baseConv * deductionMultiplier);

      const unitName =
        item.unitName ||
        variantMatch?.linkedUnitName ||
        menuMatch?.linkedUnitName ||
        (prod ? getProductBaseUnit(prod) : undefined);

      let officialUnitPrice =
        menuMatch
          ? Number(variantMatch ? variantMatch.price : menuMatch.price)
          : facilityMatch
          ? Number(facilityMatch.price || 0)
          : prod
          ? Number(prod.sellingPrice || item.unitPrice || 0)
          : roundCurrency(Math.max(0, Number(item.officialUnitPrice ?? item.unitPrice) || 0));

      const priceTier: SalePriceTier = item.priceTier || defaultTier;
      const requestedPrice = roundCurrency(Math.max(0, Number(item.unitPrice) || 0));
      let unitPrice =
        canOverridePrices || item.isRoomCharge
          ? requestedPrice
          : roundCurrency(officialUnitPrice);

      let priceOverride: PriceOverrideInfo | undefined = undefined;

      if (prod && !item.isRoomCharge) {
        const bounds = getProductSellingPriceBounds(prod, priceTier, conv);
        if (!canOverridePrices && item.unitPrice !== undefined && !item.menuItemId && bounds.hasTierRestrictions) {
          const requestedCheck = validateProductSellingPrice({
            product: prod,
            enteredUnitPrice: requestedPrice,
            priceTier,
            conversionToBase: conv,
            canOverride: false,
            currency,
            unitName: unitName || getProductBaseUnit(prod),
          });
          if (!requestedCheck.ok) {
            if (requestedCheck.error) priceErrors.push(requestedCheck.error);
          } else {
            unitPrice = requestedPrice;
          }
        } else {
          const check = validateProductSellingPrice({
            product: prod,
            enteredUnitPrice: unitPrice,
            priceTier,
            conversionToBase: conv,
            canOverride: canOverridePrices,
            currency,
            unitName: unitName || getProductBaseUnit(prod),
          });
          if (!check.ok && check.error) {
            priceErrors.push(check.error);
          } else if (check.isOverride) {
            priceOverride = {
              overridden: true,
              priceTier,
              minAllowed: check.min,
              maxAllowed: check.max,
              officialPrice: roundCurrency(officialUnitPrice),
              overriddenById: item.priceOverride?.overriddenById || actorCtx?.actorId,
              overriddenByName: item.priceOverride?.overriddenByName || actorCtx?.actorName,
              isOwner: item.priceOverride?.isOwner ?? actorCtx?.isOwner,
              overriddenAt: item.priceOverride?.overriddenAt || nowIso,
              reason: item.priceOverride?.reason,
            };
            priceOverrides.push({
              productId: prod.id,
              productName: prod.name,
              source: 'order',
              priceTier,
              enteredUnitPrice: unitPrice,
              minAllowed: check.min,
              maxAllowed: check.max,
              officialPrice: roundCurrency(officialUnitPrice),
              unitName: unitName || getProductBaseUnit(prod),
              conversionToBase: conv,
              quantity: qty,
              actorId: priceOverride.overriddenById,
              actorName: priceOverride.overriddenByName || actorCtx?.actorName || 'Staff',
              actorRole: actorCtx?.actorRole,
              isOwner: priceOverride.isOwner,
              reason: priceOverride.reason,
            });
          }
        }
      }

      const costPerBase =
        item.costPerBase !== undefined
          ? roundCurrency(item.costPerBase)
          : prod
          ? getCostPerBaseUnit(prod)
          : 0;

      const deptResolved = item.isRoomCharge
        ? {
            departmentId: departments.find((d) => d.code === 'reception')?.id || 'dept-reception',
            departmentName: departments.find((d) => d.code === 'reception')?.name || 'Hotel Reception',
            unresolvedRouting: false,
          }
        : resolveItemDepartment({
            item: {
              ...item,
              departmentId: item.departmentId || menuMatch?.departmentId,
              departmentName: item.departmentName || menuMatch?.departmentName,
              categoryId: item.categoryId || menuMatch?.categoryId,
              categoryName: item.categoryName || menuMatch?.categoryName,
              productId: item.productId || variantMatch?.linkedProductId || menuMatch?.linkedProductId,
            },
            departments,
            menuCategories,
            menuItems,
          });

      if (deptResolved.unresolvedRouting) unresolvedRouting = true;

      const productId = prodId || undefined;
      const recipeIngredients =
        item.recipeIngredients ||
        variantMatch?.recipeIngredients ||
        menuMatch?.recipeIngredients;

      return {
        id: `oitem-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        orderId,
        productId,
        menuItemId: item.menuItemId || undefined,
        categoryId: item.categoryId || menuMatch?.categoryId,
        categoryName: item.categoryName || menuMatch?.categoryName,
        departmentId: deptResolved.departmentId,
        departmentName: deptResolved.departmentName,
        itemName: String(item.itemName || menuMatch?.name || '').trim(),
        quantity: qty,
        unitId: item.unitId || menuMatch?.linkedUnitId || undefined,
        unitName,
        conversionToBase: conv,
        unitPrice,
        officialUnitPrice: roundCurrency(officialUnitPrice),
        priceTier,
        priceOverride,
        costPerBase,
        variant: item.variant ? String(item.variant).trim() : undefined,
        specialInstructions: item.specialInstructions ? String(item.specialInstructions).trim() : undefined,
        subtotal: roundCurrency(qty * unitPrice),
        isCustom: Boolean(item.isCustom || (!productId && !item.menuItemId && !item.isRoomCharge)),
        isRoomCharge: Boolean(item.isRoomCharge),
        recipeIngredients,
        photoUrl:
          item.photoUrl ||
          menuMatch?.photoUrl ||
          facilityMatch?.photoUrl ||
          (Array.isArray(facilityMatch?.photos) ? facilityMatch.photos[0] : undefined) ||
          prod?.image ||
          undefined,
        stockDeducted: false,
        baseUnitsDeducted: productId ? toBaseUnits(qty, conv) : undefined,
      } as OrderItem;
    });

  return { items: built, unresolvedRouting, priceErrors, priceOverrides };
}

function collectGroupedStockRequirements(items: OrderItem[]): Map<string, {
  neededBase: number;
  unitQuantity: number;
  unitId?: string;
  unitName?: string;
  conversionToBase: number;
  label: string;
}> {
  const map = new Map<string, {
    neededBase: number;
    unitQuantity: number;
    unitId?: string;
    unitName?: string;
    conversionToBase: number;
    label: string;
  }>();

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    if (qty <= 0 || item.isRoomCharge) continue;

    if (Array.isArray(item.recipeIngredients) && item.recipeIngredients.length > 0) {
      for (const ing of item.recipeIngredients) {
        if (!ing.productId) continue;
        const conv = ing.conversionToBase && ing.conversionToBase > 0 ? ing.conversionToBase : 1;
        const ingUnitQty = roundStockQty(Number(ing.quantityInUnit || 0) * qty);
        const ingBase = toBaseUnits(ingUnitQty, conv);
        if (ingBase <= 0) continue;
        const prev = map.get(ing.productId);
        if (prev) {
          prev.neededBase = roundStockQty(prev.neededBase + ingBase);
          prev.unitQuantity = roundStockQty(prev.unitQuantity + ingUnitQty);
        } else {
          map.set(ing.productId, {
            neededBase: ingBase,
            unitQuantity: ingUnitQty,
            unitId: ing.unitId,
            unitName: ing.unitName,
            conversionToBase: conv,
            label: ing.productName || item.itemName,
          });
        }
      }
    } else if (item.productId) {
      const conv = item.conversionToBase && item.conversionToBase > 0 ? item.conversionToBase : 1;
      const needed = toBaseUnits(qty, conv);
      if (needed <= 0) continue;
      const prev = map.get(item.productId);
      if (prev) {
        prev.neededBase = roundStockQty(prev.neededBase + needed);
        prev.unitQuantity = roundStockQty(prev.unitQuantity + qty);
      } else {
        map.set(item.productId, {
          neededBase: needed,
          unitQuantity: qty,
          unitId: item.unitId,
          unitName: item.unitName,
          conversionToBase: conv,
          label: item.itemName,
        });
      }
    }
  }
  return map;
}

function validateOrderItemsStock(items: OrderItem[]): { ok: boolean; error?: string } {
  const products = StorageService.getInventoryProducts();
  const settings = StorageService.getSettings();
  const warnDays = settings.expiryWarningDays ?? 90;
  const critDays = settings.expiryCriticalDays ?? 30;
  const allowGlobalNeg = Boolean(settings.allowNegativeInventory);
  const grouped = collectGroupedStockRequirements(items);

  for (const [productId, req] of grouped.entries()) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) continue;
    const allowNeg = allowGlobalNeg || Boolean(prod.allowNegativeStock);
    const hasBatches = Array.isArray(prod.batches) && prod.batches.length > 0;
    const available = hasBatches
      ? getUnexpiredAvailableStockBase(prod, warnDays, critDays)
      : roundStockQty(prod.quantity || 0);
    if (!allowNeg && roundStockQty(available - req.neededBase) < -1e-6) {
      const baseUnit = getProductBaseUnit(prod);
      return {
        ok: false,
        error: `Insufficient unexpired stock for "${prod.name}". Available: ${formatInventoryStockLabel(prod, 'both', available)} (requires ${req.neededBase} ${baseUnit}).`,
      };
    }
  }
  return { ok: true };
}

function validateLocationRequirements(
  orderType: OrderType,
  tableNumber?: string,
  roomNumber?: string,
  deliveryAddress?: string,
  orderKind?: OrderKind
): { ok: boolean; error?: string } {
  if ((orderKind === 'room' || orderType === 'room_booking') && !String(roomNumber || '').trim()) {
    return { ok: false, error: 'Please select or enter a room number.' };
  }
  if (orderType === 'delivery' && !String(deliveryAddress || '').trim()) {
    return { ok: false, error: 'Please enter a delivery address or landmark for Delivery orders.' };
  }
  if ((orderType === 'dine_in' || orderType === 'room_service') && !String(tableNumber || roomNumber || '').trim()) {
    return { ok: false, error: 'Please enter a table or area name for Dine-in orders.' };
  }
  return { ok: true };
}

function buildDepartmentTasksForOrder(
  orderId: string,
  orderNumber: string,
  items: OrderItem[],
  branchId?: string
): OrderDepartmentTask[] {
  const now = new Date().toISOString();
  const tasksMap = new Map<string, OrderDepartmentTask>();

  for (const item of items) {
    const deptId = item.departmentId || 'dept-counter';
    const deptName = item.departmentName || 'Restaurant Counter';
    const existing = tasksMap.get(deptId);
    if (existing) {
      existing.itemIds.push(item.id);
      existing.itemsSnapshot.push(item);
    } else {
      tasksMap.set(deptId, {
        id: `task_${orderId}_${deptId}`,
        orderId,
        orderNumber,
        departmentId: deptId,
        departmentName: deptName,
        branchId,
        itemIds: [item.id],
        itemsSnapshot: [item],
        status: 'Pending',
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return Array.from(tasksMap.values());
}

export const OrderService = {
  async createOrder(
    input: CreateOrderInput
  ): Promise<{ success: boolean; order?: BusinessOrder; queuedOffline?: boolean; conflict?: boolean; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('createOrders')) {
      return { success: false, error: 'Permission denied: your account is not allowed to create orders.' };
    }
    if (actorCtx.worker && actorCtx.worker.isActive === false) {
      return { success: false, error: 'Your worker account is deactivated.' };
    }

    const orderKind: OrderKind = input.orderKind || (input.orderType === 'room_booking' ? 'room' : 'menu');
    const resolvedBranchId = input.branchId || (actorCtx.isOwner ? undefined : actorCtx.branchId);
    if (!actorCtx.isOwner && actorCtx.branchId && actorCtx.branchId !== 'all' && resolvedBranchId && resolvedBranchId !== actorCtx.branchId) {
      return { success: false, error: 'Cannot create orders outside your assigned branch.' };
    }

    const effectiveOrderType: OrderType =
      orderKind === 'room'
        ? 'room_booking'
        : input.orderType === 'room_service'
        ? 'dine_in'
        : input.orderType;
    const roomNumCandidate = input.roomBooking?.roomNumber || input.roomNumber;
    const locCheck = validateLocationRequirements(
      effectiveOrderType,
      input.tableNumber,
      roomNumCandidate,
      input.deliveryAddress,
      orderKind
    );
    if (!locCheck.ok) {
      return { success: false, error: locCheck.error };
    }

    const orderId = `ord-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const clientRequestId = input.clientRequestId || `creq-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const existing = StorageService.getOrders();
    const dupLocal = existing.find((o) => o.clientRequestId && o.clientRequestId === clientRequestId);
    if (dupLocal) {
      return { success: true, order: dupLocal };
    }

    const canOverridePrices = actorCtx.isOwner || StorageService.hasCurrentActorPermission('overridePrices');
    const canDiscount = actorCtx.isOwner || StorageService.hasCurrentActorPermission('applyDiscounts');
    const products = StorageService.getInventoryProducts();
    const now = new Date().toISOString();

    let items: OrderItem[] = [];
    let unresolvedRouting = false;
    let pendingPriceOverrides: Omit<PriceOverrideRecord, 'id' | 'createdAt' | 'referenceId' | 'referenceNumber'>[] = [];
    let roomBooking = input.roomBooking ? { ...input.roomBooking } : undefined;
    let initialStatus: OrderStatus = input.initialStatus || 'New';

    if (orderKind === 'room' || input.orderType === 'room_booking') {
      if (!roomBooking || (!roomBooking.roomId && !roomBooking.roomNumber)) {
        return { success: false, error: 'Please select a registered room for Room Orders.' };
      }
      const rooms = StorageService.getBusinessRooms();
      const matchedRoom = rooms.find(
        (r) =>
          (roomBooking!.roomId && r.id === roomBooking!.roomId) ||
          r.roomNumber.trim().toLowerCase() === String(roomBooking!.roomNumber).trim().toLowerCase()
      );
      const startMs = new Date(roomBooking.checkInAt).getTime();
      const endMs = new Date(roomBooking.expectedCheckoutAt).getTime();
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        return { success: false, error: 'Expected checkout date & time must be after check-in date & time.' };
      }

      const avail = StorageService.checkRoomAvailability(
        roomBooking.roomNumber,
        roomBooking.checkInAt,
        roomBooking.expectedCheckoutAt,
        orderId
      );
      if (!avail.available) {
        return { success: false, conflict: true, error: avail.reason || 'Room is not available for those dates.' };
      }

      if (matchedRoom) {
        const calc = calculateRoomBookingCharge({
          room: matchedRoom,
          stayType: roomBooking.stayType,
          checkInAt: roomBooking.checkInAt,
          expectedCheckoutAt: roomBooking.expectedCheckoutAt,
        });
        roomBooking = {
          ...roomBooking,
          roomId: matchedRoom.id,
          roomNumber: matchedRoom.roomNumber,
          roomName: matchedRoom.name,
          roomType: matchedRoom.roomType,
          officialRate: calc.officialRate,
          unitsCount: calc.unitsCount,
          totalStayPrice: canOverridePrices && roomBooking.totalStayPrice > 0 ? roomBooking.totalStayPrice : calc.totalStayPrice,
          pricingRuleApplied: calc.pricingRuleApplied,
        };
      }

      const rawRoomItems =
        input.items && input.items.length > 0
          ? input.items
          : [
              {
                itemName: `Room ${roomBooking.roomNumber} (${roomBooking.pricingRuleApplied || roomBooking.stayType})`,
                quantity: roomBooking.unitsCount || 1,
                unitName: roomBooking.stayType === 'short_stay' ? 'Stay' : roomBooking.stayType === 'hourly' ? 'Hour' : 'Night',
                unitPrice: roundCurrency(roomBooking.officialRate),
                officialUnitPrice: roundCurrency(roomBooking.officialRate),
                isRoomCharge: true,
                isCustom: false,
              },
            ];

      const built = buildOrderItemsWithOfficialPricing(orderId, rawRoomItems, products, canOverridePrices, actorCtx);
      if (built.priceErrors.length > 0) {
        return { success: false, error: built.priceErrors[0] };
      }
      pendingPriceOverrides = built.priceOverrides;
      items = built.items.map((it) =>
        it.isRoomCharge && !canOverridePrices
          ? {
              ...it,
              unitPrice: roundCurrency(roomBooking!.officialRate),
              officialUnitPrice: roundCurrency(roomBooking!.officialRate),
              quantity: roomBooking!.unitsCount || 1,
              subtotal: roundCurrency(roomBooking!.totalStayPrice),
            }
          : it
      );
      initialStatus = input.initialStatus === 'Checked In' ? 'Checked In' : 'Reserved';
      if (initialStatus === 'Checked In' && !roomBooking.actualCheckInAt) {
        roomBooking.actualCheckInAt = now;
      }
    } else {
      const built = buildOrderItemsWithOfficialPricing(orderId, input.items, products, canOverridePrices, actorCtx);
      if (built.priceErrors.length > 0) {
        return { success: false, error: built.priceErrors[0] };
      }
      items = built.items;
      unresolvedRouting = built.unresolvedRouting;
      pendingPriceOverrides = built.priceOverrides;
      if (items.length === 0) {
        return { success: false, error: 'Add at least one valid item to create an order.' };
      }
      const stockCheck = validateOrderItemsStock(items);
      if (!stockCheck.ok) {
        return { success: false, error: stockCheck.error };
      }
    }

    const discountAmount = canDiscount ? Math.max(0, Number(input.discountAmount) || 0) : 0;
    const totals = calculateOrderTotals({
      items,
      discountAmount,
      additionalCharges: input.additionalCharges,
      deliveryFee: input.deliveryFee,
      orderType: input.orderType,
      amountPaid: 0,
    });

    const workers = StorageService.getWorkers();
    const creatorId = input.actor?.staffId || actorCtx.actorId;
    const creatorName = input.actor?.staffName || actorCtx.actorName;
    const creatorWorker = workers.find((w) => w.id === creatorId) || actorCtx.worker;

    let assignmentMode: OrderAssignmentMode = input.assignmentMode || 'individual';
    let assignedAttendantId = input.assignedAttendantId;
    let assignedAttendantName = input.assignedAttendantName;

    if (assignmentMode === 'individual' && !assignedAttendantId && creatorWorker?.defaultAttendantId) {
      const att = workers.find((w) => w.id === creatorWorker.defaultAttendantId && w.isActive !== false);
      if (att) {
        assignedAttendantId = att.id;
        assignedAttendantName = att.name;
      }
    }
    if (orderKind === 'menu' && assignmentMode === 'individual' && assignedAttendantId && (initialStatus === 'New' || initialStatus === 'Pending')) {
      initialStatus = 'Assigned';
    }

    const orderNumber = generateUniqueOrderNumber(existing);
    const departmentTasks = buildDepartmentTasksForOrder(orderId, orderNumber, items, resolvedBranchId);

    const activityEntry: OrderActivityEntry = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: now,
      action: 'order_created',
      summary: `${creatorName} created ${orderKind === 'room' ? 'room order' : 'order'} ${orderNumber}`,
      actorId: creatorId,
      actorName: creatorName,
      actorRole: actorCtx.actorRole,
      newStatus: initialStatus,
      branchId: resolvedBranchId,
      idempotencyKey: `create:${orderId}`,
    };

    const typeDisplayLabel = getOrderTypeDisplayLabel({
      orderKind,
      orderType: effectiveOrderType,
      roomBooking,
    });

    const historyEntry: OrderStatusHistoryEntry = {
      status: initialStatus,
      at: now,
      staffId: creatorId,
      staffName: creatorName,
      note: `${typeDisplayLabel} created${assignedAttendantName ? ` → Assigned to ${assignedAttendantName}` : ''}`,
    };

    const activityEntries: OrderActivityEntry[] = [activityEntry];
    for (const ovr of pendingPriceOverrides) {
      activityEntries.push({
        id: `act-ovr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        at: now,
        action: 'price_override',
        summary: `${creatorName} overrode ${ovr.priceTier} price for ${ovr.productName} to ${ovr.enteredUnitPrice.toLocaleString()}`,
        actorId: creatorId,
        actorName: creatorName,
        actorRole: actorCtx.actorRole,
        branchId: resolvedBranchId,
      });
    }

    const order: BusinessOrder = {
      id: orderId,
      orderNumber,
      clientRequestId,
      venueType: input.venueType,
      orderKind,
      orderType: effectiveOrderType,
      status: initialStatus,
      roomStatus: orderKind === 'room' ? (initialStatus as any) : undefined,
      branchId: resolvedBranchId,
      branchName: input.branchName || actorCtx.branchName,
      customerId: input.customerId || undefined,
      customerName: input.customerName ? String(input.customerName).trim() : undefined,
      customerPhone: input.customerPhone ? String(input.customerPhone).trim() : undefined,
      tableNumber:
        effectiveOrderType === 'dine_in' || effectiveOrderType === 'bar_counter'
          ? String(input.tableNumber || (orderKind === 'menu' ? input.roomNumber || '' : '')).trim() || undefined
          : undefined,
      roomNumber:
        orderKind === 'room' || effectiveOrderType === 'room_booking'
          ? String(roomNumCandidate || '').trim() || undefined
          : undefined,
      deliveryAddress:
        effectiveOrderType === 'delivery'
          ? String(input.deliveryAddress || '').trim() || undefined
          : undefined,
      staffId: creatorId,
      staffName: creatorName,
      createdByWorkerId: creatorId,
      createdByWorkerName: creatorName,
      assignmentMode,
      assignedAttendantId,
      assignedAttendantName,
      items,
      departmentTasks,
      roomBooking,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      additionalCharges: totals.additionalCharges,
      deliveryFee: totals.deliveryFee,
      totalAmount: totals.totalAmount,
      amountPaid: 0,
      balanceDue: totals.totalAmount,
      refundedAmount: 0,
      paymentMethod: input.paymentMethod || undefined,
      paymentStatus: totals.totalAmount <= 0 ? 'paid' : 'unpaid',
      notes: input.notes ? String(input.notes).trim() : undefined,
      stockDeducted: false,
      salesRecorded: false,
      unresolvedRouting,
      syncState: 'synced',
      version: 1,
      statusHistory: [historyEntry],
      activityHistory: activityEntries,
      createdAt: now,
      updatedAt: now,
    };

    // Check D1 sync if signed in & online; if conflict (409), abort before committing locally
    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    let queuedOffline = false;
    let finalOrder = order;

    if (hasSession && isOnline) {
      const remoteRes = await CloudflareService.syncOrderToD1(order);
      if (!remoteRes.success && remoteRes.conflict) {
        return {
          success: false,
          conflict: true,
          error: remoteRes.message || 'Order rejected by server conflict check.',
        };
      }
      if (!remoteRes.success && remoteRes.status && remoteRes.status >= 400 && remoteRes.status < 500) {
        return { success: false, error: remoteRes.message || 'Server rejected order.' };
      }
      if (remoteRes.success && remoteRes.order) {
        finalOrder = { ...remoteRes.order, syncState: 'synced' };
      } else if (!remoteRes.success) {
        queuedOffline = true;
        finalOrder = { ...order, syncState: 'pending_offline' };
        StorageService.enqueueOfflineOrderMutation({
          id: `off-${order.id}`,
          clientRequestId,
          type: 'create_order',
          orderId: order.id,
          payload: { order },
          createdAt: now,
        });
      }
    } else if (hasSession && !isOnline) {
      queuedOffline = true;
      finalOrder = { ...order, syncState: 'pending_offline' };
      StorageService.enqueueOfflineOrderMutation({
        id: `off-${order.id}`,
        clientRequestId,
        type: 'create_order',
        orderId: order.id,
        payload: { order },
        createdAt: now,
      });
    }

    StorageService.saveOrder(finalOrder);
    for (const ovr of pendingPriceOverrides) {
      StorageService.recordPriceOverride({
        ...ovr,
        referenceId: finalOrder.id,
        referenceNumber: finalOrder.orderNumber,
      });
    }
    if (syncHotelOrderToGuests(finalOrder).changed) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    broadcastOrdersDelta(finalOrder.id);

    upsertLocalOrderNotification(
      finalOrder,
      finalOrder.assignedAttendantId ? 'order_assigned' : 'order_created',
      actorCtx,
      { triggerPushAlert: true }
    );

    return { success: true, order: finalOrder, queuedOffline };
  },

  async updatePendingOrder(
    orderId: string,
    input: Partial<CreateOrderInput>
  ): Promise<{ success: boolean; order?: BusinessOrder; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('createOrders')) {
      return { success: false, error: 'Permission denied: createOrders required to edit orders.' };
    }
    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Order not found.' };
    if (['Completed', 'Cancelled', 'Checked Out'].includes(existing.status) || existing.salesRecorded) {
      return { success: false, error: `Cannot edit order once it is ${existing.status}.` };
    }
    if (!actorCtx.isOwner) {
      if (isOrderPreparingOrLater(existing.status)) {
        return {
          success: false,
          error: 'Once an order is marked Preparing or later, only an admin or owner can edit it.',
        };
      }
      if (!['Pending', 'New', 'Assigned', 'Accepted'].includes(existing.status) || existing.stockDeducted) {
        return { success: false, error: `Cannot edit items once order is ${existing.status}.` };
      }
    }

    const canOverridePrices = actorCtx.isOwner || StorageService.hasCurrentActorPermission('overridePrices');
    const canDiscount = actorCtx.isOwner || StorageService.hasCurrentActorPermission('applyDiscounts');
    const products = StorageService.getInventoryProducts();
    const orderType = input.orderType || existing.orderType;
    const rawItems = input.items || existing.items;
    const built = buildOrderItemsWithOfficialPricing(existing.id, rawItems, products, canOverridePrices, actorCtx);
    if (built.priceErrors.length > 0) {
      return { success: false, error: built.priceErrors[0] };
    }

    if (built.items.length === 0) {
      return { success: false, error: 'Add at least one valid item.' };
    }
    if (existing.orderKind !== 'room') {
      const stockCheck = validateOrderItemsStock(built.items);
      if (!stockCheck.ok) return { success: false, error: stockCheck.error };
    }

    const discountAmount = canDiscount
      ? Math.max(0, Number(input.discountAmount ?? existing.discountAmount) || 0)
      : existing.discountAmount || 0;
    const totals = calculateOrderTotals({
      items: built.items,
      discountAmount,
      additionalCharges: input.additionalCharges ?? existing.additionalCharges,
      deliveryFee: input.deliveryFee ?? existing.deliveryFee,
      orderType,
      amountPaid: existing.amountPaid,
      refundedAmount: existing.refundedAmount,
    });

    const now = new Date().toISOString();
    const branchId = input.branchId !== undefined ? input.branchId : existing.branchId;
    const departmentTasks = buildDepartmentTasksForOrder(existing.id, existing.orderNumber, built.items, branchId);
    const normalizedOrderType: OrderType =
      existing.orderKind !== 'room' && orderType === 'room_service' ? 'dine_in' : orderType;

    const updated: BusinessOrder = {
      ...existing,
      orderType: normalizedOrderType,
      branchId,
      branchName: input.branchName !== undefined ? input.branchName : existing.branchName,
      customerId: input.customerId !== undefined ? input.customerId : existing.customerId,
      customerName: input.customerName !== undefined ? input.customerName : existing.customerName,
      customerPhone: input.customerPhone !== undefined ? input.customerPhone : existing.customerPhone,
      tableNumber: input.tableNumber !== undefined ? input.tableNumber : existing.tableNumber,
      roomNumber:
        existing.orderKind === 'room' || normalizedOrderType === 'room_booking'
          ? input.roomNumber !== undefined
            ? input.roomNumber
            : existing.roomNumber
          : undefined,
      deliveryAddress: input.deliveryAddress !== undefined ? input.deliveryAddress : existing.deliveryAddress,
      assignmentMode: input.assignmentMode || existing.assignmentMode,
      assignedAttendantId:
        input.assignedAttendantId !== undefined ? input.assignedAttendantId : existing.assignedAttendantId,
      assignedAttendantName:
        input.assignedAttendantName !== undefined ? input.assignedAttendantName : existing.assignedAttendantName,
      items: built.items,
      departmentTasks,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      additionalCharges: totals.additionalCharges,
      deliveryFee: totals.deliveryFee,
      totalAmount: totals.totalAmount,
      balanceDue: totals.balanceDue,
      paymentStatus: totals.paymentStatus,
      unresolvedRouting: built.unresolvedRouting,
      notes: input.notes !== undefined ? input.notes : existing.notes,
      activityHistory: [
        ...(existing.activityHistory || []),
        {
          id: `act-${Date.now()}`,
          at: now,
          action: 'order_edited',
          summary: `${actorCtx.actorName} updated order ${existing.orderNumber}`,
          actorId: actorCtx.actorId,
          actorName: actorCtx.actorName,
          actorRole: actorCtx.actorRole,
          previousStatus: existing.status,
          newStatus: existing.status,
          branchId: branchId || existing.branchId,
        },
        ...built.priceOverrides.map((ovr) => ({
          id: `act-ovr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          at: now,
          action: 'price_override',
          summary: `${actorCtx.actorName} overrode ${ovr.priceTier} price for ${ovr.productName} to ${ovr.enteredUnitPrice.toLocaleString()}`,
          actorId: actorCtx.actorId,
          actorName: actorCtx.actorName,
          actorRole: actorCtx.actorRole,
          branchId: branchId || existing.branchId,
        })),
      ],
      updatedAt: now,
    };

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remoteRes = await CloudflareService.updateOrderInD1(updated);
      if (!remoteRes.success && remoteRes.status && remoteRes.status >= 400 && remoteRes.status < 500) {
        return { success: false, error: remoteRes.message || 'Server rejected order update.' };
      }
      if (remoteRes.success && remoteRes.order) {
        const finalSynced = { ...remoteRes.order, syncState: 'synced' as const };
        StorageService.saveOrder(finalSynced);
        for (const ovr of built.priceOverrides) {
          StorageService.recordPriceOverride({
            ...ovr,
            referenceId: finalSynced.id,
            referenceNumber: finalSynced.orderNumber,
          });
        }
        if (syncHotelOrderToGuests(finalSynced).changed) {
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }
        upsertLocalOrderNotification(finalSynced, 'order_edited', actorCtx, {
          previousStatus: existing.status,
        });
        broadcastOrdersDelta(finalSynced.id);
        return { success: true, order: finalSynced };
      }
    }

    StorageService.saveOrder(updated);
    for (const ovr of built.priceOverrides) {
      StorageService.recordPriceOverride({
        ...ovr,
        referenceId: updated.id,
        referenceNumber: updated.orderNumber,
      });
    }
    if (syncHotelOrderToGuests(updated).changed) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    upsertLocalOrderNotification(updated, 'order_edited', actorCtx, {
      previousStatus: existing.status,
    });
    broadcastOrdersDelta(updated.id);
    return { success: true, order: updated };
  },

  async deleteOrder(orderId: string): Promise<{ success: boolean; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) {
      return { success: false, error: 'Order not found.' };
    }

    if (!actorCtx.isOwner) {
      if (!StorageService.hasCurrentActorPermission('deleteOrders')) {
        return { success: false, error: 'Permission denied: Delete Orders permission is required.' };
      }
      if (['Completed', 'Checked Out'].includes(existing.status) || existing.salesRecorded) {
        return {
          success: false,
          error: 'Workers cannot delete completed orders. Only an admin or owner can delete them.',
        };
      }
      if (isOrderPreparingOrLater(existing.status)) {
        return {
          success: false,
          error: 'Once an order is marked Preparing or later, only an admin or owner can delete it.',
        };
      }
    }

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.deleteOrderInD1(orderId);
      if (!remote.success && remote.status && remote.status >= 400 && remote.status < 500 && remote.status !== 404) {
        return { success: false, error: remote.message || 'Server rejected order deletion.' };
      }
    }

    const ok = StorageService.deleteOrder(orderId, { forceOwner: actorCtx.isOwner });
    if (!ok) {
      return { success: false, error: 'Could not delete order.' };
    }
    broadcastOrdersDelta(orderId);
    return { success: true };
  },

  async claimDepartmentTask(
    orderId: string,
    taskId: string
  ): Promise<{ success: boolean; conflict?: boolean; order?: BusinessOrder; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('acceptOrders') && !StorageService.hasCurrentActorPermission('prepareItems')) {
      return { success: false, error: 'Permission denied: acceptOrders or prepareItems required.' };
    }

    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) {
      return { success: false, error: 'Order not found.' };
    }

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.claimDepartmentTaskInD1(orderId, taskId);
      if (!remote.success) {
        return {
          success: false,
          conflict: remote.conflict,
          error: remote.message || 'Could not claim department task.',
        };
      }
      if (remote.order) {
        StorageService.saveOrder({ ...remote.order, syncState: 'synced' });
        upsertLocalOrderNotification(remote.order, 'order_claimed', actorCtx, {
          previousStatus: existing.status,
          triggerPushAlert: remote.order.status !== existing.status,
        });
        broadcastOrdersDelta(remote.order.id);
        return { success: true, order: remote.order };
      }
    }

    const tasks = [...(existing.departmentTasks || [])];
    const idx = tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return { success: false, error: 'Department task not found.' };
    if (tasks[idx].claimedByWorkerId && tasks[idx].claimedByWorkerId !== actorCtx.actorId) {
      return { success: false, conflict: true, error: `Already claimed by ${tasks[idx].claimedByWorkerName}.` };
    }

    const now = new Date().toISOString();
    tasks[idx] = {
      ...tasks[idx],
      status: 'Claimed',
      claimedByWorkerId: actorCtx.actorId,
      claimedByWorkerName: actorCtx.actorName,
      claimedAt: now,
      updatedAt: now,
    };

    const nextStatus: OrderStatus =
      existing.status === 'New' || existing.status === 'Pending' || existing.status === 'Assigned'
        ? 'Accepted'
        : existing.status;

    const updated: BusinessOrder = {
      ...existing,
      departmentTasks: tasks,
      status: nextStatus,
      claimedByWorkerId: existing.claimedByWorkerId || actorCtx.actorId,
      claimedByWorkerName: existing.claimedByWorkerName || actorCtx.actorName,
      acceptedAt: nextStatus === 'Accepted' && !existing.acceptedAt ? now : existing.acceptedAt,
      activityHistory: [
        ...(existing.activityHistory || []),
        {
          id: `act-${Date.now()}`,
          at: now,
          action: 'task_claimed',
          summary: `${actorCtx.actorName} claimed ${tasks[idx].departmentName} task`,
          actorId: actorCtx.actorId,
          actorName: actorCtx.actorName,
          actorRole: actorCtx.actorRole,
          previousStatus: existing.status,
          newStatus: nextStatus,
          branchId: existing.branchId,
        },
      ],
      updatedAt: now,
    };
    StorageService.saveOrder(updated);
    upsertLocalOrderNotification(updated, 'order_claimed', actorCtx, {
      previousStatus: existing.status,
      departmentName: tasks[idx].departmentName,
      triggerPushAlert: nextStatus !== existing.status,
    });
    broadcastOrdersDelta(updated.id);
    return { success: true, order: updated };
  },

  async updateDepartmentTaskStatus(
    orderId: string,
    taskId: string,
    status: OrderDepartmentTask['status']
  ): Promise<{ success: boolean; order?: BusinessOrder; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('prepareItems') && !StorageService.hasCurrentActorPermission('updateOrderStatus')) {
      return { success: false, error: 'Permission denied: prepareItems or updateOrderStatus required.' };
    }

    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Order not found.' };

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.updateDepartmentTaskStatusInD1(orderId, taskId, status);
      if (remote.success && remote.order) {
        StorageService.saveOrder({ ...remote.order, syncState: 'synced' });
        const derivedEvt: OrderNotificationItem['eventType'] =
          remote.order.status === 'Ready'
            ? 'order_ready'
            : remote.order.status === 'Preparing'
            ? 'order_preparing'
            : status === 'Served'
            ? 'order_served'
            : 'order_edited';
        upsertLocalOrderNotification(remote.order, derivedEvt, actorCtx, {
          previousStatus: existing.status,
          triggerPushAlert: remote.order.status !== existing.status,
        });
        broadcastOrdersDelta(remote.order.id);
        return { success: true, order: remote.order };
      }
      if (!remote.success && remote.status && remote.status >= 400 && remote.status < 500) {
        return { success: false, error: remote.message };
      }
    }

    const now = new Date().toISOString();
    const targetTask = (existing.departmentTasks || []).find((t) => t.id === taskId);
    const tasks = (existing.departmentTasks || []).map((t) =>
      t.id === taskId
        ? {
            ...t,
            status,
            claimedByWorkerId: t.claimedByWorkerId || actorCtx.actorId,
            claimedByWorkerName: t.claimedByWorkerName || actorCtx.actorName,
            claimedAt: t.claimedAt || now,
            preparingAt: status === 'Preparing' ? now : t.preparingAt,
            readyAt: status === 'Ready' ? now : t.readyAt,
            servedAt: status === 'Served' ? now : t.servedAt,
            updatedAt: now,
          }
        : t
    );

    const activeTasks = tasks.filter((t) => t.status !== 'Cancelled');
    let nextStatus = existing.status;
    if (activeTasks.length > 0 && activeTasks.every((t) => t.status === 'Ready' || t.status === 'Served')) {
      if (nextStatus !== 'Served' && nextStatus !== 'Awaiting Payment Confirmation' && nextStatus !== 'Completed') {
        nextStatus = 'Ready';
      }
    } else if (status === 'Preparing' && ['Pending', 'New', 'Assigned', 'Accepted'].includes(nextStatus)) {
      nextStatus = 'Preparing';
    }

    const updated: BusinessOrder = {
      ...existing,
      status: nextStatus,
      departmentTasks: tasks,
      preparingAt: nextStatus === 'Preparing' && !existing.preparingAt ? now : existing.preparingAt,
      readyAt: nextStatus === 'Ready' && !existing.readyAt ? now : existing.readyAt,
      activityHistory: [
        ...(existing.activityHistory || []),
        {
          id: `act-${Date.now()}`,
          at: now,
          action: `task_${status.toLowerCase()}`,
          summary: `${actorCtx.actorName} marked ${targetTask?.departmentName || 'Department'} task ${status}`,
          actorId: actorCtx.actorId,
          actorName: actorCtx.actorName,
          actorRole: actorCtx.actorRole,
          previousStatus: existing.status,
          newStatus: nextStatus,
          branchId: existing.branchId,
        },
      ],
      updatedAt: now,
    };
    StorageService.saveOrder(updated);
    const derivedEvt: OrderNotificationItem['eventType'] =
      nextStatus === 'Ready'
        ? 'order_ready'
        : nextStatus === 'Preparing'
        ? 'order_preparing'
        : status === 'Served'
        ? 'order_served'
        : 'order_edited';
    upsertLocalOrderNotification(updated, derivedEvt, actorCtx, {
      previousStatus: existing.status,
      departmentName: targetTask?.departmentName,
      triggerPushAlert: nextStatus !== existing.status,
    });
    broadcastOrdersDelta(updated.id);
    return { success: true, order: updated };
  },

  async forwardOrder(
    orderId: string,
    payload: {
      toAttendantId?: string;
      toAttendantName?: string;
      toDepartmentId?: string;
      toDepartmentName?: string;
      taskId?: string;
      reason?: string;
    }
  ): Promise<{ success: boolean; order?: BusinessOrder; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('forwardOrders')) {
      return { success: false, error: 'Permission denied: forwardOrders required.' };
    }

    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Order not found.' };
    if (existing.status === 'Completed' || existing.status === 'Cancelled' || existing.status === 'Checked Out') {
      return { success: false, error: `Cannot forward order in ${existing.status} status.` };
    }

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.forwardOrderInD1(orderId, payload);
      if (remote.success && remote.order) {
        StorageService.saveOrder({ ...remote.order, syncState: 'synced' });
        upsertLocalOrderNotification(remote.order, 'order_forwarded', actorCtx, {
          previousStatus: existing.status,
          reason: payload.reason,
          forwardTargetName: payload.toAttendantName || payload.toDepartmentName,
          triggerPushAlert: true,
        });
        broadcastOrdersDelta(remote.order.id);
        return { success: true, order: remote.order };
      }
      if (!remote.success && remote.status && remote.status >= 400 && remote.status < 500) {
        return { success: false, error: remote.message };
      }
    }

    const now = new Date().toISOString();
    const workers = StorageService.getWorkers();
    const targetWorker = payload.toAttendantId ? workers.find((w) => w.id === payload.toAttendantId) : undefined;
    if (payload.toAttendantId && targetWorker && targetWorker.isActive === false) {
      return { success: false, error: 'Target attendant is deactivated.' };
    }
    const toAttendantName = payload.toAttendantName || targetWorker?.name;

    const fwd: OrderForwardingEntry = {
      id: `fwd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: now,
      forwardedById: actorCtx.actorId,
      forwardedByName: actorCtx.actorName,
      fromAttendantId: existing.assignedAttendantId,
      fromAttendantName: existing.assignedAttendantName,
      toAttendantId: payload.toAttendantId,
      toAttendantName,
      toDepartmentId: payload.toDepartmentId,
      toDepartmentName: payload.toDepartmentName,
      reason: payload.reason,
    };

    const nextStatus =
      payload.toAttendantId && (existing.status === 'New' || existing.status === 'Pending')
        ? 'Assigned'
        : existing.status;

    const updated: BusinessOrder = {
      ...existing,
      assignedAttendantId: payload.toAttendantId || existing.assignedAttendantId,
      assignedAttendantName: toAttendantName || existing.assignedAttendantName,
      status: nextStatus,
      forwardingHistory: [...(existing.forwardingHistory || []), fwd],
      activityHistory: [
        ...(existing.activityHistory || []),
        {
          id: `act-${Date.now()}`,
          at: now,
          action: 'order_forwarded',
          summary: `${actorCtx.actorName} forwarded ${existing.orderNumber} to ${toAttendantName || payload.toDepartmentName}`,
          actorId: actorCtx.actorId,
          actorName: actorCtx.actorName,
          actorRole: actorCtx.actorRole,
          previousStatus: existing.status,
          newStatus: nextStatus,
          branchId: existing.branchId,
        },
      ],
      updatedAt: now,
    };
    StorageService.saveOrder(updated);
    upsertLocalOrderNotification(updated, 'order_forwarded', actorCtx, {
      previousStatus: existing.status,
      reason: payload.reason,
      forwardTargetName: toAttendantName || payload.toDepartmentName,
      triggerPushAlert: true,
    });
    broadcastOrdersDelta(updated.id);
    return { success: true, order: updated };
  },

  deductOrderStockOnce(
    order: BusinessOrder,
    actor?: OrderActor,
    options?: { forceLocalSync?: boolean }
  ): { success: boolean; order: BusinessOrder; error?: string } {
    const alreadyDeductedLocally = StorageService.getStockMovements().some(
      (m) => m.referenceId === order.id && m.type === 'order_fulfilment'
    );
    if (alreadyDeductedLocally || (order.stockDeducted && !options?.forceLocalSync)) {
      return { success: true, order };
    }

    const stockCheck = validateOrderItemsStock(order.items);
    if (!stockCheck.ok) {
      return { success: false, order, error: stockCheck.error };
    }

    const products = StorageService.getInventoryProducts();
    const grouped = collectGroupedStockRequirements(order.items);
    const appliedDeductions: OrderAppliedStockDeduction[] = [];
    const dateStr = new Date().toISOString().slice(0, 10);

    for (const [productId, req] of grouped.entries()) {
      const prod = products.find((p) => p.id === productId);
      if (!prod) continue;
      const adj = StorageService.tryAdjustInventoryProductStock(productId, -req.neededBase);
      if (!adj.success) {
        for (const prevDed of appliedDeductions) {
          StorageService.adjustInventoryProductStock(prevDed.productId, prevDed.baseUnitsDeducted);
        }
        return {
          success: false,
          order,
          error: adj.error || `Insufficient stock for "${prod.name}".`,
        };
      }

      const prodAfter = StorageService.getInventoryProducts().find((p) => p.id === productId);
      const batchTotalCost =
        adj.batchAllocations && adj.batchAllocations.length > 0
          ? roundCurrency(adj.batchAllocations.reduce((s, a) => s + a.totalCost, 0))
          : 0;
      const batchQtySum =
        adj.batchAllocations && adj.batchAllocations.length > 0
          ? roundStockQty(adj.batchAllocations.reduce((s, a) => s + a.quantityBase, 0))
          : 0;
      const unitCostForLog =
        batchQtySum > 0
          ? roundUnitCost(batchTotalCost / batchQtySum)
          : prodAfter
            ? getCostPerBaseUnit(prodAfter)
            : 0;

      StorageService.addStockMovement({
        productId,
        productName: prod.name,
        type: 'order_fulfilment',
        unitName: req.unitName || getProductBaseUnit(prod),
        unitQuantity: req.unitQuantity,
        conversionToBase: req.conversionToBase,
        baseDelta: roundStockQty(adj.stockAfter - adj.stockBefore),
        stockBeforeBase: adj.stockBefore,
        stockAfterBase: adj.stockAfter,
        unitCostPerBase: unitCostForLog,
        partyName: order.customerName,
        referenceId: order.id,
        reason: `Order ${order.orderNumber} (${getOrderTypeDisplayLabel(order)})${
          actor?.staffName ? ` · ${actor.staffName}` : ''
        }`,
        date: dateStr,
      });

      appliedDeductions.push({
        productId,
        productName: prod.name,
        unitId: req.unitId,
        unitName: req.unitName || getProductBaseUnit(prod),
        unitQuantity: req.unitQuantity,
        conversionToBase: req.conversionToBase,
        baseUnitsDeducted: req.neededBase,
        batchAllocations: adj.batchAllocations,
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
    if (!order.stockDeducted) return order;
    const deductions = Array.isArray(order.appliedStockDeductions) ? order.appliedStockDeductions : [];
    const dateStr = new Date().toISOString().slice(0, 10);

    for (const ded of deductions) {
      if (!ded?.productId || !(ded.baseUnitsDeducted > 0)) continue;
      const prodBefore = StorageService.getInventoryProducts().find((p) => p.id === ded.productId);
      const stockBefore = roundStockQty(prodBefore?.quantity || 0);
      if (prodBefore && Array.isArray(prodBefore.batches) && prodBefore.batches.length > 0 && Array.isArray(ded.batchAllocations) && ded.batchAllocations.length > 0) {
        const allProducts = StorageService.getInventoryProducts();
        const liveProd = allProducts.find((p) => p.id === ded.productId);
        if (liveProd && Array.isArray(liveProd.batches) && liveProd.batches.length > 0) {
          const nowIso = new Date().toISOString();
          const bMap = new Map(liveProd.batches.map((b) => [b.id, b]));
          let restored = 0;
          for (const alloc of ded.batchAllocations) {
            const b = bMap.get(alloc.batchId);
            if (b && alloc.quantityBase > 0) {
              b.remainingQuantityBase = roundStockQty((b.remainingQuantityBase || 0) + alloc.quantityBase);
              b.updatedAt = nowIso;
              restored = roundStockQty(restored + alloc.quantityBase);
            }
          }
          const rem = roundStockQty(ded.baseUnitsDeducted - restored);
          if (rem > 1e-6) {
            liveProd.batches[0].remainingQuantityBase = roundStockQty((liveProd.batches[0].remainingQuantityBase || 0) + rem);
            liveProd.batches[0].updatedAt = nowIso;
          }
          liveProd.quantity = roundStockQty(liveProd.batches.reduce((s, b) => s + Number(b.remainingQuantityBase || 0), 0));
          liveProd.updatedAt = nowIso;
          StorageService.saveInventoryProduct(liveProd);
        } else {
          StorageService.adjustInventoryProductStock(ded.productId, ded.baseUnitsDeducted);
        }
      } else {
        StorageService.adjustInventoryProductStock(ded.productId, ded.baseUnitsDeducted);
      }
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
      items: order.items.map((item) => ({ ...item, stockDeducted: false })),
    };
  },

  async transitionOrderStatus(
    orderId: string,
    targetStatus: OrderStatus,
    actor?: OrderActor,
    options?: { reason?: string; expectedCheckoutAt?: string }
  ): Promise<{ success: boolean; order?: BusinessOrder; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Order not found.' };

    if (targetStatus === 'Completed') {
      return { success: false, error: 'Use Verify & Complete Payment to finalize an order.' };
    }
    if (!canTransitionOrderStatus(existing.status, targetStatus)) {
      return { success: false, error: `Cannot move order from ${existing.status} to ${targetStatus}.` };
    }
    if (targetStatus === 'Cancelled' && !String(options?.reason || '').trim()) {
      return { success: false, error: 'Please enter a cancellation reason.' };
    }

    if (!actorCtx.isOwner) {
      if (targetStatus === 'Cancelled' && isOrderPreparingOrLater(existing.status)) {
        return {
          success: false,
          error: 'Once an order is marked Preparing or later, only an admin or owner can cancel it.',
        };
      }
      if (targetStatus === 'Cancelled' && !StorageService.hasCurrentActorPermission('cancelOrders')) {
        return { success: false, error: 'Permission denied: cancelOrders required.' };
      }
      if (targetStatus === 'Accepted' && !StorageService.hasCurrentActorPermission('acceptOrders') && !StorageService.hasCurrentActorPermission('updateOrderStatus')) {
        return { success: false, error: 'Permission denied: acceptOrders required.' };
      }
      if ((targetStatus === 'Preparing' || targetStatus === 'Ready') && !StorageService.hasCurrentActorPermission('prepareItems') && !StorageService.hasCurrentActorPermission('updateOrderStatus')) {
        return { success: false, error: 'Permission denied: prepareItems required.' };
      }
      if ((targetStatus === 'Served' || targetStatus === 'Checked In' || targetStatus === 'Checked Out' || targetStatus === 'No Show') && !StorageService.hasCurrentActorPermission('updateOrderStatus')) {
        return { success: false, error: 'Permission denied: updateOrderStatus required.' };
      }
    }

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.transitionOrderInD1(
        existing,
        targetStatus,
        options?.reason,
        options?.expectedCheckoutAt
      );
      if (remote.success && remote.order) {
        StorageService.saveOrder({ ...remote.order, syncState: 'synced' });
        if (syncHotelOrderToGuests(remote.order).changed) {
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }
        const statusEvt: OrderNotificationItem['eventType'] =
          targetStatus === 'Accepted'
            ? 'order_accepted'
            : targetStatus === 'Preparing'
            ? 'order_preparing'
            : targetStatus === 'Ready'
            ? 'order_ready'
            : targetStatus === 'Served'
            ? 'order_served'
            : targetStatus === 'Awaiting Payment Confirmation'
            ? 'awaiting_payment_verification'
            : targetStatus === 'Cancelled'
            ? 'order_cancelled'
            : targetStatus === 'Checked In'
            ? 'room_checked_in'
            : targetStatus === 'Checked Out'
            ? 'room_checked_out'
            : 'order_edited';
        upsertLocalOrderNotification(remote.order, statusEvt, actorCtx, {
          previousStatus: existing.status,
          reason: options?.reason,
          triggerPushAlert: true,
        });
        broadcastOrdersDelta(remote.order.id);
        return { success: true, order: remote.order };
      }
      if (!remote.success && remote.status && remote.status >= 400 && remote.status < 500) {
        return { success: false, error: remote.message };
      }
    }

    const now = new Date().toISOString();
    let workingOrder: BusinessOrder = { ...existing };
    if (targetStatus === 'Cancelled') {
      workingOrder = this.restoreOrderStockIfDeducted(workingOrder, options?.reason);
    }

    const roomBooking = workingOrder.roomBooking ? { ...workingOrder.roomBooking } : undefined;
    if (roomBooking && targetStatus === 'Checked In') {
      if (!roomBooking.actualCheckInAt) {
        roomBooking.actualCheckInAt = now;
      }
      if (options?.expectedCheckoutAt && Number.isFinite(new Date(options.expectedCheckoutAt).getTime())) {
        roomBooking.expectedCheckoutAt = options.expectedCheckoutAt;
      }
    }
    if (roomBooking && targetStatus === 'Checked Out') {
      roomBooking.actualCheckoutAt = now;
    }

    const actorId = actor?.staffId || actorCtx.actorId;
    const actorName = actor?.staffName || actorCtx.actorName;

    const updatedOrder: BusinessOrder = {
      ...workingOrder,
      status: targetStatus,
      roomStatus:
        workingOrder.orderKind === 'room' && ['Reserved', 'Checked In', 'Checked Out', 'Cancelled', 'No Show'].includes(targetStatus)
          ? (targetStatus as any)
          : workingOrder.roomStatus,
      roomBooking,
      cancellationReason: targetStatus === 'Cancelled' ? String(options?.reason || '').trim() : workingOrder.cancellationReason,
      acceptedAt: targetStatus === 'Accepted' ? now : workingOrder.acceptedAt,
      preparingAt: targetStatus === 'Preparing' ? now : workingOrder.preparingAt,
      readyAt: targetStatus === 'Ready' ? now : workingOrder.readyAt,
      servedAt: targetStatus === 'Served' ? now : workingOrder.servedAt,
      cancelledAt: targetStatus === 'Cancelled' ? now : workingOrder.cancelledAt,
      statusHistory: [
        ...(workingOrder.statusHistory || []),
        { status: targetStatus, at: now, staffId: actorId, staffName: actorName, note: options?.reason },
      ],
      activityHistory: [
        ...(workingOrder.activityHistory || []),
        {
          id: `act-${Date.now()}`,
          at: now,
          action: `status_${targetStatus.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          summary: `${actorName} moved ${workingOrder.orderNumber} to ${targetStatus}${options?.reason ? ` (${options.reason})` : ''}`,
          actorId,
          actorName,
          actorRole: actorCtx.actorRole,
          previousStatus: existing.status,
          newStatus: targetStatus,
          branchId: existing.branchId,
        },
      ],
      updatedAt: now,
    };

    const statusEvt: OrderNotificationItem['eventType'] =
      targetStatus === 'Accepted'
        ? 'order_accepted'
        : targetStatus === 'Preparing'
        ? 'order_preparing'
        : targetStatus === 'Ready'
        ? 'order_ready'
        : targetStatus === 'Served'
        ? 'order_served'
        : targetStatus === 'Awaiting Payment Confirmation'
        ? 'awaiting_payment_verification'
        : targetStatus === 'Cancelled'
        ? 'order_cancelled'
        : targetStatus === 'Checked In'
        ? 'room_checked_in'
        : targetStatus === 'Checked Out'
        ? 'room_checked_out'
        : 'order_edited';

    StorageService.saveOrder(updatedOrder);
    if (syncHotelOrderToGuests(updatedOrder).changed) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    upsertLocalOrderNotification(updatedOrder, statusEvt, actorCtx, {
      previousStatus: existing.status,
      reason: options?.reason,
      triggerPushAlert: true,
    });
    broadcastOrdersDelta(updatedOrder.id);
    return { success: true, order: updatedOrder };
  },

  async recordOrderPayment(
    orderId: string,
    payload: {
      amount: number;
      method: string;
      reference?: string;
      notes?: string;
      submitForVerification?: boolean;
      finalizeCompletion?: boolean;
    }
  ): Promise<{ success: boolean; order?: BusinessOrder; receipt?: Receipt; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (
      !actorCtx.isOwner &&
      !StorageService.hasCurrentActorPermission('recordPayments') &&
      !StorageService.hasCurrentActorPermission('completePayments') &&
      !StorageService.hasCurrentActorPermission('confirmPaymentVerification')
    ) {
      return { success: false, error: 'Permission denied: payment permission required.' };
    }

    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Order not found.' };
    if (existing.status === 'Cancelled') return { success: false, error: 'Cancelled orders cannot receive payments.' };

    const amount = roundCurrency(Math.max(0, Number(payload.amount) || 0));
    if (amount <= 0) return { success: false, error: 'Enter a valid payment amount greater than zero.' };

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.recordOrderPaymentInD1(orderId, payload);
      if (!remote.success && remote.status && remote.status >= 400 && remote.status < 500) {
        return { success: false, error: remote.message };
      }
      if (remote.success && remote.order) {
        let finalOrd = { ...remote.order, syncState: 'synced' as const };
        let generatedReceipt: Receipt | undefined;
        if (finalOrd.status === 'Completed' && !existing.salesRecorded) {
          generatedReceipt = this.recordSingleCompletionLedger(finalOrd, actorCtx, {
            forceLocalStockSync: !existing.stockDeducted,
          });
        }
        StorageService.saveOrder(finalOrd);
        if (syncHotelOrderToGuests(finalOrd).changed) {
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }
        const payEvt: OrderNotificationItem['eventType'] =
          finalOrd.status === 'Completed'
            ? 'order_completed'
            : finalOrd.status === 'Awaiting Payment Confirmation'
            ? 'awaiting_payment_verification'
            : 'payment_recorded';
        upsertLocalOrderNotification(finalOrd, payEvt, actorCtx, {
          previousStatus: existing.status,
          triggerPushAlert: finalOrd.status !== existing.status,
        });
        broadcastOrdersDelta(finalOrd.id);
        return { success: true, order: finalOrd, receipt: generatedReceipt };
      }
    }

    const now = new Date().toISOString();
    const entry: OrderPaymentEntry = {
      id: `opay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amount,
      method: payload.method || 'Cash',
      reference: payload.reference,
      receivedById: actorCtx.actorId,
      receivedByName: actorCtx.actorName,
      notes: payload.notes,
      paidAt: now,
    };
    const nextEntries = [...(existing.paymentEntries || []), entry];
    const paidSum = roundCurrency(nextEntries.reduce((s, p) => s + Number(p.amount || 0), 0));
    const totals = calculateOrderTotals({
      items: existing.items,
      discountAmount: existing.discountAmount,
      additionalCharges: existing.additionalCharges,
      deliveryFee: existing.deliveryFee,
      orderType: existing.orderType,
      amountPaid: paidSum,
      refundedAmount: existing.refundedAmount || 0,
    });

    const canComplete =
      actorCtx.isOwner ||
      StorageService.hasCurrentActorPermission('completePayments') ||
      StorageService.hasCurrentActorPermission('confirmPaymentVerification');

    let workingOrder: BusinessOrder = {
      ...existing,
      paymentEntries: nextEntries,
      paymentMethod: payload.method || existing.paymentMethod,
      amountPaid: totals.amountPaid,
      balanceDue: totals.balanceDue,
      paymentStatus: totals.paymentStatus,
      updatedAt: now,
    };

    if (payload.finalizeCompletion && canComplete && totals.balanceDue <= 0) {
      return this.completeOrderPayment(orderId, {
        amountPaid: paidSum,
        paymentMethod: payload.method,
        notes: payload.notes,
        actor: { staffId: actorCtx.actorId, staffName: actorCtx.actorName },
      });
    }

    if (payload.submitForVerification || (totals.balanceDue <= 0 && !canComplete && existing.orderKind !== 'room')) {
      workingOrder.status = 'Awaiting Payment Confirmation';
      workingOrder.awaitingPaymentVerificationById = actorCtx.actorId;
      workingOrder.awaitingPaymentVerificationByName = actorCtx.actorName;
      workingOrder.awaitingPaymentVerificationAt = now;
    }

    workingOrder.activityHistory = [
      ...(existing.activityHistory || []),
      {
        id: `act-${Date.now()}`,
        at: now,
        action:
          workingOrder.status === 'Awaiting Payment Confirmation'
            ? 'awaiting_payment_verification'
            : 'payment_recorded',
        summary: `${actorCtx.actorName} recorded ${amount} (${entry.method}). Balance due: ${totals.balanceDue}`,
        actorId: actorCtx.actorId,
        actorName: actorCtx.actorName,
        actorRole: actorCtx.actorRole,
        previousStatus: existing.status,
        newStatus: workingOrder.status,
        branchId: existing.branchId,
      },
    ];

    StorageService.saveOrder(workingOrder);
    if (syncHotelOrderToGuests(workingOrder).changed) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    const payEvt: OrderNotificationItem['eventType'] =
      workingOrder.status === 'Awaiting Payment Confirmation'
        ? 'awaiting_payment_verification'
        : 'payment_recorded';
    upsertLocalOrderNotification(workingOrder, payEvt, actorCtx, {
      previousStatus: existing.status,
      triggerPushAlert: workingOrder.status === 'Awaiting Payment Confirmation',
    });
    broadcastOrdersDelta(workingOrder.id);
    return { success: true, order: workingOrder };
  },

  recordSingleCompletionLedger(
    workingOrder: BusinessOrder,
    actor: { actorId?: string; actorName?: string },
    options?: { dueDate?: string; notes?: string; forceLocalStockSync?: boolean }
  ): Receipt {
    // Deduct stock locally once (supports both direct productId & multi-ingredient recipes)
    const stockRes = this.deductOrderStockOnce(
      workingOrder,
      {
        staffId: actor.actorId,
        staffName: actor.actorName,
      },
      { forceLocalSync: options?.forceLocalStockSync }
    );
    const orderAfterStock = stockRes.order;
    const now = new Date().toISOString();
    const saleDate = now.slice(0, 10);
    const isRoomOrder =
      orderAfterStock.orderKind === 'room' ||
      orderAfterStock.orderType === 'room_booking' ||
      Boolean(orderAfterStock.roomBooking);
    const cleanMenuLocation = formatMenuLocationName(orderAfterStock.tableNumber || orderAfterStock.roomNumber);
    const customerName =
      String(orderAfterStock.customerName || '').trim() ||
      (isRoomOrder && orderAfterStock.roomNumber
        ? `Room ${orderAfterStock.roomNumber.replace(/^room\s+/i, '')} Guest`
        : cleanMenuLocation || 'Walk-in Guest');
    const servedByWorkerId = orderAfterStock.assignedAttendantId || orderAfterStock.staffId || actor.actorId;
    const servedByName = orderAfterStock.assignedAttendantName || orderAfterStock.staffName || actor.actorName || 'Owner / Admin';

    const existingReceipt = StorageService.getReceipts().find(
      (r) => r.id === `rec-ord-${orderAfterStock.id.replace(/^ord-/, '')}` || r.receiptNumber === orderAfterStock.orderNumber
    );
    if (existingReceipt) {
      return existingReceipt;
    }

    const salesTransactionIds: string[] = [];
    const products = StorageService.getInventoryProducts();
    const rawSubtotal = Math.max(0, orderAfterStock.subtotal || 0);
    const discountAmount = Math.min(rawSubtotal, Math.max(0, orderAfterStock.discountAmount || 0));
    let remainingDiscount = discountAmount;

    orderAfterStock.items.forEach((item, index) => {
      const isLast = index === orderAfterStock.items.length - 1;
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
        unitName: item.unitName || (linkedProduct ? getProductBaseUnit(linkedProduct) : item.isRoomCharge ? 'stay' : 'pcs'),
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
        sourceOrderId: orderAfterStock.id,
        sourceOrderNumber: orderAfterStock.orderNumber,
      });
      salesTransactionIds.push(sale.id);
    });

    const extraFeeTotal = roundCurrency((orderAfterStock.additionalCharges || 0) + (orderAfterStock.deliveryFee || 0));
    if (extraFeeTotal > 0) {
      const feeSale = StorageService.recordCompletedOrderSale({
        skipStockAdjustment: true,
        productName: `Service & Delivery Charges (${orderAfterStock.orderNumber})`,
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
        sourceOrderId: orderAfterStock.id,
        sourceOrderNumber: orderAfterStock.orderNumber,
      });
      salesTransactionIds.push(feeSale.id);
    }

    if (orderAfterStock.balanceDue > 0) {
      const debt = StorageService.recordInventoryDebt({
        customerName,
        phone: orderAfterStock.customerPhone || '',
        productTaken: `Order ${orderAfterStock.orderNumber} (${orderAfterStock.items.length} item${orderAfterStock.items.length === 1 ? '' : 's'})`,
        amount: orderAfterStock.totalAmount,
        paidAmount: orderAfterStock.amountPaid,
        status: orderAfterStock.amountPaid > 0 ? 'partial' : 'unpaid',
        date: saleDate,
        dueDate: options?.dueDate || saleDate,
        description: `Balance from ${getOrderTypeDisplayLabel(orderAfterStock)} ${orderAfterStock.orderNumber}`,
        sourceOrderId: orderAfterStock.id,
        sourceOrderNumber: orderAfterStock.orderNumber,
      });
      workingOrder.debtId = debt.id;
    }

    const profile = StorageService.getProfile();
    const settings = StorageService.getSettings();
    const receiptId = orderAfterStock.receiptId || `rec-ord-${orderAfterStock.id.replace(/^ord-/, '')}`;
    const receiptItems: ReceiptItem[] = orderAfterStock.items.map((item) => ({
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
      receiptNumber: orderAfterStock.orderNumber,
      createdAt: now,
      customerName,
      customerPhone: orderAfterStock.customerPhone,
      servedByWorkerId,
      servedByName,
      items: receiptItems,
      subtotal: orderAfterStock.subtotal,
      discount: orderAfterStock.discountAmount,
      discountType: 'fixed',
      discountAmount: orderAfterStock.discountAmount,
      shippingFee: extraFeeTotal > 0 ? extraFeeTotal : undefined,
      total: orderAfterStock.totalAmount,
      amountPaid: orderAfterStock.amountPaid,
      balance: roundCurrency(orderAfterStock.amountPaid - orderAfterStock.totalAmount),
      paymentStatus:
        orderAfterStock.paymentStatus === 'paid'
          ? 'paid'
          : orderAfterStock.paymentStatus === 'partial'
          ? 'partial'
          : 'unpaid',
      paymentMethod: mapPaymentMethodToReceiptMethod(orderAfterStock.paymentMethod),
      notes: (() => {
        const typeLabel = getOrderTypeDisplayLabel(orderAfterStock);
        const locationLabel = formatOrderLocationSummary(orderAfterStock);
        return [
          typeLabel,
          locationLabel && locationLabel !== typeLabel ? locationLabel : '',
          orderAfterStock.roomBooking
            ? `Check-in: ${new Date(orderAfterStock.roomBooking.checkInAt).toLocaleString()} · Exp Out: ${new Date(orderAfterStock.roomBooking.expectedCheckoutAt).toLocaleString()}`
            : '',
          options?.notes || orderAfterStock.notes || '',
        ]
          .filter(Boolean)
          .join(' · ');
      })(),
      template: settings.defaultTemplate || 'modern',
      businessSnapshot: { ...profile },
      appliedStockDeductions: (orderAfterStock.appliedStockDeductions || []).map((d) => ({
        productId: d.productId,
        productName: d.productName,
        unitName: d.unitName,
        unitQuantity: d.unitQuantity,
        baseUnitsDeducted: d.baseUnitsDeducted,
      })),
    };

    StorageService.saveReceipt(receipt, { skipStockDeduction: true });
    CloudflareService.saveSingleReceipt(receipt).catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_receipts_changed', { detail: receipt }));
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    workingOrder.salesTransactionIds = salesTransactionIds;
    workingOrder.receiptId = receipt.id;
    workingOrder.stockDeducted = true;
    workingOrder.appliedStockDeductions = orderAfterStock.appliedStockDeductions;
    return receipt;
  },

  async verifyAndCompleteOrder(
    orderId: string,
    input?: CompleteOrderPaymentInput
  ): Promise<{ success: boolean; order?: BusinessOrder; receipt?: Receipt; error?: string }> {
    return this.completeOrderPayment(orderId, {
      amountPaid: input?.amountPaid ?? 0,
      paymentMethod: input?.paymentMethod || 'Cash',
      customerId: input?.customerId,
      customerName: input?.customerName,
      customerPhone: input?.customerPhone,
      dueDate: input?.dueDate,
      notes: input?.notes,
      actor: input?.actor,
    });
  },

  async completeOrderPayment(
    orderId: string,
    input: CompleteOrderPaymentInput
  ): Promise<{ success: boolean; order?: BusinessOrder; receipt?: Receipt; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (
      !actorCtx.isOwner &&
      !StorageService.hasCurrentActorPermission('completePayments') &&
      !StorageService.hasCurrentActorPermission('confirmPaymentVerification')
    ) {
      return { success: false, error: 'Permission denied: completePayments or confirmPaymentVerification required.' };
    }

    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Order not found.' };
    if (existing.status === 'Completed' || existing.salesRecorded) {
      return { success: false, error: 'Payment for this order has already been completed.' };
    }
    if (existing.status === 'Cancelled') {
      return { success: false, error: 'Cancelled orders cannot be completed.' };
    }

    const receiptId = existing.receiptId || `rec-ord-${existing.id.replace(/^ord-/, '')}`;
    const targetAmountPaid = roundCurrency(Math.max(existing.amountPaid || 0, Number(input.amountPaid) || 0));
    const finalAmountPaid = targetAmountPaid > 0 ? targetAmountPaid : roundCurrency(existing.totalAmount || 0);

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    let workingOrder: BusinessOrder = { ...existing };

    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.verifyAndCompleteOrderInD1(orderId, {
        amountPaid: finalAmountPaid,
        paymentMethod: String(input.paymentMethod || existing.paymentMethod || 'Cash'),
        receiptId,
      });
      if (!remote.success) {
        if (remote.duplicate || (remote.status && remote.status >= 400 && remote.status < 500)) {
          return { success: false, error: remote.message || 'Could not complete order.' };
        }
      } else if (remote.order) {
        workingOrder = { ...remote.order, syncState: 'synced' };
      }
    }

    if (!workingOrder.stockDeducted) {
      const stockRes = this.deductOrderStockOnce(workingOrder, input.actor);
      if (!stockRes.success) {
        return { success: false, error: stockRes.error };
      }
      workingOrder = stockRes.order;
    }

    const now = new Date().toISOString();
    const totalAmount = roundCurrency(Math.max(0, workingOrder.totalAmount));
    const balanceDue = roundCurrency(Math.max(0, totalAmount - finalAmountPaid));
    const paymentStatus =
      totalAmount <= 0 || finalAmountPaid >= totalAmount
        ? 'paid'
        : finalAmountPaid > 0
        ? 'partial'
        : 'unpaid';

    const actorId = input.actor?.staffId || actorCtx.actorId;
    const actorName = input.actor?.staffName || actorCtx.actorName;

    const finalOrder: BusinessOrder = {
      ...workingOrder,
      status: 'Completed',
      customerId: input.customerId || workingOrder.customerId,
      customerName: String(input.customerName || workingOrder.customerName || '').trim() || undefined,
      customerPhone: String(input.customerPhone || workingOrder.customerPhone || '').trim() || undefined,
      amountPaid: finalAmountPaid,
      balanceDue,
      paymentMethod: String(input.paymentMethod || workingOrder.paymentMethod || 'Cash'),
      paymentStatus,
      salesRecorded: true,
      receiptId,
      completedAt: workingOrder.completedAt || now,
      paymentVerifiedById: workingOrder.paymentVerifiedById || actorId,
      paymentVerifiedByName: workingOrder.paymentVerifiedByName || actorName,
      paymentVerifiedAt: workingOrder.paymentVerifiedAt || now,
      statusHistory: [
        ...(workingOrder.statusHistory || []),
        {
          status: 'Completed',
          at: now,
          staffId: actorId,
          staffName: actorName,
          note: `Payment verified (${paymentStatus.toUpperCase()}) · Receipt ${workingOrder.orderNumber}`,
        },
      ],
      activityHistory: [
        ...(workingOrder.activityHistory || []),
        {
          id: `act-${Date.now()}`,
          at: now,
          action: 'order_completed',
          summary: `${actorName} verified payment & completed ${workingOrder.orderNumber}`,
          actorId,
          actorName,
          actorRole: actorCtx.actorRole,
          previousStatus: existing.status,
          newStatus: 'Completed',
          branchId: workingOrder.branchId,
          idempotencyKey: `complete:${workingOrder.id}`,
        },
      ],
      updatedAt: now,
    };

    const receipt = this.recordSingleCompletionLedger(
      finalOrder,
      { actorId, actorName },
      { dueDate: input.dueDate, notes: input.notes, forceLocalStockSync: !existing.stockDeducted }
    );

    StorageService.saveOrder(finalOrder);
    if (syncHotelOrderToGuests(finalOrder).changed) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
    upsertLocalOrderNotification(finalOrder, 'order_completed', actorCtx, {
      previousStatus: existing.status,
      triggerPushAlert: true,
    });
    broadcastOrdersDelta(finalOrder.id);
    return { success: true, order: finalOrder, receipt };
  },

  async refundOrder(
    orderId: string,
    payload: { amount: number; method?: string; reason: string }
  ): Promise<{ success: boolean; order?: BusinessOrder; error?: string }> {
    const actorCtx = StorageService.getActiveActorContext();
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('refundOrders')) {
      return { success: false, error: 'Permission denied: refundOrders required.' };
    }
    const existing = StorageService.getOrders().find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Order not found.' };
    if (!String(payload.reason || '').trim()) {
      return { success: false, error: 'Refund reason is required.' };
    }
    const amount = roundCurrency(Math.max(0, Number(payload.amount) || 0));
    const maxRefund = roundCurrency(Math.max(0, (existing.amountPaid || 0) - (existing.refundedAmount || 0)));
    if (amount <= 0 || amount > maxRefund) {
      return { success: false, error: `Refund amount must be between 1 and ${maxRefund}.` };
    }

    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    if (hasSession && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const remote = await CloudflareService.refundOrderInD1(orderId, payload);
      if (remote.success && remote.order) {
        StorageService.saveOrder({ ...remote.order, syncState: 'synced' });
        upsertLocalOrderNotification(remote.order, 'order_refunded', actorCtx, {
          previousStatus: existing.status,
          reason: payload.reason,
        });
        broadcastOrdersDelta(remote.order.id);
        return { success: true, order: remote.order };
      }
      if (!remote.success && remote.status && remote.status >= 400 && remote.status < 500) {
        return { success: false, error: remote.message };
      }
    }

    const now = new Date().toISOString();
    const entry: OrderRefundEntry = {
      id: `ref-${Date.now()}`,
      amount,
      method: payload.method || existing.paymentMethod || 'Cash',
      reason: payload.reason.trim(),
      refundedById: actorCtx.actorId,
      refundedByName: actorCtx.actorName,
      at: now,
    };
    const nextRefunded = roundCurrency((existing.refundedAmount || 0) + amount);
    const totals = calculateOrderTotals({
      items: existing.items,
      discountAmount: existing.discountAmount,
      additionalCharges: existing.additionalCharges,
      deliveryFee: existing.deliveryFee,
      orderType: existing.orderType,
      amountPaid: existing.amountPaid,
      refundedAmount: nextRefunded,
    });
    const updated: BusinessOrder = {
      ...existing,
      refundEntries: [...(existing.refundEntries || []), entry],
      refundedAmount: nextRefunded,
      balanceDue: totals.balanceDue,
      paymentStatus: totals.paymentStatus,
      activityHistory: [
        ...(existing.activityHistory || []),
        {
          id: `act-${Date.now()}`,
          at: now,
          action: 'order_refunded',
          summary: `${actorCtx.actorName} refunded ${amount}: ${entry.reason}`,
          actorId: actorCtx.actorId,
          actorName: actorCtx.actorName,
          actorRole: actorCtx.actorRole,
          previousStatus: existing.status,
          newStatus: existing.status,
          branchId: existing.branchId,
        },
      ],
      updatedAt: now,
    };
    StorageService.saveOrder(updated);
    upsertLocalOrderNotification(updated, 'order_refunded', actorCtx, {
      previousStatus: existing.status,
      reason: entry.reason,
    });
    broadcastOrdersDelta(updated.id);
    return { success: true, order: updated };
  },

  async processExpiredRoomCheckouts(): Promise<{
    checkedOutOrderIds: string[];
    checkedOutVisitIds: string[];
  }> {
    if (isAutoCheckoutRunning) {
      return { checkedOutOrderIds: [], checkedOutVisitIds: [] };
    }
    isAutoCheckoutRunning = true;
    const checkedOutOrderIds: string[] = [];
    const checkedOutVisitIds: string[] = [];
    let guestRecordsUpdated = false;

    try {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const actorCtx = StorageService.getActiveActorContext();
      const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;

      const orders = StorageService.getOrders();
      // Keep guest records aligned with hotel orders first
      if (syncHotelOrdersToGuests(orders).changed) {
        guestRecordsUpdated = true;
      }

      for (const ord of orders) {
        if (!ord) continue;
        const isRoomOrder =
          ord.orderKind === 'room' ||
          ord.orderType === 'room_booking' ||
          Boolean(ord.roomBooking);
        if (!isRoomOrder) continue;
        const isCheckedIn =
          ord.status === 'Checked In' ||
          (ord.roomStatus === 'Checked In' &&
            !['Checked Out', 'Cancelled', 'No Show', 'Completed'].includes(ord.status));
        if (!isCheckedIn) continue;

        const rawOut = ord.roomBooking?.expectedCheckoutAt;
        if (!rawOut) continue;
        const outMs = new Date(rawOut).getTime();
        if (!Number.isFinite(outMs) || nowMs < outMs) continue;

        let checkedOutOrder: BusinessOrder | null = null;
        if (hasSession && isOnline) {
          const remote = await CloudflareService.transitionOrderInD1(
            ord,
            'Checked Out',
            'Automatically checked out at scheduled checkout time'
          ).catch(() => ({ success: false as const, order: undefined }));
          if (remote.success && remote.order) {
            checkedOutOrder = { ...remote.order, syncState: 'synced' };
          }
        }

        if (!checkedOutOrder) {
          const roomBooking = ord.roomBooking
            ? {
                ...ord.roomBooking,
                actualCheckoutAt: ord.roomBooking.actualCheckoutAt || nowIso,
              }
            : undefined;
          checkedOutOrder = {
            ...ord,
            status: 'Checked Out',
            roomStatus: 'Checked Out',
            roomBooking,
            statusHistory: [
              ...(ord.statusHistory || []),
              {
                status: 'Checked Out',
                at: nowIso,
                staffName: 'Auto Check-Out',
                note: 'Automatically checked out at scheduled checkout time',
              },
            ],
            activityHistory: [
              ...(ord.activityHistory || []),
              {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                at: nowIso,
                action: 'status_checked_out',
                summary: `System automatically checked out ${ord.orderNumber} at scheduled checkout time`,
                actorId: actorCtx.actorId,
                actorName: 'Auto Check-Out',
                actorRole: 'System',
                previousStatus: ord.status,
                newStatus: 'Checked Out',
                branchId: ord.branchId,
              },
            ],
            updatedAt: nowIso,
          };
        }

        StorageService.saveOrder(checkedOutOrder);
        if (syncHotelOrderToGuests(checkedOutOrder).changed) {
          guestRecordsUpdated = true;
        }
        upsertLocalOrderNotification(checkedOutOrder, 'room_checked_out', actorCtx, {
          previousStatus: ord.status,
          reason: 'Scheduled checkout time reached',
          triggerPushAlert: true,
        });
        broadcastOrdersDelta(checkedOutOrder.id);
        checkedOutOrderIds.push(checkedOutOrder.id);
      }

      // Also check any directly checked-in GuestVisits whose scheduled expectedCheckOutAt time has arrived
      const visits = StorageService.getGuestVisits();
      const assignments = StorageService.getGuestRoomAssignments();
      for (const visit of visits) {
        if (!visit || visit.status !== 'Checked In' || !visit.expectedCheckOutAt) continue;
        const visitOutMs = new Date(visit.expectedCheckOutAt).getTime();
        if (!Number.isFinite(visitOutMs) || nowMs < visitOutMs) continue;

        const updatedVisit = {
          ...visit,
          status: 'Checked Out' as const,
          actualCheckOutAt: visit.actualCheckOutAt || nowIso,
          checkedOutByName: visit.checkedOutByName || 'Auto Check-Out',
          updatedAt: nowIso,
        };
        StorageService.saveGuestVisit(updatedVisit);
        checkedOutVisitIds.push(visit.id);
        guestRecordsUpdated = true;

        assignments
          .filter((a) => a.visitId === visit.id && a.status !== 'Released' && a.status !== 'Cancelled')
          .forEach((a) => {
            StorageService.saveGuestRoomAssignment({
              ...a,
              status: 'Released',
              updatedAt: nowIso,
            });
          });

        if (visit.sourceOrderId && !checkedOutOrderIds.includes(visit.sourceOrderId)) {
          const linkedOrd = StorageService.getOrders().find((o) => o.id === visit.sourceOrderId);
          if (linkedOrd && (linkedOrd.status === 'Checked In' || linkedOrd.roomStatus === 'Checked In')) {
            let checkedOutLinked: BusinessOrder | null = null;
            if (hasSession && isOnline) {
              const remote = await CloudflareService.transitionOrderInD1(
                linkedOrd,
                'Checked Out',
                'Automatically checked out at scheduled guest checkout time'
              ).catch(() => ({ success: false as const, order: undefined }));
              if (remote.success && remote.order) {
                checkedOutLinked = { ...remote.order, syncState: 'synced' };
              }
            }
            if (!checkedOutLinked) {
              checkedOutLinked = {
                ...linkedOrd,
                status: 'Checked Out',
                roomStatus: linkedOrd.orderKind === 'room' ? 'Checked Out' : linkedOrd.roomStatus,
                roomBooking: linkedOrd.roomBooking
                  ? {
                      ...linkedOrd.roomBooking,
                      actualCheckoutAt: linkedOrd.roomBooking.actualCheckoutAt || nowIso,
                    }
                  : undefined,
                statusHistory: [
                  ...(linkedOrd.statusHistory || []),
                  {
                    status: 'Checked Out',
                    at: nowIso,
                    staffName: 'Auto Check-Out',
                    note: 'Automatically checked out at scheduled checkout time',
                  },
                ],
                updatedAt: nowIso,
              };
            }
            StorageService.saveOrder(checkedOutLinked);
            broadcastOrdersDelta(checkedOutLinked.id);
            checkedOutOrderIds.push(checkedOutLinked.id);
          }
        }
      }

      if (guestRecordsUpdated) {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
      if ((checkedOutOrderIds.length > 0 || checkedOutVisitIds.length > 0) && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
        window.dispatchEvent(new CustomEvent('brivu_inventory_changed'));
      }
    } finally {
      isAutoCheckoutRunning = false;
    }

    return { checkedOutOrderIds, checkedOutVisitIds };
  },
};
