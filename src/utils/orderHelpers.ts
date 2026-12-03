import {
  BusinessOrder,
  HospitalityVenueType,
  OrderItem,
  OrderPermissionKey,
  OrderStatus,
  OrderType,
  StaffOrderPermissions,
} from '../types';
import { roundCurrency } from './unitConversion';

export const DEFAULT_STAFF_ORDER_PERMISSIONS: StaffOrderPermissions = {
  createOrders: true,
  viewOrders: true,
  acceptOrders: true,
  updateOrderStatus: true,
  cancelOrders: true,
  completePayments: true,
  printTicketsAndReceipts: true,
};

export const ORDER_PERMISSION_OPTIONS: {
  key: OrderPermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'viewOrders',
    label: 'View Orders',
    description: 'Browse all active, ready, completed, and cancelled orders',
  },
  {
    key: 'createOrders',
    label: 'Create Orders',
    description: 'Create new orders and edit pending order items',
  },
  {
    key: 'acceptOrders',
    label: 'Accept Orders',
    description: 'Accept incoming pending orders for kitchen or bar preparation',
  },
  {
    key: 'updateOrderStatus',
    label: 'Update Order Status',
    description: 'Advance orders through Preparing, Ready, and Served',
  },
  {
    key: 'cancelOrders',
    label: 'Cancel Orders',
    description: 'Cancel uncompleted orders with a documented reason',
  },
  {
    key: 'completePayments',
    label: 'Complete Payments',
    description: 'Collect payment, finalize sales, and issue customer receipts',
  },
  {
    key: 'printTicketsAndReceipts',
    label: 'Print Tickets & Receipts',
    description: 'Print kitchen/bar tickets, customer receipts, and PDF copies',
  },
];

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'Pending',
  'Accepted',
  'Preparing',
  'Ready',
  'Served',
  'Completed',
];

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Accepted', 'Cancelled'],
  Accepted: ['Preparing', 'Ready', 'Cancelled'],
  Preparing: ['Ready', 'Cancelled'],
  Ready: ['Served', 'Completed', 'Cancelled'],
  Served: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

export interface OrderTypeOption {
  id: OrderType;
  label: string;
  shortLabel: string;
  locationField?: 'tableNumber' | 'roomNumber' | 'deliveryAddress';
  locationLabel?: string;
  locationPlaceholder?: string;
}

export const ORDER_TYPE_META: Record<OrderType, OrderTypeOption> = {
  dine_in: {
    id: 'dine_in',
    label: 'Dine-in',
    shortLabel: 'Dine-in',
    locationField: 'tableNumber',
    locationLabel: 'Table Number',
    locationPlaceholder: 'e.g. Table 4',
  },
  room_service: {
    id: 'room_service',
    label: 'Room Service',
    shortLabel: 'Room Service',
    locationField: 'roomNumber',
    locationLabel: 'Room Number',
    locationPlaceholder: 'e.g. Room 104',
  },
  bar_counter: {
    id: 'bar_counter',
    label: 'Bar Counter',
    shortLabel: 'Bar Counter',
    locationField: 'tableNumber',
    locationLabel: 'Counter / Booth / Table (Optional)',
    locationPlaceholder: 'e.g. Counter 2 or VIP Booth',
  },
  takeaway: {
    id: 'takeaway',
    label: 'Takeaway',
    shortLabel: 'Takeaway',
  },
  delivery: {
    id: 'delivery',
    label: 'Delivery',
    shortLabel: 'Delivery',
    locationField: 'deliveryAddress',
    locationLabel: 'Delivery Address / Landmark',
    locationPlaceholder: 'e.g. Plot 14 Acacia Ave, Kololo',
  },
};

export function getVenueOrderTypeOptions(venueType: HospitalityVenueType): OrderTypeOption[] {
  if (venueType === 'hotel') {
    return [
      ORDER_TYPE_META.room_service,
      ORDER_TYPE_META.dine_in,
      ORDER_TYPE_META.takeaway,
      ORDER_TYPE_META.delivery,
      ORDER_TYPE_META.bar_counter,
    ];
  }
  if (venueType === 'bar') {
    return [
      ORDER_TYPE_META.bar_counter,
      ORDER_TYPE_META.dine_in,
      ORDER_TYPE_META.takeaway,
      ORDER_TYPE_META.delivery,
    ];
  }
  // Restaurant
  return [
    ORDER_TYPE_META.dine_in,
    ORDER_TYPE_META.takeaway,
    ORDER_TYPE_META.delivery,
    ORDER_TYPE_META.bar_counter,
  ];
}

export function getDefaultOrderTypeForVenue(venueType: HospitalityVenueType): OrderType {
  if (venueType === 'hotel') return 'room_service';
  if (venueType === 'bar') return 'bar_counter';
  return 'dine_in';
}

export function getVenueOrderCopy(venueType: HospitalityVenueType): {
  ticketTitle: string;
  prepLabel: string;
  stationLabel: string;
  subtitle: string;
} {
  if (venueType === 'bar') {
    return {
      ticketTitle: 'BAR ORDER TICKET',
      prepLabel: 'Bartender / Counter Prep',
      stationLabel: 'Bar Orders',
      subtitle: 'Bar counter tabs, bottle service, dine-in & takeaway orders',
    };
  }
  if (venueType === 'restaurant') {
    return {
      ticketTitle: 'KITCHEN / BAR TICKET',
      prepLabel: 'Kitchen & Service Desk',
      stationLabel: 'Restaurant Orders',
      subtitle: 'Dine-in tables, takeaway pickups & delivery orders',
    };
  }
  return {
    ticketTitle: 'KITCHEN / ROOM SERVICE TICKET',
    prepLabel: 'Kitchen, Bar & Room Service',
    stationLabel: 'Hotel & Dining Orders',
    subtitle: 'Room service, restaurant tables, bar & takeaway orders',
  };
}

export function getNextRecommendedStatus(status: OrderStatus): OrderStatus | null {
  switch (status) {
    case 'Pending':
      return 'Accepted';
    case 'Accepted':
      return 'Preparing';
    case 'Preparing':
      return 'Ready';
    case 'Ready':
      return 'Served';
    case 'Served':
      return 'Completed';
    default:
      return null;
  }
}

export function getNextActionLabel(status: OrderStatus): string | null {
  switch (status) {
    case 'Pending':
      return 'Accept Order';
    case 'Accepted':
      return 'Start Preparing';
    case 'Preparing':
      return 'Mark Ready';
    case 'Ready':
      return 'Mark Served';
    case 'Served':
      return 'Complete & Collect Payment';
    default:
      return null;
  }
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return (VALID_ORDER_TRANSITIONS[from] || []).includes(to);
}

export function calculateOrderTotals(params: {
  items: Pick<OrderItem, 'quantity' | 'unitPrice'>[];
  discountAmount?: number;
  additionalCharges?: number;
  deliveryFee?: number;
  orderType?: OrderType;
  amountPaid?: number;
}): {
  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  deliveryFee: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
} {
  const subtotal = roundCurrency(
    (params.items || []).reduce(
      (sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitPrice) || 0),
      0
    )
  );
  const additionalCharges = roundCurrency(Math.max(0, Number(params.additionalCharges) || 0));
  const deliveryFee =
    params.orderType === 'delivery'
      ? roundCurrency(Math.max(0, Number(params.deliveryFee) || 0))
      : 0;
  const gross = roundCurrency(subtotal + additionalCharges + deliveryFee);
  const discountAmount = roundCurrency(Math.min(gross, Math.max(0, Number(params.discountAmount) || 0)));
  const totalAmount = roundCurrency(Math.max(0, gross - discountAmount));
  const rawPaid = roundCurrency(Math.max(0, Number(params.amountPaid) || 0));
  const amountPaid = rawPaid;
  const balanceDue = roundCurrency(Math.max(0, totalAmount - amountPaid));
  const paymentStatus: 'unpaid' | 'partial' | 'paid' =
    totalAmount <= 0 || amountPaid >= totalAmount
      ? 'paid'
      : amountPaid > 0
      ? 'partial'
      : 'unpaid';

  return {
    subtotal,
    discountAmount,
    additionalCharges,
    deliveryFee,
    totalAmount,
    amountPaid,
    balanceDue,
    paymentStatus,
  };
}

export function generateUniqueOrderNumber(existingOrders: Pick<BusinessOrder, 'orderNumber'>[] = []): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const datePrefix = `ORD-${y}${m}${d}-`;
  let maxSeq = 0;
  const used = new Set<string>();
  for (const ord of existingOrders) {
    const num = String(ord?.orderNumber || '').trim().toUpperCase();
    if (!num) continue;
    used.add(num);
    if (num.startsWith(datePrefix)) {
      const suffix = parseInt(num.slice(datePrefix.length), 10);
      if (!isNaN(suffix) && suffix > maxSeq) maxSeq = suffix;
    }
  }
  let seq = maxSeq + 1;
  let candidate = `${datePrefix}${String(seq).padStart(3, '0')}`;
  while (used.has(candidate)) {
    seq++;
    candidate = `${datePrefix}${String(seq).padStart(3, '0')}`;
  }
  return candidate;
}

export function formatOrderLocationSummary(order: Pick<BusinessOrder, 'orderType' | 'tableNumber' | 'roomNumber' | 'deliveryAddress'>): string {
  const typeMeta = ORDER_TYPE_META[order.orderType];
  if (order.orderType === 'room_service') {
    return order.roomNumber ? `Room ${order.roomNumber.replace(/^room\s+/i, '')}` : 'Room Service';
  }
  if (order.orderType === 'dine_in') {
    return order.tableNumber ? `Table ${order.tableNumber.replace(/^table\s+/i, '')}` : 'Dine-in';
  }
  if (order.orderType === 'bar_counter') {
    return order.tableNumber ? `Bar · ${order.tableNumber}` : 'Bar Counter';
  }
  if (order.orderType === 'delivery') {
    return order.deliveryAddress ? `Delivery · ${order.deliveryAddress}` : 'Delivery';
  }
  return typeMeta?.label || 'Takeaway';
}
