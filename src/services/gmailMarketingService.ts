import { BusinessProfile, Customer, InventoryProduct, Receipt } from '../types';
import { IntegrationsService } from './integrationsService';

export interface GmailContact {
  id: string;
  email: string;
  name?: string;
  group?: string;
  source?: 'manual' | 'paste' | 'csv' | 'customer';
  createdAt: string;
}

export type GmailCampaignType =
  | 'bulk'
  | 'product'
  | 'receipt'
  | 'invoice'
  | 'quotation'
  | 'post'
  | 'direct';

export interface GmailCampaignLog {
  id: string;
  type: GmailCampaignType;
  subject: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  previewRecipients: string[];
  createdAt: string;
  errorSample?: string;
}

export interface ParsedEmailBatch {
  valid: Array<{ email: string; name?: string }>;
  invalid: string[];
  duplicates: number;
}

export interface GmailAttachmentPayload {
  filename: string;
  mimeType: string;
  contentBase64: string;
}

export interface GmailBulkSendResult {
  ok: boolean;
  sentCount: number;
  failedCount: number;
  failed: Array<{ email: string; error: string }>;
  sentEmails: string[];
  error?: string;
}

const CONTACTS_STORAGE_KEY = 'briivu_gmail_contacts_v1';
const SENT_LOG_STORAGE_KEY = 'briivu_gmail_sent_log_v1';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url?: string): string | null {
  const clean = String(url || '').trim();
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(clean)) return `https://${clean}`;
  return null;
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(String(email || '').trim().toLowerCase());
}

export function parseBulkEmails(rawText: string, existingEmails?: Set<string>): ParsedEmailBatch {
  const valid: Array<{ email: string; name?: string }> = [];
  const invalid: string[] = [];
  const seen = new Set<string>(
    existingEmails ? Array.from(existingEmails).map((e) => e.toLowerCase()) : []
  );
  let duplicates = 0;

  // Split by newlines, semicolons, or commas that aren't inside quotes
  const lines = String(rawText || '')
    .replace(/\r/g, '\n')
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Support "Full Name <email@domain.com>" format
    const angleMatch = line.match(/^([^<]+)<([^>]+)>$/);
    if (angleMatch) {
      const name = angleMatch[1].replace(/^["']|["']$/g, '').trim() || undefined;
      const email = angleMatch[2].trim().toLowerCase();
      if (!isValidEmail(email)) {
        invalid.push(line);
        continue;
      }
      if (seen.has(email)) {
        duplicates += 1;
        continue;
      }
      seen.add(email);
      valid.push({ email, name });
      continue;
    }

    // Split comma/whitespace tokens inside a line
    const tokens = line
      .split(/[\s,]+/)
      .map((t) => t.replace(/^["'<]+|["'>,;]+$/g, '').trim())
      .filter(Boolean);

    // Handle "Name email@domain.com" if single email on the line
    const emailTokens = tokens.filter((t) => t.includes('@'));
    if (emailTokens.length === 1 && tokens.length >= 2) {
      const email = emailTokens[0].toLowerCase();
      const namePart = line
        .replace(emailTokens[0], '')
        .replace(/[,<>"]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!isValidEmail(email)) {
        invalid.push(emailTokens[0]);
        continue;
      }
      if (seen.has(email)) {
        duplicates += 1;
        continue;
      }
      seen.add(email);
      valid.push({ email, name: namePart || undefined });
      continue;
    }

    for (const tok of tokens) {
      const email = tok.toLowerCase();
      if (!isValidEmail(email)) {
        invalid.push(tok);
        continue;
      }
      if (seen.has(email)) {
        duplicates += 1;
        continue;
      }
      seen.add(email);
      valid.push({ email });
    }
  }

  return { valid, invalid, duplicates };
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === ';') && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseContactsCsv(
  csvText: string,
  defaultGroup = 'General',
  existingEmails?: Set<string>
): { valid: Array<{ email: string; name?: string; group?: string }>; invalid: string[]; duplicates: number } {
  const rawLines = String(csvText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { valid: [], invalid: [], duplicates: 0 };
  }

  const seen = new Set<string>(
    existingEmails ? Array.from(existingEmails).map((e) => e.toLowerCase()) : []
  );
  const valid: Array<{ email: string; name?: string; group?: string }> = [];
  const invalid: string[] = [];
  let duplicates = 0;

  const firstCols = splitCsvLine(rawLines[0]).map((c) => c.toLowerCase());
  const looksLikeHeader = firstCols.some((c) =>
    ['email', 'e-mail', 'email address', 'mail', 'name', 'full name', 'group', 'tag', 'category'].includes(c)
  );

  let emailIdx = -1;
  let nameIdx = -1;
  let groupIdx = -1;
  let startRow = 0;

  if (looksLikeHeader) {
    startRow = 1;
    emailIdx = firstCols.findIndex((c) => c.includes('email') || c === 'e-mail' || c === 'mail');
    nameIdx = firstCols.findIndex((c) => c === 'name' || c.includes('full name') || c.includes('customer'));
    groupIdx = firstCols.findIndex((c) => ['group', 'tag', 'category', 'list', 'segment'].includes(c));
  }

  for (let r = startRow; r < rawLines.length; r++) {
    const cols = splitCsvLine(rawLines[r]);
    let rawEmail = '';
    let name: string | undefined;
    let group: string | undefined = defaultGroup || undefined;

    if (looksLikeHeader && emailIdx >= 0) {
      rawEmail = (cols[emailIdx] || '').trim().toLowerCase();
      if (nameIdx >= 0 && cols[nameIdx]) name = cols[nameIdx].trim();
      if (groupIdx >= 0 && cols[groupIdx]) group = cols[groupIdx].trim();
    } else {
      const foundIdx = cols.findIndex((c) => c.includes('@'));
      if (foundIdx >= 0) {
        rawEmail = cols[foundIdx].trim().toLowerCase();
        const otherCols = cols.filter((_, idx) => idx !== foundIdx && cols[idx].trim());
        if (otherCols[0]) name = otherCols[0].trim();
        if (otherCols[1]) group = otherCols[1].trim();
      } else if (cols[0]) {
        invalid.push(cols[0]);
        continue;
      }
    }

    if (!rawEmail) continue;
    if (!isValidEmail(rawEmail)) {
      invalid.push(rawEmail);
      continue;
    }
    if (seen.has(rawEmail)) {
      duplicates += 1;
      continue;
    }
    seen.add(rawEmail);
    valid.push({ email: rawEmail, name, group });
  }

  return { valid, invalid, duplicates };
}

function csvCell(val?: string): string {
  const s = String(val || '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportContactsCsv(contacts: GmailContact[]): string {
  const header = 'email,name,group,source,added_at';
  const rows = contacts.map((c) =>
    [csvCell(c.email), csvCell(c.name), csvCell(c.group), csvCell(c.source), csvCell(c.createdAt)].join(',')
  );
  return [header, ...rows].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatMoney(amount: number, currency: string): string {
  const num = Number(amount || 0);
  return `${currency} ${num.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function wrapBrandedEmailHtml(
  business: BusinessProfile,
  title: string,
  innerHtml: string,
  accentHex = '#0E6A33'
): string {
  const bName = escapeHtml(business.name || 'Briivu Business');
  const footerMeta = [business.phone, business.email, business.address]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:${escapeHtml(accentHex)};padding:20px 24px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">${bName}</div>
              <div style="font-size:20px;font-weight:800;margin-top:4px;line-height:1.3;">${escapeHtml(title)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              ${innerHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 24px;font-size:12px;color:#64748b;text-align:center;">
              <div style="font-weight:700;color:#334155;">${bName}</div>
              ${footerMeta ? `<div style="margin-top:4px;">${footerMeta}</div>` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildCustomEmailContent(params: {
  business: BusinessProfile;
  subject: string;
  body: string;
  imageUrl?: string;
  ctaUrl?: string;
  ctaLabel?: string;
}): { subject: string; text: string; html: string } {
  const safeImg = safeHref(params.imageUrl);
  const safeLink = safeHref(params.ctaUrl);
  const paragraphs = String(params.body || '')
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#1e293b;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

  const imgHtml = safeImg
    ? `<div style="margin:0 0 16px;"><img src="${escapeHtml(safeImg)}" alt="" style="max-width:100%;height:auto;border-radius:12px;display:block;" /></div>`
    : '';

  const btnHtml = safeLink
    ? `<div style="margin:18px 0 6px;"><a href="${escapeHtml(safeLink)}" style="display:inline-block;padding:11px 20px;background:#0E6A33;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:700;">${escapeHtml(params.ctaLabel || 'Learn More')}</a></div>`
    : '';

  const textParts = [params.body.trim()];
  if (safeLink) textParts.push(`\n${params.ctaLabel || 'Link'}: ${safeLink}`);
  if (params.business.name) textParts.push(`\n— ${params.business.name}`);

  return {
    subject: params.subject.trim() || `Update from ${params.business.name || 'Briivu'}`,
    text: textParts.join('\n'),
    html: wrapBrandedEmailHtml(params.business, params.subject || 'Update', `${imgHtml}${paragraphs}${btnHtml}`),
  };
}

export function buildProductEmailContent(params: {
  business: BusinessProfile;
  currency: string;
  products: InventoryProduct[];
  updateType: 'new' | 'discount' | 'restock' | 'update';
  customNote?: string;
  storeUrl?: string;
}): { subject: string; text: string; html: string } {
  const labelMap = {
    new: 'New Arrival',
    discount: 'Special Offer / Price Update',
    restock: 'Back in Stock',
    update: 'Product Update',
  };
  const badgeLabel = labelMap[params.updateType];
  const single = params.products.length === 1 ? params.products[0] : null;
  const subject = single
    ? `${badgeLabel}: ${single.name} — ${params.business.name || 'Briivu'}`
    : `${badgeLabel}: ${params.products.length} Products from ${params.business.name || 'Briivu'}`;

  const noteHtml = params.customNote?.trim()
    ? `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#1e293b;">${escapeHtml(params.customNote.trim()).replace(/\n/g, '<br>')}</p>`
    : `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#1e293b;">Hello {name}, check out the latest ${badgeLabel.toLowerCase()} from ${escapeHtml(params.business.name || 'our store')}!</p>`;

  const cardsHtml = params.products
    .map((p) => {
      const price = formatMoney(Number(p.sellingPrice || 0), params.currency);
      const stockText =
        typeof p.quantity === 'number' && p.quantity > 0 ? `${p.quantity} in stock` : 'Available on order';
      const imgUrl = safeHref(p.image);
      const imgBlock = imgUrl
        ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.name)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px;margin-bottom:10px;display:block;" />`
        : '';
      return `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:12px;background:#f8fafc;">
        ${imgBlock}
        <div style="font-size:15px;font-weight:800;color:#0f172a;">${escapeHtml(p.name)}</div>
        ${p.category ? `<div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;margin-top:2px;">${escapeHtml(p.category)}</div>` : ''}
        <div style="font-size:16px;font-weight:800;color:#0E6A33;margin-top:6px;">${escapeHtml(price)}</div>
        <div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(stockText)}</div>
        ${p.description ? `<div style="font-size:12px;color:#334155;margin-top:6px;line-height:1.5;">${escapeHtml(p.description)}</div>` : ''}
      </div>`;
    })
    .join('');

  const safeStore = safeHref(params.storeUrl);
  const storeBtn = safeStore
    ? `<div style="margin-top:16px;text-align:center;"><a href="${escapeHtml(safeStore)}" style="display:inline-block;padding:11px 22px;background:#0E6A33;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:700;">View Store &amp; Order</a></div>`
    : '';

  const textLines: string[] = [
    params.customNote?.trim() || `Hello {name}, check out the latest ${badgeLabel.toLowerCase()} from ${params.business.name || 'our store'}:`,
    '',
    ...params.products.map(
      (p) =>
        `• ${p.name} — ${formatMoney(Number(p.sellingPrice || 0), params.currency)}${p.category ? ` (${p.category})` : ''}`
    ),
  ];
  if (safeStore) textLines.push('', `Order / View Store: ${safeStore}`);
  if (params.business.phone) textLines.push(`Call/WhatsApp: ${params.business.phone}`);

  return {
    subject,
    text: textLines.join('\n'),
    html: wrapBrandedEmailHtml(params.business, badgeLabel, `${noteHtml}${cardsHtml}${storeBtn}`),
  };
}

export function buildDocumentEmailContent(params: {
  business: BusinessProfile;
  receipt: Receipt;
  customNote?: string;
}): { subject: string; text: string; html: string; docLabel: string } {
  const { business, receipt } = params;
  const docType = receipt.documentType || 'receipt';
  const docLabel =
    docType === 'invoice' ? 'Invoice' : docType === 'quotation' ? 'Quotation' : 'Receipt';
  const currency = receipt.currency || business.currency || 'USD';
  const docNum = receipt.receiptNumber || receipt.id.slice(-6).toUpperCase();
  const dateStr = receipt.createdAt
    ? new Date(receipt.createdAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';
  const accent =
    docType === 'invoice' ? '#4338ca' : docType === 'quotation' ? '#0369a1' : '#0E6A33';

  const subject = `${docLabel} #${docNum} from ${business.name || 'Briivu'}`;

  const intro = params.customNote?.trim()
    ? `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#1e293b;">${escapeHtml(params.customNote.trim()).replace(/\n/g, '<br>')}</p>`
    : `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#1e293b;">Hello ${escapeHtml(receipt.customerName || 'Valued Customer')}, please find your ${docLabel.toLowerCase()} details below.</p>`;

  const metaHtml = `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:16px;font-size:12px;color:#334155;">
    <tr>
      <td style="padding:3px 0;"><strong>${docLabel} #:</strong> ${escapeHtml(docNum)}</td>
      <td align="right" style="padding:3px 0;"><strong>Date:</strong> ${escapeHtml(dateStr)}</td>
    </tr>
    <tr>
      <td style="padding:3px 0;"><strong>Customer:</strong> ${escapeHtml(receipt.customerName || 'Walk-in Customer')}</td>
      <td align="right" style="padding:3px 0;"><strong>Status:</strong> ${escapeHtml(receipt.paymentStatus || 'PAID')}</td>
    </tr>
    ${
      receipt.dueDate
        ? `<tr><td colspan="2" style="padding:3px 0;"><strong>Due Date:</strong> ${escapeHtml(receipt.dueDate)}</td></tr>`
        : ''
    }
  </table>`;

  const rowsHtml = (receipt.items || [])
    .map(
      (item) => `<tr>
        <td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(item.name)}</td>
        <td align="center" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;">${item.quantity}</td>
        <td align="right" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;">${escapeHtml(formatMoney(item.unitPrice, currency))}</td>
        <td align="right" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(formatMoney(item.subtotal, currency))}</td>
      </tr>`
    )
    .join('');

  const balanceDue = Number(receipt.balance || 0) < 0 ? Math.abs(Number(receipt.balance || 0)) : 0;

  const totalsHtml = `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;font-size:13px;color:#334155;">
    <tr><td style="padding:3px 0;">Subtotal</td><td align="right" style="padding:3px 0;">${escapeHtml(formatMoney(receipt.subtotal, currency))}</td></tr>
    ${
      receipt.discountAmount > 0
        ? `<tr><td style="padding:3px 0;">Discount</td><td align="right" style="padding:3px 0;">-${escapeHtml(formatMoney(receipt.discountAmount, currency))}</td></tr>`
        : ''
    }
    ${
      Number(receipt.taxAmount || 0) > 0
        ? `<tr><td style="padding:3px 0;">Tax (${receipt.taxRate || 0}%)</td><td align="right" style="padding:3px 0;">${escapeHtml(formatMoney(Number(receipt.taxAmount || 0), currency))}</td></tr>`
        : ''
    }
    ${
      Number(receipt.shippingFee || 0) > 0
        ? `<tr><td style="padding:3px 0;">Delivery / Fee</td><td align="right" style="padding:3px 0;">${escapeHtml(formatMoney(Number(receipt.shippingFee || 0), currency))}</td></tr>`
        : ''
    }
    <tr>
      <td style="padding:8px 0 4px;border-top:2px solid #cbd5e1;font-size:15px;font-weight:800;color:#0f172a;">Total</td>
      <td align="right" style="padding:8px 0 4px;border-top:2px solid #cbd5e1;font-size:15px;font-weight:800;color:${escapeHtml(accent)};">${escapeHtml(formatMoney(receipt.total, currency))}</td>
    </tr>
    <tr><td style="padding:3px 0;">Amount Paid</td><td align="right" style="padding:3px 0;">${escapeHtml(formatMoney(receipt.amountPaid, currency))}</td></tr>
    ${
      balanceDue > 0
        ? `<tr><td style="padding:3px 0;font-weight:700;color:#b91c1c;">Balance Due</td><td align="right" style="padding:3px 0;font-weight:700;color:#b91c1c;">${escapeHtml(formatMoney(balanceDue, currency))}</td></tr>`
        : ''
    }
  </table>`;

  const extraHtml = [
    receipt.bankDetails
      ? `<div style="margin-top:14px;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12px;color:#334155;"><strong>Payment Details:</strong><br>${escapeHtml(receipt.bankDetails).replace(/\n/g, '<br>')}</div>`
      : '',
    receipt.notes
      ? `<div style="margin-top:10px;font-size:12px;color:#64748b;"><strong>Notes:</strong> ${escapeHtml(receipt.notes)}</div>`
      : '',
  ].join('');

  const itemsTable = `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
    <thead>
      <tr style="background:#f8fafc;font-size:11px;text-transform:uppercase;color:#64748b;">
        <th align="left" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;">Item</th>
        <th align="center" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;">Qty</th>
        <th align="right" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;">Price</th>
        <th align="right" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;">Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>`;

  const textLines: string[] = [
    params.customNote?.trim() || `Hello ${receipt.customerName || 'Valued Customer'}, here is your ${docLabel.toLowerCase()} from ${business.name || 'Briivu'}.`,
    '',
    `${docLabel} #${docNum} | Date: ${dateStr} | Status: ${receipt.paymentStatus}`,
    '',
    ...(receipt.items || []).map(
      (i) => `• ${i.name} x${i.quantity} @ ${formatMoney(i.unitPrice, currency)} = ${formatMoney(i.subtotal, currency)}`
    ),
    '',
    `Total: ${formatMoney(receipt.total, currency)}`,
    `Amount Paid: ${formatMoney(receipt.amountPaid, currency)}`,
  ];
  if (balanceDue > 0) textLines.push(`Balance Due: ${formatMoney(balanceDue, currency)}`);
  if (receipt.bankDetails) textLines.push('', `Payment Details:\n${receipt.bankDetails}`);
  if (receipt.notes) textLines.push('', `Notes: ${receipt.notes}`);

  return {
    docLabel,
    subject,
    text: textLines.join('\n'),
    html: wrapBrandedEmailHtml(
      business,
      `${docLabel} #${docNum}`,
      `${intro}${metaHtml}${itemsTable}${totalsHtml}${extraHtml}`,
      accent
    ),
  };
}

export function buildSocialPostEmailContent(params: {
  business: BusinessProfile;
  subject?: string;
  caption: string;
  mediaUrl?: string;
  mediaMimeType?: string;
  productName?: string;
}): { subject: string; text: string; html: string } {
  const isVideo = String(params.mediaMimeType || '').toLowerCase().startsWith('video/');
  const defaultSubject = params.productName
    ? `${params.productName} — ${params.business.name || 'Briivu'}`
    : `New Update from ${params.business.name || 'Briivu'}`;
  const subject = (params.subject || defaultSubject).trim();
  return buildCustomEmailContent({
    business: params.business,
    subject,
    body: params.caption,
    imageUrl: !isVideo ? params.mediaUrl : undefined,
    ctaUrl: isVideo ? params.mediaUrl : undefined,
    ctaLabel: isVideo ? 'Watch Video' : undefined,
  });
}

export const GmailMarketingService = {
  loadContacts(): GmailContact[] {
    try {
      const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((c) => c && isValidEmail(c.email)) : [];
    } catch {
      return [];
    }
  },

  saveContacts(contacts: GmailContact[]): void {
    try {
      localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    } catch {
      // Ignore storage quota errors
    }
  },

  addContacts(
    items: Array<{ email: string; name?: string; group?: string; source?: GmailContact['source'] }>
  ): { contacts: GmailContact[]; added: number; duplicates: number } {
    const existing = this.loadContacts();
    const seen = new Set(existing.map((c) => c.email.toLowerCase()));
    const next = [...existing];
    let added = 0;
    let duplicates = 0;
    const nowIso = new Date().toISOString();

    for (const item of items) {
      const email = String(item.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) continue;
      if (seen.has(email)) {
        duplicates += 1;
        continue;
      }
      seen.add(email);
      next.unshift({
        id: makeId('gmc'),
        email,
        name: item.name?.trim() || undefined,
        group: item.group?.trim() || 'General',
        source: item.source || 'manual',
        createdAt: nowIso,
      });
      added += 1;
    }

    this.saveContacts(next);
    return { contacts: next, added, duplicates };
  },

  updateContact(id: string, patch: Partial<Pick<GmailContact, 'email' | 'name' | 'group'>>): GmailContact[] {
    const next = this.loadContacts().map((c) =>
      c.id === id
        ? {
            ...c,
            email: patch.email ? patch.email.trim().toLowerCase() : c.email,
            name: patch.name !== undefined ? patch.name.trim() || undefined : c.name,
            group: patch.group !== undefined ? patch.group.trim() || 'General' : c.group,
          }
        : c
    );
    this.saveContacts(next);
    return next;
  },

  deleteContacts(ids: string[]): GmailContact[] {
    const idSet = new Set(ids);
    const next = this.loadContacts().filter((c) => !idSet.has(c.id));
    this.saveContacts(next);
    return next;
  },

  importFromCustomers(customers: Customer[]): { contacts: GmailContact[]; added: number; duplicates: number } {
    const items = customers
      .filter((c) => c.email && isValidEmail(c.email))
      .map((c) => ({
        email: c.email!,
        name: c.name,
        group: 'Customers',
        source: 'customer' as const,
      }));
    return this.addContacts(items);
  },

  loadSentLog(): GmailCampaignLog[] {
    try {
      const raw = localStorage.getItem(SENT_LOG_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  appendSentLog(entry: Omit<GmailCampaignLog, 'id' | 'createdAt'>): GmailCampaignLog[] {
    const existing = this.loadSentLog();
    const next: GmailCampaignLog[] = [
      {
        ...entry,
        id: makeId('gml'),
        createdAt: new Date().toISOString(),
      },
      ...existing,
    ].slice(0, 120);
    try {
      localStorage.setItem(SENT_LOG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
    return next;
  },

  async sendBulkWithProgress(params: {
    type: GmailCampaignType;
    recipients: Array<{ email: string; name?: string }>;
    subject: string;
    body: string;
    htmlBody?: string;
    attachments?: GmailAttachmentPayload[];
    replyTo?: string;
    onProgress?: (sent: number, total: number) => void;
  }): Promise<GmailBulkSendResult> {
    const seen = new Set<string>();
    const cleanRecipients: Array<{ email: string; name?: string }> = [];
    for (const r of params.recipients) {
      const email = String(r.email || '').trim().toLowerCase();
      if (!isValidEmail(email) || seen.has(email)) continue;
      seen.add(email);
      cleanRecipients.push({ email, name: r.name });
    }

    if (cleanRecipients.length === 0) {
      return {
        ok: false,
        sentCount: 0,
        failedCount: 0,
        failed: [],
        sentEmails: [],
        error: 'Add at least one valid recipient email address.',
      };
    }

    const CHUNK_SIZE = 20;
    let totalSent = 0;
    const allSentEmails: string[] = [];
    const allFailed: Array<{ email: string; error: string }> = [];
    let lastError: string | undefined;

    for (let i = 0; i < cleanRecipients.length; i += CHUNK_SIZE) {
      const chunk = cleanRecipients.slice(i, i + CHUNK_SIZE);
      const res = await IntegrationsService.runGoogleAction('gmail-api', 'send_bulk', {
        recipients: chunk,
        subject: params.subject,
        body: params.body,
        htmlBody: params.htmlBody,
        attachments: params.attachments,
        replyTo: params.replyTo,
      });
      if (res.result) {
        totalSent += Number(res.result.sentCount || 0);
        if (Array.isArray(res.result.sentEmails)) allSentEmails.push(...res.result.sentEmails);
        if (Array.isArray(res.result.failed)) allFailed.push(...res.result.failed);
      } else if (!res.ok) {
        lastError = res.error || 'Could not send batch via Gmail.';
        for (const r of chunk) {
          allFailed.push({ email: r.email, error: lastError });
        }
      }
      params.onProgress?.(Math.min(i + chunk.length, cleanRecipients.length), cleanRecipients.length);
    }

    this.appendSentLog({
      type: params.type,
      subject: params.subject,
      recipientCount: cleanRecipients.length,
      sentCount: totalSent,
      failedCount: allFailed.length,
      previewRecipients: cleanRecipients.slice(0, 5).map((r) => r.email),
      errorSample: allFailed[0]?.error || lastError,
    });

    return {
      ok: totalSent > 0,
      sentCount: totalSent,
      failedCount: allFailed.length,
      failed: allFailed,
      sentEmails: allSentEmails,
      error: totalSent === 0 ? allFailed[0]?.error || lastError || 'Failed to send emails.' : undefined,
    };
  },
};
