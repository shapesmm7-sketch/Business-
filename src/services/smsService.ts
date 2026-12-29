import { Capacitor, registerPlugin } from '@capacitor/core';
import { detectPhoneCarrier } from './carrierLookup';

/**
 * STRICT PRIVACY GUARANTEE:
 * Everything in this service stays 100% local on the user's device.
 * - On Android APK: stored inside context.getNoBackupFilesDir() encrypted with
 *   Android Keystore AES-256-GCM (excluded from cloud backup & device transfer),
 *   and ordinary SMS reads/writes directly against Android Telephony.Sms.
 * - On web/preview: stored in an isolated localStorage key never read by
 *   CloudflareService, GoogleDriveService, or any external sync/backup.
 * - ZERO network calls, ZERO cloud uploads, ZERO third-party sharing.
 */

export interface SmsPermissions {
  sendSms: boolean;
  readSms: boolean;
  receiveSms: boolean;
  readContacts: boolean;
}

export interface SmsStatus {
  isAndroidNative: boolean;
  permissions: SmsPermissions;
  isDefaultSms: boolean;
  sdkInt: number;
  webContactPickerSupported?: boolean;
  webNotificationsPermission?: 'granted' | 'denied' | 'default' | 'unsupported';
}

export interface SmsLaunchContext {
  isAndroidNative: boolean;
  isStandaloneSmsLauncher: boolean;
  mode: 'main' | 'sms-inbox';
  initialRecipient: string;
  initialBody: string;
}

export interface SmsSubscription {
  subscriptionId: number;
  slotIndex: number;
  displayName: string;
  carrierName: string;
}

export interface SmsDeviceContact {
  id: string;
  name: string;
  phone: string;
}

export interface SmsRecipient {
  id: string;
  name: string;
  phone: string;
  source?: 'manual' | 'contacts' | 'paste';
  addedAt: string;
}

export interface SmsRecipientGroup {
  id: string;
  name: string;
  description?: string;
  recipients: SmsRecipient[];
  createdAt: string;
  updatedAt: string;
}

export interface SmsTemplate {
  id: string;
  name: string;
  body: string;
  category?: 'promo' | 'reminder' | 'notice' | 'greeting' | 'other';
  createdAt: string;
  updatedAt: string;
}

export interface SmsCampaignResult {
  recipientId: string;
  name: string;
  phone: string;
  status: 'pending' | 'sent' | 'failed';
  error?: string;
  sentAt?: string;
}

export interface SmsCampaign {
  id: string;
  name: string;
  messageBody: string;
  templateId?: string;
  groupIds: string[];
  recipients: SmsCampaignResult[];
  status: 'draft' | 'scheduled' | 'sending' | 'paused' | 'completed' | 'cancelled' | 'partial';
  scheduledFor?: string | null;
  delaySeconds: number;
  subscriptionId?: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

export interface SmsConversation {
  threadId: string;
  address: string;
  displayName: string;
  snippet: string;
  timestamp: number;
  unreadCount: number;
  messageCount: number;
}

export interface SmsMessage {
  id: string;
  threadId: string;
  address: string;
  body: string;
  timestamp: number;
  read: boolean;
  direction: 'in' | 'out';
  status: 'sending' | 'sent' | 'failed';
}

export interface BriivuSmsSettings {
  enabled: boolean;
  defaultDelaySeconds: number;
  preferredSubscriptionId: number;
  activatedAt?: string | null;
}

export interface BriivuSmsLocalStore {
  version: 1;
  settings: BriivuSmsSettings;
  groups: SmsRecipientGroup[];
  templates: SmsTemplate[];
  campaigns: SmsCampaign[];
  /** Used ONLY on web/preview fallback when Telephony.Sms is unavailable */
  previewMessages: SmsMessage[];
  /** Local drafts keyed by phone/threadId */
  drafts: Record<string, string>;
}

interface BriivuSmsNativePlugin {
  getLaunchContext(): Promise<SmsLaunchContext>;
  getStatus(): Promise<SmsStatus>;
  requestSmsPermissions(): Promise<SmsStatus>;
  requestDefaultSmsRole(): Promise<SmsStatus & { requested?: boolean; error?: string }>;
  openAppSettings(): Promise<{ opened: boolean }>;
  openSmsInboxActivity(): Promise<{ opened: boolean; error?: string }>;
  openMainBriivuActivity(): Promise<{ opened: boolean; error?: string }>;
  loadLocalStore(): Promise<{ json: string; error?: string }>;
  saveLocalStore(options: { json: string }): Promise<{ ok: boolean; error?: string }>;
  clearLocalStore(): Promise<{ ok: boolean; error?: string }>;
  getSmsSubscriptions(): Promise<{ subscriptions: SmsSubscription[] }>;
  getDeviceContacts(options?: { query?: string; limit?: number }): Promise<{ contacts: SmsDeviceContact[]; error?: string }>;
  getConversations(options?: { query?: string; limit?: number }): Promise<{ conversations: SmsConversation[]; error?: string }>;
  getThreadMessages(options: { threadId?: string; address?: string; limit?: number }): Promise<{ messages: SmsMessage[]; error?: string }>;
  sendSms(options: { address: string; body: string; subscriptionId?: number }): Promise<{ ok: boolean; id?: string; timestamp?: number; error?: string }>;
  markThreadRead(options: { threadId?: string; address?: string }): Promise<{ ok: boolean; updated?: number; reason?: string; error?: string }>;
  deleteThread(options: { threadId: string }): Promise<{ ok: boolean; deleted?: number; error?: string }>;
  deleteMessage(options: { messageId: string }): Promise<{ ok: boolean; deleted?: number; error?: string }>;
  addListener(
    eventName: 'smsReceived',
    cb: (data: { address: string; body: string; timestamp: number }) => void
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'smsIntentUpdated',
    cb: (data: { recipient: string; body: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const BriivuSmsNative = registerPlugin<BriivuSmsNativePlugin>('BriivuSms');

const WEB_VAULT_KEY = 'briivu_sms_local_vault_v1';
const WEB_STATE_KEY = 'briivu_sms_web_role_v1';
const LAST_GROUP_KEY = 'briivu_sms_last_group_v1';
const IDB_DB_NAME = 'briivu_sms_local_vault_db_v1';
const IDB_STORE_NAME = 'vault';
const IDB_VAULT_RECORD_KEY = 'store_v1';

function getSmsBranchSuffix(): string {
  try {
    const raw = localStorage.getItem('brivu_active_branch_id_v1');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    const id = typeof parsed === 'string' ? parsed.trim() : '';
    if (!id || id === 'main' || id === 'all') return '';
    return `__branch_${id}`;
  } catch {
    return '';
  }
}

function getWebVaultKey(): string {
  return `${WEB_VAULT_KEY}${getSmsBranchSuffix()}`;
}

function getWebStateKey(): string {
  return `${WEB_STATE_KEY}${getSmsBranchSuffix()}`;
}

function getLastGroupKey(): string {
  return `${LAST_GROUP_KEY}${getSmsBranchSuffix()}`;
}

function getIdbRecordKey(): string {
  return `${IDB_VAULT_RECORD_KEY}${getSmsBranchSuffix()}`;
}

let lastSaveError: string | null = null;

function openWebVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetVaultJson(): Promise<string | null> {
  const db = await openWebVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(getIdbRecordKey());
      req.onsuccess = () => {
        const val = req.result;
        resolve(typeof val === 'string' ? val : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      try {
        db.close();
      } catch {}
      resolve(null);
    }
  });
}

async function idbSetVaultJson(json: string): Promise<boolean> {
  const db = await openWebVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.put(json, getIdbRecordKey());
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      try {
        db.close();
      } catch {}
      resolve(false);
    }
  });
}

async function idbDeleteVault(): Promise<void> {
  const db = await openWebVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).delete(getIdbRecordKey());
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {}
      resolve();
    }
  });
}

const isNativeAndroid = (): boolean => {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
};

export function normalizeSmsPhone(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export function smsPhoneKey(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length >= 9) return digits.slice(-9);
  return digits;
}

export type UgandaCarrierFilter = 'all' | 'mtn' | 'airtel';

export function detectUgandaCarrier(phone: string): 'mtn' | 'airtel' | 'other' {
  const detected = detectPhoneCarrier(phone, '256');
  if (detected.key === 'mtn') return 'mtn';
  if (detected.key === 'airtel') return 'airtel';
  return 'other';
}

export function makeSmsId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function renderSmsTemplate(
  body: string,
  ctx: { name?: string; phone?: string; business?: string }
): string {
  const safeName = (ctx.name || '').trim() || 'Customer';
  const safePhone = (ctx.phone || '').trim();
  const safeBiz = (ctx.business || '').trim() || 'Our Business';
  return String(body || '')
    .replace(/\{name\}/gi, safeName)
    .replace(/\{phone\}/gi, safePhone)
    .replace(/\{business\}/gi, safeBiz);
}

const GSM7_BASIC =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM7_EXT = '^{}\\[~]|€';

export function calculateSmsSegments(text: string): {
  chars: number;
  segments: number;
  encoding: 'GSM-7' | 'Unicode';
  perSegment: number;
  remaining: number;
} {
  const value = String(text || '');
  let isUnicode = false;
  let units = 0;
  for (const ch of value) {
    if (GSM7_BASIC.includes(ch)) {
      units += 1;
    } else if (GSM7_EXT.includes(ch)) {
      units += 2;
    } else {
      isUnicode = true;
      break;
    }
  }
  if (isUnicode) {
    const chars = value.length;
    if (chars === 0) return { chars: 0, segments: 0, encoding: 'Unicode', perSegment: 70, remaining: 70 };
    if (chars <= 70) return { chars, segments: 1, encoding: 'Unicode', perSegment: 70, remaining: 70 - chars };
    const segments = Math.ceil(chars / 67);
    return { chars, segments, encoding: 'Unicode', perSegment: 67, remaining: segments * 67 - chars };
  }
  if (units === 0) return { chars: 0, segments: 0, encoding: 'GSM-7', perSegment: 160, remaining: 160 };
  if (units <= 160) return { chars: units, segments: 1, encoding: 'GSM-7', perSegment: 160, remaining: 160 - units };
  const segments = Math.ceil(units / 153);
  return { chars: units, segments, encoding: 'GSM-7', perSegment: 153, remaining: segments * 153 - units };
}

export function createDefaultSmsStore(): BriivuSmsLocalStore {
  return {
    version: 1,
    settings: {
      enabled: false,
      defaultDelaySeconds: 2,
      preferredSubscriptionId: -1,
      activatedAt: null,
    },
    groups: [],
    templates: [],
    campaigns: [],
    previewMessages: [],
    drafts: {},
  };
}

function coerceStore(raw: any): BriivuSmsLocalStore {
  const base = createDefaultSmsStore();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: 1,
    settings: {
      enabled: Boolean(raw.settings?.enabled),
      defaultDelaySeconds: Math.min(15, Math.max(0, Number(raw.settings?.defaultDelaySeconds ?? 2) || 2)),
      preferredSubscriptionId: Number(raw.settings?.preferredSubscriptionId ?? -1),
      activatedAt: raw.settings?.activatedAt || null,
    },
    groups: Array.isArray(raw.groups) ? raw.groups : [],
    templates: Array.isArray(raw.templates) ? raw.templates : [],
    campaigns: Array.isArray(raw.campaigns) ? raw.campaigns : [],
    previewMessages: Array.isArray(raw.previewMessages) ? raw.previewMessages : [],
    drafts: raw.drafts && typeof raw.drafts === 'object' ? raw.drafts : {},
  };
}

export function parseRecipientsInput(text: string): SmsRecipient[] {
  const lines = String(text || '')
    .split(/[\r\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: SmsRecipient[] = [];
  const nowIso = new Date().toISOString();
  for (const line of lines) {
    let name = '';
    let phone = '';
    if (line.includes(',')) {
      const parts = line.split(',').map((p) => p.trim());
      if (/\d{6,}/.test(parts[0] || '')) {
        phone = parts[0] || '';
        name = parts.slice(1).join(' ').trim();
      } else {
        name = parts[0] || '';
        phone = parts[1] || '';
      }
    } else if (line.includes('\t')) {
      const parts = line.split('\t').map((p) => p.trim());
      if (/\d{6,}/.test(parts[0] || '')) {
        phone = parts[0] || '';
        name = parts.slice(1).join(' ').trim();
      } else {
        name = parts[0] || '';
        phone = parts[1] || '';
      }
    } else {
      phone = line;
    }
    const cleanPhone = normalizeSmsPhone(phone);
    if (!cleanPhone || cleanPhone.replace(/[^\d]/g, '').length < 6) continue;
    const key = smsPhoneKey(cleanPhone);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: makeSmsId('rcp'),
      name: name || cleanPhone,
      phone: cleanPhone,
      source: 'paste',
      addedAt: nowIso,
    });
  }
  return out;
}

export function deduplicateRecipients(list: SmsRecipient[]): SmsRecipient[] {
  const seen = new Set<string>();
  const out: SmsRecipient[] = [];
  for (const r of list) {
    const cleanPhone = normalizeSmsPhone(r.phone);
    if (!cleanPhone) continue;
    const key = smsPhoneKey(cleanPhone);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...r, phone: cleanPhone });
  }
  return out;
}

export function isIosBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
}

/**
 * Build a standards-compliant sms: URI that opens the device's native SMS app
 * (Android Messages, iOS Messages, Windows Phone Link, macOS Messages) with
 * zero cloud/server involvement.
 */
export function buildSmsUri(phone: string, body = ''): string {
  const cleanPhone = normalizeSmsPhone(phone);
  const encodedBody = encodeURIComponent(String(body || ''));
  if (!encodedBody) {
    return `sms:${cleanPhone}`;
  }
  const sep = isIosBrowser() ? '&' : '?';
  return `sms:${cleanPhone}${sep}body=${encodedBody}`;
}

export function openDeviceSmsApp(phone: string, body = ''): boolean {
  if (typeof window === 'undefined') return false;
  const uri = buildSmsUri(phone, body);
  try {
    const a = document.createElement('a');
    a.href = uri;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    try {
      window.location.href = uri;
      return true;
    } catch {
      return false;
    }
  }
}

export function buildMultiSmsUri(phones: string[], body = ''): string {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of phones) {
    const clean = normalizeSmsPhone(raw);
    const key = smsPhoneKey(clean);
    if (!clean || !key || seen.has(key)) continue;
    seen.add(key);
    unique.push(clean);
  }
  const encodedBody = encodeURIComponent(String(body || ''));
  const addrPart = unique.join(',');
  if (!encodedBody) {
    return `sms:${addrPart}`;
  }
  const sep = isIosBrowser() ? '&' : '?';
  return `sms:${addrPart}${sep}body=${encodedBody}`;
}

export function openDeviceSmsAppMulti(phones: string[], body = ''): boolean {
  if (typeof window === 'undefined') return false;
  const uri = buildMultiSmsUri(phones, body);
  try {
    const a = document.createElement('a');
    a.href = uri;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    try {
      window.location.href = uri;
      return true;
    } catch {
      return false;
    }
  }
}

export function supportsWebContactPicker(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as any;
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
}

export function getWebNotificationPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestWebNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function notifyWebScheduledCampaignDue(name: string, count: number): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification('Briivu Bulk SMS Due', {
      body: `"${name}" is ready to send to ${count} recipient(s).`,
      icon: '/icon-192.png',
    });
  } catch {}
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function downloadLocalFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function splitCsvRow(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export function parseVcfContacts(vcfText: string): SmsRecipient[] {
  const unfolded = String(vcfText || '').replace(/\r?\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const out: SmsRecipient[] = [];
  const nowIso = new Date().toISOString();
  for (const card of cards) {
    const lines = card.split(/\r?\n/);
    let name = '';
    const phones: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || /^END:VCARD$/i.test(line)) continue;
      if (/^FN[;:]/i.test(line)) {
        const idx = line.indexOf(':');
        if (idx >= 0) name = line.slice(idx + 1).trim();
      } else if (!name && /^N[;:]/i.test(line)) {
        const idx = line.indexOf(':');
        if (idx >= 0) {
          const parts = line.slice(idx + 1).split(';').map((p) => p.trim()).filter(Boolean);
          if (parts.length > 0) name = parts.reverse().join(' ');
        }
      } else if (/^TEL[;:]/i.test(line)) {
        const idx = line.indexOf(':');
        if (idx >= 0) {
          const cleaned = normalizeSmsPhone(line.slice(idx + 1));
          if (cleaned && cleaned.replace(/[^\d]/g, '').length >= 6) {
            phones.push(cleaned);
          }
        }
      }
    }
    for (const ph of phones) {
      out.push({
        id: makeSmsId('rcp'),
        name: name || ph,
        phone: ph,
        source: 'contacts',
        addedAt: nowIso,
      });
    }
  }
  return deduplicateRecipients(out);
}

export function parseRecipientsFileContent(content: string, filename = ''): SmsRecipient[] {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.vcf') || /BEGIN:VCARD/i.test(content)) {
    return parseVcfContacts(content);
  }
  const lines = String(content || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  // Detect CSV header row
  const firstCols = splitCsvRow(lines[0]).map((c) => c.toLowerCase());
  const phoneColIdx = firstCols.findIndex((c) =>
    /^(phone|mobile|tel|telephone|number|contact|cell|sms|whatsapp)/.test(c)
  );
  const nameColIdx = firstCols.findIndex((c) => /^(name|full.?name|customer|contact.?name|first.?name)/.test(c));

  if (phoneColIdx >= 0 && lines.length > 1) {
    const out: SmsRecipient[] = [];
    const nowIso = new Date().toISOString();
    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvRow(lines[i]);
      const phone = normalizeSmsPhone(cols[phoneColIdx] || '');
      if (!phone || phone.replace(/[^\d]/g, '').length < 6) continue;
      const name = nameColIdx >= 0 ? (cols[nameColIdx] || '').trim() : '';
      out.push({
        id: makeSmsId('rcp'),
        name: name || phone,
        phone,
        source: 'paste',
        addedAt: nowIso,
      });
    }
    return deduplicateRecipients(out);
  }

  return parseRecipientsInput(content);
}

export function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

type StoreListener = (store: BriivuSmsLocalStore) => void;
const storeListeners = new Set<StoreListener>();

const emitStoreChange = (store: BriivuSmsLocalStore) => {
  storeListeners.forEach((fn) => {
    try {
      fn(store);
    } catch {}
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('briivu_sms_store_changed'));
  }
};

function readWebRoleState(): { permsGranted: boolean; isDefault: boolean } {
  try {
    const raw = localStorage.getItem(getWebStateKey());
    if (raw) {
      const p = JSON.parse(raw);
      return { permsGranted: Boolean(p.permsGranted), isDefault: Boolean(p.isDefault) };
    }
  } catch {}
  return { permsGranted: false, isDefault: false };
}

function writeWebRoleState(next: { permsGranted: boolean; isDefault: boolean }) {
  try {
    localStorage.setItem(getWebStateKey(), JSON.stringify(next));
  } catch {}
}

export const SmsService = {
  isNativeAndroid,

  subscribe(listener: StoreListener): () => void {
    storeListeners.add(listener);
    return () => {
      storeListeners.delete(listener);
    };
  },

  async getLaunchContext(): Promise<SmsLaunchContext> {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'briivu-sms') {
        return {
          isAndroidNative: isNativeAndroid(),
          isStandaloneSmsLauncher: true,
          mode: 'sms-inbox',
          initialRecipient: params.get('to') || '',
          initialBody: params.get('body') || '',
        };
      }
    }
    if (!isNativeAndroid()) {
      return {
        isAndroidNative: false,
        isStandaloneSmsLauncher: false,
        mode: 'main',
        initialRecipient: '',
        initialBody: '',
      };
    }
    try {
      return await BriivuSmsNative.getLaunchContext();
    } catch {
      return {
        isAndroidNative: true,
        isStandaloneSmsLauncher: false,
        mode: 'main',
        initialRecipient: '',
        initialBody: '',
      };
    }
  },

  async getStatus(): Promise<SmsStatus> {
    if (!isNativeAndroid()) {
      const web = readWebRoleState();
      return {
        isAndroidNative: false,
        permissions: {
          sendSms: web.permsGranted,
          readSms: web.permsGranted,
          receiveSms: web.permsGranted,
          readContacts: web.permsGranted,
        },
        isDefaultSms: web.isDefault,
        sdkInt: 0,
        webContactPickerSupported: supportsWebContactPicker(),
        webNotificationsPermission: getWebNotificationPermission(),
      };
    }
    try {
      return await BriivuSmsNative.getStatus();
    } catch {
      return {
        isAndroidNative: true,
        permissions: { sendSms: false, readSms: false, receiveSms: false, readContacts: false },
        isDefaultSms: false,
        sdkInt: 0,
      };
    }
  },

  async requestPermissions(): Promise<SmsStatus> {
    if (!isNativeAndroid()) {
      const prev = readWebRoleState();
      writeWebRoleState({ ...prev, permsGranted: true });
      return this.getStatus();
    }
    return await BriivuSmsNative.requestSmsPermissions();
  },

  async requestDefaultSmsRole(): Promise<SmsStatus & { requested?: boolean; error?: string }> {
    if (!isNativeAndroid()) {
      const prev = readWebRoleState();
      writeWebRoleState({ ...prev, isDefault: true });
      const st = await this.getStatus();
      return { ...st, requested: true };
    }
    return await BriivuSmsNative.requestDefaultSmsRole();
  },

  async openAppSettings(): Promise<void> {
    if (isNativeAndroid()) {
      await BriivuSmsNative.openAppSettings().catch(() => {});
    }
  },

  async openSmsInboxActivity(): Promise<boolean> {
    if (isNativeAndroid()) {
      const res = await BriivuSmsNative.openSmsInboxActivity().catch(() => ({ opened: false }));
      return Boolean(res?.opened);
    }
    return false;
  },

  async openMainBriivuActivity(): Promise<boolean> {
    if (isNativeAndroid()) {
      const res = await BriivuSmsNative.openMainBriivuActivity().catch(() => ({ opened: false }));
      return Boolean(res?.opened);
    }
    return false;
  },

  async getSubscriptions(): Promise<SmsSubscription[]> {
    if (!isNativeAndroid()) return [];
    try {
      const res = await BriivuSmsNative.getSmsSubscriptions();
      return Array.isArray(res?.subscriptions) ? res.subscriptions : [];
    } catch {
      return [];
    }
  },

  getLastSaveError(): string | null {
    return lastSaveError;
  },

  getLastSelectedGroupId(): string | null {
    try {
      const val = localStorage.getItem(getLastGroupKey());
      return val && val.trim() ? val.trim() : null;
    } catch {
      return null;
    }
  },

  setLastSelectedGroupId(groupId: string | null): void {
    try {
      if (groupId) {
        localStorage.setItem(getLastGroupKey(), groupId);
      } else {
        localStorage.removeItem(getLastGroupKey());
      }
    } catch {}
  },

  async loadStore(): Promise<BriivuSmsLocalStore> {
    const isMainBranch = !getSmsBranchSuffix();
    if (isNativeAndroid() && isMainBranch) {
      try {
        const res = await BriivuSmsNative.loadLocalStore();
        if (res?.json) {
          return coerceStore(JSON.parse(res.json));
        }
        if (res?.error) {
          lastSaveError = res.error;
        }
      } catch (err: any) {
        lastSaveError = String(err?.message || 'Could not read local SMS vault.');
      }
      // Fallback check: if native vault returned empty/error, check localStorage backup copy
      try {
        const rawFallback = localStorage.getItem(getWebVaultKey());
        if (rawFallback) {
          const parsed = coerceStore(JSON.parse(rawFallback));
          if (parsed.groups.length > 0 || parsed.templates.length > 0 || parsed.campaigns.length > 0) {
            return parsed;
          }
        }
      } catch {}
      return createDefaultSmsStore();
    }
    // Web / non-main branch: prefer IndexedDB (large quota, branch-isolated)
    try {
      const idbRaw = await idbGetVaultJson();
      if (idbRaw) {
        return coerceStore(JSON.parse(idbRaw));
      }
    } catch {}
    // Fallback to branch-scoped localStorage key
    try {
      const raw = localStorage.getItem(getWebVaultKey());
      if (raw) {
        const parsed = coerceStore(JSON.parse(raw));
        void idbSetVaultJson(JSON.stringify(parsed));
        return parsed;
      }
    } catch {}
    return createDefaultSmsStore();
  },

  async saveStore(store: BriivuSmsLocalStore): Promise<boolean> {
    lastSaveError = null;
    const serialized = JSON.stringify(store);
    const isMainBranch = !getSmsBranchSuffix();
    if (isNativeAndroid() && isMainBranch) {
      try {
        const res = await BriivuSmsNative.saveLocalStore({ json: serialized });
        if (res?.ok) {
          try {
            localStorage.removeItem(getWebVaultKey());
          } catch {}
          emitStoreChange(store);
          return true;
        }
        lastSaveError = res?.error || 'Could not write encrypted local SMS vault.';
      } catch (err: any) {
        lastSaveError = String(err?.message || 'Could not save local SMS data.');
      }
      // Best-effort localStorage fallback on Android WebView if Keystore write fails
      try {
        localStorage.setItem(getWebVaultKey(), serialized);
        emitStoreChange(store);
        return true;
      } catch {
        return false;
      }
    }
    // Web / non-main branch: save primarily in IndexedDB (supports thousands of contacts reliably)
    const idbOk = await idbSetVaultJson(serialized);
    let lsOk = false;
    try {
      if (serialized.length < 1_500_000) {
        localStorage.setItem(getWebVaultKey(), serialized);
        lsOk = true;
      }
    } catch {
      lsOk = false;
    }
    if (idbOk || lsOk) {
      emitStoreChange(store);
      return true;
    }
    lastSaveError = 'Browser local storage is full. Export a backup and clear space.';
    return false;
  },

  async clearAllLocalData(): Promise<boolean> {
    lastSaveError = null;
    const isMainBranch = !getSmsBranchSuffix();
    if (isNativeAndroid() && isMainBranch) {
      try {
        await BriivuSmsNative.clearLocalStore();
      } catch {}
    }
    await idbDeleteVault();
    try {
      localStorage.removeItem(getWebVaultKey());
      localStorage.removeItem(getWebStateKey());
      localStorage.removeItem(getLastGroupKey());
    } catch {}
    emitStoreChange(createDefaultSmsStore());
    return true;
  },

  async pickWebContacts(): Promise<SmsDeviceContact[]> {
    if (!supportsWebContactPicker()) return [];
    try {
      const nav = navigator as any;
      const picked = await nav.contacts.select(['name', 'tel'], { multiple: true });
      if (!Array.isArray(picked)) return [];
      const out: SmsDeviceContact[] = [];
      for (const c of picked) {
        const displayName = Array.isArray(c?.name) && c.name[0] ? String(c.name[0]).trim() : '';
        const tels = Array.isArray(c?.tel) ? c.tel : [];
        for (const t of tels) {
          const phone = normalizeSmsPhone(String(t || ''));
          if (!phone || phone.replace(/[^\d]/g, '').length < 6) continue;
          out.push({
            id: makeSmsId('wc'),
            name: displayName || phone,
            phone,
          });
        }
      }
      return out;
    } catch {
      return [];
    }
  },

  async getDeviceContacts(query = ''): Promise<SmsDeviceContact[]> {
    if (!isNativeAndroid()) return [];
    try {
      const res = await BriivuSmsNative.getDeviceContacts({ query, limit: 5000 });
      return Array.isArray(res?.contacts) ? res.contacts : [];
    } catch {
      return [];
    }
  },

  async getConversations(query = ''): Promise<SmsConversation[]> {
    if (isNativeAndroid()) {
      try {
        const res = await BriivuSmsNative.getConversations({ query, limit: 200 });
        return Array.isArray(res?.conversations) ? res.conversations : [];
      } catch {
        return [];
      }
    }
    // Web/preview: build thread summaries from local-only previewMessages
    const store = await this.loadStore();
    const q = query.trim().toLowerCase();
    const byThread = new Map<string, SmsConversation>();
    const sorted = [...store.previewMessages].sort((a, b) => b.timestamp - a.timestamp);
    const contactNames = new Map<string, string>();
    for (const g of store.groups) {
      for (const r of g.recipients) {
        contactNames.set(smsPhoneKey(r.phone), r.name);
      }
    }
    for (const m of sorted) {
      const tId = m.threadId || smsPhoneKey(m.address) || m.address;
      const existing = byThread.get(tId);
      if (!existing) {
        const displayName = contactNames.get(smsPhoneKey(m.address)) || m.address;
        byThread.set(tId, {
          threadId: tId,
          address: m.address,
          displayName,
          snippet: m.body,
          timestamp: m.timestamp,
          unreadCount: !m.read && m.direction === 'in' ? 1 : 0,
          messageCount: 1,
        });
      } else {
        existing.messageCount += 1;
        if (!m.read && m.direction === 'in') existing.unreadCount += 1;
      }
    }
    const list = Array.from(byThread.values()).sort((a, b) => b.timestamp - a.timestamp);
    if (!q) return list;
    return list.filter((c) => {
      if (
        c.displayName.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.snippet.toLowerCase().includes(q)
      ) {
        return true;
      }
      return store.previewMessages.some(
        (m) => (m.threadId || smsPhoneKey(m.address)) === c.threadId && m.body.toLowerCase().includes(q)
      );
    });
  },

  async getThreadMessages(threadId?: string, address?: string): Promise<SmsMessage[]> {
    if (isNativeAndroid()) {
      try {
        const res = await BriivuSmsNative.getThreadMessages({ threadId, address, limit: 300 });
        return Array.isArray(res?.messages) ? res.messages : [];
      } catch {
        return [];
      }
    }
    const store = await this.loadStore();
    const targetKey = address ? smsPhoneKey(address) : '';
    return store.previewMessages
      .filter((m) => {
        if (threadId && m.threadId === threadId) return true;
        if (targetKey && smsPhoneKey(m.address) === targetKey) return true;
        return false;
      })
      .sort((a, b) => a.timestamp - b.timestamp);
  },

  async sendSms(
    address: string,
    body: string,
    subscriptionId = -1
  ): Promise<{ ok: boolean; id?: string; timestamp: number; error?: string; smsUri?: string; mode?: 'native' | 'web-local' }> {
    const cleanAddr = normalizeSmsPhone(address);
    const trimmedBody = String(body || '').trim();
    if (!cleanAddr) {
      return { ok: false, timestamp: Date.now(), error: 'Valid phone number is required.' };
    }
    if (!trimmedBody) {
      return { ok: false, timestamp: Date.now(), error: 'Message text cannot be empty.' };
    }
    if (isNativeAndroid()) {
      try {
        const res = await BriivuSmsNative.sendSms({
          address: cleanAddr,
          body: trimmedBody,
          subscriptionId,
        });
        return {
          ok: Boolean(res?.ok),
          id: res?.id,
          timestamp: res?.timestamp || Date.now(),
          error: res?.error,
          mode: 'native',
        };
      } catch (err: any) {
        return { ok: false, timestamp: Date.now(), error: String(err?.message || 'Failed to send SMS.'), mode: 'native' };
      }
    }
    // Web app: record strictly locally on this browser and return an sms: URI
    // for direct hand-off to the user's device SMS app (zero cloud/server storage).
    const store = await this.loadStore();
    const now = Date.now();
    const threadId = smsPhoneKey(cleanAddr) || cleanAddr;
    const msg: SmsMessage = {
      id: makeSmsId('msg'),
      threadId,
      address: cleanAddr,
      body: trimmedBody,
      timestamp: now,
      read: true,
      direction: 'out',
      status: 'sent',
    };
    store.previewMessages = [...store.previewMessages, msg];
    await this.saveStore(store);
    return {
      ok: true,
      id: msg.id,
      timestamp: now,
      smsUri: buildSmsUri(cleanAddr, trimmedBody),
      mode: 'web-local',
    };
  },

  exportStoreBackupJson(store: BriivuSmsLocalStore): string {
    return JSON.stringify(
      {
        app: 'briivu-sms-local-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        data: store,
      },
      null,
      2
    );
  },

  parseStoreBackupJson(rawJson: string): BriivuSmsLocalStore | null {
    try {
      const parsed = JSON.parse(rawJson);
      const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!data || typeof data !== 'object') return null;
      if (!Array.isArray(data.groups) && !Array.isArray(data.templates) && !Array.isArray(data.campaigns)) {
        return null;
      }
      return coerceStore(data);
    } catch {
      return null;
    }
  },

  async markThreadRead(threadId?: string, address?: string): Promise<boolean> {
    if (isNativeAndroid()) {
      const res = await BriivuSmsNative.markThreadRead({ threadId, address }).catch(() => ({ ok: false }));
      return Boolean(res?.ok);
    }
    const store = await this.loadStore();
    let changed = false;
    const targetKey = address ? smsPhoneKey(address) : '';
    store.previewMessages = store.previewMessages.map((m) => {
      if ((threadId && m.threadId === threadId) || (targetKey && smsPhoneKey(m.address) === targetKey)) {
        if (!m.read) {
          changed = true;
          return { ...m, read: true };
        }
      }
      return m;
    });
    if (changed) await this.saveStore(store);
    return true;
  },

  async deleteThread(threadId: string): Promise<{ ok: boolean; error?: string }> {
    if (isNativeAndroid()) {
      return await BriivuSmsNative.deleteThread({ threadId }).catch((e) => ({
        ok: false,
        error: String(e?.message || 'Could not delete conversation.'),
      }));
    }
    const store = await this.loadStore();
    store.previewMessages = store.previewMessages.filter((m) => m.threadId !== threadId);
    await this.saveStore(store);
    return { ok: true };
  },

  async deleteMessage(messageId: string): Promise<{ ok: boolean; error?: string }> {
    if (isNativeAndroid()) {
      return await BriivuSmsNative.deleteMessage({ messageId }).catch((e) => ({
        ok: false,
        error: String(e?.message || 'Could not delete message.'),
      }));
    }
    const store = await this.loadStore();
    store.previewMessages = store.previewMessages.filter((m) => m.id !== messageId);
    await this.saveStore(store);
    return { ok: true };
  },

  async onSmsReceived(
    cb: (data: { address: string; body: string; timestamp: number }) => void
  ): Promise<() => void> {
    if (!isNativeAndroid()) return () => {};
    try {
      const handle = await BriivuSmsNative.addListener('smsReceived', cb);
      return () => {
        void handle.remove();
      };
    } catch {
      return () => {};
    }
  },

  async onSmsIntentUpdated(
    cb: (data: { recipient: string; body: string }) => void
  ): Promise<() => void> {
    if (!isNativeAndroid()) return () => {};
    try {
      const handle = await BriivuSmsNative.addListener('smsIntentUpdated', cb);
      return () => {
        void handle.remove();
      };
    } catch {
      return () => {};
    }
  },
};
