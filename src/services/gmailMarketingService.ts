import {
  BusinessProfile,
  Customer,
  InventoryProduct,
  Receipt,
  SocialAccountConnection,
} from '../types';
import { IntegrationsService } from './integrationsService';
import { StorageService } from './storage';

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
  | 'newsletter'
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
  /** Optional snapshot fields so sent emails can be previewed, duplicated, or resent */
  recipients?: Array<{ email: string; name?: string }>;
  bodyText?: string;
  rawBody?: string;
  htmlBody?: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  sectionBgColor?: string;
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
  sizeBytes?: number;
}

export const GMAIL_MAX_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export function estimateAttachmentBytes(att: GmailAttachmentPayload): number {
  if (typeof att.sizeBytes === 'number' && att.sizeBytes >= 0) return att.sizeBytes;
  const b64 = String(att.contentBase64 || '').replace(/=+$/, '');
  return Math.floor((b64.length * 3) / 4);
}

export function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface GmailBulkSendResult {
  ok: boolean;
  sentCount: number;
  failedCount: number;
  failed: Array<{ email: string; error: string }>;
  sentEmails: string[];
  skippedUnsubscribed?: string[];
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
  sectionBgColor?: string;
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
const NEWSLETTERS_STORAGE_KEY = 'briivu_gmail_newsletters_v1';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getScopedGmailKey(baseKey: string): string {
  try {
    const raw = localStorage.getItem('brivu_active_branch_id_v1');
    const parsed = raw ? JSON.parse(raw) : 'main';
    const branchId = typeof parsed === 'string' && parsed.trim() ? parsed.trim() : 'main';
    return branchId === 'main' || branchId === 'all' ? baseKey : `${baseKey}__branch_${branchId}`;
  } catch {
    return baseKey;
  }
}

export type NewsletterBlockType = 'section' | 'highlight' | 'grid' | 'cta' | 'divider';
export type NewsletterHeaderStyle = 'banner' | 'minimal' | 'dark';

export interface NewsletterGridItem {
  id: string;
  title: string;
  description: string;
  linkLabel?: string;
  linkUrl?: string;
}

export interface NewsletterBlock {
  id: string;
  type: NewsletterBlockType;
  heading?: string;
  body?: string;
  imageUrl?: string;
  badge?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  backgroundColor?: string;
  items?: NewsletterGridItem[];
}

export interface GmailNewsletter {
  id: string;
  name: string;
  subject: string;
  preheader?: string;
  themeColor: string;
  headerStyle: NewsletterHeaderStyle;
  headline: string;
  intro: string;
  introBackgroundColor?: string;
  heroImageUrl?: string;
  blocks: NewsletterBlock[];
  status: 'draft' | 'sent';
  lastSentAt?: string;
  updatedAt: string;
}

export const NEWSLETTER_THEME_COLORS = [
  { id: 'emerald', label: 'Forest Green', hex: '#0E6A33' },
  { id: 'blue', label: 'Royal Blue', hex: '#1D4ED8' },
  { id: 'rose', label: 'Crimson Rose', hex: '#E11D48' },
  { id: 'navy', label: 'Midnight Navy', hex: '#0F172A' },
  { id: 'amber', label: 'Warm Amber', hex: '#B45309' },
  { id: 'violet', label: 'Deep Purple', hex: '#6D28D9' },
];

export interface NewsletterStarterLayout {
  layoutId: string;
  name: string;
  category: string;
  description: string;
  subject: string;
  preheader: string;
  themeColor: string;
  headerStyle: NewsletterHeaderStyle;
  headline: string;
  intro: string;
  blocks: NewsletterBlock[];
}

export const BUILT_IN_NEWSLETTER_LAYOUTS: NewsletterStarterLayout[] = [
  {
    layoutId: 'nl-monthly-digest',
    name: 'Monthly Business Digest',
    category: 'Editorial Digest',
    description: 'Headline banner, intro, two full story sections, a key highlight callout, and action button.',
    subject: 'Monthly Update: News, Highlights & What Is New',
    preheader: 'Catch up on this month’s top stories, updates, and upcoming offers.',
    themeColor: '#0E6A33',
    headerStyle: 'banner',
    headline: 'This Month With Us',
    intro: 'Hello {name},\n\nHere is a quick look at what we have been working on, our latest arrivals, and what is coming up next.',
    blocks: [
      {
        id: 'sec-1',
        type: 'section',
        heading: '1. Featured Update & New Highlights',
        body: 'Share your main news or story here. Tell customers what has changed, what just launched, or how you can help them this month.',
        buttonLabel: 'Read More',
        buttonUrl: '',
      },
      {
        id: 'sec-2',
        type: 'section',
        heading: '2. Customer Tips & Community Spotlight',
        body: 'Add a second topic—such as helpful advice, behind-the-scenes progress, or a customer favorite worth checking out.',
      },
      {
        id: 'sec-3',
        type: 'highlight',
        badge: 'MEMBER PERK',
        heading: 'Special Note for Newsletter Subscribers',
        body: 'Reply to this email or mention this newsletter on your next visit for priority assistance and exclusive savings.',
      },
    ],
  },
  {
    layoutId: 'nl-weekly-roundup',
    name: 'Weekly Highlights & Links',
    category: 'Quick Roundup',
    description: 'Clean minimal header with a multi-item highlights grid and closing announcement.',
    subject: 'Weekly Roundup: 3 Things Worth Checking Out',
    preheader: 'Your fast weekly summary of deals, tips, and fresh stock.',
    themeColor: '#1D4ED8',
    headerStyle: 'minimal',
    headline: 'Weekly Business Roundup',
    intro: 'Hello {name},\n\nA fast, easy-to-scan digest of our top picks and updates for the week ahead.',
    blocks: [
      {
        id: 'sec-grid-1',
        type: 'grid',
        heading: 'This Week’s Top Highlights',
        items: [
          {
            id: 'item-1',
            title: 'Fresh Arrivals Now Ready',
            description: 'Explore newly restocked items available in store and online today.',
            linkLabel: 'View New Stock',
            linkUrl: '',
          },
          {
            id: 'item-2',
            title: 'Weekend Hours & Support',
            description: 'Open all weekend with fast delivery and WhatsApp order support.',
            linkLabel: 'Contact Us',
            linkUrl: '',
          },
          {
            id: 'item-3',
            title: 'Quick Tip for Customers',
            description: 'Order early in the week to lock in priority dispatch on popular bundles.',
          },
        ],
      },
      {
        id: 'sec-cta-1',
        type: 'cta',
        buttonLabel: 'Browse All Updates',
        buttonUrl: '',
      },
    ],
  },
  {
    layoutId: 'nl-product-spotlight',
    name: 'Product & Store Spotlight',
    category: 'Catalog Feature',
    description: 'Bold dark header, spotlight section, two-item showcase, and promo callout.',
    subject: 'Spotlight Edition: Customer Favorites & New Releases',
    preheader: 'Take a closer look at this season’s standout picks.',
    themeColor: '#0F172A',
    headerStyle: 'dark',
    headline: 'Product & Store Spotlight',
    intro: 'Hello {name},\n\nWe hand-picked the standout products and services our customers have been loving most.',
    blocks: [
      {
        id: 'sec-spot-1',
        type: 'section',
        heading: 'Featured Release of the Week',
        body: 'Describe your hero product, service upgrade, or seasonal package and why customers love it.',
        buttonLabel: 'Order Now',
        buttonUrl: '',
      },
      {
        id: 'sec-spot-2',
        type: 'highlight',
        badge: 'LIMITED OFFER',
        heading: 'Save When You Bundle',
        body: 'Combine any two featured items before Sunday to unlock bonus savings.',
      },
    ],
  },
  {
    layoutId: 'nl-event-announcement',
    name: 'Event & Announcement Edition',
    category: 'Events & News',
    description: 'High-impact rose banner for events, launches, school notices, or community announcements.',
    subject: 'Important Announcement & Upcoming Dates',
    preheader: 'Save the date and see everything you need to know.',
    themeColor: '#E11D48',
    headerStyle: 'banner',
    headline: 'Big News & Upcoming Dates',
    intro: 'Hello {name},\n\nWe are excited to invite you and share important details about what is coming up next.',
    blocks: [
      {
        id: 'sec-ev-1',
        type: 'highlight',
        badge: 'SAVE THE DATE',
        heading: 'When & Where',
        body: 'Date: This Saturday at 10:00 AM\nLocation: Main Store / Online\nEntry: Open to all registered customers & subscribers.',
      },
      {
        id: 'sec-ev-2',
        type: 'section',
        heading: 'What to Expect',
        body: 'Walk readers through the schedule, special guests, offers, or key takeaways from your announcement.',
        buttonLabel: 'Confirm Your Spot',
        buttonUrl: '',
      },
    ],
  },
  {
    layoutId: 'nl-blank',
    name: 'Blank Newsletter',
    category: 'Custom',
    description: 'Clean blank canvas with a headline and one starter section you can customize freely.',
    subject: '',
    preheader: '',
    themeColor: '#0E6A33',
    headerStyle: 'banner',
    headline: 'Newsletter Title',
    intro: 'Hello {name},\n\nWrite your opening paragraph here.',
    blocks: [
      {
        id: 'sec-blank-1',
        type: 'section',
        heading: 'Section 1',
        body: 'Write your first section here.',
      },
    ],
  },
];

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

const RICH_HTML_TAG_RE = /<\/?(?:b|strong|i|em|u|h2|h3|h4|p|div|span|font|mark|br|ul|ol|li)\b[^>]*>/i;

const SAFE_CSS_COLOR_RE =
  /^(?:#[0-9a-fA-F]{3,6}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/;

function normalizeSafeColor(raw?: string | null): string | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  if (!SAFE_CSS_COLOR_RE.test(clean)) return null;
  if (/^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.0+)?\s*\)$/i.test(clean)) {
    return null;
  }
  return clean;
}

export function normalizeSafeSectionBg(raw?: string | null): string {
  const clean = normalizeSafeColor(raw);
  if (!clean) return '';
  if (clean === 'transparent') return '';
  return clean;
}

export function isDarkHexColor(raw?: string | null): boolean {
  const value = String(raw || '').trim();
  const shortHex = /^#([0-9a-fA-F]{3})$/.exec(value);
  const fullHex = /^#([0-9a-fA-F]{6})$/.exec(value);
  let r = 255;
  let g = 255;
  let b = 255;
  if (shortHex) {
    const h = shortHex[1];
    r = parseInt(h[0] + h[0], 16);
    g = parseInt(h[1] + h[1], 16);
    b = parseInt(h[2] + h[2], 16);
  } else if (fullHex) {
    const h = fullHex[1];
    r = parseInt(h.slice(0, 2), 16);
    g = parseInt(h.slice(2, 4), 16);
    b = parseInt(h.slice(4, 6), 16);
  } else {
    return false;
  }
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

export function hasRichHtml(raw?: string): boolean {
  return RICH_HTML_TAG_RE.test(String(raw || ''));
}

export function sanitizeEmailRichHtml(raw: string): string {
  const input = String(raw || '');
  if (!input.trim()) return '';
  if (typeof DOMParser === 'undefined') {
    return escapeHtml(input).replace(/\n/g, '<br>');
  }

  const doc = new DOMParser().parseFromString(`<div>${input}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
      return '';
    }
    if (tag === 'br') return '<br>';

    const childrenHtml = Array.from(el.childNodes).map(walk).join('');

    const styleParts: string[] = [];
    const safeColor = normalizeSafeColor(el.style?.color || (tag === 'font' ? el.getAttribute('color') : null));
    const safeBg = normalizeSafeColor(el.style?.backgroundColor);
    if (safeColor) styleParts.push(`color:${safeColor}`);
    if (safeBg) styleParts.push(`background-color:${safeBg}`);
    const fontWeight = (el.style?.fontWeight || '').trim().toLowerCase();
    if (fontWeight === 'bold' || fontWeight === '700' || fontWeight === '800' || fontWeight === '900') {
      styleParts.push(`font-weight:${fontWeight}`);
    }
    if ((el.style?.fontStyle || '').trim().toLowerCase() === 'italic') {
      styleParts.push('font-style:italic');
    }
    if ((el.style?.textDecoration || '').toLowerCase().includes('underline')) {
      styleParts.push('text-decoration:underline');
    }
    const styleAttr = styleParts.length > 0 ? ` style="${escapeHtml(styleParts.join(';'))}"` : '';

    if (tag === 'b' || tag === 'strong') return `<strong${styleAttr}>${childrenHtml}</strong>`;
    if (tag === 'i' || tag === 'em') return `<em${styleAttr}>${childrenHtml}</em>`;
    if (tag === 'u') return `<u${styleAttr}>${childrenHtml}</u>`;
    if (tag === 'mark') {
      const bg = safeBg || '#fef08a';
      const markStyles = [`background-color:${bg}`, 'padding:1px 4px', 'border-radius:3px'];
      if (safeColor) markStyles.push(`color:${safeColor}`);
      return `<mark style="${escapeHtml(markStyles.join(';'))}">${childrenHtml}</mark>`;
    }
    if (tag === 'h2') return `<h2${styleAttr}>${childrenHtml}</h2>`;
    if (tag === 'h3' || tag === 'h4') return `<h3${styleAttr}>${childrenHtml}</h3>`;
    if (tag === 'p') return `<p${styleAttr}>${childrenHtml}</p>`;
    if (tag === 'div') return `<div${styleAttr}>${childrenHtml}</div>`;
    if (tag === 'ul') return `<ul>${childrenHtml}</ul>`;
    if (tag === 'ol') return `<ol>${childrenHtml}</ol>`;
    if (tag === 'li') return `<li${styleAttr}>${childrenHtml}</li>`;
    if (tag === 'span' || tag === 'font') {
      return styleAttr ? `<span${styleAttr}>${childrenHtml}</span>` : childrenHtml;
    }
    return childrenHtml;
  };

  return Array.from(root.childNodes).map(walk).join('');
}

export function richTextToPlainText(raw?: string): string {
  const input = String(raw || '');
  if (!input.trim()) return '';
  if (!hasRichHtml(input)) return input.trim();

  const withBreaks = input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|h2|h3|h4|li)>/gi, '\n');

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(`<div>${withBreaks}</div>`, 'text/html');
    const text = doc.body.textContent || '';
    return text.replace(/\n{3,}/g, '\n\n').trim();
  }
  return withBreaks.replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

export function plainOrRichToEditorHtml(raw?: string): string {
  const input = String(raw || '');
  if (!input) return '';
  if (hasRichHtml(input)) return sanitizeEmailRichHtml(input);
  return escapeHtml(input).replace(/\n/g, '<br>');
}

export function richHtmlToEmailHtml(
  raw: string,
  baseStyle?: { fontSize?: string; color?: string; lineHeight?: string; paragraphMargin?: string }
): string {
  const input = String(raw || '');
  if (!input.trim()) return '';

  const fontSize = baseStyle?.fontSize || '14px';
  const color = baseStyle?.color || '#1e293b';
  const lineHeight = baseStyle?.lineHeight || '1.65';
  const pMargin = baseStyle?.paragraphMargin || '0 0 12px';

  if (!hasRichHtml(input)) {
    return input
      .trim()
      .split(/\n{2,}/)
      .map(
        (p) =>
          `<p style="margin:${pMargin};font-size:${fontSize};line-height:${lineHeight};color:${color};">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`
      )
      .join('');
  }

  const clean = sanitizeEmailRichHtml(input);
  if (typeof DOMParser === 'undefined') {
    return `<div style="margin:${pMargin};font-size:${fontSize};line-height:${lineHeight};color:${color};">${clean}</div>`;
  }

  const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const appendStyle = (existing: string | null, defaults: string) =>
    existing && existing.trim() ? `${defaults};${existing.trim()}` : defaults;

  const styleElement = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    const existing = el.getAttribute('style');
    if (tag === 'h2') {
      el.setAttribute(
        'style',
        appendStyle(
          existing,
          'margin:14px 0 6px;font-size:20px;font-weight:800;line-height:1.3;color:#0f172a'
        )
      );
    } else if (tag === 'h3') {
      el.setAttribute(
        'style',
        appendStyle(
          existing,
          'margin:12px 0 5px;font-size:16px;font-weight:700;line-height:1.35;color:#1e293b'
        )
      );
    } else if (tag === 'p') {
      el.setAttribute(
        'style',
        appendStyle(existing, `margin:0 0 10px;font-size:${fontSize};line-height:${lineHeight};color:${color}`)
      );
    } else if (tag === 'div') {
      el.setAttribute(
        'style',
        appendStyle(existing, `margin:0 0 4px;font-size:${fontSize};line-height:${lineHeight};color:${color}`)
      );
    } else if (tag === 'mark') {
      const span = doc.createElement('span');
      span.setAttribute(
        'style',
        appendStyle(existing, 'background-color:#fef08a;padding:1px 4px;border-radius:3px')
      );
      while (el.firstChild) span.appendChild(el.firstChild);
      el.replaceWith(span);
      Array.from(span.children).forEach(styleElement);
      return;
    } else if (tag === 'ul' || tag === 'ol') {
      el.setAttribute(
        'style',
        appendStyle(existing, `margin:6px 0 12px;padding-left:20px;font-size:${fontSize};line-height:${lineHeight};color:${color}`)
      );
    } else if (tag === 'li') {
      el.setAttribute('style', appendStyle(existing, 'margin:0 0 4px'));
    }
    Array.from(el.children).forEach(styleElement);
  };

  Array.from(root.children).forEach(styleElement);
  return `<div style="margin:${pMargin};font-size:${fontSize};line-height:${lineHeight};color:${color};">${root.innerHTML}</div>`;
}

/**
 * Strictly normalizes and validates HTTP/HTTPS URLs for email links & buttons.
 * Repairs common mobile typos (e.g. "http://:briivu.com", "https//:briivu.com",
 * "https:///briivu.com", "http:briivu.com", "briivu.com") and rejects bare schemes.
 */
export function normalizeEmailHref(url?: string): string | null {
  let clean = String(url || '').trim();
  if (!clean) return null;

  // Reject bare schemes / placeholders
  if (/^https?:?\/{0,3}:?$/i.test(clean)) return null;

  // Repair common mobile-keyboard typos in scheme separator
  clean = clean.replace(/^(https?)\/\/:\/*/i, '$1://');
  clean = clean.replace(/^(https?):\/+:+\/*/i, '$1://');
  clean = clean.replace(/^(https?):\/{3,}/i, '$1://');
  clean = clean.replace(/^(https?):\/?(?!\/)/i, '$1://');
  clean = clean.replace(/^:+/, '');

  // Prepend https:// for bare domains (e.g. "briivu.com" or "www.briivu.com/shop")
  if (!/^https?:\/\//i.test(clean)) {
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#:].*)?$/i.test(clean)) {
      clean = `https://${clean}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname;
    if (!host || /\s/.test(host) || (host !== 'localhost' && !host.includes('.'))) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function safeHref(url?: string): string | null {
  return normalizeEmailHref(url);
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
    const raw = localStorage.getItem(getScopedGmailKey(SOCIAL_LINKS_STORAGE_KEY));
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

function buildUnsubscribeFooterHtml(
  unsubscribeUrl: string,
  promptText = "Don't want to receive these promotional emails anymore?"
): string {
  const rawUnsubHref = String(unsubscribeUrl || '').trim();
  const isUnsubPlaceholder = rawUnsubHref === '{{UNSUBSCRIBE_URL}}';
  const safeUnsubHref = isUnsubPlaceholder
    ? '{{UNSUBSCRIBE_URL}}'
    : safeHref(rawUnsubHref) || '#unsubscribe-preview';
  return `<div style="margin-top:16px;padding-top:14px;border-top:1px solid #e2e8f0;text-align:center;">
                <div style="font-size:11px;color:#64748b;margin-bottom:8px;">${escapeHtml(promptText)}</div>
                <a href="${escapeHtml(safeUnsubHref)}" style="display:inline-block;padding:8px 18px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;color:#475569;font-size:11.5px;font-weight:700;text-decoration:none;">Unsubscribe</a>
              </div>`;
}

function wrapBrandedEmailHtml(
  business: BusinessProfile,
  title: string,
  innerHtml: string,
  accentHex = '#0E6A33',
  socialLinks?: GmailSocialLink[],
  senderEmail?: string,
  unsubscribeUrl?: string
): string {
  const bName = escapeHtml(business.name || 'Briivu Business');
  const displayEmail = (senderEmail || '').trim();
  const extraMeta = [business.phone, business.address]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');
  const emailLineHtml = displayEmail
    ? `<div style="margin-top:4px;font-size:12px;"><a href="mailto:${escapeHtml(displayEmail)}" style="color:#7DD3FC;text-decoration:none;font-weight:600;">${escapeHtml(displayEmail)}</a></div>`
    : '';
  const extraLineHtml = extraMeta
    ? `<div style="margin-top:4px;font-size:11px;color:#E2E8F0;">${extraMeta}</div>`
    : '';
  const socialFooterHtml = buildSocialFooterHtml(socialLinks);
  const unsubscribeFooterHtml = unsubscribeUrl
    ? buildUnsubscribeFooterHtml(unsubscribeUrl)
    : '';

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
              <div style="font-size:13px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#FCD34D;text-align:center;line-height:1.4;white-space:normal;overflow-wrap:break-word;word-wrap:break-word;margin-bottom:6px;">${bName}</div>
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
              <div style="background:#0F172A;border-radius:12px;padding:12px 16px;text-align:center;">
                <div style="font-size:13px;font-weight:800;color:#FCD34D;letter-spacing:0.02em;">${bName}</div>
                ${emailLineHtml}
                ${extraLineHtml}
              </div>
              ${socialFooterHtml}
              ${unsubscribeFooterHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const NAME_HONORIFICS = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'prof', 'rev', 'hon', 'sir', 'madam']);

export function extractFirstName(rawName?: string): string {
  const cleaned = String(rawName || '')
    .replace(/^["'\s,]+|["'\s,]+$/g, '')
    .trim();
  if (!cleaned || cleaned.includes('@')) return '';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  let chosen = parts[0];
  const strippedFirst = chosen.replace(/\.+$/, '').toLowerCase();
  if (NAME_HONORIFICS.has(strippedFirst) && parts.length > 1) {
    chosen = parts[1];
  }
  chosen = chosen.replace(/^[^a-zA-Z0-9\u00C0-\u024F]+|[^a-zA-Z0-9\u00C0-\u024F'-]+$/g, '');
  if (!chosen) return '';
  if (chosen === chosen.toLowerCase() || chosen === chosen.toUpperCase()) {
    return chosen.charAt(0).toUpperCase() + chosen.slice(1).toLowerCase();
  }
  return chosen;
}

export function hasLeadingGreeting(raw?: string): boolean {
  const plain = richTextToPlainText(raw).trim();
  if (!plain) return false;
  return /^(?:hello|hi|hey|dear|greetings)\b/i.test(plain);
}

export function buildCustomEmailContent(params: {
  business: BusinessProfile;
  subject: string;
  body: string;
  imageUrl?: string;
  ctaUrl?: string;
  ctaLabel?: string;
  backgroundColor?: string;
  socialLinks?: GmailSocialLink[];
  senderEmail?: string;
  unsubscribeUrl?: string;
}): { subject: string; text: string; html: string } {
  const safeImg = safeImageSrc(params.imageUrl);
  const safeLink = safeHref(params.ctaUrl);
  const sectionBg = normalizeSafeSectionBg(params.backgroundColor);
  const isDarkBg = Boolean(sectionBg && isDarkHexColor(sectionBg));
  const bodyColor = isDarkBg ? '#f8fafc' : '#1e293b';
  const needsGreeting = !hasLeadingGreeting(params.body);
  const greetingHtml = needsGreeting
    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;font-weight:700;color:${bodyColor};">Hello {name},</p>`
    : '';
  const rawParagraphs = `${greetingHtml}${richHtmlToEmailHtml(params.body || '', {
    fontSize: '14px',
    color: bodyColor,
    lineHeight: '1.6',
    paragraphMargin: '0 0 12px',
  })}`;
  const paragraphs = sectionBg
    ? `<div style="background-color:${escapeHtml(sectionBg)};border-radius:12px;padding:16px 18px;margin:0 0 14px;border:1px solid ${isDarkBg ? 'rgba(255,255,255,0.12)' : '#e2e8f0'};color:${bodyColor};">${rawParagraphs}</div>`
    : rawParagraphs;

  const imgHtml = safeImg
    ? `<div style="margin:0 0 16px;"><img src="${escapeHtml(safeImg)}" alt="" style="max-width:100%;height:auto;border-radius:12px;display:block;" /></div>`
    : '';

  const btnHtml = safeLink
    ? `<div style="margin:18px 0 6px;text-align:center;"><a href="${escapeHtml(safeLink)}" style="display:inline-block;padding:11px 24px;background:#0E6A33;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:700;">${escapeHtml(params.ctaLabel || 'Learn More')}</a></div>`
    : '';

  const rawUnsubHref = String(params.unsubscribeUrl || '').trim();
  const isUnsubPlaceholder = rawUnsubHref === '{{UNSUBSCRIBE_URL}}';
  const effectiveUnsub = isUnsubPlaceholder
    ? '{{UNSUBSCRIBE_URL}}'
    : safeHref(rawUnsubHref) || '#unsubscribe-preview';

  const plainBody = richTextToPlainText(params.body);
  const textParts = [needsGreeting ? `Hello {name},\n\n${plainBody}` : plainBody];
  if (safeLink) textParts.push(`\n${params.ctaLabel || 'Link'}: ${safeLink}`);
  if (params.business.name) textParts.push(`\n— ${params.business.name}`);
  const socialText = buildSocialFooterText(params.socialLinks);
  if (socialText) textParts.push(socialText);
  if (isUnsubPlaceholder || /^https?:\/\//i.test(effectiveUnsub)) {
    textParts.push(`\nUnsubscribe: ${effectiveUnsub}`);
  }

  return {
    subject: params.subject.trim() || `Update from ${params.business.name || 'Briivu'}`,
    text: textParts.join('\n'),
    html: wrapBrandedEmailHtml(
      params.business,
      params.subject || 'Update',
      `${imgHtml}${paragraphs}${btnHtml}`,
      '#0E6A33',
      params.socialLinks,
      params.senderEmail,
      effectiveUnsub
    ),
  };
}

export function computeDiscountedPrice(originalPrice: number, discountPct: number, currency: string): number {
  const base = Number(originalPrice || 0);
  const pct = Math.min(99, Math.max(0, Number(discountPct || 0)));
  if (base <= 0 || pct <= 0) return base;
  const raw = base * (1 - pct / 100);
  const noDecimalCurrencies = ['UGX', 'TZS', 'RWF', 'JPY', 'KRW'];
  return noDecimalCurrencies.includes(String(currency || '').toUpperCase())
    ? Math.round(raw)
    : Math.round(raw * 100) / 100;
}

export function buildProductEmailContent(params: {
  business: BusinessProfile;
  currency: string;
  products: InventoryProduct[];
  updateType: 'new' | 'discount' | 'restock' | 'update';
  customNote?: string;
  noteBackgroundColor?: string;
  storeUrl?: string;
  senderEmail?: string;
  productDiscounts?: Record<string, number>;
  unsubscribeUrl?: string;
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

  const noteBg = normalizeSafeSectionBg(params.noteBackgroundColor);
  const noteIsDark = Boolean(noteBg && isDarkHexColor(noteBg));
  const noteColor = noteIsDark ? '#f8fafc' : '#1e293b';
  const noteNeedsGreeting = Boolean(params.customNote?.trim()) && !hasLeadingGreeting(params.customNote);
  const noteGreetingHtml = noteNeedsGreeting
    ? `<p style="margin:0 0 10px;font-size:14px;line-height:1.6;font-weight:700;color:${noteColor};">Hello {name},</p>`
    : '';
  const rawNoteHtml = params.customNote?.trim()
    ? `${noteGreetingHtml}${richHtmlToEmailHtml(params.customNote.trim(), {
        fontSize: '14px',
        color: noteColor,
        lineHeight: '1.6',
        paragraphMargin: '0 0 12px',
      })}`
    : `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${noteColor};">Hello {name}, check out the latest ${badgeLabel.toLowerCase()} from ${escapeHtml(params.business.name || 'our store')}!</p>`;
  const noteHtml = noteBg
    ? `<div style="background-color:${escapeHtml(noteBg)};border-radius:12px;padding:14px 16px;margin:0 0 16px;border:1px solid ${noteIsDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0'};color:${noteColor};">${rawNoteHtml}</div>`
    : rawNoteHtml;

  const getProductDiscount = (p: InventoryProduct): number => {
    const raw = Number(params.productDiscounts?.[p.id] ?? 0);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.min(99, Math.round(raw * 100) / 100);
  };

  const safeStore = safeHref(params.storeUrl);

  const cardsHtml =
    params.products.length >= 3
      ? (() => {
          const cols = 3;
          const rows: string[] = [];
          for (let i = 0; i < params.products.length; i += cols) {
            const chunk = params.products.slice(i, i + cols);
            const cells = chunk.map((p) => {
              const originalNum = Number(p.sellingPrice || 0);
              const discountPct = getProductDiscount(p);
              const hasDiscount = discountPct > 0 && originalNum > 0;
              const originalPriceStr = formatMoney(originalNum, params.currency);
              const newPriceStr = hasDiscount
                ? formatMoney(
                    computeDiscountedPrice(originalNum, discountPct, params.currency),
                    params.currency
                  )
                : originalPriceStr;
              const imgUrl = safeImageSrc(p.image);
              const rawInitial = escapeHtml((p.name || 'P').trim().charAt(0).toUpperCase());
              const thumbInner = imgUrl
                ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.name)}" style="width:100%;height:112px;object-fit:cover;border-radius:8px;display:block;background:#f8fafc;border:1px solid #f1f5f9;" />`
                : `<div style="width:100%;height:112px;border-radius:8px;background:#f1f5f9;border:1px solid #e2e8f0;text-align:center;line-height:112px;font-size:28px;font-weight:800;color:#94a3b8;">${rawInitial}</div>`;
              const thumbHtml = safeStore
                ? `<a href="${escapeHtml(safeStore)}" style="display:block;text-decoration:none;">${thumbInner}</a>`
                : thumbInner;
              const discountLine = hasDiscount
                ? `<div style="margin-top:3px;line-height:1.2;">
                    <span style="display:inline-block;padding:1px 4px;border-radius:999px;background:#fee2e2;color:#b91c1c;font-size:9px;font-weight:800;margin-right:3px;vertical-align:middle;">-${escapeHtml(String(discountPct))}%</span>
                    <s style="font-size:9.5px;color:#94a3b8;text-decoration:line-through;vertical-align:middle;">${escapeHtml(originalPriceStr)}</s>
                  </div>`
                : '';
              const actionBtnHtml = safeStore
                ? `<a href="${escapeHtml(safeStore)}" title="View ${escapeHtml(p.name)}" style="display:inline-block;width:22px;height:22px;line-height:22px;border-radius:999px;background:#18181b;color:#ffffff;text-align:center;font-size:13px;font-weight:700;text-decoration:none;">&#43;</a>`
                : `<span style="display:inline-block;width:22px;height:22px;line-height:22px;border-radius:999px;background:#18181b;color:#ffffff;text-align:center;font-size:13px;font-weight:700;">&#43;</span>`;
              return `<td width="33.33%" valign="top" style="padding:5px 4px 10px;">
                ${thumbHtml}
                <div style="font-size:10px;line-height:1.25;color:#64748b;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;">${escapeHtml(p.name)}</div>
                ${discountLine}
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:3px;">
                  <tr>
                    <td valign="middle" style="font-size:13px;font-weight:800;color:#0f172a;line-height:1.2;padding-right:4px;word-break:break-word;">${escapeHtml(newPriceStr)}</td>
                    <td width="24" valign="middle" align="right" style="padding:0;">${actionBtnHtml}</td>
                  </tr>
                </table>
              </td>`;
            });
            while (cells.length < cols) {
              cells.push(`<td width="33.33%" valign="top" style="padding:5px 4px 10px;">&nbsp;</td>`);
            }
            rows.push(`<tr>${cells.join('')}</tr>`);
          }
          return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;table-layout:fixed;margin:4px 0 8px;">${rows.join('')}</table>`;
        })()
      : params.products
          .map((p) => {
            const originalNum = Number(p.sellingPrice || 0);
            const discountPct = getProductDiscount(p);
            const hasDiscount = discountPct > 0 && originalNum > 0;
            const originalPriceStr = formatMoney(originalNum, params.currency);
            const newPriceStr = hasDiscount
              ? formatMoney(
                  computeDiscountedPrice(originalNum, discountPct, params.currency),
                  params.currency
                )
              : originalPriceStr;
            const imgUrl = safeImageSrc(p.image);
            const imgBlock = imgUrl
              ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.name)}" style="width:100%;max-height:240px;object-fit:cover;border-radius:10px;margin-bottom:10px;display:block;" />`
              : '';
            const priceBlock = hasDiscount
              ? `<div style="margin-top:6px;">
                  <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#fee2e2;color:#b91c1c;font-size:11px;font-weight:800;margin-right:8px;vertical-align:middle;">-${escapeHtml(String(discountPct))}% OFF</span>
                  <s style="font-size:13px;font-weight:600;color:#64748b;text-decoration:line-through;margin-right:8px;vertical-align:middle;">${escapeHtml(originalPriceStr)}</s>
                  <span style="font-size:18px;font-weight:800;color:#0E6A33;vertical-align:middle;">${escapeHtml(newPriceStr)}</span>
                </div>`
              : `<div style="font-size:17px;font-weight:800;color:#0E6A33;margin-top:6px;">${escapeHtml(originalPriceStr)}</div>`;
            return `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:12px;background:#f8fafc;">
              ${imgBlock}
              <div style="font-size:15px;font-weight:800;color:#0f172a;">${escapeHtml(p.name)}</div>
              ${priceBlock}
            </div>`;
          })
          .join('');

  const storeBtn = safeStore
    ? `<div style="margin-top:16px;text-align:center;"><a href="${escapeHtml(safeStore)}" style="display:inline-block;padding:11px 22px;background:#0E6A33;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:700;">View Store &amp; Order</a></div>`
    : '';

  const textLines: string[] = [
    richTextToPlainText(params.customNote) || `Hello {name}, check out the latest ${badgeLabel.toLowerCase()} from ${params.business.name || 'our store'}:`,
    '',
    ...params.products.map((p) => {
      const originalNum = Number(p.sellingPrice || 0);
      const discountPct = getProductDiscount(p);
      if (discountPct > 0 && originalNum > 0) {
        const newPrice = formatMoney(computeDiscountedPrice(originalNum, discountPct, params.currency), params.currency);
        return `• ${p.name} — Was ${formatMoney(originalNum, params.currency)}, Now ${newPrice} (${discountPct}% OFF)`;
      }
      return `• ${p.name} — ${formatMoney(originalNum, params.currency)}`;
    }),
  ];
  if (safeStore) textLines.push('', `Order / View Store: ${safeStore}`);
  if (params.business.phone) textLines.push(`Call/WhatsApp: ${params.business.phone}`);
  const rawUnsubHref = String(params.unsubscribeUrl || '').trim();
  const isUnsubPlaceholder = rawUnsubHref === '{{UNSUBSCRIBE_URL}}';
  const effectiveUnsub = isUnsubPlaceholder
    ? '{{UNSUBSCRIBE_URL}}'
    : safeHref(rawUnsubHref) || '#unsubscribe-preview';

  const socialText = buildSocialFooterText();
  if (socialText) textLines.push(socialText);
  if (isUnsubPlaceholder || /^https?:\/\//i.test(effectiveUnsub)) {
    textLines.push('', `Unsubscribe: ${effectiveUnsub}`);
  }

  return {
    subject,
    text: textLines.join('\n'),
    html: wrapBrandedEmailHtml(
      params.business,
      badgeLabel,
      `${noteHtml}${cardsHtml}${storeBtn}`,
      '#0E6A33',
      undefined,
      params.senderEmail,
      effectiveUnsub
    ),
  };
}

export function buildDocumentEmailContent(params: {
  business: BusinessProfile;
  receipt: Receipt;
  customNote?: string;
  senderEmail?: string;
}): { subject: string; text: string; html: string; docLabel: string; filename: string } {
  const { business, receipt } = params;
  const docType = receipt.documentType || 'receipt';
  const docLabel =
    docType === 'invoice' ? 'Invoice' : docType === 'quotation' ? 'Quotation' : 'Receipt';
  const currency = receipt.currency || business.currency || 'USD';
  const docNum = receipt.receiptNumber || receipt.id.slice(-6).toUpperCase();
  const cleanNum = String(docNum).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${docLabel}_${cleanNum}.pdf`;
  const dateStr = receipt.createdAt
    ? new Date(receipt.createdAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';
  const balanceDue = Number(receipt.balance || 0) < 0 ? Math.abs(Number(receipt.balance || 0)) : 0;

  const subject = `${docLabel} #${docNum} from ${business.name || 'Briivu'}`;
  const greetingName = receipt.customerName?.trim() || 'Valued Customer';
  const customMessage = params.customNote?.trim();

  const summaryParts = [
    `${docLabel} #: ${docNum}`,
    dateStr ? `Date: ${dateStr}` : '',
    `Total: ${formatMoney(receipt.total, currency)}`,
    receipt.paymentStatus ? `Status: ${receipt.paymentStatus}` : '',
    balanceDue > 0 ? `Balance Due: ${formatMoney(balanceDue, currency)}` : '',
    receipt.dueDate ? `Due Date: ${receipt.dueDate}` : '',
  ].filter(Boolean);

  const sigLines = [
    business.name,
    [business.phone, params.senderEmail || business.email].filter(Boolean).join(' · '),
    business.address,
  ].filter(Boolean);

  const textLines: string[] = [
    `Hello ${greetingName},`,
    '',
    customMessage
      ? `${customMessage}\n\nPlease find your ${docLabel.toLowerCase()} (#${docNum}) attached as a PDF (${filename}).`
      : `Please find your ${docLabel.toLowerCase()} (#${docNum}) attached to this email as a PDF document (${filename}).`,
    '',
    ...summaryParts,
  ];
  if (receipt.bankDetails) {
    textLines.push('', `Payment Details:\n${receipt.bankDetails}`);
  }
  if (sigLines.length > 0) {
    textLines.push('', '--', ...sigLines);
  }

  const introHtml = customMessage
    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#0f172a;">${escapeHtml(customMessage).replace(/\n/g, '<br>')}</p>
       <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#0f172a;">Please find your ${escapeHtml(docLabel.toLowerCase())} (<strong>#${escapeHtml(docNum)}</strong>) attached as a PDF document (<strong>${escapeHtml(filename)}</strong>).</p>`
    : `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#0f172a;">Please find your ${escapeHtml(docLabel.toLowerCase())} (<strong>#${escapeHtml(docNum)}</strong>) attached to this email as a PDF document (<strong>${escapeHtml(filename)}</strong>).</p>`;

  const summaryHtml = `<div style="margin:12px 0;padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;font-size:13px;line-height:1.65;color:#334155;">
    ${summaryParts.map((line) => `<div>${escapeHtml(line)}</div>`).join('')}
  </div>`;

  const bankHtml = receipt.bankDetails
    ? `<div style="margin:12px 0;font-size:13px;line-height:1.55;color:#334155;"><strong>Payment Details:</strong><br>${escapeHtml(receipt.bankDetails).replace(/\n/g, '<br>')}</div>`
    : '';

  const sigHtml =
    sigLines.length > 0
      ? `<div style="margin-top:20px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;line-height:1.5;">${sigLines
          .map((line, i) =>
            i === 0
              ? `<div style="font-weight:700;color:#0f172a;">${escapeHtml(String(line))}</div>`
              : `<div>${escapeHtml(String(line))}</div>`
          )
          .join('')}</div>`
      : '';

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:16px;background-color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:600px;">
    <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#0f172a;">Hello ${escapeHtml(greetingName)},</p>
    ${introHtml}
    ${summaryHtml}
    ${bankHtml}
    <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#475569;">If you have any questions about this ${escapeHtml(docLabel.toLowerCase())}, please reply directly to this email.</p>
    ${sigHtml}
  </div>
</body>
</html>`;

  return {
    docLabel,
    filename,
    subject,
    text: textLines.join('\n'),
    html,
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

export function buildSimpleMessageEmailContent(params: {
  business: BusinessProfile;
  subject: string;
  body: string;
  includeSignature?: boolean;
  senderEmail?: string;
}): { subject: string; text: string; html: string } {
  const cleanSubject = params.subject.trim() || `Message from ${params.business.name || 'Briivu'}`;
  const cleanBody = String(params.body || '').trim();
  const sigLines = params.includeSignature
    ? [
        params.business.name,
        [params.business.phone, params.senderEmail].filter(Boolean).join(' · '),
      ].filter(Boolean)
    : [];

  const text =
    sigLines.length > 0 ? `${cleanBody}\n\n--\n${sigLines.join('\n')}` : cleanBody;

  const paragraphs = cleanBody
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#0f172a;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`
    )
    .join('');

  const sigHtml =
    sigLines.length > 0
      ? `<div style="margin-top:20px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;line-height:1.5;">${sigLines
          .map((line, i) =>
            i === 0
              ? `<div style="font-weight:700;color:#0f172a;">${escapeHtml(line)}</div>`
              : `<div>${escapeHtml(line)}</div>`
          )
          .join('')}</div>`
      : '';

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:16px;background-color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:600px;">
    ${paragraphs || '<p style="margin:0;font-size:14px;color:#0f172a;"></p>'}
    ${sigHtml}
  </div>
</body>
</html>`;

  return { subject: cleanSubject, text, html };
}

export function buildNewsletterEmailContent(params: {
  business: BusinessProfile;
  newsletter: {
    subject: string;
    preheader?: string;
    themeColor?: string;
    headerStyle?: NewsletterHeaderStyle;
    headline: string;
    intro: string;
    introBackgroundColor?: string;
    heroImageUrl?: string;
    blocks: NewsletterBlock[];
  };
  socialLinks?: GmailSocialLink[];
  senderEmail?: string;
  unsubscribeUrl?: string;
}): { subject: string; text: string; html: string } {
  const nl = params.newsletter;
  const accent = /^#[0-9a-fA-F]{6}$/.test(nl.themeColor || '') ? nl.themeColor! : '#0E6A33';
  const style: NewsletterHeaderStyle = nl.headerStyle || 'banner';
  const bName = escapeHtml(params.business.name || 'Briivu Business');
  const displayEmail = (params.senderEmail || '').trim();
  const extraMeta = [params.business.phone, params.business.address]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');

  const subject =
    nl.subject.trim() || nl.headline.trim() || `Newsletter from ${params.business.name || 'Briivu'}`;

  const preheaderHtml = nl.preheader?.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f1f5f9;opacity:0;">${escapeHtml(nl.preheader.trim())}</div>`
    : '';

  let headerCellHtml = '';
  if (style === 'minimal') {
    headerCellHtml = `<td style="background:#ffffff;padding:22px 24px 16px;border-top:5px solid ${escapeHtml(accent)};border-bottom:1px solid #e2e8f0;">
      <div style="font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${escapeHtml(accent)};text-align:center;line-height:1.4;white-space:normal;overflow-wrap:break-word;margin-bottom:8px;">${bName}</div>
      <div style="font-size:23px;font-weight:900;line-height:1.25;color:#0f172a;text-align:center;">${escapeHtml(nl.headline || subject)}</div>
    </td>`;
  } else {
    const bg = style === 'dark' ? '#0F172A' : accent;
    headerCellHtml = `<td style="background:${escapeHtml(bg)};padding:24px;color:#ffffff;">
      <div style="font-size:13px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#FCD34D;text-align:center;line-height:1.4;white-space:normal;overflow-wrap:break-word;word-wrap:break-word;margin-bottom:8px;">${bName}</div>
      <div style="font-size:22px;font-weight:900;line-height:1.28;color:#ffffff;text-align:center;">${escapeHtml(nl.headline || subject)}</div>
    </td>`;
  }

  const safeHero = safeImageSrc(nl.heroImageUrl);
  const heroImgHtml = safeHero
    ? `<div style="margin:0 0 18px;"><img src="${escapeHtml(safeHero)}" alt="" style="width:100%;max-width:100%;height:auto;border-radius:12px;display:block;" /></div>`
    : '';

  const introBg = normalizeSafeSectionBg(nl.introBackgroundColor);
  const introIsDark = Boolean(introBg && isDarkHexColor(introBg));
  const introColor = introIsDark ? '#f8fafc' : '#1e293b';
  const introNeedsGreeting = !hasLeadingGreeting(nl.intro);
  const introGreetingHtml = introNeedsGreeting
    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.65;font-weight:700;color:${introColor};">Hello {name},</p>`
    : '';
  const introBodyHtml = nl.intro?.trim()
    ? richHtmlToEmailHtml(nl.intro, {
        fontSize: '14px',
        color: introColor,
        lineHeight: '1.65',
        paragraphMargin: '0 0 12px',
      })
    : '';
  const rawIntroHtml = `${introGreetingHtml}${introBodyHtml}`;
  const introHtml =
    rawIntroHtml && introBg
      ? `<div style="background-color:${escapeHtml(introBg)};border-radius:12px;padding:16px 18px;margin:0 0 16px;border:1px solid ${introIsDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0'};color:${introColor};">${rawIntroHtml}</div>`
      : rawIntroHtml;

  const blocksHtml = (nl.blocks || [])
    .map((block) => {
      if (block.type === 'divider') {
        return `<hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />`;
      }
      if (block.type === 'cta') {
        const href = safeHref(block.buttonUrl);
        if (!href) return '';
        return `<div style="margin:20px 0;text-align:center;">
          <a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 26px;background:${escapeHtml(accent)};color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:800;">${escapeHtml(block.buttonLabel || 'Learn More')}</a>
        </div>`;
      }
      if (block.type === 'highlight') {
        const href = safeHref(block.buttonUrl);
        const hlBg = normalizeSafeSectionBg(block.backgroundColor) || '#f8fafc';
        const hlIsDark = isDarkHexColor(hlBg);
        const bodyParas = richHtmlToEmailHtml(String(block.body || ''), {
          fontSize: '13.5px',
          color: hlIsDark ? '#f1f5f9' : '#1e293b',
          lineHeight: '1.55',
          paragraphMargin: '4px 0 0',
        });
        return `<div style="margin:18px 0;padding:16px 18px;border-radius:12px;background-color:${escapeHtml(hlBg)};border:1px solid ${hlIsDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0'};border-left:4px solid ${escapeHtml(accent)};color:${hlIsDark ? '#f8fafc' : '#1e293b'};">
          ${block.badge?.trim() ? `<span style="display:inline-block;padding:3px 9px;border-radius:999px;background:${escapeHtml(accent)};color:#ffffff;font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:8px;">${escapeHtml(block.badge.trim())}</span>` : ''}
          ${block.heading?.trim() ? `<div style="font-size:16px;font-weight:800;color:${hlIsDark ? '#ffffff' : '#0f172a'};margin-bottom:4px;">${escapeHtml(block.heading.trim())}</div>` : ''}
          ${bodyParas}
          ${href ? `<div style="margin-top:12px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:9px 18px;background:${escapeHtml(accent)};color:#ffffff;text-decoration:none;border-radius:8px;font-size:12px;font-weight:700;">${escapeHtml(block.buttonLabel || 'Open Link')}</a></div>` : ''}
        </div>`;
      }
      if (block.type === 'grid') {
        const items = (block.items || []).filter((it) => it.title?.trim() || it.description?.trim());
        if (items.length === 0) return '';
        const itemsHtml = items
          .map((it) => {
            const link = safeHref(it.linkUrl);
            return `<div style="padding:12px 14px;border:1px solid #e2e8f0;border-radius:10px;background:#ffffff;margin-bottom:10px;">
              <div style="font-size:14px;font-weight:800;color:#0f172a;">${escapeHtml(it.title || 'Highlight')}</div>
              ${it.description?.trim() ? `<div style="font-size:13px;color:#475569;line-height:1.5;margin-top:4px;">${escapeHtml(it.description.trim())}</div>` : ''}
              ${link ? `<div style="margin-top:6px;"><a href="${escapeHtml(link)}" style="font-size:12px;font-weight:700;color:${escapeHtml(accent)};text-decoration:none;">${escapeHtml(it.linkLabel || 'Read More')} &rarr;</a></div>` : ''}
            </div>`;
          })
          .join('');
        return `<div style="margin:20px 0;padding:14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;">
          ${block.heading?.trim() ? `<div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:10px;">${escapeHtml(block.heading.trim())}</div>` : ''}
          ${itemsHtml}
        </div>`;
      }

      // Default: 'section'
      const secImg = safeImageSrc(block.imageUrl);
      const secBtn = safeHref(block.buttonUrl);
      const secBg = normalizeSafeSectionBg(block.backgroundColor);
      const secIsDark = Boolean(secBg && isDarkHexColor(secBg));
      const secParas = richHtmlToEmailHtml(String(block.body || ''), {
        fontSize: '14px',
        color: secIsDark ? '#f1f5f9' : '#334155',
        lineHeight: '1.65',
        paragraphMargin: '0 0 10px',
      });
      const secContainerStyle = secBg
        ? `margin:20px 0;padding:16px 18px;border-radius:12px;background-color:${escapeHtml(secBg)};border:1px solid ${secIsDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0'};color:${secIsDark ? '#f8fafc' : '#334155'};`
        : 'margin:20px 0;padding-top:16px;border-top:1px solid #f1f5f9;';
      return `<div style="${secContainerStyle}">
        ${block.heading?.trim() ? `<h2 style="margin:0 0 10px;font-size:17px;font-weight:800;color:${secIsDark ? '#ffffff' : '#0f172a'};line-height:1.35;">${escapeHtml(block.heading.trim())}</h2>` : ''}
        ${secImg ? `<div style="margin:0 0 12px;"><img src="${escapeHtml(secImg)}" alt="" style="max-width:100%;height:auto;border-radius:10px;display:block;" /></div>` : ''}
        ${secParas}
        ${secBtn ? `<div style="margin-top:12px;"><a href="${escapeHtml(secBtn)}" style="display:inline-block;padding:10px 20px;background:${escapeHtml(accent)};color:#ffffff;text-decoration:none;border-radius:9px;font-size:12.5px;font-weight:700;">${escapeHtml(block.buttonLabel || 'Read More')}</a></div>` : ''}
      </div>`;
    })
    .join('');

  const emailLineHtml = displayEmail
    ? `<div style="margin-top:4px;font-size:12px;"><a href="mailto:${escapeHtml(displayEmail)}" style="color:#7DD3FC;text-decoration:none;font-weight:600;">${escapeHtml(displayEmail)}</a></div>`
    : '';
  const extraLineHtml = extraMeta
    ? `<div style="margin-top:4px;font-size:11px;color:#E2E8F0;">${extraMeta}</div>`
    : '';
  const socialFooterHtml = buildSocialFooterHtml(params.socialLinks);
  const rawUnsubHref = String(params.unsubscribeUrl || '').trim();
  const isUnsubPlaceholder = rawUnsubHref === '{{UNSUBSCRIBE_URL}}';
  const safeUnsubHref = isUnsubPlaceholder
    ? '{{UNSUBSCRIBE_URL}}'
    : safeHref(rawUnsubHref) || '#unsubscribe-preview';
  const unsubscribeFooterHtml = buildUnsubscribeFooterHtml(
    safeUnsubHref,
    "Don't want to receive these newsletters anymore?"
  );

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  ${preheaderHtml}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>${headerCellHtml}</tr>
          <tr>
            <td style="padding:24px;">
              ${heroImgHtml}
              ${introHtml}
              ${blocksHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 24px;font-size:12px;color:#64748b;text-align:center;">
              <div style="background:#0F172A;border-radius:12px;padding:12px 16px;text-align:center;">
                <div style="font-size:13px;font-weight:800;color:#FCD34D;letter-spacing:0.02em;">${bName}</div>
                ${emailLineHtml}
                ${extraLineHtml}
              </div>
              ${socialFooterHtml}
              ${unsubscribeFooterHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const introPlain = richTextToPlainText(nl.intro);
  const textParts: string[] = [
    `${nl.headline || subject}`,
    '',
    introNeedsGreeting ? `Hello {name},` : '',
    introPlain,
  ];
  for (const b of nl.blocks || []) {
    if (b.type === 'divider') {
      textParts.push('---');
    } else if (b.type === 'grid') {
      if (b.heading) textParts.push(`\n## ${b.heading}`);
      for (const it of b.items || []) {
        textParts.push(`• ${it.title}: ${it.description}${it.linkUrl ? ` (${it.linkUrl})` : ''}`);
      }
    } else if (b.type === 'cta') {
      if (b.buttonUrl) textParts.push(`\n${b.buttonLabel || 'Link'}: ${b.buttonUrl}`);
    } else {
      if (b.heading) textParts.push(`\n## ${b.heading}`);
      if (b.body) textParts.push(richTextToPlainText(b.body));
      if (b.buttonUrl) textParts.push(`${b.buttonLabel || 'Link'}: ${b.buttonUrl}`);
    }
  }
  const socialText = buildSocialFooterText(params.socialLinks);
  if (socialText) textParts.push(socialText);
  if (isUnsubPlaceholder || /^https?:\/\//i.test(safeUnsubHref)) {
    textParts.push(`\nUnsubscribe: ${safeUnsubHref}`);
  }

  return {
    subject,
    text: textParts.filter(Boolean).join('\n'),
    html,
  };
}

export function prepareNewsletterInlineImages(newsletter: {
  heroImageUrl?: string;
  blocks: NewsletterBlock[];
}): {
  heroImageUrl?: string;
  blocks: NewsletterBlock[];
  attachments: GmailAttachmentPayload[];
} {
  const attachments: GmailAttachmentPayload[] = [];
  const dataUrlToCid = (src: string | undefined, key: string): string | undefined => {
    if (!src) return src;
    const m = src.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!m || attachments.length >= 4) return src;
    const mimeType = m[1];
    const ext = mimeType.split('/')[1] || 'jpg';
    const contentId = `nl_${key}_${Date.now().toString(36)}`;
    attachments.push({
      filename: `${key}.${ext === 'jpeg' ? 'jpg' : ext}`,
      mimeType,
      contentBase64: m[2],
      contentId,
    });
    return `cid:${contentId}`;
  };

  const heroImageUrl = dataUrlToCid(newsletter.heroImageUrl, 'hero');
  const blocks = (newsletter.blocks || []).map((b, idx) =>
    b.imageUrl
      ? { ...b, imageUrl: dataUrlToCid(b.imageUrl, `sec_${idx + 1}`) }
      : b
  );
  return { heroImageUrl, blocks, attachments };
}

export function prepareSingleInlineImage(
  imageUrl?: string,
  prefix = 'img'
): { imageUrl?: string; attachment?: GmailAttachmentPayload } {
  if (!imageUrl) return { imageUrl: undefined };
  const m = imageUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!m) return { imageUrl };
  const mimeType = m[1];
  const ext = mimeType.split('/')[1] || 'jpg';
  const contentId = `${prefix}_${Date.now().toString(36)}@briivu.com`;
  return {
    imageUrl: `cid:${contentId}`,
    attachment: {
      filename: `${prefix}.${ext === 'jpeg' ? 'jpg' : ext}`,
      mimeType,
      contentBase64: m[2],
      contentId,
    },
  };
}

export function prepareProductInlineImages(products: InventoryProduct[]): {
  products: InventoryProduct[];
  attachments: GmailAttachmentPayload[];
} {
  const attachments: GmailAttachmentPayload[] = [];
  const nextProducts = products.map((p, idx) => {
    if (!p.image || attachments.length >= 4) return p;
    const m = p.image.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!m) return p;
    const mimeType = m[1];
    const ext = mimeType.split('/')[1] || 'jpg';
    const contentId = `prod_${idx + 1}_${Date.now().toString(36)}@briivu.com`;
    attachments.push({
      filename: `product-${idx + 1}.${ext === 'jpeg' ? 'jpg' : ext}`,
      mimeType,
      contentBase64: m[2],
      contentId,
    });
    return { ...p, image: `cid:${contentId}` };
  });
  return { products: nextProducts, attachments };
}

export async function readFileAsEmailAttachment(
  file: File,
  maxBytes = GMAIL_MAX_TOTAL_ATTACHMENT_BYTES
): Promise<GmailAttachmentPayload> {
  if (file.size > maxBytes) {
    throw new Error(
      `"${file.name}" (${formatAttachmentSize(file.size)}) exceeds Gmail's ${formatAttachmentSize(maxBytes)} attachment limit.`
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      const b64 = comma >= 0 ? result.slice(comma + 1) : result;
      if (!b64) {
        reject(new Error(`Could not read "${file.name}".`));
        return;
      }
      resolve({
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        contentBase64: b64,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export const GmailMarketingService = {
  loadContacts(): GmailContact[] {
    try {
      const raw = localStorage.getItem(getScopedGmailKey(CONTACTS_STORAGE_KEY));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((c) => c && isValidEmail(c.email)) : [];
    } catch {
      return [];
    }
  },

  saveContacts(contacts: GmailContact[]): void {
    try {
      localStorage.setItem(getScopedGmailKey(CONTACTS_STORAGE_KEY), JSON.stringify(contacts));
    } catch {
      // Ignore storage quota errors
    }
  },

  loadSocialLinks(): GmailSocialLink[] {
    try {
      const raw = localStorage.getItem(getScopedGmailKey(SOCIAL_LINKS_STORAGE_KEY));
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
      localStorage.setItem(getScopedGmailKey(SOCIAL_LINKS_STORAGE_KEY), JSON.stringify(links));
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
      const raw = localStorage.getItem(getScopedGmailKey(SENT_LOG_STORAGE_KEY));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  appendSentLog(entry: Omit<GmailCampaignLog, 'id' | 'createdAt'>): GmailCampaignLog[] {
    const existing = this.loadSentLog();
    const safeHtml =
      entry.htmlBody && entry.htmlBody.length <= 45_000 && !entry.htmlBody.includes('data:image/')
        ? entry.htmlBody
        : undefined;
    const safeImage =
      entry.imageUrl && /^https?:\/\//i.test(entry.imageUrl) ? entry.imageUrl : undefined;
    const newEntry: GmailCampaignLog = {
      ...entry,
      htmlBody: safeHtml,
      imageUrl: safeImage,
      id: makeId('gml'),
      createdAt: new Date().toISOString(),
    };
    const next: GmailCampaignLog[] = [newEntry, ...existing].slice(0, 60).map((item, idx) =>
      idx >= 25 && item.htmlBody ? { ...item, htmlBody: undefined } : item
    );
    try {
      localStorage.setItem(getScopedGmailKey(SENT_LOG_STORAGE_KEY), JSON.stringify(next));
    } catch {
      try {
        const slim = next.map((item) => ({ ...item, htmlBody: undefined }));
        localStorage.setItem(getScopedGmailKey(SENT_LOG_STORAGE_KEY), JSON.stringify(slim));
      } catch {
        // Ignore quota errors
      }
    }
    return next;
  },

  saveSentLog(list: GmailCampaignLog[]): GmailCampaignLog[] {
    try {
      localStorage.setItem(getScopedGmailKey(SENT_LOG_STORAGE_KEY), JSON.stringify(list));
    } catch {
      try {
        const slim = list.map((item) => ({ ...item, htmlBody: undefined }));
        localStorage.setItem(getScopedGmailKey(SENT_LOG_STORAGE_KEY), JSON.stringify(slim));
      } catch {
        // Ignore quota errors
      }
    }
    return list;
  },

  deleteSentLogEntry(id: string): GmailCampaignLog[] {
    const next = this.loadSentLog().filter((entry) => entry.id !== id);
    return this.saveSentLog(next);
  },

  clearSentLog(typeFilter?: GmailCampaignType | GmailCampaignType[]): GmailCampaignLog[] {
    if (!typeFilter) {
      return this.saveSentLog([]);
    }
    const excludeSet = new Set(Array.isArray(typeFilter) ? typeFilter : [typeFilter]);
    const next = this.loadSentLog().filter((entry) => !excludeSet.has(entry.type));
    return this.saveSentLog(next);
  },

  async sendBulkWithProgress(params: {
    type: GmailCampaignType;
    recipients: Array<{ email: string; name?: string }>;
    subject: string;
    body: string;
    htmlBody?: string;
    attachments?: GmailAttachmentPayload[];
    replyTo?: string;
    meta?: {
      rawBody?: string;
      imageUrl?: string;
      ctaLabel?: string;
      ctaUrl?: string;
      sectionBgColor?: string;
      newsletterId?: string;
      newsletterName?: string;
    };
    onProgress?: (sent: number, total: number) => void;
  }): Promise<GmailBulkSendResult> {
    const savedContactsByEmail = new Map<string, string>();
    for (const c of this.loadContacts()) {
      const fn = extractFirstName(c.name);
      if (fn) savedContactsByEmail.set(c.email.trim().toLowerCase(), fn);
    }
    try {
      for (const cust of StorageService.getCustomers()) {
        const em = String(cust.email || '').trim().toLowerCase();
        if (!em || savedContactsByEmail.has(em)) continue;
        const fn = extractFirstName(cust.name);
        if (fn) savedContactsByEmail.set(em, fn);
      }
    } catch {
      // Ignore storage read errors
    }

    const seen = new Set<string>();
    const cleanRecipients: Array<{ email: string; name?: string }> = [];
    for (const r of params.recipients) {
      const email = String(r.email || '').trim().toLowerCase();
      if (!isValidEmail(email) || seen.has(email)) continue;
      seen.add(email);
      const firstName = extractFirstName(r.name) || savedContactsByEmail.get(email) || undefined;
      cleanRecipients.push({ email, name: firstName });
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

    const CHUNK_SIZE = 25;
    let totalSent = 0;
    const allSentEmails: string[] = [];
    const allSkippedUnsubscribed: string[] = [];
    const allFailed: Array<{ email: string; error: string }> = [];
    let lastError: string | undefined;

    for (let i = 0; i < cleanRecipients.length; i += CHUNK_SIZE) {
      const chunk = cleanRecipients.slice(i, i + CHUNK_SIZE);
      const actionPayload: Record<string, any> = {
        recipients: chunk,
        subject: params.subject,
        body: params.body,
        htmlBody: params.htmlBody,
        attachments: params.attachments,
        replyTo: params.replyTo,
      };
      if (params.type === 'newsletter' || params.type === 'bulk' || params.type === 'product') {
        actionPayload.campaignType = params.type;
        if (params.meta?.newsletterId) actionPayload.newsletterId = params.meta.newsletterId;
        if (params.meta?.newsletterName) actionPayload.newsletterName = params.meta.newsletterName;
      }
      const res = await IntegrationsService.runGoogleAction('gmail-api', 'send_bulk', actionPayload);
      if (res.result) {
        totalSent += Number(res.result.sentCount || 0);
        if (Array.isArray(res.result.sentEmails)) allSentEmails.push(...res.result.sentEmails);
        if (Array.isArray(res.result.skippedUnsubscribed)) {
          allSkippedUnsubscribed.push(...res.result.skippedUnsubscribed);
        }
        if (Array.isArray(res.result.failed)) allFailed.push(...res.result.failed);
      } else if (!res.ok) {
        lastError = res.error || 'Could not send batch via Gmail.';
        for (const r of chunk) {
          allFailed.push({ email: r.email, error: lastError });
        }
      }
      params.onProgress?.(Math.min(i + chunk.length, cleanRecipients.length), cleanRecipients.length);
    }

    if (allSkippedUnsubscribed.length > 0) {
      const skipSet = new Set(allSkippedUnsubscribed.map((e) => e.trim().toLowerCase()));
      const existing = this.loadContacts();
      const filtered = existing.filter((c) => !skipSet.has(c.email.trim().toLowerCase()));
      if (filtered.length !== existing.length) {
        this.saveContacts(filtered);
      }
    }

    this.appendSentLog({
      type: params.type,
      subject: params.subject,
      recipientCount: cleanRecipients.length,
      sentCount: totalSent,
      failedCount: allFailed.length,
      previewRecipients: cleanRecipients.slice(0, 5).map((r) => r.email),
      errorSample: allFailed[0]?.error || lastError,
      recipients: cleanRecipients,
      bodyText: params.body,
      rawBody: params.meta?.rawBody,
      htmlBody: params.htmlBody,
      imageUrl: params.meta?.imageUrl,
      ctaLabel: params.meta?.ctaLabel,
      ctaUrl: params.meta?.ctaUrl,
      sectionBgColor: params.meta?.sectionBgColor,
    });

    return {
      ok: totalSent > 0 || (allSkippedUnsubscribed.length > 0 && allFailed.length === 0),
      sentCount: totalSent,
      failedCount: allFailed.length,
      failed: allFailed,
      sentEmails: allSentEmails,
      skippedUnsubscribed: allSkippedUnsubscribed.length > 0 ? allSkippedUnsubscribed : undefined,
      error:
        totalSent === 0 && allSkippedUnsubscribed.length === 0
          ? allFailed[0]?.error || lastError || 'Failed to send emails.'
          : undefined,
    };
  },

  async syncUnsubscribes(): Promise<{ contacts: GmailContact[]; removedEmails: string[] }> {
    const existing = this.loadContacts();
    try {
      const res = await IntegrationsService.runGoogleAction('gmail-api', 'list_unsubscribes', {});
      const list: Array<{ email: string; unsubscribedAt?: string }> = Array.isArray(
        res?.result?.unsubscribes
      )
        ? res.result.unsubscribes
        : [];
      if (!res.ok || list.length === 0) {
        return { contacts: existing, removedEmails: [] };
      }
      const unsubMap = new Map<string, string>();
      for (const item of list) {
        const email = String(item?.email || '').trim().toLowerCase();
        if (email) {
          unsubMap.set(email, String(item?.unsubscribedAt || ''));
        }
      }
      const removedEmails: string[] = [];
      const next = existing.filter((c) => {
        const email = String(c.email || '').trim().toLowerCase();
        const unsubAt = unsubMap.get(email);
        if (unsubAt === undefined) return true;
        // Keep only if the contact was explicitly re-added after unsubscribing
        if (c.createdAt && unsubAt && c.createdAt > unsubAt) return true;
        removedEmails.push(email);
        return false;
      });
      if (removedEmails.length > 0) {
        this.saveContacts(next);
      }
      return { contacts: next, removedEmails };
    } catch {
      return { contacts: existing, removedEmails: [] };
    }
  },

  async sendDirectMessage(params: {
    to: string[];
    cc?: string[];
    bcc?: string[];
    subject: string;
    body: string;
    htmlBody?: string;
    attachments?: GmailAttachmentPayload[];
    replyTo?: string;
    rawBody?: string;
  }): Promise<GmailBulkSendResult> {
    const normalizeList = (arr?: string[]) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const raw of arr || []) {
        const clean = String(raw || '').trim().toLowerCase();
        if (isValidEmail(clean) && !seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
        }
      }
      return out;
    };

    const to = normalizeList(params.to);
    const cc = normalizeList(params.cc);
    const bcc = normalizeList(params.bcc);
    const allRecipients = Array.from(new Set([...to, ...cc, ...bcc])).map((email) => ({ email }));

    if (allRecipients.length === 0) {
      return {
        ok: false,
        sentCount: 0,
        failedCount: 0,
        failed: [],
        sentEmails: [],
        error: 'Enter at least one valid email address in To, CC, or BCC.',
      };
    }

    const res = await IntegrationsService.runGoogleAction('gmail-api', 'send', {
      to,
      cc,
      bcc,
      subject: params.subject,
      body: params.body,
      htmlBody: params.htmlBody,
      attachments: params.attachments,
      replyTo: params.replyTo,
    });

    // If an older backend worker hasn't been redeployed yet and only accepts a single `to` string
    if (
      !res.ok &&
      cc.length === 0 &&
      bcc.length === 0 &&
      to.length > 1 &&
      String(res.error || '').toLowerCase().includes('valid recipient')
    ) {
      return this.sendBulkWithProgress({
        type: 'direct',
        recipients: allRecipients,
        subject: params.subject,
        body: params.body,
        htmlBody: params.htmlBody,
        attachments: params.attachments,
        replyTo: params.replyTo,
        meta: { rawBody: params.rawBody },
      });
    }

    if (!res.ok) {
      return {
        ok: false,
        sentCount: 0,
        failedCount: allRecipients.length,
        failed: allRecipients.map((r) => ({
          email: r.email,
          error: res.error || 'Could not send email via Gmail.',
        })),
        sentEmails: [],
        error: res.error || 'Could not send email via Gmail.',
      };
    }

    this.appendSentLog({
      type: 'direct',
      subject: params.subject,
      recipientCount: allRecipients.length,
      sentCount: allRecipients.length,
      failedCount: 0,
      previewRecipients: allRecipients.slice(0, 5).map((r) => r.email),
      recipients: allRecipients,
      bodyText: params.body,
      rawBody: params.rawBody,
      htmlBody: params.htmlBody,
    });

    return {
      ok: true,
      sentCount: allRecipients.length,
      failedCount: 0,
      failed: [],
      sentEmails: allRecipients.map((r) => r.email),
    };
  },

  // --- EMAIL GROUPS ---
  loadGroups(): GmailEmailGroup[] {
    try {
      const raw = localStorage.getItem(getScopedGmailKey(GROUPS_STORAGE_KEY));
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
      localStorage.setItem(getScopedGmailKey(GROUPS_STORAGE_KEY), JSON.stringify(groups));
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
      const raw = localStorage.getItem(getScopedGmailKey(TEMPLATES_STORAGE_KEY));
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
      localStorage.setItem(getScopedGmailKey(TEMPLATES_STORAGE_KEY), JSON.stringify(templates));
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
        sectionBgColor: normalizeSafeSectionBg(input.sectionBgColor) || undefined,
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
        sectionBgColor: normalizeSafeSectionBg(input.sectionBgColor) || undefined,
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
      const raw = localStorage.getItem(getScopedGmailKey(SCHEDULES_STORAGE_KEY));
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
      localStorage.setItem(getScopedGmailKey(SCHEDULES_STORAGE_KEY), JSON.stringify(schedules));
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

    const inlineImg = prepareSingleInlineImage(schedule.imageUrl || undefined, 'sched');
    const built = buildCustomEmailContent({
      business,
      subject: schedule.subject,
      body: schedule.body,
      imageUrl: inlineImg.imageUrl,
      ctaLabel: schedule.ctaLabel || undefined,
      ctaUrl: schedule.ctaUrl || undefined,
      senderEmail: replyTo || undefined,
      unsubscribeUrl: '{{UNSUBSCRIBE_URL}}',
    });

    const res = await this.sendBulkWithProgress({
      type: 'bulk',
      recipients,
      subject: built.subject,
      body: built.text,
      htmlBody: built.html,
      attachments: inlineImg.attachment ? [inlineImg.attachment] : undefined,
      replyTo: replyTo || undefined,
      meta: {
        newsletterName: business.name || schedule.name || 'Offers & Promotions',
      },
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

  // --- NEWSLETTERS ---
  loadNewsletters(): GmailNewsletter[] {
    try {
      const raw = localStorage.getItem(getScopedGmailKey(NEWSLETTERS_STORAGE_KEY));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((n) => n && n.id && typeof n.name === 'string')
        : [];
    } catch {
      return [];
    }
  },

  saveNewsletters(list: GmailNewsletter[]): void {
    try {
      localStorage.setItem(getScopedGmailKey(NEWSLETTERS_STORAGE_KEY), JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  },

  upsertNewsletter(
    input: Omit<GmailNewsletter, 'id' | 'updatedAt'> & { id?: string }
  ): GmailNewsletter[] {
    const existing = this.loadNewsletters();
    const nowIso = new Date().toISOString();
    if (input.id) {
      const idx = existing.findIndex((n) => n.id === input.id);
      const record: GmailNewsletter = {
        ...input,
        id: input.id,
        name: input.name.trim() || 'Untitled Newsletter',
        updatedAt: nowIso,
      };
      const next =
        idx >= 0
          ? existing.map((n) => (n.id === input.id ? record : n))
          : [record, ...existing];
      this.saveNewsletters(next);
      return next;
    }
    const next: GmailNewsletter[] = [
      {
        ...input,
        id: makeId('gnl'),
        name: input.name.trim() || 'Untitled Newsletter',
        updatedAt: nowIso,
      },
      ...existing,
    ];
    this.saveNewsletters(next);
    return next;
  },

  deleteNewsletter(id: string): GmailNewsletter[] {
    const next = this.loadNewsletters().filter((n) => n.id !== id);
    this.saveNewsletters(next);
    return next;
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
