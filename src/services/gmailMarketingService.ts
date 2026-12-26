import {
  BusinessProfile,
  Customer,
  InventoryProduct,
  Receipt,
  SocialAccountConnection,
} from '../types';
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

export type GmailSocialPlatform =
  | 'facebook'
  | 'instagram'
  | 'whatsapp'
  | 'tiktok'
  | 'youtube'
  | 'x'
  | 'linkedin'
  | 'telegram'
  | 'threads'
  | 'pinterest'
  | 'tumblr'
  | 'bluesky'
  | 'mastodon'
  | 'website';

export interface GmailSocialLink {
  id: string;
  platform: GmailSocialPlatform;
  label: string;
  url: string;
  enabled: boolean;
  source?: 'connected' | 'custom';
}

export const GMAIL_SOCIAL_PLATFORMS: Array<{
  id: GmailSocialPlatform;
  label: string;
  color: string;
  placeholder: string;
}> = [
  { id: 'facebook', label: 'Facebook', color: '#1877F2', placeholder: 'https://facebook.com/yourpage' },
  { id: 'instagram', label: 'Instagram', color: '#E1306C', placeholder: 'https://instagram.com/yourhandle' },
  { id: 'whatsapp', label: 'WhatsApp', color: '#16A34A', placeholder: 'https://wa.me/256700000000 or phone' },
  { id: 'tiktok', label: 'TikTok', color: '#111827', placeholder: 'https://tiktok.com/@yourhandle' },
  { id: 'youtube', label: 'YouTube', color: '#DC2626', placeholder: 'https://youtube.com/@yourchannel' },
  { id: 'x', label: 'X (Twitter)', color: '#0F172A', placeholder: 'https://x.com/yourhandle' },
  { id: 'linkedin', label: 'LinkedIn', color: '#0A66C2', placeholder: 'https://linkedin.com/company/yourbiz' },
  { id: 'telegram', label: 'Telegram', color: '#0088CC', placeholder: 'https://t.me/yourchannel' },
  { id: 'threads', label: 'Threads', color: '#111827', placeholder: 'https://threads.net/@yourhandle' },
  { id: 'pinterest', label: 'Pinterest', color: '#E60023', placeholder: 'https://pinterest.com/yourprofile' },
  { id: 'tumblr', label: 'Tumblr', color: '#35465C', placeholder: 'https://yourblog.tumblr.com' },
  { id: 'bluesky', label: 'Bluesky', color: '#0285FF', placeholder: 'https://bsky.app/profile/you.bsky.social' },
  { id: 'mastodon', label: 'Mastodon', color: '#6364FF', placeholder: 'https://mastodon.social/@you' },
  { id: 'website', label: 'Website', color: '#0E6A33', placeholder: 'https://yourbusiness.com' },
];

export interface GmailAttachmentPayload {
  filename: string;
  mimeType: string;
  contentBase64: string;
  contentId?: string;
}

export interface GmailBulkSendResult {
  ok: boolean;
  sentCount: number;
  failedCount: number;
  failed: Array<{ email: string; error: string }>;
  sentEmails: string[];
  error?: string;
}

export interface GmailEmailGroup {
  id: string;
  name: string;
  description?: string;
  color: string;
  createdAt: string;
}

export interface GmailEmailTemplate {
  id: string;
  name: string;
  category: 'offer' | 'weekend' | 'product' | 'reminder' | 'followup' | 'custom';
  subject: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  isBuiltIn?: boolean;
  updatedAt: string;
}

export type GmailScheduleFrequency = 'once' | 'daily' | 'weekend' | 'weekly' | 'monthly';

export interface GmailScheduledCampaign {
  id: string;
  name: string;
  enabled: boolean;
  frequency: GmailScheduleFrequency;
  timeOfDay: string; // "HH:mm"
  runDate?: string; // "YYYY-MM-DD" for 'once'
  dayOfWeek?: number; // 0 (Sun) - 6 (Sat) for 'weekly'
  dayOfMonth?: number; // 1 - 28 for 'monthly'
  weekendDays?: number[]; // e.g. [6] (Sat), [0] (Sun), or [6, 0]
  recipientMode: 'all' | 'group' | 'custom';
  targetGroup?: string;
  customEmails?: string;
  templateId?: string;
  subject: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  createdAt: string;
  lastRunAt?: string;
  lastRunKey?: string;
  lastRunSummary?: string;
  totalRuns: number;
  nextRunAt?: string | null;
}

export const GMAIL_GROUP_COLORS = [
  '#E11D48', // Rose
  '#0E6A33', // Emerald
  '#2563EB', // Blue
  '#7C3AED', // Violet
  '#D97706', // Amber
  '#0891B2', // Cyan
  '#475569', // Slate
];

export const BUILT_IN_EMAIL_TEMPLATES: GmailEmailTemplate[] = [
  {
    id: 'builtin-weekend-sale',
    name: 'Weekend Flash Sale',
    category: 'weekend',
    subject: 'Weekend Special! Save Big This Saturday & Sunday',
    body: 'Hello {name},\n\nThe weekend is here and we have a special treat waiting for you!\n\nVisit us this Saturday and Sunday to enjoy exclusive weekend discounts on our top-selling items while stocks last.\n\nWe look forward to serving you!',
    ctaLabel: 'See Weekend Deals',
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-special-offer',
    name: 'Special Offer / Discount',
    category: 'offer',
    subject: 'Exclusive Offer Just for You — Limited Time!',
    body: 'Hello {name},\n\nThank you for being a valued customer! As a special appreciation, enjoy an exclusive discount on your next order.\n\nOffer details:\n• Discount: 15% Off\n• Valid until: End of this week\n\nReply to this email or visit us to claim your offer today.',
    ctaLabel: 'Claim Offer',
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-new-arrival',
    name: 'New Arrival Announcement',
    category: 'product',
    subject: 'Just Arrived! Check Out What Is New in Store',
    body: 'Hello {name},\n\nWe have just stocked fresh new arrivals that we know you will love!\n\nBe among the first to explore our latest collection before the most popular picks sell out.',
    ctaLabel: 'View New Arrivals',
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-restock',
    name: 'Back in Stock Alert',
    category: 'product',
    subject: 'Good News! Your Favorites Are Back in Stock',
    body: 'Hello {name},\n\nGreat news — our best-selling items are officially back on the shelves!\n\nStock is limited, so order early or drop by today to reserve yours.',
    ctaLabel: 'Order Now',
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-payment-reminder',
    name: 'Friendly Payment Reminder',
    category: 'reminder',
    subject: 'Friendly Reminder: Upcoming Balance Due',
    body: 'Hello {name},\n\nThis is a polite reminder regarding your open invoice balance with us.\n\nIf you have already made payment, please accept our thanks and disregard this note. Otherwise, feel free to reach out if you need another copy of your invoice or payment details.',
    ctaLabel: 'View Details',
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-thank-you',
    name: 'Thank You & Follow-Up',
    category: 'followup',
    subject: 'Thank You for Choosing Us!',
    body: 'Hello {name},\n\nThank you so much for your recent purchase and continued support! We truly appreciate having you as a customer.\n\nIf there is anything we can help you with or any item you are looking for next, simply reply to this email anytime.',
    ctaLabel: 'Visit Us Again',
    isBuiltIn: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const CONTACTS_STORAGE_KEY = 'briivu_gmail_contacts_v1';
const SENT_LOG_STORAGE_KEY = 'briivu_gmail_sent_log_v1';
const SOCIAL_LINKS_STORAGE_KEY = 'briivu_gmail_social_links_v1';
const GROUPS_STORAGE_KEY = 'briivu_gmail_groups_v1';
const TEMPLATES_STORAGE_KEY = 'briivu_gmail_templates_v1';
const SCHEDULES_STORAGE_KEY = 'briivu_gmail_schedules_v1';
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

function safeImageSrc(src?: string): string | null {
  const clean = String(src || '').trim();
  if (!clean) return null;
  if (/^cid:[a-zA-Z0-9._@-]+$/i.test(clean)) return clean;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(clean)) return clean;
  return safeHref(clean);
}

export function normalizeSocialUrl(platform: GmailSocialPlatform, raw: string): string | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  if (platform === 'whatsapp') {
    const digits = clean.replace(/[^\d]/g, '');
    if (digits.length >= 7) return `https://wa.me/${digits}`;
  }
  const handle = clean.replace(/^@/, '').trim();
  if (!handle) return null;
  if (!clean.includes('.') && /^[a-zA-Z0-9._-]+$/.test(handle)) {
    switch (platform) {
      case 'facebook':
        return `https://facebook.com/${handle}`;
      case 'instagram':
        return `https://instagram.com/${handle}`;
      case 'tiktok':
        return `https://tiktok.com/@${handle}`;
      case 'youtube':
        return `https://youtube.com/@${handle}`;
      case 'x':
        return `https://x.com/${handle}`;
      case 'linkedin':
        return `https://linkedin.com/in/${handle}`;
      case 'telegram':
        return `https://t.me/${handle}`;
      case 'threads':
        return `https://threads.net/@${handle}`;
      case 'pinterest':
        return `https://pinterest.com/${handle}`;
      case 'tumblr':
        return `https://${handle}.tumblr.com`;
      case 'bluesky':
        return `https://bsky.app/profile/${handle.includes('.') ? handle : `${handle}.bsky.social`}`;
      case 'mastodon':
        return `https://mastodon.social/@${handle}`;
      default:
        return safeHref(clean);
    }
  }
  if (platform === 'bluesky' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(handle)) {
    return `https://bsky.app/profile/${handle}`;
  }
  return safeHref(clean);
}

export function buildSocialLinkFromConnection(conn: SocialAccountConnection): {
  platform: GmailSocialPlatform;
  label: string;
  url: string | null;
  displayHandle: string;
} {
  const platform = conn.platform as GmailSocialPlatform;
  const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === platform);
  const label = meta?.label || conn.platform;
  const rawHandle = String(conn.handle || '').trim();
  const cleanHandle = rawHandle.replace(/^@/, '').trim();
  const rawAccount = String(conn.accountName || '').trim();
  const rawId = String(conn.pageOrChannelId || conn.externalAccountId || '').trim();
  const rawRecipient = String(conn.defaultRecipient || '').trim();
  const displayHandle = rawHandle || rawAccount || rawRecipient || rawId || label;

  let url: string | null = null;

  if (platform === 'whatsapp') {
    const digits = (rawRecipient || rawHandle || rawId).replace(/[^\d]/g, '');
    if (digits.length >= 7) url = `https://wa.me/${digits}`;
  } else if (platform === 'bluesky') {
    if (cleanHandle) url = normalizeSocialUrl('bluesky', cleanHandle);
    else if (rawAccount.includes('.')) url = `https://bsky.app/profile/${rawAccount}`;
  } else if (platform === 'mastodon') {
    const base = safeHref(conn.instanceUrl);
    if (base && cleanHandle) {
      url = `${base.replace(/\/+$/, '')}/@${cleanHandle.split('@')[0]}`;
    } else if (rawHandle.includes('@') && rawHandle.includes('.')) {
      const parts = rawHandle.replace(/^@/, '').split('@');
      if (parts.length === 2 && parts[0] && parts[1]) {
        url = `https://${parts[1]}/@${parts[0]}`;
      }
    }
  } else if (platform === 'youtube') {
    if (cleanHandle) url = normalizeSocialUrl('youtube', cleanHandle);
    else if (/^UC[\w-]{10,}$/.test(rawId)) url = `https://youtube.com/channel/${rawId}`;
  } else if (platform === 'facebook') {
    if (cleanHandle && !/^\d+$/.test(cleanHandle)) {
      url = normalizeSocialUrl('facebook', cleanHandle);
    } else if (/^\d{5,}$/.test(rawId)) {
      url = `https://facebook.com/profile.php?id=${rawId}`;
    } else if (rawHandle) {
      url = normalizeSocialUrl('facebook', rawHandle);
    }
  } else if (platform === 'telegram') {
    // Only use non-numeric public usernames
    if (cleanHandle && !/^-?\d+$/.test(cleanHandle)) {
      url = normalizeSocialUrl('telegram', cleanHandle);
    }
  } else if (cleanHandle && !/^\d+$/.test(cleanHandle)) {
    url = normalizeSocialUrl(platform, cleanHandle);
  } else if (rawHandle && /^https?:\/\//i.test(rawHandle)) {
    url = rawHandle;
  }

  return { platform, label, url, displayHandle };
}

export async function compressImageFileForEmail(
  file: File
): Promise<{ filename: string; mimeType: string; contentBase64: string; dataUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick an image smaller than 12 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  // Resize/compress on canvas for fast, reliable email delivery
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = rawDataUrl;
  });

  const maxWidth = 960;
  let width = img.naturalWidth || img.width || 600;
  let height = img.naturalHeight || img.height || 400;
  if (width > maxWidth) {
    height = Math.max(1, Math.round((height * maxWidth) / width));
    width = maxWidth;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not prepare image for email.');
  }
  // White backdrop prevents transparent PNGs turning black in JPEG
  const keepPng = file.type === 'image/png' && file.size < 450 * 1024;
  if (!keepPng) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  const outMime = keepPng ? 'image/png' : 'image/jpeg';
  let outDataUrl = canvas.toDataURL(outMime, keepPng ? undefined : 0.82);
  if (outDataUrl.length > 1_900_000 && !keepPng) {
    outDataUrl = canvas.toDataURL('image/jpeg', 0.65);
  }
  const base64 = outDataUrl.replace(/^data:[^;]+;base64,/, '');
  const baseName = (file.name || 'image').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60) || 'image';
  const ext = outMime === 'image/png' ? 'png' : 'jpg';

  return {
    filename: `${baseName}.${ext}`,
    mimeType: outMime,
    contentBase64: base64,
    dataUrl: outDataUrl,
  };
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

function readSavedSocialLinksSafe(): GmailSocialLink[] {
  try {
    const raw = localStorage.getItem(SOCIAL_LINKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((l) => l && l.platform && l.url && l.enabled !== false);
  } catch {
    return [];
  }
}

function buildSocialFooterHtml(links?: GmailSocialLink[]): string {
  const active = (links ?? readSavedSocialLinksSafe()).filter((l) => l.enabled && safeHref(l.url));
  if (active.length === 0) return '';

  const chips = active
    .map((l) => {
      const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === l.platform);
      const href = safeHref(l.url)!;
      const color = meta?.color || '#334155';
      const text = escapeHtml(l.label || meta?.label || l.platform);
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:3px 4px;padding:6px 12px;border-radius:999px;background:${escapeHtml(color)};color:#ffffff;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.01em;">${text}</a>`;
    })
    .join('');

  return `<div style="margin-top:12px;padding-top:12px;border-top:1px solid #e2e8f0;">
    <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#94a3b8;margin-bottom:6px;">Connect with us</div>
    <div style="text-align:center;line-height:1.8;">${chips}</div>
  </div>`;
}

function buildSocialFooterText(links?: GmailSocialLink[]): string {
  const active = (links ?? readSavedSocialLinksSafe()).filter((l) => l.enabled && safeHref(l.url));
  if (active.length === 0) return '';
  return [
    '',
    'Connect with us:',
    ...active.map((l) => `${l.label}: ${safeHref(l.url)}`),
  ].join('\n');
}

function wrapBrandedEmailHtml(
  business: BusinessProfile,
  title: string,
  innerHtml: string,
  accentHex = '#0E6A33',
  socialLinks?: GmailSocialLink[],
  senderEmail?: string
): string {
  const bName = escapeHtml(business.name || 'Briivu Business');
  const displayEmail = (senderEmail || '').trim();
  const footerMeta = [business.phone, displayEmail, business.address]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');
  const socialFooterHtml = buildSocialFooterHtml(socialLinks);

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
              <div style="font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#FCD34D;">${bName}</div>
              <div style="font-size:20px;font-weight:800;margin-top:4px;line-height:1.3;color:#ffffff;">${escapeHtml(title)}</div>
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
              ${socialFooterHtml}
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
  socialLinks?: GmailSocialLink[];
  senderEmail?: string;
}): { subject: string; text: string; html: string } {
  const safeImg = safeImageSrc(params.imageUrl);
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
  const socialText = buildSocialFooterText(params.socialLinks);
  if (socialText) textParts.push(socialText);

  return {
    subject: params.subject.trim() || `Update from ${params.business.name || 'Briivu'}`,
    text: textParts.join('\n'),
    html: wrapBrandedEmailHtml(
      params.business,
      params.subject || 'Update',
      `${imgHtml}${paragraphs}${btnHtml}`,
      '#0E6A33',
      params.socialLinks,
      params.senderEmail
    ),
  };
}

export function buildProductEmailContent(params: {
  business: BusinessProfile;
  currency: string;
  products: InventoryProduct[];
  updateType: 'new' | 'discount' | 'restock' | 'update';
  customNote?: string;
  storeUrl?: string;
  senderEmail?: string;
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
  const socialText = buildSocialFooterText();
  if (socialText) textLines.push(socialText);

  return {
    subject,
    text: textLines.join('\n'),
    html: wrapBrandedEmailHtml(
      params.business,
      badgeLabel,
      `${noteHtml}${cardsHtml}${storeBtn}`,
      '#0E6A33',
      undefined,
      params.senderEmail
    ),
  };
}

export function buildDocumentEmailContent(params: {
  business: BusinessProfile;
  receipt: Receipt;
  customNote?: string;
  senderEmail?: string;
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
  const socialText = buildSocialFooterText();
  if (socialText) textLines.push(socialText);

  return {
    docLabel,
    subject,
    text: textLines.join('\n'),
    html: wrapBrandedEmailHtml(
      business,
      `${docLabel} #${docNum}`,
      `${intro}${metaHtml}${itemsTable}${totalsHtml}${extraHtml}`,
      accent,
      undefined,
      params.senderEmail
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
  senderEmail?: string;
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
    senderEmail: params.senderEmail,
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

  loadSocialLinks(): GmailSocialLink[] {
    try {
      const raw = localStorage.getItem(SOCIAL_LINKS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((l) => l && l.id && l.platform && l.url)
        : [];
    } catch {
      return [];
    }
  },

  saveSocialLinks(links: GmailSocialLink[]): void {
    try {
      localStorage.setItem(SOCIAL_LINKS_STORAGE_KEY, JSON.stringify(links));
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

  // --- EMAIL GROUPS ---
  loadGroups(): GmailEmailGroup[] {
    try {
      const raw = localStorage.getItem(GROUPS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((g) => g && g.id && typeof g.name === 'string' && g.name.trim())
        : [];
    } catch {
      return [];
    }
  },

  saveGroups(groups: GmailEmailGroup[]): void {
    try {
      localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(groups));
    } catch {
      // Ignore storage quota errors
    }
  },

  upsertGroup(input: { id?: string; name: string; description?: string; color?: string }): {
    groups: GmailEmailGroup[];
    contacts: GmailContact[];
    error?: string;
  } {
    const cleanName = input.name.trim();
    if (!cleanName) {
      return { groups: this.loadGroups(), contacts: this.loadContacts(), error: 'Group name is required.' };
    }
    const existing = this.loadGroups();
    let contacts = this.loadContacts();

    if (input.id) {
      const target = existing.find((g) => g.id === input.id);
      if (!target) {
        return { groups: existing, contacts, error: 'Group not found.' };
      }
      if (existing.some((g) => g.id !== input.id && g.name.toLowerCase() === cleanName.toLowerCase())) {
        return { groups: existing, contacts, error: 'Another group already uses that name.' };
      }
      const oldName = target.name;
      const nextGroups = existing.map((g) =>
        g.id === input.id
          ? {
              ...g,
              name: cleanName,
              description: input.description?.trim() || undefined,
              color: input.color || g.color,
            }
          : g
      );
      this.saveGroups(nextGroups);
      if (oldName !== cleanName) {
        contacts = contacts.map((c) => ((c.group || 'General') === oldName ? { ...c, group: cleanName } : c));
        this.saveContacts(contacts);
        const schedules = this.loadSchedules().map((s) =>
          s.targetGroup === oldName ? { ...s, targetGroup: cleanName } : s
        );
        this.saveSchedules(schedules);
      }
      return { groups: nextGroups, contacts };
    }

    if (
      cleanName.toLowerCase() === 'general' ||
      existing.some((g) => g.name.toLowerCase() === cleanName.toLowerCase())
    ) {
      return { groups: existing, contacts, error: 'A group with that name already exists.' };
    }

    const nextGroups: GmailEmailGroup[] = [
      ...existing,
      {
        id: makeId('gmg'),
        name: cleanName,
        description: input.description?.trim() || undefined,
        color: input.color || GMAIL_GROUP_COLORS[existing.length % GMAIL_GROUP_COLORS.length],
        createdAt: new Date().toISOString(),
      },
    ];
    this.saveGroups(nextGroups);
    return { groups: nextGroups, contacts };
  },

  deleteGroup(id: string): { groups: GmailEmailGroup[]; contacts: GmailContact[] } {
    const existing = this.loadGroups();
    const target = existing.find((g) => g.id === id);
    const nextGroups = existing.filter((g) => g.id !== id);
    this.saveGroups(nextGroups);

    let contacts = this.loadContacts();
    if (target) {
      contacts = contacts.map((c) =>
        (c.group || 'General') === target.name ? { ...c, group: 'General' } : c
      );
      this.saveContacts(contacts);
    }
    return { groups: nextGroups, contacts };
  },

  assignContactsToGroup(contactIds: string[], groupName: string): GmailContact[] {
    const idSet = new Set(contactIds);
    const cleanGroup = groupName.trim() || 'General';
    const next = this.loadContacts().map((c) => (idSet.has(c.id) ? { ...c, group: cleanGroup } : c));
    this.saveContacts(next);
    return next;
  },

  // --- EMAIL TEMPLATES ---
  loadTemplates(): GmailEmailTemplate[] {
    try {
      const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((t) => t && t.id && typeof t.name === 'string' && typeof t.subject === 'string')
        : [];
    } catch {
      return [];
    }
  },

  saveTemplates(templates: GmailEmailTemplate[]): void {
    try {
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(templates));
    } catch {
      // Ignore storage quota errors
    }
  },

  getEffectiveTemplates(saved?: GmailEmailTemplate[]): {
    customTemplates: GmailEmailTemplate[];
    starterTemplates: GmailEmailTemplate[];
    allTemplates: GmailEmailTemplate[];
    editedBuiltInIds: Set<string>;
  } {
    const list = saved ?? this.loadTemplates();
    const overrideById = new Map<string, GmailEmailTemplate>();
    const customTemplates: GmailEmailTemplate[] = [];
    for (const t of list) {
      if (t.id.startsWith('builtin-')) {
        overrideById.set(t.id, t);
      } else {
        customTemplates.push(t);
      }
    }
    const editedBuiltInIds = new Set<string>(overrideById.keys());
    const starterTemplates = BUILT_IN_EMAIL_TEMPLATES.map((b) => overrideById.get(b.id) || b);
    return {
      customTemplates,
      starterTemplates,
      allTemplates: [...customTemplates, ...starterTemplates],
      editedBuiltInIds,
    };
  },

  upsertTemplate(input: Omit<GmailEmailTemplate, 'id' | 'updatedAt' | 'isBuiltIn'> & { id?: string }): GmailEmailTemplate[] {
    const existing = this.loadTemplates();
    const nowIso = new Date().toISOString();
    if (input.id) {
      const isBuiltIn = input.id.startsWith('builtin-');
      const idx = existing.findIndex((t) => t.id === input.id);
      const updatedRecord: GmailEmailTemplate = {
        id: input.id,
        name: input.name.trim(),
        category: input.category,
        subject: input.subject.trim(),
        body: input.body,
        imageUrl: input.imageUrl?.trim() || undefined,
        ctaLabel: input.ctaLabel?.trim() || undefined,
        ctaUrl: input.ctaUrl?.trim() || undefined,
        isBuiltIn,
        updatedAt: nowIso,
      };
      const next =
        idx >= 0
          ? existing.map((t) => (t.id === input.id ? updatedRecord : t))
          : [updatedRecord, ...existing];
      this.saveTemplates(next);
      return next;
    }

    const next: GmailEmailTemplate[] = [
      {
        id: makeId('gmt'),
        name: input.name.trim(),
        category: input.category,
        subject: input.subject.trim(),
        body: input.body,
        imageUrl: input.imageUrl?.trim() || undefined,
        ctaLabel: input.ctaLabel?.trim() || undefined,
        ctaUrl: input.ctaUrl?.trim() || undefined,
        isBuiltIn: false,
        updatedAt: nowIso,
      },
      ...existing,
    ];
    this.saveTemplates(next);
    return next;
  },

  deleteTemplate(id: string): GmailEmailTemplate[] {
    const next = this.loadTemplates().filter((t) => t.id !== id);
    this.saveTemplates(next);
    return next;
  },

  // --- SCHEDULED & AUTOMATIC EMAILS ---
  loadSchedules(): GmailScheduledCampaign[] {
    try {
      const raw = localStorage.getItem(SCHEDULES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((s) => s && s.id && typeof s.name === 'string' && typeof s.subject === 'string')
        : [];
    } catch {
      return [];
    }
  },

  saveSchedules(schedules: GmailScheduledCampaign[]): void {
    try {
      localStorage.setItem(SCHEDULES_STORAGE_KEY, JSON.stringify(schedules));
    } catch {
      // Ignore storage quota errors
    }
  },

  upsertSchedule(
    input: Omit<GmailScheduledCampaign, 'id' | 'createdAt' | 'totalRuns' | 'nextRunAt'> & {
      id?: string;
    }
  ): GmailScheduledCampaign[] {
    const existing = this.loadSchedules();
    const nowIso = new Date().toISOString();

    if (input.id) {
      const next = existing.map((s) => {
        if (s.id !== input.id) return s;
        const merged: GmailScheduledCampaign = {
          ...s,
          ...input,
          id: s.id,
          createdAt: s.createdAt,
          totalRuns: s.totalRuns || 0,
        };
        merged.nextRunAt = merged.enabled ? computeNextRunAt(merged) : null;
        return merged;
      });
      this.saveSchedules(next);
      return next;
    }

    const created: GmailScheduledCampaign = {
      ...input,
      id: makeId('gms'),
      createdAt: nowIso,
      totalRuns: 0,
    };
    created.nextRunAt = created.enabled ? computeNextRunAt(created) : null;
    const next = [created, ...existing];
    this.saveSchedules(next);
    return next;
  },

  deleteSchedule(id: string): GmailScheduledCampaign[] {
    const next = this.loadSchedules().filter((s) => s.id !== id);
    this.saveSchedules(next);
    return next;
  },

  async runSingleSchedule(
    schedule: GmailScheduledCampaign,
    business: BusinessProfile,
    replyTo?: string,
    onProgress?: (sent: number, total: number) => void
  ): Promise<GmailBulkSendResult> {
    const contacts = this.loadContacts();
    const recipients = resolveScheduleRecipients(schedule, contacts);
    if (recipients.length === 0) {
      return {
        ok: false,
        sentCount: 0,
        failedCount: 0,
        failed: [],
        sentEmails: [],
        error: 'No valid recipients found for this scheduled email.',
      };
    }

    const built = buildCustomEmailContent({
      business,
      subject: schedule.subject,
      body: schedule.body,
      imageUrl: schedule.imageUrl || undefined,
      ctaLabel: schedule.ctaLabel || undefined,
      ctaUrl: schedule.ctaUrl || undefined,
      senderEmail: replyTo || undefined,
    });

    const res = await this.sendBulkWithProgress({
      type: 'bulk',
      recipients,
      subject: built.subject,
      body: built.text,
      htmlBody: built.html,
      replyTo: replyTo || undefined,
      onProgress,
    });

    const now = new Date();
    const occKey = getOccurrenceKey(schedule, now);
    const updated = this.loadSchedules().map((s) => {
      if (s.id !== schedule.id) return s;
      const isOnce = s.frequency === 'once';
      const next: GmailScheduledCampaign = {
        ...s,
        enabled: isOnce && res.ok ? false : s.enabled,
        lastRunAt: now.toISOString(),
        lastRunKey: occKey,
        totalRuns: (s.totalRuns || 0) + (res.ok ? 1 : 0),
        lastRunSummary: res.ok
          ? `Sent ${res.sentCount}/${recipients.length}${res.failedCount ? ` (${res.failedCount} failed)` : ''}`
          : res.error || 'Send failed',
      };
      next.nextRunAt = next.enabled ? computeNextRunAt(next, new Date(now.getTime() + 60_000)) : null;
      return next;
    });
    this.saveSchedules(updated);
    return res;
  },

  async runDueSchedules(
    business: BusinessProfile,
    replyTo?: string
  ): Promise<{ ranCount: number; sentEmailsCount: number; schedules: GmailScheduledCampaign[] }> {
    const schedules = this.loadSchedules();
    const now = new Date();
    const due = schedules.filter((s) => isScheduleDue(s, now));
    if (due.length === 0) {
      return { ranCount: 0, sentEmailsCount: 0, schedules };
    }

    let ranCount = 0;
    let sentEmailsCount = 0;
    for (const s of due) {
      const res = await this.runSingleSchedule(s, business, replyTo);
      ranCount += 1;
      sentEmailsCount += res.sentCount;
    }
    return { ranCount, sentEmailsCount, schedules: this.loadSchedules() };
  },
};

// --- SCHEDULE RECURRENCE HELPERS ---

function parseTimeOfDay(timeOfDay: string): { hour: number; minute: number } {
  const m = String(timeOfDay || '09:00').match(/^(\d{1,2}):(\d{2})$/);
  const hour = m ? Math.min(23, Math.max(0, Number(m[1]))) : 9;
  const minute = m ? Math.min(59, Math.max(0, Number(m[2]))) : 0;
  return { hour, minute };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getOccurrenceKey(schedule: GmailScheduledCampaign, date = new Date()): string {
  const dayKey = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  if (schedule.frequency === 'once') {
    return `once:${schedule.runDate || dayKey}:${schedule.timeOfDay}`;
  }
  if (schedule.frequency === 'monthly') {
    return `monthly:${date.getFullYear()}-${pad2(date.getMonth() + 1)}:${schedule.timeOfDay}`;
  }
  return `${schedule.frequency}:${dayKey}:${schedule.timeOfDay}`;
}

export function computeNextRunAt(
  schedule: GmailScheduledCampaign,
  fromDate = new Date()
): string | null {
  if (!schedule.enabled) return null;
  const { hour, minute } = parseTimeOfDay(schedule.timeOfDay);

  if (schedule.frequency === 'once') {
    if (!schedule.runDate) return null;
    const parts = schedule.runDate.split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
    const dt = new Date(parts[0], parts[1] - 1, parts[2], hour, minute, 0, 0);
    return dt.toISOString();
  }

  const candidate = new Date(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    fromDate.getDate(),
    hour,
    minute,
    0,
    0
  );

  if (schedule.frequency === 'daily') {
    if (candidate <= fromDate) candidate.setDate(candidate.getDate() + 1);
    return candidate.toISOString();
  }

  if (schedule.frequency === 'weekend') {
    const days = schedule.weekendDays && schedule.weekendDays.length > 0 ? schedule.weekendDays : [6, 0];
    for (let offset = 0; offset <= 8; offset++) {
      const check = new Date(candidate.getTime());
      check.setDate(candidate.getDate() + offset);
      if (days.includes(check.getDay()) && check > fromDate) {
        return check.toISOString();
      }
    }
    return candidate.toISOString();
  }

  if (schedule.frequency === 'weekly') {
    const targetDay = typeof schedule.dayOfWeek === 'number' ? schedule.dayOfWeek : 5;
    for (let offset = 0; offset <= 8; offset++) {
      const check = new Date(candidate.getTime());
      check.setDate(candidate.getDate() + offset);
      if (check.getDay() === targetDay && check > fromDate) {
        return check.toISOString();
      }
    }
    return candidate.toISOString();
  }

  // Monthly
  const dom = Math.min(28, Math.max(1, Number(schedule.dayOfMonth || 1)));
  candidate.setDate(dom);
  if (candidate <= fromDate) {
    candidate.setMonth(candidate.getMonth() + 1);
    candidate.setDate(dom);
  }
  return candidate.toISOString();
}

export function isScheduleDue(schedule: GmailScheduledCampaign, now = new Date()): boolean {
  if (!schedule.enabled) return false;
  const occKey = getOccurrenceKey(schedule, now);
  if (schedule.lastRunKey === occKey) return false;

  const { hour, minute } = parseTimeOfDay(schedule.timeOfDay);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = hour * 60 + minute;

  if (schedule.frequency === 'once') {
    if (!schedule.runDate) return false;
    const parts = schedule.runDate.split('-').map(Number);
    if (parts.length !== 3) return false;
    const dueTime = new Date(parts[0], parts[1] - 1, parts[2], hour, minute, 0, 0);
    return now >= dueTime;
  }

  if (schedule.frequency === 'daily') {
    return nowMinutes >= targetMinutes;
  }

  if (schedule.frequency === 'weekend') {
    const days = schedule.weekendDays && schedule.weekendDays.length > 0 ? schedule.weekendDays : [6, 0];
    return days.includes(now.getDay()) && nowMinutes >= targetMinutes;
  }

  if (schedule.frequency === 'weekly') {
    const targetDay = typeof schedule.dayOfWeek === 'number' ? schedule.dayOfWeek : 5;
    return now.getDay() === targetDay && nowMinutes >= targetMinutes;
  }

  const dom = Math.min(28, Math.max(1, Number(schedule.dayOfMonth || 1)));
  return now.getDate() === dom && nowMinutes >= targetMinutes;
}

export function describeSchedule(schedule: GmailScheduledCampaign): string {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const time = schedule.timeOfDay || '09:00';
  if (schedule.frequency === 'once') {
    return `Once on ${schedule.runDate || 'TBD'} at ${time}`;
  }
  if (schedule.frequency === 'daily') {
    return `Every day at ${time}`;
  }
  if (schedule.frequency === 'weekend') {
    const days = (schedule.weekendDays?.length ? schedule.weekendDays : [6, 0])
      .map((d) => dayNames[d])
      .join(' & ');
    return `Every weekend (${days}) at ${time}`;
  }
  if (schedule.frequency === 'weekly') {
    const d = typeof schedule.dayOfWeek === 'number' ? schedule.dayOfWeek : 5;
    return `Every ${dayNames[d]} at ${time}`;
  }
  return `Monthly on day ${schedule.dayOfMonth || 1} at ${time}`;
}

export function resolveScheduleRecipients(
  schedule: GmailScheduledCampaign,
  contacts: GmailContact[]
): Array<{ email: string; name?: string }> {
  const map = new Map<string, { email: string; name?: string }>();
  const add = (email: string, name?: string) => {
    const clean = email.trim().toLowerCase();
    if (!isValidEmail(clean) || map.has(clean)) return;
    map.set(clean, { email: clean, name });
  };
  if (schedule.recipientMode === 'all') {
    contacts.forEach((c) => add(c.email, c.name));
  } else if (schedule.recipientMode === 'group') {
    const grp = schedule.targetGroup || 'General';
    contacts.filter((c) => (c.group || 'General') === grp).forEach((c) => add(c.email, c.name));
  } else if (schedule.customEmails) {
    parseBulkEmails(schedule.customEmails).valid.forEach((p) => add(p.email, p.name));
  }
  return Array.from(map.values());
}
