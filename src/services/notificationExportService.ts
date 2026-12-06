import { jsPDF } from 'jspdf';
import { OrderNotificationItem, StaffOrderPermissions } from '../types';
import { CloudflareService } from './cloudflareService';
import { saveFile, saveJsPdf, SaveFileResult } from './fileSaver';
import { StorageService } from './storage';
import {
  buildNotificationHistoryCsv,
  formatKampalaTimestamp,
  getKampalaDateRangeUtcBounds,
  getOrderNotificationStatusLabel,
  NotificationExportMeta,
} from '../utils/notificationHelpers';

export interface NotificationExportFilter {
  fromDate: string;
  toDate: string;
  branchId?: string;
}

export function canActorExportNotifications(
  effectiveIsOwner: boolean,
  permissions?: Partial<StaffOrderPermissions> | null
): boolean {
  if (effectiveIsOwner) return true;
  if (!permissions) return false;
  return Boolean(permissions.viewReports || permissions.manageWorkers || permissions.viewAllOrders);
}

export async function fetchExportableNotifications(params: {
  fromDate: string;
  toDate: string;
  branchId?: string;
  effectiveIsOwner: boolean;
  actorBranchId?: string;
  actorName?: string;
  permissions?: Partial<StaffOrderPermissions> | null;
}): Promise<{
  success: boolean;
  records: OrderNotificationItem[];
  meta: NotificationExportMeta;
  source: 'cloud' | 'local';
  error?: string;
}> {
  if (!canActorExportNotifications(params.effectiveIsOwner, params.permissions)) {
    return {
      success: false,
      records: [],
      source: 'local',
      meta: {
        businessName: StorageService.getProfile()?.name || 'Brivu Business',
        branchName: 'Restricted',
        fromDate: params.fromDate,
        toDate: params.toDate,
        exportedBy: params.actorName || 'Staff',
        exportedAtIso: new Date().toISOString(),
      },
      error: 'Permission denied: administrator or manager report access required.',
    };
  }

  const profile = StorageService.getProfile();
  const branches = StorageService.getBranches();
  const selectedBranchId =
    !params.effectiveIsOwner && params.actorBranchId && params.actorBranchId !== 'all'
      ? params.actorBranchId
      : params.branchId && params.branchId !== 'all'
      ? params.branchId
      : undefined;

  const branchName = selectedBranchId
    ? branches.find((b) => b.id === selectedBranchId)?.name || selectedBranchId
    : 'All Branches';

  const nowIso = new Date().toISOString();
  const baseMeta: NotificationExportMeta = {
    businessName: profile?.name || 'Brivu Business',
    branchName,
    fromDate: params.fromDate,
    toDate: params.toDate,
    exportedBy: params.actorName || 'Owner / Admin',
    exportedAtIso: nowIso,
  };

  const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;

  if (hasSession && isOnline) {
    const cloudRes = await CloudflareService.exportNotificationHistoryFromD1({
      from: params.fromDate,
      to: params.toDate,
      branchId: selectedBranchId,
    });
    if (cloudRes.success && Array.isArray(cloudRes.notifications)) {
      return {
        success: true,
        source: 'cloud',
        records: cloudRes.notifications,
        meta: {
          ...baseMeta,
          businessName: cloudRes.businessName || baseMeta.businessName,
          exportedBy: cloudRes.exportedBy || baseMeta.exportedBy,
        },
      };
    }
    if (cloudRes.status === 403 || cloudRes.status === 401) {
      return {
        success: false,
        source: 'cloud',
        records: [],
        meta: baseMeta,
        error: cloudRes.message || 'Authorization required to export notification history.',
      };
    }
  }

  // Offline / local fallback enforcing same Kampala date range & branch isolation
  const { fromUtcIso, toUtcIso } = getKampalaDateRangeUtcBounds(params.fromDate, params.toDate);
  const localRecords = StorageService.getOrderNotifications()
    .filter((n) => {
      if (selectedBranchId && n.branchId && n.branchId !== selectedBranchId) return false;
      const ts = String(n.updatedAt || n.createdAt || '');
      if (fromUtcIso && ts && ts < fromUtcIso) return false;
      if (toUtcIso && ts && ts > toUtcIso) return false;
      return true;
    })
    .sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    );

  return {
    success: true,
    source: 'local',
    records: localRecords,
    meta: baseMeta,
  };
}

export async function exportNotificationHistoryCsv(
  records: OrderNotificationItem[],
  meta: NotificationExportMeta
): Promise<SaveFileResult> {
  const csvContent = buildNotificationHistoryCsv(records, meta);
  const safeFrom = (meta.fromDate || 'start').replace(/[^0-9-]/g, '');
  const safeTo = (meta.toDate || 'today').replace(/[^0-9-]/g, '');
  const filename = `brivu-notification-history-${safeFrom}-to-${safeTo}.csv`;

  return saveFile({
    data: csvContent,
    filename,
    mimeType: 'text/csv;charset=utf-8',
    title: 'Brivu Order Notification History (CSV)',
    destination: 'documents',
  });
}

export async function exportNotificationHistoryPdf(
  records: OrderNotificationItem[],
  meta: NotificationExportMeta
): Promise<SaveFileResult> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const usableWidth = pageWidth - marginX * 2;

  // Header Banner
  doc.setFillColor(14, 106, 51);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Brivu — Order Notification History Report', marginX, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `${meta.businessName}  |  Branch Scope: ${meta.branchName}  |  Timezone: Africa/Kampala (EAT)`,
    marginX,
    18
  );

  // Summary Metadata Row
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(8.5);
  doc.text(`Date Range (EAT): ${meta.fromDate || 'All'} to ${meta.toDate || 'All'}`, marginX, 31);
  doc.text(`Exported By: ${meta.exportedBy}`, marginX + 95, 31);
  doc.text(`Generated: ${formatKampalaTimestamp(meta.exportedAtIso)}`, marginX + 165, 31);
  doc.setFont('helvetica', 'bold');
  doc.text(`Records: ${records.length}`, pageWidth - marginX, 31, { align: 'right' });

  // Column layout totaling ~269mm (usableWidth)
  const cols = [
    { key: 'order', label: 'Order # / ID', width: 32 },
    { key: 'status', label: 'Status', width: 34 },
    { key: 'recipient', label: 'Recipient', width: 34 },
    { key: 'branch', label: 'Branch', width: 28 },
    { key: 'message', label: 'Notification Message', width: 83 },
    { key: 'created', label: 'Created (EAT)', width: 29 },
    { key: 'updated', label: 'Updated (EAT)', width: 29 },
  ];

  const drawTableHeader = (yPos: number): number => {
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, yPos, usableWidth, 8, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(marginX, yPos + 8, marginX + usableWidth, yPos + 8);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);

    let x = marginX + 1.5;
    for (const c of cols) {
      doc.text(c.label, x, yPos + 5.3);
      x += c.width;
    }
    return yPos + 10;
  };

  let y = drawTableHeader(36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  if (records.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('No notification records found for the selected date range and branch filter.', marginX + 2, y + 6);
  } else {
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const orderCell = `#${r.orderNumber || '—'}\n${r.orderId || ''}`;
      const statusCell = getOrderNotificationStatusLabel(r.orderStatus || r.eventType);
      const recipCell =
        r.recipientName || (r.recipientId === 'owner' ? 'Owner / Admin' : r.recipientId || 'Staff');
      const branchCell = r.branchName || r.branchId || meta.branchName || 'Main';
      const msgCell = r.message || r.title || '';
      const createdCell = formatKampalaTimestamp(r.createdAt);
      const updatedCell = formatKampalaTimestamp(r.updatedAt || r.createdAt);

      const orderLines = doc.splitTextToSize(orderCell, cols[0].width - 2.5);
      const statusLines = doc.splitTextToSize(statusCell, cols[1].width - 2.5);
      const recipLines = doc.splitTextToSize(recipCell, cols[2].width - 2.5);
      const branchLines = doc.splitTextToSize(branchCell, cols[3].width - 2.5);
      const msgLines = doc.splitTextToSize(msgCell, cols[4].width - 2.5);
      const createdLines = doc.splitTextToSize(createdCell, cols[5].width - 2.5);
      const updatedLines = doc.splitTextToSize(updatedCell, cols[6].width - 2.5);

      const maxLines = Math.max(
        orderLines.length,
        statusLines.length,
        recipLines.length,
        branchLines.length,
        msgLines.length,
        createdLines.length,
        updatedLines.length
      );
      const rowHeight = Math.max(7, maxLines * 3.6 + 2.5);

      if (y + rowHeight > pageHeight - 14) {
        doc.addPage();
        y = drawTableHeader(14);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
      }

      if (i % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y - 1.5, usableWidth, rowHeight, 'F');
      }

      doc.setTextColor(30, 41, 59);
      let x = marginX + 1.5;
      doc.text(orderLines, x, y + 2.5);
      x += cols[0].width;
      doc.text(statusLines, x, y + 2.5);
      x += cols[1].width;
      doc.text(recipLines, x, y + 2.5);
      x += cols[2].width;
      doc.text(branchLines, x, y + 2.5);
      x += cols[3].width;
      doc.text(msgLines, x, y + 2.5);
      x += cols[4].width;
      doc.text(createdLines, x, y + 2.5);
      x += cols[5].width;
      doc.text(updatedLines, x, y + 2.5);

      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + rowHeight - 1.5, marginX + usableWidth, y + rowHeight - 1.5);
      y += rowHeight;
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Brivu Order Notification History · ${meta.businessName} · Non-destructive audit export`,
      marginX,
      pageHeight - 7
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7, { align: 'right' });
  }

  const safeFrom = (meta.fromDate || 'start').replace(/[^0-9-]/g, '');
  const safeTo = (meta.toDate || 'today').replace(/[^0-9-]/g, '');
  const filename = `brivu-notification-history-${safeFrom}-to-${safeTo}.pdf`;
  return saveJsPdf(doc, filename, 'Brivu Order Notification History (PDF)');
}
