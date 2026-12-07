import { BusinessOrder, OrderNotificationItem } from '../types';

export const KAMPALA_TIME_ZONE = 'Africa/Kampala';
const KAMPALA_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * Computes current calendar year, month (1-12), day, and YYYY-MM key in Africa/Kampala (EAT, UTC+3).
 */
export function getKampalaYearMonth(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  monthKey: string;
  dateStr: string;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: KAMPALA_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(date);
    const year = Number(parts.find((p) => p.type === 'year')?.value || 0);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 0);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 0);
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const mStr = String(month).padStart(2, '0');
      const dStr = String(day).padStart(2, '0');
      return {
        year,
        month,
        day,
        monthKey: `${year}-${mStr}`,
        dateStr: `${year}-${mStr}-${dStr}`,
      };
    }
  } catch {
    // Fallback to fixed +3 hours EAT offset (Uganda has no DST)
  }

  const shifted = new Date(date.getTime() + KAMPALA_UTC_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const mStr = String(month).padStart(2, '0');
  const dStr = String(day).padStart(2, '0');
  return {
    year,
    month,
    day,
    monthKey: `${year}-${mStr}`,
    dateStr: `${year}-${mStr}-${dStr}`,
  };
}

/**
 * Returns the exact UTC ISO-8601 timestamp representing 00:00:00.000 Africa/Kampala
 * on the 1st of the current Kampala calendar month.
 * Example: 2026-01-01 00:00:00+03:00 -> "2025-12-31T21:00:00.000Z"
 */
export function getKampalaMonthStartUtcIso(date: Date = new Date()): string {
  const { year, month } = getKampalaYearMonth(date);
  const utcMs = Date.UTC(year, month - 1, 1, 0, 0, 0, 0) - KAMPALA_UTC_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

/**
 * Parses YYYY-MM-DD in Africa/Kampala into UTC ISO bounds [fromUtcIso, toUtcIso].
 */
export function getKampalaDateRangeUtcBounds(
  fromDate?: string | null,
  toDate?: string | null
): { fromUtcIso?: string; toUtcIso?: string } {
  const result: { fromUtcIso?: string; toUtcIso?: string } = {};
  const fromClean = String(fromDate || '').trim();
  const toClean = String(toDate || '').trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(fromClean)) {
    const [y, m, d] = fromClean.split('-').map(Number);
    const startMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - KAMPALA_UTC_OFFSET_MS;
    result.fromUtcIso = new Date(startMs).toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(toClean)) {
    const [y, m, d] = toClean.split('-').map(Number);
    const endMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999) - KAMPALA_UTC_OFFSET_MS;
    result.toUtcIso = new Date(endMs).toISOString();
  }
  return result;
}

/**
 * Formats an ISO timestamp in Africa/Kampala (EAT).
 */
export function formatKampalaTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: KAMPALA_TIME_ZONE,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
    return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')} EAT`;
  } catch {
    const shifted = new Date(d.getTime() + KAMPALA_UTC_OFFSET_MS);
    return `${shifted.toISOString().slice(0, 16).replace('T', ' ')} EAT`;
  }
}

/**
 * Checks whether a notification record belongs to the current Africa/Kampala calendar month.
 */
export function isNotificationInCurrentKampalaMonth(
  notif: Pick<OrderNotificationItem, 'createdAt' | 'updatedAt'>,
  referenceDate: Date = new Date()
): boolean {
  const boundary = getKampalaMonthStartUtcIso(referenceDate);
  const effectiveTs = String(notif.updatedAt || notif.createdAt || '').trim();
  if (!effectiveTs) return false;
  return effectiveTs >= boundary;
}

/**
 * Maps internal order status to clear user-facing live notification status text.
 */
export function getOrderNotificationStatusLabel(status?: string | null): string {
  const clean = String(status || '').trim();
  if (!clean || clean === 'New' || clean === 'Pending') return 'New Order';
  if (clean === 'Assigned') return 'New Order (Assigned)';
  return clean;
}

/**
 * Consistent push notification ID / tag for a given order so Android and Web
 * replace the previous notification for that same order cleanly.
 */
export function getOrderNotificationTag(orderId: string): string {
  const safe = String(orderId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `brivu_order_${safe || 'unknown'}`;
}

/**
 * Generates a deterministic stable notification ID per (ownerEmail, orderId, recipientId).
 */
export function buildDeterministicOrderNotificationId(
  ownerEmail: string,
  orderId: string,
  recipientId: string
): string {
  const cleanEmail = String(ownerEmail || 'local').toLowerCase().trim();
  const cleanOrder = String(orderId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanRecipient = String(recipientId || 'owner').trim().replace(/[^a-zA-Z0-9_-]/g, '_');

  // Dual 32-bit FNV-1a hash of ownerEmail for compact, collision-resistant tenant prefix
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < cleanEmail.length; i++) {
    const c = cleanEmail.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 7);
    h2 = Math.imul(h2, 0x01000193);
  }
  const tenantHex = `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
  return `onotif_${tenantHex}_${cleanOrder}_${cleanRecipient}`;
}

/**
 * Determines if an order status transition is an important milestone that warrants
 * a fresh push alert & unread attention for recipients.
 */
export function isImportantOrderStatusEvent(eventType?: string, orderStatus?: string): boolean {
  const importantEvents = new Set([
    'order_created',
    'order_assigned',
    'order_accepted',
    'order_preparing',
    'order_ready',
    'order_served',
    'awaiting_payment_verification',
    'order_completed',
    'order_cancelled',
    'order_forwarded',
    'room_checked_in',
    'room_checked_out',
  ]);
  if (eventType && importantEvents.has(eventType)) return true;
  const importantStatuses = new Set([
    'New',
    'Pending',
    'Assigned',
    'Accepted',
    'Preparing',
    'Ready',
    'Served',
    'Awaiting Payment Confirmation',
    'Completed',
    'Cancelled',
    'Reserved',
    'Checked In',
    'Checked Out',
  ]);
  return Boolean(orderStatus && importantStatuses.has(orderStatus));
}

export function buildLiveOrderNotificationPayload(params: {
  order: BusinessOrder;
  eventType: OrderNotificationItem['eventType'];
  actorName: string;
  actorId?: string;
  reason?: string;
  departmentName?: string;
  forwardTargetName?: string;
  previousStatus?: string;
}): {
  title: string;
  message: string;
  orderStatus: string;
  statusLabel: string;
  eventKey: string;
} {
  const { order, eventType, actorName, reason, departmentName, forwardTargetName, previousStatus } = params;
  const statusLabel = getOrderNotificationStatusLabel(order.status);
  const tagNote = departmentName ? ` (${departmentName})` : '';
  const isCustOrder = order.orderSource === 'customer_qr' || order.staffId === 'customer_qr';
  const sourceBadge = isCustOrder ? 'CUSTOMER ORDER' : 'STAFF ORDER';
  const locText = order.tableNumber
    ? ` · ${order.tableNumber}`
    : order.roomNumber
    ? ` · Room ${String(order.roomNumber).replace(/^room\s+/i, '')}`
    : '';

  let title = `${isCustOrder ? 'Customer ' : ''}Order #${order.orderNumber} · ${statusLabel}`;
  let message = `${actorName} updated #${order.orderNumber} to ${statusLabel} (${sourceBadge})`;

  switch (eventType) {
    case 'order_created':
    case 'order_assigned':
      title = `${isCustOrder ? 'New Customer Order' : 'New Order'} #${order.orderNumber} · ${statusLabel}`;
      message = `${isCustOrder ? (order.customerName ? `Guest ${order.customerName}` : 'QR Customer') : actorName} placed #${order.orderNumber} (${(order.items || []).length} item${(order.items || []).length === 1 ? '' : 's'}${locText}) · ${sourceBadge}${
        order.assignedAttendantName ? ` → Assigned to ${order.assignedAttendantName}` : ''
      }`;
      break;
    case 'order_claimed':
      title = `Order #${order.orderNumber} · ${statusLabel}`;
      message = `${actorName} claimed${tagNote || ' task on'} #${order.orderNumber}`;
      break;
    case 'order_forwarded':
      title = `Order #${order.orderNumber} · ${statusLabel} (Forwarded)`;
      message = `${actorName} forwarded #${order.orderNumber} to ${forwardTargetName || order.assignedAttendantName || 'team'}${
        reason ? ` (${reason})` : ''
      }`;
      break;
    case 'order_preparing':
      title = `Order #${order.orderNumber} · Preparing`;
      message = `${actorName}${tagNote} started preparing #${order.orderNumber}`;
      break;
    case 'order_ready':
      title = `Order #${order.orderNumber} · Ready`;
      message = `${actorName}${tagNote} marked #${order.orderNumber} Ready`;
      break;
    case 'order_served':
      title = `Order #${order.orderNumber} · Served`;
      message = `${actorName} marked #${order.orderNumber} Served`;
      break;
    case 'awaiting_payment_verification':
      title = `Order #${order.orderNumber} · Awaiting Payment Confirmation`;
      message = `${actorName} submitted #${order.orderNumber} for payment confirmation`;
      break;
    case 'payment_recorded':
      title = `Order #${order.orderNumber} · ${statusLabel}`;
      message = `${actorName} recorded payment on #${order.orderNumber}. Balance due: ${order.balanceDue}`;
      break;
    case 'order_completed':
      title = `Order #${order.orderNumber} · Completed`;
      message = `${actorName} verified payment & completed #${order.orderNumber}`;
      break;
    case 'order_cancelled':
      title = `Order #${order.orderNumber} · Cancelled`;
      message = `${actorName} cancelled #${order.orderNumber}${reason ? ` (${reason})` : ''}`;
      break;
    case 'order_refunded':
      title = `Order #${order.orderNumber} · ${statusLabel}`;
      message = `${actorName} processed a refund on #${order.orderNumber}${reason ? `: ${reason}` : ''}`;
      break;
    case 'order_edited':
      title = `Order #${order.orderNumber} · ${statusLabel}`;
      message = `${actorName} updated items/details on #${order.orderNumber}`;
      break;
    default:
      title = `Order #${order.orderNumber} · ${statusLabel}`;
      message = `${actorName} updated #${order.orderNumber} to ${statusLabel}${reason ? ` (${reason})` : ''}`;
      break;
  }

  return {
    title,
    message,
    orderStatus: String(order.status || 'New'),
    statusLabel,
    eventKey: `${eventType}:${String(order.status || 'New')}:${previousStatus || ''}`,
  };
}

export interface NotificationExportMeta {
  businessName: string;
  branchName: string;
  fromDate?: string;
  toDate?: string;
  exportedBy: string;
  exportedAtIso: string;
}

/**
 * Escapes a single CSV cell safely, mitigating spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildNotificationHistoryCsv(
  records: OrderNotificationItem[],
  meta: NotificationExportMeta
): string {
  const lines: string[] = [];
  lines.push([escapeCsvCell('Brivu Order Notification History Report')].join(','));
  lines.push([escapeCsvCell('Business'), escapeCsvCell(meta.businessName)].join(','));
  lines.push([escapeCsvCell('Branch Scope'), escapeCsvCell(meta.branchName)].join(','));
  lines.push([
    escapeCsvCell('Date Range (EAT)'),
    escapeCsvCell(`${meta.fromDate || 'All'} to ${meta.toDate || 'All'}`),
  ].join(','));
  lines.push([escapeCsvCell('Exported By'), escapeCsvCell(meta.exportedBy)].join(','));
  lines.push([
    escapeCsvCell('Exported At (EAT)'),
    escapeCsvCell(formatKampalaTimestamp(meta.exportedAtIso)),
  ].join(','));
  lines.push([escapeCsvCell('Total Records'), escapeCsvCell(records.length)].join(','));
  lines.push('');

  const headers = [
    'Order Number',
    'Order ID',
    'Status',
    'Notification Title',
    'Notification Message',
    'Recipient',
    'Read State',
    'Branch',
    'Business',
    'Creation Date (EAT)',
    'Last Update Date (EAT)',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const r of records) {
    const recipientLabel =
      r.recipientName ||
      (r.recipientId === 'owner' ? 'Owner / Admin' : r.recipientId) ||
      'Authorized Staff';
    const isRead =
      Boolean(r.isRead) || (Array.isArray(r.readByActorIds) && r.readByActorIds.length > 0);
    const row = [
      `#${r.orderNumber || ''}`,
      r.orderId || '',
      getOrderNotificationStatusLabel(r.orderStatus || r.eventType),
      r.title || '',
      r.message || '',
      recipientLabel,
      isRead ? 'Read' : 'Unread',
      r.branchName || r.branchId || meta.branchName || 'Main Branch',
      r.businessName || meta.businessName,
      formatKampalaTimestamp(r.createdAt),
      formatKampalaTimestamp(r.updatedAt || r.createdAt),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return '\uFEFF' + lines.join('\r\n');
}
