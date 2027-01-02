import {
  EfrisAccountConfig,
  EfrisBranch,
  EfrisCommodityCategory,
  EfrisCustomsUnitItem,
  EfrisDictionaryData,
  EfrisEnvironment,
  EfrisExciseDutyItem,
  EfrisInvoiceItemInput,
  EfrisInvoiceRecord,
  EfrisPayWayOption,
  EfrisProductMapping,
  EfrisTaxCategory,
  EfrisTinLookupResult,
  EfrisUnitOption,
  GoogleIntegrationConnection,
  SocialAccountAnalytics,
  SocialAccountConnection,
  SocialConfiguredProviders,
  SocialPlatformId,
  SocialPostStatus,
  SocialScheduledPost,
  TikTokPostOptions,
} from '../types';
import {
  buildT109InvoicePayload,
  buildT110CreditNotePayload,
  buildT130GoodsPayload,
  buildT131StockPayload,
  callEfrisInterface,
  DEFAULT_EFRIS_PRODUCTION_URL,
  DEFAULT_EFRIS_QR_PREFIX,
  DEFAULT_EFRIS_SANDBOX_URL,
  EfrisConnectionConfig,
  formatEfrisEatDate,
  formatEfrisEatTimestamp,
  isValidDeliveryTermsCode,
  resolveDefaultEfrisUrl,
  round2,
  truncate2,
  validateRsaPrivateKeyPem,
  validateT109ExportPieceUnit,
  validateT130CustomsUnits,
} from './efrisClient';
import {
  URA_CUSTOMS_PACKAGE_UNITS,
  URA_CUSTOMS_SUPPLEMENTARY_UNITS,
  URA_DELIVERY_TERMS,
} from '../data/uraCustomsUnits';
import {
  ATPROTO_CLIENT_METADATA_PATH,
  completeAtprotoOAuthCallback,
  ensureAtprotoD1Tables,
  fetchAtprotoAuthorPostsAndMetrics,
  getAtprotoClientOrigin,
  publishAtprotoPost,
  revokeAtprotoSession,
  startAtprotoOAuth,
} from './atprotoOAuth';
import {
  exchangeGoogleOAuthCallback,
  GOOGLE_SERVICE_LABELS,
  handleGoogleIntegrationsRoutes,
  isGoogleServiceProviderKey,
  mapGoogleRowToConnection,
} from './googleIntegrationsApi';

export interface IntegrationsEnv {
  APP_URL?: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_MAPS_API_KEY?: string;
  GOOGLE_ADS_DEVELOPER_TOKEN?: string;
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  META_VERIFY_TOKEN?: string;
  META_REDIRECT_URI?: string;
  META_INSTAGRAM_CONFIG_ID?: string;
  INSTAGRAM_APP_ID?: string;
  INSTAGRAM_APP_SECRET?: string;
  INSTAGRAM_REDIRECT_URI?: string;
  THREADS_APP_ID?: string;
  THREADS_APP_SECRET?: string;
  THREADS_REDIRECT_URI?: string;
  TIKTOK_CLIENT_KEY?: string;
  TIKTOK_CLIENT_SECRET?: string;
  TIKTOK_APP_ID?: string;
  TIKTOK_REDIRECT_URI?: string;
  YOUTUBE_REDIRECT_URI?: string;
  LINKEDIN_APP_ID?: string;
  LINKEDIN_CLIENT_ID?: string;
  LINKEDIN_CLIENT_SECRET?: string;
  LINKEDIN_REDIRECT_URI?: string;
  PINTEREST_APP_ID?: string;
  PINTEREST_CLIENT_ID?: string;
  PINTEREST_APP_SECRET?: string;
  PINTEREST_SECRET_KEY?: string;
  PINTEREST_CLIENT_SECRET?: string;
  PINTEREST_ACCESS_TOKEN?: string;
  PINTEREST_SANDBOX_ACCESS_TOKEN?: string;
  PINTEREST_REDIRECT_URI?: string;
  PINTEREST_SANDBOX?: string;
  PINTEREST_API_BASE?: string;
  TUMBLR_CONSUMER_KEY?: string;
  TUMBLR_CONSUMER_SECRET?: string;
  TUMBLR_CLIENT_ID?: string;
  TUMBLR_CLIENT_SECRET?: string;
  TUMBLR_REDIRECT_URI?: string;
  MASTODON_CLIENT_KEY?: string;
  MASTODON_CLIENT_SECRET?: string;
  TELEGRAM_API_ID?: string;
  TELEGRAM_APP_API_HASH?: string;
  TELEGRAM_API_URI?: string;
}

const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '97897075021-g672moeae0a7i2834ipcjpot5u7fur8e.apps.googleusercontent.com';
const DEFAULT_WORKER_ORIGIN = 'https://briivu.com';
const DEFAULT_META_APP_ID = '29421983497452868';
const DEFAULT_META_INSTAGRAM_CONFIG_ID = '4365874440211047';
const DEFAULT_META_VERIFY_TOKEN = 'BRIIVU_VERIFY_2026';
const LEGACY_META_VERIFY_TOKEN = 'BRIVU_VERIFY_2026';

const VALID_SOCIAL_PLATFORMS = new Set<SocialPlatformId>([
  'whatsapp',
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'telegram',
  'threads',
  'linkedin',
  'pinterest',
  'tumblr',
  'bluesky',
  'mastodon',
]);

const integrationsTablesReadyCache = new WeakMap<object, Promise<void>>();

export async function ensureIntegrationsD1Tables(
  db: any,
  executeD1Batch: (db: any, statements: any[], chunkSize?: number) => Promise<void>
): Promise<void> {
  if (!db) return;
  const cached = integrationsTablesReadyCache.get(db);
  if (cached) return cached;
  const initPromise = (async () => {
  const statements = [
    db.prepare(`
      CREATE TABLE IF NOT EXISTS integrations_connections (
        id TEXT PRIMARY KEY,
        user_email TEXT NOT NULL,
        provider TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL,
        display_name TEXT,
        account_handle TEXT,
        account_id TEXT,
        config_json TEXT,
        secret_json TEXT,
        analytics_json TEXT,
        last_synced_at TEXT,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_integrations_user_provider ON integrations_connections(user_email, provider)`
    ),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS efris_product_mappings (
        id TEXT PRIMARY KEY,
        user_email TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        sku TEXT,
        commodity_code TEXT,
        commodity_name TEXT,
        measure_unit_code TEXT NOT NULL,
        measure_unit_label TEXT,
        tax_category TEXT NOT NULL,
        selling_price REAL DEFAULT 0,
        tax_rate REAL DEFAULT 18,
        ura_goods_code TEXT,
        sync_status TEXT NOT NULL,
        last_synced_at TEXT,
        last_error TEXT,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_efris_map_user_prod ON efris_product_mappings(user_email, product_id)`
    ),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS social_posts (
        id TEXT PRIMARY KEY,
        user_email TEXT NOT NULL,
        platforms_json TEXT NOT NULL,
        content TEXT NOT NULL,
        media_url TEXT,
        product_id TEXT,
        product_name TEXT,
        status TEXT NOT NULL,
        scheduled_for TEXT,
        published_at TEXT,
        results_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_social_posts_user ON social_posts(user_email)`),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_social_posts_due ON social_posts(status, scheduled_for)`
    ),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS whatsapp_message_status (
        wamid TEXT PRIMARY KEY,
        post_id TEXT NOT NULL,
        user_email TEXT NOT NULL,
        recipient_phone TEXT,
        delivery_status TEXT NOT NULL,
        error_code INTEGER,
        error_title TEXT,
        error_message TEXT,
        raw_timestamp TEXT,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_wa_msg_status_post ON whatsapp_message_status(post_id)`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_wa_msg_status_user ON whatsapp_message_status(user_email)`
    ),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS oauth_pending_states (
        state TEXT PRIMARY KEY,
        nonce_hash TEXT NOT NULL,
        user_email TEXT NOT NULL,
        provider TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        code_verifier TEXT,
        launch_hash TEXT,
        provider_auth_url TEXT,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_oauth_states_exp ON oauth_pending_states(expires_at)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS efris_cache (
        cache_key TEXT PRIMARY KEY,
        user_email TEXT NOT NULL,
        cache_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        expires_at TEXT
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_efris_cache_user ON efris_cache(user_email, cache_type)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS efris_invoices (
        id TEXT PRIMARY KEY,
        user_email TEXT NOT NULL,
        reference_no TEXT NOT NULL,
        invoice_id TEXT,
        invoice_no TEXT,
        antifake_code TEXT,
        qr_code TEXT,
        invoice_kind TEXT NOT NULL,
        invoice_type TEXT NOT NULL,
        buyer_type TEXT NOT NULL,
        buyer_tin TEXT,
        buyer_nin_brn TEXT,
        buyer_legal_name TEXT,
        buyer_business_name TEXT,
        buyer_email TEXT,
        buyer_mobile_phone TEXT,
        buyer_address TEXT,
        currency TEXT NOT NULL,
        payment_mode TEXT NOT NULL,
        net_amount REAL DEFAULT 0,
        tax_amount REAL DEFAULT 0,
        gross_amount REAL DEFAULT 0,
        issued_at TEXT NOT NULL,
        status TEXT NOT NULL,
        credit_note_ref_no TEXT,
        credit_note_id TEXT,
        credit_note_no TEXT,
        credit_note_status TEXT,
        items_json TEXT NOT NULL,
        remarks TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_efris_invoices_user ON efris_invoices(user_email, created_at DESC)`),
    db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_efris_invoices_user_ref ON efris_invoices(user_email, reference_no)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS newsletter_unsubscribes (
        token TEXT PRIMARY KEY,
        owner_email TEXT NOT NULL,
        subscriber_email TEXT NOT NULL,
        newsletter_id TEXT,
        newsletter_name TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        unsubscribed_at TEXT
      )
    `),
    db.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_newsletter_unsub_owner_sub
      ON newsletter_unsubscribes (owner_email, subscriber_email)
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS site_verifications (
        user_email TEXT PRIMARY KEY,
        meta_token TEXT,
        file_name TEXT,
        store_url TEXT,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_site_verifications_file ON site_verifications(file_name)`),
  ];
  await executeD1Batch(db, statements, 20);
  // Safe additive migrations
  const additiveMigrations = [
    `ALTER TABLE oauth_pending_states ADD COLUMN opener_origin TEXT`,
    `ALTER TABLE oauth_pending_states ADD COLUMN launch_hash TEXT`,
    `ALTER TABLE oauth_pending_states ADD COLUMN provider_auth_url TEXT`,
    `ALTER TABLE oauth_pending_states ADD COLUMN oauth_meta_json TEXT`,
    `ALTER TABLE efris_product_mappings ADD COLUMN is_service INTEGER DEFAULT 0`,
    `ALTER TABLE efris_product_mappings ADD COLUMN have_excise_tax TEXT DEFAULT '102'`,
    `ALTER TABLE efris_product_mappings ADD COLUMN excise_duty_code TEXT`,
    `ALTER TABLE efris_product_mappings ADD COLUMN excise_duty_name TEXT`,
    `ALTER TABLE efris_product_mappings ADD COLUMN stock_qty REAL`,
    `ALTER TABLE efris_product_mappings ADD COLUMN ura_goods_id TEXT`,
  ];
  await Promise.allSettled(
    additiveMigrations.map((sql) => db.prepare(sql).run().catch(() => {}))
  );
  await ensureAtprotoD1Tables(db);
  })();
  integrationsTablesReadyCache.set(db, initPromise);
  try {
    await initPromise;
  } catch (err) {
    integrationsTablesReadyCache.delete(db);
    throw err;
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    },
  });
}

function maskSecret(val?: string | null): string | undefined {
  const clean = String(val || '').trim();
  if (!clean) return undefined;
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('Cookie') || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function validateSafeExternalHttpsUrl(rawUrl: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Endpoint URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid endpoint URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only secure https:// endpoints are allowed.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('::ffff:') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { valid: false, error: 'Internal or loopback endpoint URLs are not permitted.' };
  }
  return { valid: true, normalized: parsed.toString() };
}

const MAX_SOCIAL_MEDIA_BYTES = 40 * 1024 * 1024;

async function fetchWithTimeout(
  input: string | URL,
  init?: RequestInit,
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...(init || {}), signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isVideoMedia(mimeType?: string, mediaUrl?: string): boolean {
  const m = String(mimeType || '').toLowerCase();
  if (m.startsWith('video/')) return true;
  if (m.startsWith('image/')) return false;
  const u = String(mediaUrl || '').toLowerCase().split('?')[0].split('#')[0];
  return /\.(mp4|mov|webm|m4v|3gp|avi|mkv)$/.test(u);
}

function extForMimeType(mimeType: string): string {
  const m = mimeType.toLowerCase();
  if (m === 'image/jpeg' || m === 'image/jpg') return 'jpg';
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/gif') return 'gif';
  if (m === 'video/mp4') return 'mp4';
  if (m === 'video/quicktime') return 'mov';
  if (m === 'video/webm') return 'webm';
  if (m === 'video/3gpp') return '3gp';
  return m.startsWith('video/') ? 'mp4' : 'jpg';
}

function extractSafeSocialR2Key(mediaUrl?: string): string {
  if (!mediaUrl || !mediaUrl.includes('/api/files/')) return '';
  const tail = mediaUrl.split('/api/files/')[1]?.split('?')[0]?.split('#')[0] || '';
  if (!tail) return '';
  let decoded = tail;
  try {
    decoded = decodeURIComponent(tail);
  } catch {}
  if (!decoded || decoded.includes('..') || (!decoded.startsWith('social-media/') && !decoded.startsWith('users/'))) {
    return '';
  }
  return decoded;
}

async function resolveSharedMediaAsset(params: {
  bucket?: any;
  mediaUrl?: string;
  mediaDataUrl?: string;
  mediaMimeType?: string;
}): Promise<{ mediaUrl?: string; mediaBytes?: Uint8Array; mediaMimeType?: string }> {
  const cleanUrl = params.mediaUrl && validateSafeExternalHttpsUrl(params.mediaUrl).valid
    ? params.mediaUrl.trim()
    : undefined;
  let mimeType = String(params.mediaMimeType || '').split(';')[0].trim().toLowerCase() || undefined;

  if (params.mediaDataUrl && params.mediaDataUrl.startsWith('data:')) {
    const m = /^data:([^;,]+);base64,(.+)$/s.exec(params.mediaDataUrl);
    if (m && (m[1].toLowerCase().startsWith('image/') || m[1].toLowerCase().startsWith('video/'))) {
      const bin = atob(m[2]);
      if (bin.length <= MAX_SOCIAL_MEDIA_BYTES) {
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return { mediaUrl: cleanUrl, mediaBytes: bytes, mediaMimeType: m[1].toLowerCase() };
      }
    }
  }

  if (cleanUrl && params.bucket) {
    const r2Key = extractSafeSocialR2Key(cleanUrl);
    if (r2Key) {
      try {
        const obj = await params.bucket.get(r2Key);
        if (obj) {
          const objMime = String(obj.httpMetadata?.contentType || '').split(';')[0].trim().toLowerCase();
          if (objMime && !mimeType) mimeType = objMime;
          if (typeof obj.size !== 'number' || obj.size <= MAX_SOCIAL_MEDIA_BYTES) {
            const buf = await obj.arrayBuffer();
            if (buf.byteLength <= MAX_SOCIAL_MEDIA_BYTES) {
              return { mediaUrl: cleanUrl, mediaBytes: new Uint8Array(buf), mediaMimeType: mimeType };
            }
          }
        }
      } catch {}
    }
  }

  return { mediaUrl: cleanUrl, mediaMimeType: mimeType };
}

async function fetchUrlMediaBytesIfNeeded(
  mediaUrl?: string,
  knownMime?: string
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (!mediaUrl) return null;
  const check = validateSafeExternalHttpsUrl(mediaUrl);
  if (!check.valid || !check.normalized) return null;
  const res = await fetchWithTimeout(check.normalized, undefined, 15000);
  if (!res.ok) return null;
  const contentLen = Number(res.headers.get('content-length') || 0);
  if (contentLen > MAX_SOCIAL_MEDIA_BYTES) return null;
  const ct = (knownMime || res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ct.startsWith('image/') && !ct.startsWith('video/')) return null;
  const buf = await res.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > MAX_SOCIAL_MEDIA_BYTES) return null;
  return { bytes: new Uint8Array(buf), mimeType: ct };
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(String(a));
  const bb = enc.encode(String(b));
  if (ba.length !== bb.length) {
    let diff = ba.length ^ bb.length;
    const len = Math.max(ba.length, bb.length);
    for (let i = 0; i < len; i++) {
      diff |= (ba[i % Math.max(1, ba.length)] || 0) ^ (bb[i % Math.max(1, bb.length)] || 0);
    }
    return diff === 0 && ba.length === bb.length;
  }
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

function isAllowedOpenerOrigin(origin: string, env: IntegrationsEnv, requestOrigin: string): boolean {
  if (!origin) return false;
  if (origin === requestOrigin) return true;
  if (env.APP_URL && origin === String(env.APP_URL).replace(/\/+$/, '')) return true;
  if (
    /^https:\/\/(briivu\.com|www\.briivu\.com|briivuapp\.com|www\.briivuapp\.com|brivu\.shapesmm\.com|www\.brivu\.shapesmm\.com|brivu\.shapesmm7\.workers\.dev|ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i.test(
      origin
    )
  ) {
    return true;
  }
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }
  return false;
}

function normalizeIntegrationsOrigin(raw?: string): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\/(brivu\.shapesmm7\.workers\.dev|(www\.)?brivu\.shapesmm\.com)$/i.test(trimmed)) {
    return DEFAULT_WORKER_ORIGIN;
  }
  return trimmed;
}

function getProviderRedirectUri(
  platform: SocialPlatformId,
  env: IntegrationsEnv,
  url: URL
): string {
  const defaultBase =
    normalizeIntegrationsOrigin(env.APP_URL) ||
    normalizeIntegrationsOrigin(url.origin) ||
    DEFAULT_WORKER_ORIGIN;
  const cleanOverride = (raw?: string) =>
    String(raw || '')
      .trim()
      .replace(/\s+/g, '')
      .replace(/\/auth\/social\/callback\/?$/i, '/callback')
      .replace(
        /^https?:\/\/(brivu\.shapesmm7\.workers\.dev|(www\.)?brivu\.shapesmm\.com)(?=\/|$)/i,
        DEFAULT_WORKER_ORIGIN
      );
  switch (platform) {
    case 'youtube':
      return cleanOverride(env.YOUTUBE_REDIRECT_URI) || `${defaultBase}/callback`;
    case 'tiktok':
      return cleanOverride(env.TIKTOK_REDIRECT_URI) || `${defaultBase}/callback`;
    case 'linkedin':
      return cleanOverride(env.LINKEDIN_REDIRECT_URI) || `${defaultBase}/callback`;
    case 'pinterest':
      return cleanOverride(env.PINTEREST_REDIRECT_URI) || `${defaultBase}/callback`;
    case 'tumblr':
      return cleanOverride(env.TUMBLR_REDIRECT_URI) || `${defaultBase}/callback`;
    case 'threads':
      return cleanOverride(env.THREADS_REDIRECT_URI) || cleanOverride(env.META_REDIRECT_URI) || `${defaultBase}/callback`;
    case 'instagram':
      return cleanOverride(env.INSTAGRAM_REDIRECT_URI) || cleanOverride(env.META_REDIRECT_URI) || `${defaultBase}/callback`;
    case 'facebook':
    case 'whatsapp':
      return cleanOverride(env.META_REDIRECT_URI) || `${defaultBase}/callback`;
    default:
      return `${defaultBase}/callback`;
  }
}

function getPinterestCredentials(env: IntegrationsEnv): {
  appId: string;
  appSecret: string;
  accessToken: string;
  apiBase: string;
} {
  const rawBase = sanitizeCredential(env.PINTEREST_API_BASE).replace(/\/+$/, '');
  const sandboxFlag = sanitizeCredential(env.PINTEREST_SANDBOX).toLowerCase();
  const isSandbox =
    sandboxFlag === 'true' ||
    sandboxFlag === '1' ||
    sandboxFlag === 'yes' ||
    /api-sandbox\.pinterest\.com/i.test(rawBase);
  const apiBase =
    rawBase && /^https:\/\/api(-sandbox)?\.pinterest\.com$/i.test(rawBase)
      ? rawBase
      : isSandbox
      ? 'https://api-sandbox.pinterest.com'
      : 'https://api.pinterest.com';
  return {
    appId: sanitizeCredential(env.PINTEREST_APP_ID || env.PINTEREST_CLIENT_ID).replace(/\s+/g, ''),
    appSecret: sanitizeCredential(
      env.PINTEREST_APP_SECRET || env.PINTEREST_SECRET_KEY || env.PINTEREST_CLIENT_SECRET
    ),
    accessToken: sanitizeCredential(
      env.PINTEREST_ACCESS_TOKEN || env.PINTEREST_SANDBOX_ACCESS_TOKEN
    ),
    apiBase,
  };
}

function getTumblrCredentials(env: IntegrationsEnv): { key: string; secret: string } {
  return {
    key: String(env.TUMBLR_CONSUMER_KEY || env.TUMBLR_CLIENT_ID || '').trim(),
    secret: String(env.TUMBLR_CONSUMER_SECRET || env.TUMBLR_CLIENT_SECRET || '').trim(),
  };
}

function getMastodonCredentials(env: IntegrationsEnv): { clientKey: string; clientSecret: string } {
  return {
    clientKey: sanitizeCredential(env.MASTODON_CLIENT_KEY),
    clientSecret: sanitizeCredential(env.MASTODON_CLIENT_SECRET),
  };
}

function getMetaCredentials(env: IntegrationsEnv): {
  appId: string;
  appSecret: string;
  instagramConfigId: string;
} {
  return {
    appId: sanitizeCredential(env.META_APP_ID) || DEFAULT_META_APP_ID,
    appSecret: sanitizeCredential(env.META_APP_SECRET),
    instagramConfigId:
      sanitizeCredential(env.META_INSTAGRAM_CONFIG_ID) || DEFAULT_META_INSTAGRAM_CONFIG_ID,
  };
}

function sanitizeCredential(raw?: string): string {
  return String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

function getTikTokCredentials(env: IntegrationsEnv): {
  clientKey: string;
  clientSecret: string;
  appId: string;
} {
  return {
    clientKey: sanitizeCredential(env.TIKTOK_CLIENT_KEY).replace(/\s+/g, ''),
    clientSecret: sanitizeCredential(env.TIKTOK_CLIENT_SECRET),
    appId: sanitizeCredential(env.TIKTOK_APP_ID).replace(/\s+/g, ''),
  };
}

function validateTikTokClientKey(clientKey: string, appId?: string): string | null {
  if (!clientKey) {
    return 'TIKTOK_CLIENT_KEY is not configured on the Cloudflare Worker.';
  }
  if (/^\d+$/.test(clientKey) || (appId && clientKey === appId)) {
    return 'TIKTOK_CLIENT_KEY appears to be your numeric TikTok App ID instead of your Client key. Copy the alphanumeric "Client key" (starts with "aw" for Production or "sbaw" for Sandbox) from the TikTok Developer Portal into Cloudflare variable TIKTOK_CLIENT_KEY, then redeploy.';
  }
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(clientKey)) {
    return 'TIKTOK_CLIENT_KEY contains invalid characters or length. Paste only the plain alphanumeric Client key from the TikTok Developer Portal (no quotes, spaces, or prefixes) into Cloudflare variable TIKTOK_CLIENT_KEY, then redeploy.';
  }
  return null;
}

function getThreadsCredentials(env: IntegrationsEnv): { appId: string; appSecret: string } {
  return {
    appId: String(env.THREADS_APP_ID || env.META_APP_ID || '').trim(),
    appSecret: String(env.THREADS_APP_SECRET || env.META_APP_SECRET || '').trim(),
  };
}

function getInstagramLoginCredentials(env: IntegrationsEnv): {
  appId: string;
  appSecret: string;
} {
  return {
    appId: sanitizeCredential(env.INSTAGRAM_APP_ID),
    appSecret: sanitizeCredential(env.INSTAGRAM_APP_SECRET),
  };
}

function safeBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function buildConfiguredProvidersSummary(
  env: IntegrationsEnv,
  url: URL
): SocialConfiguredProviders {
  const meta = getMetaCredentials(env);
  const igDirect = getInstagramLoginCredentials(env);
  const threads = getThreadsCredentials(env);
  const tumblr = getTumblrCredentials(env);
  const pinterest = getPinterestCredentials(env);
  const tiktok = getTikTokCredentials(env);
  const mastodon = getMastodonCredentials(env);
  return {
    metaOAuth: Boolean(meta.appId && meta.appSecret),
    instagramDirectOAuth: Boolean(igDirect.appId && igDirect.appSecret),
    threadsOAuth: Boolean(threads.appId && threads.appSecret),
    tiktokOAuth: Boolean(tiktok.clientKey && tiktok.clientSecret && !validateTikTokClientKey(tiktok.clientKey, tiktok.appId)),
    youtubeOAuth: Boolean(
      String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim() &&
        String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim()
    ),
    linkedinOAuth: Boolean(
      String(env.LINKEDIN_CLIENT_ID || '').trim() && String(env.LINKEDIN_CLIENT_SECRET || '').trim()
    ),
    pinterestOAuth: Boolean(pinterest.appId && pinterest.appSecret),
    pinterestEnvToken: Boolean(pinterest.accessToken),
    tumblrOAuth: Boolean(tumblr.key && tumblr.secret),
    mastodonOAuth: Boolean(mastodon.clientKey && mastodon.clientSecret),
    telegramApiConfigured: Boolean(
      String(env.TELEGRAM_API_ID || '').trim() && String(env.TELEGRAM_APP_API_HASH || '').trim()
    ),
    googleOAuthConfigured: Boolean(
      String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim() &&
        String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim()
    ),
    googleMapsEnvKey: Boolean(String(env.GOOGLE_MAPS_API_KEY || '').trim()),
    googleAdsEnvDeveloperToken: Boolean(String(env.GOOGLE_ADS_DEVELOPER_TOKEN || '').trim()),
    callbackUrl: `${normalizeIntegrationsOrigin(env.APP_URL) || normalizeIntegrationsOrigin(url.origin) || DEFAULT_WORKER_ORIGIN}/callback`,
    youtubeCallbackUrl: getProviderRedirectUri('youtube', env, url),
    blueskyOAuth: true,
    blueskyClientMetadataUrl: `${getAtprotoClientOrigin(env.APP_URL || url.origin)}${ATPROTO_CLIENT_METADATA_PATH}`,
  };
}

async function refreshSocialAccessTokenIfNeeded(
  db: any,
  row: any,
  env: IntegrationsEnv,
  force = false
): Promise<Record<string, any>> {
  const sec = safeJsonParse<Record<string, any>>(row.secret_json, {});
  const cfg = safeJsonParse<Record<string, any>>(row.config_json, {});
  const platform = String(row.provider) as SocialPlatformId;
  const currentAccessToken = String(sec.accessToken || '').trim();
  const refreshToken = String(sec.refreshToken || '').trim();
  const expiresAt = Number(sec.expiresAt || 0);
  const isInstagramSelfRefresh =
    platform === 'instagram' &&
    (cfg.igApiHost === 'graph.instagram.com' || refreshToken === 'instagram_self_refresh');
  if (platform !== 'threads' && !isInstagramSelfRefresh && !refreshToken) return sec;
  if (platform === 'threads' || isInstagramSelfRefresh) {
    if (!currentAccessToken) return sec;
    if (!force && expiresAt > 0 && expiresAt - Date.now() > 7 * 24 * 60 * 60 * 1000) return sec;
    if (!force && expiresAt === 0) return sec;
  } else {
    if (!force && expiresAt > 0 && expiresAt - Date.now() > 2 * 60 * 1000) return sec;
    if (!force && expiresAt === 0) return sec;
  }

  try {
    let nextAccessToken = '';
    let nextRefreshToken = refreshToken;
    let nextExpiresAt = 0;

    if (platform === 'tiktok') {
      const { clientKey, clientSecret } = getTikTokCredentials(env);
      if (!clientKey || !clientSecret) return sec;
      const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }).toString(),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        nextAccessToken = data.access_token;
        nextRefreshToken = data.refresh_token || refreshToken;
        nextExpiresAt = data.expires_in ? Date.now() + Number(data.expires_in) * 1000 : 0;
      }
    } else if (platform === 'linkedin') {
      const clientId = String(env.LINKEDIN_CLIENT_ID || '').trim();
      const clientSecret = String(env.LINKEDIN_CLIENT_SECRET || '').trim();
      if (!clientId || !clientSecret) return sec;
      const res = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret,
        }).toString(),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        nextAccessToken = data.access_token;
        nextRefreshToken = data.refresh_token || refreshToken;
        nextExpiresAt = data.expires_in ? Date.now() + Number(data.expires_in) * 1000 : 0;
      }
    } else if (platform === 'pinterest') {
      const { appId, appSecret, apiBase } = getPinterestCredentials(env);
      const pinBase =
        typeof cfg.pinterestApiBase === 'string' &&
        /^https:\/\/api(-sandbox)?\.pinterest\.com$/i.test(cfg.pinterestApiBase)
          ? cfg.pinterestApiBase
          : apiBase;
      if (!appId || !appSecret) return sec;
      const res = await fetch(`${pinBase}/v5/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${safeBase64(`${appId}:${appSecret}`)}`,
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }).toString(),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        nextAccessToken = data.access_token;
        nextRefreshToken = data.refresh_token || refreshToken;
        nextExpiresAt = data.expires_in ? Date.now() + Number(data.expires_in) * 1000 : 0;
      }
    } else if (platform === 'tumblr') {
      const { key, secret } = getTumblrCredentials(env);
      if (!key || !secret) return sec;
      const res = await fetch('https://api.tumblr.com/v2/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: key,
          client_secret: secret,
        }).toString(),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        nextAccessToken = data.access_token;
        nextRefreshToken = data.refresh_token || refreshToken;
        nextExpiresAt = data.expires_in ? Date.now() + Number(data.expires_in) * 1000 : 0;
      }
    } else if (platform === 'youtube') {
      const clientId = String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim();
      const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
      if (!clientId || !clientSecret) return sec;
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret,
        }).toString(),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        nextAccessToken = data.access_token;
        nextExpiresAt = data.expires_in ? Date.now() + Number(data.expires_in) * 1000 : 0;
      }
    } else if (platform === 'threads') {
      const refreshUrl = new URL('https://graph.threads.net/refresh_access_token');
      refreshUrl.searchParams.set('grant_type', 'th_refresh_token');
      refreshUrl.searchParams.set('access_token', currentAccessToken);
      const res = await fetch(refreshUrl.toString());
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        nextAccessToken = data.access_token;
        nextRefreshToken = refreshToken || 'threads_self_refresh';
        nextExpiresAt = data.expires_in
          ? Date.now() + Number(data.expires_in) * 1000
          : Date.now() + 60 * 24 * 60 * 60 * 1000;
      }
    } else if (isInstagramSelfRefresh) {
      const refreshUrl = new URL('https://graph.instagram.com/refresh_access_token');
      refreshUrl.searchParams.set('grant_type', 'ig_refresh_token');
      refreshUrl.searchParams.set('access_token', currentAccessToken);
      const res = await fetch(refreshUrl.toString());
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.access_token) {
        nextAccessToken = data.access_token;
        nextRefreshToken = refreshToken || 'instagram_self_refresh';
        nextExpiresAt = data.expires_in
          ? Date.now() + Number(data.expires_in) * 1000
          : Date.now() + 60 * 24 * 60 * 60 * 1000;
      }
    } else if (platform === 'bluesky') {
      // Bluesky uses DPoP-bound AT Protocol OAuth refresh handled inside atprotoOAuth.ts
      return sec;
    }

    if (nextAccessToken) {
      const updatedSec = {
        ...sec,
        accessToken: nextAccessToken,
        refreshToken: nextRefreshToken,
        expiresAt: nextExpiresAt || sec.expiresAt,
      };
      await db
        .prepare(`UPDATE integrations_connections SET secret_json = ?, updated_at = ? WHERE id = ?`)
        .bind(JSON.stringify(updatedSec), new Date().toISOString(), row.id)
        .run()
        .catch(() => {});
      return updatedSec;
    }
  } catch (err) {
    console.warn(`Token refresh failed for ${platform}:`, err);
  }
  return sec;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function assertSafeEfrisUrl(rawUrl: string, label = 'EFRIS endpoint'): void {
  const check = validateSafeExternalHttpsUrl(rawUrl);
  if (!check.valid) {
    throw new Error(check.error || `Unsafe ${label} URL.`);
  }
}

function mapClientTaxCategory(cat?: string): 'STANDARD' | 'ZERO' | 'EXEMPT' | 'DEEMED' {
  switch (String(cat || 'STANDARD').toUpperCase()) {
    case 'ZERO_RATED':
    case 'ZERO':
      return 'ZERO';
    case 'EXEMPT':
      return 'EXEMPT';
    case 'DEEMED':
      return 'DEEMED';
    case 'STANDARD':
    default:
      return 'STANDARD';
  }
}

function mapDomainTaxCategory(rateStr?: string, isZeroRate?: boolean, isExempt?: boolean): EfrisTaxCategory {
  if (isExempt || rateStr === '-') return 'EXEMPT';
  if (isZeroRate || rateStr === '0' || rateStr === '0.0' || rateStr === '0.00') return 'ZERO_RATED';
  return 'STANDARD';
}

function maskRsaKeyHint(pem?: string | null): string | undefined {
  const clean = String(pem || '').trim();
  if (!clean) return undefined;
  const check = validateRsaPrivateKeyPem(clean);
  if (!check.valid) return 'RSA key saved (invalid)';
  return `RSA-${check.keyBits} (${(check.format || 'pkcs8').toUpperCase()})`;
}

function sanitizeEfrisConfig(
  row: any,
  cfg: Record<string, any>,
  sec: Record<string, any>
): EfrisAccountConfig {
  const env: EfrisEnvironment = cfg.environment === 'production' ? 'production' : 'sandbox';
  const mode =
    cfg.integrationMode === 'efris_middleware' ? 'efris_middleware' : 'system_to_system';
  const rsaPem = sec.rsaPrivateKeyPem || sec.privateKey || '';
  return {
    connected: row ? row.status === 'connected' : Boolean(cfg.connected),
    environment: env,
    integrationMode: mode,
    tin: cfg.tin || '',
    deviceNo: cfg.deviceNo || '',
    ninBrn: cfg.ninBrn || undefined,
    taxpayerId: cfg.taxpayerId || '1',
    legalName: cfg.legalName || row?.display_name || '',
    businessName: cfg.businessName || cfg.legalName || '',
    branchId: cfg.branchId || undefined,
    branchName: cfg.branchName || 'Main Branch',
    branchCode: cfg.branchCode || undefined,
    emailAddress: cfg.emailAddress || undefined,
    mobilePhone: cfg.mobilePhone || undefined,
    linePhone: cfg.linePhone || undefined,
    address: cfg.address || undefined,
    placeOfBusiness: cfg.placeOfBusiness || undefined,
    vatRegistered: cfg.vatRegistered !== false,
    operatorName: cfg.operatorName || 'Admin',
    longitude: cfg.longitude || '32.5825',
    latitude: cfg.latitude || '0.3476',
    endpointUrl: cfg.endpointUrl || resolveDefaultEfrisUrl(env),
    autoSyncProducts: cfg.autoSyncProducts ?? true,
    autoFiscalizeReceipts: cfg.autoFiscalizeReceipts ?? true,
    hasApiSecret: Boolean(sec.apiKey),
    secretHint: maskSecret(sec.apiKey),
    hasRsaPrivateKey: Boolean(rsaPem),
    rsaKeyHint: maskRsaKeyHint(rsaPem),
    qrCodeUrlPrefix: cfg.qrCodeUrlPrefix || DEFAULT_EFRIS_QR_PREFIX,
    dictionaryVersion: cfg.dictionaryVersion || undefined,
    commodityCategoryVersion: cfg.commodityCategoryVersion || undefined,
    exciseDutyVersion: cfg.exciseDutyVersion || undefined,
    taxpayerBranchVersion: cfg.taxpayerBranchVersion || undefined,
    goodsStockLimit: cfg.goodsStockLimit || undefined,
    lastTestedAt: cfg.lastTestedAt || undefined,
    lastSyncAt: row?.last_synced_at || cfg.lastSyncAt || undefined,
    statusMessage: cfg.statusMessage || undefined,
    updatedAt: row?.updated_at || new Date().toISOString(),
  };
}

function buildConnectionConfigFromD1(
  cfg: Record<string, any>,
  sec: Record<string, any>
): EfrisConnectionConfig {
  const environment: EfrisEnvironment = cfg.environment === 'production' ? 'production' : 'sandbox';
  const mode =
    cfg.integrationMode === 'efris_middleware' ? 'efris_middleware' : 'system_to_system';
  return {
    environment,
    mode,
    endpointUrl: cfg.endpointUrl || resolveDefaultEfrisUrl(environment),
    tin: String(cfg.tin || ''),
    deviceNo: String(cfg.deviceNo || ''),
    ninBrn: cfg.ninBrn || '',
    taxpayerId: cfg.taxpayerId || '1',
    legalName: cfg.legalName || '',
    businessName: cfg.businessName || cfg.legalName || '',
    branchId: cfg.branchId || '',
    branchName: cfg.branchName || '',
    branchCode: cfg.branchCode || '',
    emailAddress: cfg.emailAddress || '',
    mobilePhone: cfg.mobilePhone || '',
    linePhone: cfg.linePhone || '',
    address: cfg.address || '',
    placeOfBusiness: cfg.placeOfBusiness || '',
    longitude: cfg.longitude || '32.5825',
    latitude: cfg.latitude || '0.3476',
    vatRegistered: cfg.vatRegistered !== false,
    operatorName: cfg.operatorName || 'Admin',
    apiKey: sec.apiKey || '',
    rsaPrivateKeyPem: sec.rsaPrivateKeyPem || sec.privateKey || '',
    qrCodeUrlPrefix: cfg.qrCodeUrlPrefix || DEFAULT_EFRIS_QR_PREFIX,
  };
}

async function loadUserEfrisConnection(
  db: any,
  userEmail: string
): Promise<{
  row: any;
  cfg: Record<string, any>;
  sec: Record<string, any>;
  clientConfig: EfrisConnectionConfig;
} | null> {
  const row: any = await db
    .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = 'efris' LIMIT 1`)
    .bind(userEmail)
    .first();
  if (!row) return null;
  const cfg = safeJsonParse<Record<string, any>>(row.config_json, {});
  const sec = safeJsonParse<Record<string, any>>(row.secret_json, {});
  return { row, cfg, sec, clientConfig: buildConnectionConfigFromD1(cfg, sec) };
}

function mapInvoiceRow(r: any): EfrisInvoiceRecord {
  return {
    id: r.id,
    referenceNo: r.reference_no,
    invoiceId: r.invoice_id || undefined,
    invoiceNo: r.invoice_no || undefined,
    antifakeCode: r.antifake_code || undefined,
    qrCode: r.qr_code || undefined,
    invoiceKind: r.invoice_kind === '2' ? '2' : '1',
    invoiceType: (r.invoice_type as EfrisInvoiceRecord['invoiceType']) || '1',
    buyerType: (r.buyer_type as EfrisInvoiceRecord['buyerType']) || '1',
    buyerTin: r.buyer_tin || undefined,
    buyerNinBrn: r.buyer_nin_brn || undefined,
    buyerLegalName: r.buyer_legal_name || undefined,
    buyerBusinessName: r.buyer_business_name || undefined,
    buyerEmail: r.buyer_email || undefined,
    buyerMobilePhone: r.buyer_mobile_phone || undefined,
    buyerAddress: r.buyer_address || undefined,
    currency: r.currency || 'UGX',
    paymentMode: r.payment_mode || '102',
    netAmount: Number(r.net_amount || 0),
    taxAmount: Number(r.tax_amount || 0),
    grossAmount: Number(r.gross_amount || 0),
    issuedAt: r.issued_at,
    status: (r.status as EfrisInvoiceRecord['status']) || 'fiscalized',
    creditNoteRefNo: r.credit_note_ref_no || undefined,
    creditNoteId: r.credit_note_id || undefined,
    creditNoteNo: r.credit_note_no || undefined,
    creditNoteStatus: r.credit_note_status || undefined,
    items: safeJsonParse<EfrisInvoiceItemInput[]>(r.items_json, []),
    remarks: r.remarks || undefined,
    errorMessage: r.error_message || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined,
  };
}

function mapProductMappingRow(r: any): EfrisProductMapping {
  return {
    productId: r.product_id,
    productName: r.product_name,
    sku: r.sku || r.product_id,
    commodityCode: r.commodity_code || '50202300',
    commodityName: r.commodity_name || 'General Retail & Consumer Goods',
    measureUnitCode: r.measure_unit_code || '101',
    measureUnitLabel: r.measure_unit_label || 'Piece (pcs)',
    taxCategory: r.tax_category || 'STANDARD',
    isService: Boolean(r.is_service),
    haveExciseTax: r.have_excise_tax === '101' ? '101' : '102',
    exciseDutyCode: r.excise_duty_code || undefined,
    exciseDutyName: r.excise_duty_name || undefined,
    stockQty: r.stock_qty === null || r.stock_qty === undefined ? undefined : Number(r.stock_qty),
    sellingPrice: Number(r.selling_price || 0),
    taxRate: Number(r.tax_rate ?? 18),
    uraGoodsCode: r.ura_goods_code || undefined,
    uraGoodsId: r.ura_goods_id || undefined,
    syncStatus: r.sync_status || 'pending',
    lastSyncedAt: r.last_synced_at || undefined,
    lastError: r.last_error || undefined,
  };
}

async function readEfrisCache<T>(db: any, cacheKey: string): Promise<T | null> {
  try {
    const row: any = await db
      .prepare(`SELECT payload_json FROM efris_cache WHERE cache_key = ? LIMIT 1`)
      .bind(cacheKey)
      .first();
    return row?.payload_json ? safeJsonParse<T | null>(row.payload_json, null) : null;
  } catch {
    return null;
  }
}

async function writeEfrisCache(
  db: any,
  cacheKey: string,
  userEmail: string,
  cacheType: string,
  payload: unknown
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO efris_cache (cache_key, user_email, cache_type, payload_json, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, NULL)
       ON CONFLICT(cache_key) DO UPDATE SET
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`
    )
    .bind(cacheKey, userEmail, cacheType, JSON.stringify(payload), nowIso)
    .run();
}

function normalizeCommodityCategory(raw: any): EfrisCommodityCategory | null {
  const code = String(raw?.commodityCategoryCode || raw?.code || '').trim();
  const name = String(raw?.commodityCategoryName || raw?.name || '').trim();
  if (!code || !name) return null;
  const isZeroRate = raw?.isZeroRate === '101' || raw?.isZeroRate === true;
  const isExempt = raw?.isExempt === '101' || raw?.isExempt === true;
  const rate = raw?.rate !== undefined ? String(raw.rate) : '';
  return {
    code,
    name,
    parentCode: raw?.parentCode ? String(raw.parentCode) : undefined,
    level: raw?.commodityCategoryLevel ? String(raw.commodityCategoryLevel) : undefined,
    rate,
    taxCategory: mapDomainTaxCategory(rate, isZeroRate, isExempt),
    isLeafNode: raw?.isLeafNode === '101' || raw?.isLeafNode === true || raw?.isLeafNode === '1',
    isService: raw?.serviceMark === '101' || raw?.serviceMark === true,
    isZeroRate,
    isExempt,
    excisable: raw?.excisable === '101' || raw?.excisable === true,
    enabled: raw?.enableStatusCode !== '0' && raw?.enableStatusCode !== 0,
  };
}

async function syncUserDictionariesFromUra(
  db: any,
  userEmail: string,
  cfg: Record<string, any>,
  clientConfig: EfrisConnectionConfig
): Promise<{
  dictionaries: EfrisDictionaryData;
  categories: EfrisCommodityCategory[];
  versions: Record<string, string | undefined>;
  warnings: string[];
}> {
  const warnings: string[] = [];
  const dictCacheKey = `efris_dict:${userEmail}:${clientConfig.environment}`;
  const catCacheKey = `efris_cats:${userEmail}:${clientConfig.environment}`;

  let units: EfrisUnitOption[] = [];
  let payWays: EfrisPayWayOption[] = [];
  let currencies: Array<{ code: string; name: string }> = [];
  let customsPackUnits: EfrisUnitOption[] = [];
  let customsPieceUnits: EfrisUnitOption[] = [];
  let deliveryTerms: Array<{ code: string; name: string }> = [];
  let branches: EfrisBranch[] = [];
  let exciseDuties: EfrisExciseDutyItem[] = [];
  let categories: EfrisCommodityCategory[] = [];
  let creditNoteMaxDays: number | undefined;

  const t115 = await callEfrisInterface<any>(clientConfig, 'T115', null, {
    db,
    userEmail,
    validateUrl: assertSafeEfrisUrl,
  });
  if (t115.ok && t115.data) {
    if (Array.isArray(t115.data.rateUnit)) {
      units = t115.data.rateUnit
        .filter((u: any) => u?.value && u?.name)
        .map((u: any) => ({
          code: String(u.value),
          label: `${String(u.name)} (${String(u.value)})`,
          name: String(u.name),
        }));
    }
    if (Array.isArray(t115.data.customsPackUnitList)) {
      customsPackUnits = t115.data.customsPackUnitList
        .filter((u: any) => u?.value && u?.name)
        .map((u: any) => ({
          code: String(u.value).trim(),
          label: `${String(u.name)} (${String(u.value).trim()})`,
          name: String(u.name),
        }));
    }
    if (Array.isArray(t115.data.customsPieceUnitList)) {
      customsPieceUnits = t115.data.customsPieceUnitList
        .filter((u: any) => u?.value && u?.name)
        .map((u: any) => ({
          code: String(u.value).trim(),
          label: `${String(u.name)} (${String(u.value).trim()})`,
          name: String(u.name),
        }));
    }
    if (Array.isArray(t115.data.deliveryTerms)) {
      deliveryTerms = t115.data.deliveryTerms
        .filter((d: any) => d?.value && d?.name)
        .map((d: any) => ({
          code: String(d.value).trim().toUpperCase(),
          name: String(d.name).trim(),
        }));
    }
    if (Array.isArray(t115.data.payWay)) {
      payWays = t115.data.payWay
        .filter((p: any) => p?.value && p?.name)
        .map((p: any) => ({
          code: String(p.value),
          label: String(p.name),
        }));
    }
    if (Array.isArray(t115.data.currencyType)) {
      currencies = t115.data.currencyType
        .filter((c: any) => c?.value && c?.name)
        .map((c: any) => ({
          code: String(c.value),
          name: String(c.name),
        }));
    }
    if (t115.data.creditNoteMaximumInvoicingDays?.value) {
      const parsedDays = Number(t115.data.creditNoteMaximumInvoicingDays.value);
      if (Number.isFinite(parsedDays) && parsedDays > 0) creditNoteMaxDays = parsedDays;
    }
  } else {
    warnings.push(`T115: ${t115.returnMessage || 'Failed'}`);
  }

  // Merge/backfill live T115 customs dictionaries with official URA catalogs (ensures completeness in sandbox/offline mode)
  const existingPackCodes = new Set(customsPackUnits.map((u) => u.code.toUpperCase()));
  for (const u of URA_CUSTOMS_PACKAGE_UNITS) {
    const code = u.code.toUpperCase();
    if (!existingPackCodes.has(code)) {
      customsPackUnits.push({ code, label: `${u.name} (${code})`, name: u.name });
      existingPackCodes.add(code);
    }
  }
  const existingPieceCodes = new Set(customsPieceUnits.map((u) => u.code.toUpperCase()));
  for (const u of URA_CUSTOMS_SUPPLEMENTARY_UNITS) {
    const code = u.code.toUpperCase();
    if (!existingPieceCodes.has(code)) {
      customsPieceUnits.push({ code, label: `${u.name} (${code})`, name: u.name });
      existingPieceCodes.add(code);
    }
  }
  const existingDeliveryCodes = new Set(deliveryTerms.map((t) => t.code.toUpperCase()));
  for (const t of URA_DELIVERY_TERMS) {
    const code = t.code.toUpperCase();
    if (!existingDeliveryCodes.has(code)) {
      deliveryTerms.push({ code, name: t.name });
      existingDeliveryCodes.add(code);
    }
  }

  // T124 paginated commodity categories (max 6 pages x 100 in a single worker invocation)
  try {
    const collected: EfrisCommodityCategory[] = [];
    for (let pageNo = 1; pageNo <= 6; pageNo++) {
      const t124 = await callEfrisInterface<any>(
        clientConfig,
        'T124',
        { pageNo: String(pageNo), pageSize: '100' },
        { db, userEmail, validateUrl: assertSafeEfrisUrl }
      );
      if (!t124.ok || !t124.data) {
        if (pageNo === 1) {
          // Fallback to T123 full list
          const t123 = await callEfrisInterface<any[]>(clientConfig, 'T123', null, {
            db,
            userEmail,
            validateUrl: assertSafeEfrisUrl,
          });
          if (t123.ok && Array.isArray(t123.data)) {
            for (const row of t123.data) {
              const norm = normalizeCommodityCategory(row);
              if (norm) collected.push(norm);
            }
          } else {
            warnings.push(`T124/T123: ${t124.returnMessage || 'Failed'}`);
          }
        }
        break;
      }
      const records = Array.isArray(t124.data.records) ? t124.data.records : [];
      for (const row of records) {
        const norm = normalizeCommodityCategory(row);
        if (norm) collected.push(norm);
      }
      const pageCount = Number(t124.data.page?.pageCount || 1);
      if (pageNo >= pageCount || records.length < 100) break;
    }
    categories = collected;
  } catch (err: any) {
    warnings.push(`Categories: ${err?.message || 'Failed'}`);
  }

  try {
    const t125 = await callEfrisInterface<any>(clientConfig, 'T125', null, {
      db,
      userEmail,
      validateUrl: assertSafeEfrisUrl,
    });
    const rawList = Array.isArray(t125.data?.exciseDutyList)
      ? t125.data.exciseDutyList
      : Array.isArray(t125.data)
      ? t125.data
      : [];
    if (t125.ok && rawList.length > 0) {
      exciseDuties = rawList
        .filter((e: any) => e?.exciseDutyCode && e?.goodService)
        .map((e: any) => {
          const detail = Array.isArray(e.exciseDutyDetailsList) ? e.exciseDutyDetailsList[0] : null;
          return {
            id: e.id ? String(e.id) : undefined,
            exciseDutyCode: String(e.exciseDutyCode),
            goodService: String(e.goodService),
            rateText: e.rateText ? String(e.rateText) : undefined,
            rate: detail?.rate ? String(detail.rate) : undefined,
            unit: detail?.unit ? String(detail.unit) : undefined,
            currency: detail?.currency ? String(detail.currency) : undefined,
            type: detail?.type ? String(detail.type) : undefined,
            isLeafNode: e.isLeafNode === '1' || e.isLeafNode === '101' || e.isLeafNode === true,
          };
        });
    } else if (!t125.ok) {
      warnings.push(`T125: ${t125.returnMessage || 'Failed'}`);
    }
  } catch (err: any) {
    warnings.push(`T125: ${err?.message || 'Failed'}`);
  }

  try {
    const t138 = await callEfrisInterface<any[]>(clientConfig, 'T138', null, {
      db,
      userEmail,
      validateUrl: assertSafeEfrisUrl,
    });
    if (t138.ok && Array.isArray(t138.data)) {
      branches = t138.data
        .filter((b: any) => b?.branchId && b?.branchName)
        .map((b: any) => ({
          branchId: String(b.branchId),
          branchName: String(b.branchName),
          branchCode: b.branchCode ? String(b.branchCode) : undefined,
        }));
    } else if (!t138.ok) {
      warnings.push(`T138: ${t138.returnMessage || 'Failed'}`);
    }
  } catch (err: any) {
    warnings.push(`T138: ${err?.message || 'Failed'}`);
  }

  const nowIso = new Date().toISOString();
  const versions = {
    dictionaryVersion: cfg.dictionaryVersion,
    commodityCategoryVersion: cfg.commodityCategoryVersion,
    exciseDutyVersion: cfg.exciseDutyVersion,
    taxpayerBranchVersion: cfg.taxpayerBranchVersion,
  };

  const dictionaries: EfrisDictionaryData = {
    units,
    payWays,
    currencies,
    branches,
    exciseDuties,
    customsPackUnits,
    customsPieceUnits,
    deliveryTerms,
    categoriesCount: categories.length,
    catalogTotalCount: 144375,
    creditNoteMaxDays,
    ...versions,
    syncedAt: nowIso,
  };

  await writeEfrisCache(db, dictCacheKey, userEmail, 'dictionaries', dictionaries);
  if (categories.length > 0) {
    await writeEfrisCache(db, catCacheKey, userEmail, 'categories', categories);
  }

  return { dictionaries, categories, versions, warnings };
}

function hydrateConfigFromT103(cfg: Record<string, any>, t103Data: any): Record<string, any> {
  if (!t103Data || typeof t103Data !== 'object') return cfg;
  const tp = t103Data.taxpayer || {};
  const br = t103Data.taxpayerBranch || {};
  const taxTypes = Array.isArray(t103Data.taxType) ? t103Data.taxType : [];
  const hasVat = taxTypes.length > 0
    ? taxTypes.some((t: any) => String(t?.taxTypeCode) === '301' || /value added/i.test(String(t?.taxTypeName || '')))
    : cfg.vatRegistered;
  return {
    ...cfg,
    taxpayerId: tp.id ? String(tp.id) : cfg.taxpayerId || '1',
    ninBrn: tp.ninBrn ? String(tp.ninBrn) : cfg.ninBrn,
    legalName: tp.legalName ? String(tp.legalName) : cfg.legalName,
    businessName: tp.businessName ? String(tp.businessName) : cfg.businessName || cfg.legalName,
    emailAddress: tp.contactEmail || br.contactEmail || cfg.emailAddress,
    mobilePhone: tp.contactMobile || br.contactMobile || cfg.mobilePhone,
    linePhone: tp.contactNumber || br.contactNumber || cfg.linePhone,
    placeOfBusiness: br.placeOfBusiness || tp.placeOfBusiness || cfg.placeOfBusiness,
    address: cfg.address || br.placeOfBusiness || tp.placeOfBusiness,
    branchCode: br.branchCode ? String(br.branchCode) : cfg.branchCode,
    branchName: br.branchName ? String(br.branchName) : cfg.branchName,
    vatRegistered: hasVat ?? cfg.vatRegistered ?? true,
    qrCodeUrlPrefix: t103Data.qrCodeURL ? String(t103Data.qrCodeURL) : cfg.qrCodeUrlPrefix || DEFAULT_EFRIS_QR_PREFIX,
    dictionaryVersion: t103Data.dictionaryVersion ? String(t103Data.dictionaryVersion) : cfg.dictionaryVersion,
    commodityCategoryVersion: t103Data.commodityCategoryVersion
      ? String(t103Data.commodityCategoryVersion)
      : cfg.commodityCategoryVersion,
    exciseDutyVersion: t103Data.exciseDutyVersion ? String(t103Data.exciseDutyVersion) : cfg.exciseDutyVersion,
    taxpayerBranchVersion: t103Data.taxpayerBranchVersion
      ? String(t103Data.taxpayerBranchVersion)
      : cfg.taxpayerBranchVersion,
    goodsStockLimit: t103Data.goodsStockLimit ? String(t103Data.goodsStockLimit) : cfg.goodsStockLimit,
  };
}

async function resolveFacebookPageForToken(
  token: string,
  preferredPageId?: string
): Promise<{
  pageId: string;
  pageName: string;
  pageAccessToken: string;
  followers: number;
} | null> {
  if (!token) return null;
  const cleanPref = preferredPageId && preferredPageId !== 'me' ? preferredPageId.trim() : '';

  const accountsRes = await fetchWithTimeout(
    `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,fan_count,followers_count`,
    { headers: { Authorization: `Bearer ${token}` } },
    10000
  ).catch(() => null);
  const accountsJson: any = accountsRes ? await accountsRes.json().catch(() => ({})) : {};
  const pages: any[] = Array.isArray(accountsJson?.data) ? accountsJson.data : [];
  if (pages.length > 0) {
    const picked = (cleanPref && pages.find((p) => String(p.id) === cleanPref)) || pages[0];
    return {
      pageId: String(picked.id),
      pageName: String(picked.name || 'Facebook Page'),
      pageAccessToken: String(picked.access_token || token),
      followers: Number(picked.followers_count ?? picked.fan_count ?? 0) || 0,
    };
  }

  // If token is already a Page Access Token, /me/accounts won't return pages; query the Page node directly (Page nodes include `category`)
  const probeTarget = cleanPref || 'me';
  const pageRes = await fetchWithTimeout(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(probeTarget)}?fields=id,name,category,fan_count,followers_count`,
    { headers: { Authorization: `Bearer ${token}` } },
    8000
  ).catch(() => null);
  const pageJson: any = pageRes ? await pageRes.json().catch(() => ({})) : {};
  if (pageRes?.ok && pageJson?.id && pageJson?.category) {
    return {
      pageId: String(pageJson.id),
      pageName: String(pageJson.name || 'Facebook Page'),
      pageAccessToken: token,
      followers: Number(pageJson.followers_count ?? pageJson.fan_count ?? 0) || 0,
    };
  }
  return null;
}

async function resolveInstagramAccountForToken(
  token: string,
  preferDirectFirst = false,
  metaAppId?: string,
  metaAppSecret?: string
): Promise<{
  igId: string;
  username?: string;
  followers: number;
  mediaCount: number;
  apiHost: 'graph.facebook.com' | 'graph.instagram.com';
} | null> {
  if (!token) return null;

  const tryDirectInstagram = async () => {
    const igMeRes = await fetchWithTimeout(
      `https://graph.instagram.com/v21.0/me?fields=user_id,id,username,followers_count,media_count`,
      { headers: { Authorization: `Bearer ${token}` } },
      8000
    ).catch(() => null);
    const igMe: any = igMeRes ? await igMeRes.json().catch(() => ({})) : {};
    const directId = igMe?.user_id || igMe?.id;
    if (igMeRes?.ok && !igMe?.error && directId) {
      return {
        igId: String(directId),
        username: igMe.username ? String(igMe.username) : undefined,
        followers: Number(igMe.followers_count || 0) || 0,
        mediaCount: Number(igMe.media_count || 0) || 0,
        apiHost: 'graph.instagram.com' as const,
      };
    }
    return null;
  };

  const toFbIgResult = (ig: any) => ({
    igId: String(ig.id),
    username: ig.username ? String(ig.username) : undefined,
    followers: Number(ig.followers_count || 0) || 0,
    mediaCount: Number(ig.media_count || 0) || 0,
    apiHost: 'graph.facebook.com' as const,
  });

  const tryFacebookAndUnifiedInstagram = async () => {
    // 1. Unified Login (Business Integration System User) assigned Instagram accounts (no Facebook Page needed)
    const assignedRes = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/me/assigned_instagram_accounts?fields=id,username,followers_count,media_count`,
      { headers: { Authorization: `Bearer ${token}` } },
      8000
    ).catch(() => null);
    const assignedData: any = assignedRes ? await assignedRes.json().catch(() => ({})) : {};
    const assignedList: any[] = Array.isArray(assignedData?.data) ? assignedData.data : [];
    for (const ig of assignedList) {
      if (ig?.id) return toFbIgResult(ig);
    }

    // 2. Classic Facebook Page-linked Instagram Business / Creator accounts
    const pagesRes = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,instagram_business_account{id,username,followers_count,media_count},connected_instagram_account{id,username,followers_count,media_count}`,
      { headers: { Authorization: `Bearer ${token}` } },
      10000
    ).catch(() => null);
    const pagesData: any = pagesRes ? await pagesRes.json().catch(() => ({})) : {};
    const pagesList: any[] = Array.isArray(pagesData?.data) ? pagesData.data : [];
    for (const p of pagesList) {
      const ig = p?.instagram_business_account || p?.connected_instagram_account;
      if (ig?.id) return toFbIgResult(ig);
    }

    // 3. Unified Login Business Portfolio lookup (/me?fields=client_business_id & /me/businesses)
    const bizRes = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/me/businesses?fields=id,name,owned_instagram_accounts{id,username,followers_count,media_count},client_instagram_accounts{id,username,followers_count,media_count}`,
      { headers: { Authorization: `Bearer ${token}` } },
      8000
    ).catch(() => null);
    const bizJson: any = bizRes ? await bizRes.json().catch(() => ({})) : {};
    for (const biz of Array.isArray(bizJson?.data) ? bizJson.data : []) {
      const owned = Array.isArray(biz?.owned_instagram_accounts?.data) ? biz.owned_instagram_accounts.data : [];
      for (const ig of owned) {
        if (ig?.id) return toFbIgResult(ig);
      }
      const clientIgs = Array.isArray(biz?.client_instagram_accounts?.data) ? biz.client_instagram_accounts.data : [];
      for (const ig of clientIgs) {
        if (ig?.id) return toFbIgResult(ig);
      }
    }

    const meRes = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/me?fields=id,client_business_id`,
      { headers: { Authorization: `Bearer ${token}` } },
      8000
    ).catch(() => null);
    const meJson: any = meRes ? await meRes.json().catch(() => ({})) : {};
    const clientBizId = meJson?.client_business_id ? String(meJson.client_business_id).trim() : '';
    if (clientBizId) {
      for (const edge of ['owned_instagram_accounts', 'client_instagram_accounts']) {
        const edgeRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(clientBizId)}/${edge}?fields=id,username,followers_count,media_count`,
          { headers: { Authorization: `Bearer ${token}` } },
          8000
        ).catch(() => null);
        const edgeJson: any = edgeRes ? await edgeRes.json().catch(() => ({})) : {};
        for (const ig of Array.isArray(edgeJson?.data) ? edgeJson.data : []) {
          if (ig?.id) return toFbIgResult(ig);
        }
      }
    }

    // 4. Granular scopes fallback via debug_token (discovers asset target_ids granted in Unified Login consent)
    if (metaAppId && metaAppSecret) {
      const appAccessToken = `${metaAppId}|${metaAppSecret}`;
      const dbgRes = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appAccessToken)}`,
        undefined,
        8000
      ).catch(() => null);
      const dbgJson: any = dbgRes ? await dbgRes.json().catch(() => ({})) : {};
      const scopes: any[] = Array.isArray(dbgJson?.data?.granular_scopes) ? dbgJson.data.granular_scopes : [];
      const igTargetIds = new Set<string>();
      for (const sc of scopes) {
        const scName = String(sc?.scope || '').toLowerCase();
        if (scName.startsWith('instagram') && Array.isArray(sc?.target_ids)) {
          for (const tid of sc.target_ids) {
            if (tid) igTargetIds.add(String(tid));
          }
        }
      }
      for (const tid of igTargetIds) {
        const igNodeRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(tid)}?fields=id,username,followers_count,media_count`,
          { headers: { Authorization: `Bearer ${token}` } },
          8000
        ).catch(() => null);
        const igNode: any = igNodeRes ? await igNodeRes.json().catch(() => ({})) : {};
        if (igNodeRes?.ok && !igNode?.error && igNode?.id) {
          return toFbIgResult(igNode);
        }
      }
    }

    return null;
  };

  if (preferDirectFirst) {
    return (await tryDirectInstagram()) || (await tryFacebookAndUnifiedInstagram());
  }
  return (await tryFacebookAndUnifiedInstagram()) || (await tryDirectInstagram());
}

async function resolveWhatsAppPhoneNumberForToken(
  token: string,
  metaAppId?: string,
  metaAppSecret?: string
): Promise<{
  phoneNumberId: string;
  displayPhone?: string;
  verifiedName?: string;
  wabaId?: string;
} | null> {
  if (!token) return null;

  const extractPhoneFromWabas = (wabas: any[]) => {
    for (const waba of wabas) {
      const phones = Array.isArray(waba?.phone_numbers?.data) ? waba.phone_numbers.data : [];
      if (phones.length > 0 && phones[0]?.id) {
        return {
          phoneNumberId: String(phones[0].id),
          displayPhone: phones[0].display_phone_number ? String(phones[0].display_phone_number) : undefined,
          verifiedName: phones[0].verified_name ? String(phones[0].verified_name) : waba.name || undefined,
          wabaId: waba.id ? String(waba.id) : undefined,
        };
      }
    }
    return null;
  };

  const bizRes = await fetchWithTimeout(
    `https://graph.facebook.com/v21.0/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,verified_name}},client_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,verified_name}}`,
    { headers: { Authorization: `Bearer ${token}` } },
    10000
  ).catch(() => null);
  const bizJson: any = bizRes ? await bizRes.json().catch(() => ({})) : {};
  for (const biz of Array.isArray(bizJson?.data) ? bizJson.data : []) {
    const owned = Array.isArray(biz?.owned_whatsapp_business_accounts?.data)
      ? biz.owned_whatsapp_business_accounts.data
      : [];
    const client = Array.isArray(biz?.client_whatsapp_business_accounts?.data)
      ? biz.client_whatsapp_business_accounts.data
      : [];
    const found = extractPhoneFromWabas([...owned, ...client]);
    if (found) return found;
  }

  // Fallback: inspect client_business_id if user granted a Business Portfolio directly
  const meBizRes = await fetchWithTimeout(
    `https://graph.facebook.com/v21.0/me?fields=id,client_business_id`,
    { headers: { Authorization: `Bearer ${token}` } },
    8000
  ).catch(() => null);
  const meBizJson: any = meBizRes ? await meBizRes.json().catch(() => ({})) : {};
  const clientBizId = String(meBizJson?.client_business_id || '').trim();
  if (clientBizId) {
    for (const edge of ['owned_whatsapp_business_accounts', 'client_whatsapp_business_accounts']) {
      const cbRes = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(clientBizId)}/${edge}?fields=id,name,phone_numbers{id,display_phone_number,verified_name}`,
        { headers: { Authorization: `Bearer ${token}` } },
        8000
      ).catch(() => null);
      const cbJson: any = cbRes ? await cbRes.json().catch(() => ({})) : {};
      const found = extractPhoneFromWabas(Array.isArray(cbJson?.data) ? cbJson.data : []);
      if (found) return found;
    }
  }

  // Fallback: inspect granular_scopes on debug_token to read WABA target_ids granted during OAuth
  if (metaAppId && metaAppSecret) {
    const appAccessToken = `${metaAppId}|${metaAppSecret}`;
    const dbgRes = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appAccessToken)}`,
      undefined,
      8000
    ).catch(() => null);
    const dbgJson: any = dbgRes ? await dbgRes.json().catch(() => ({})) : {};
    const scopes: any[] = Array.isArray(dbgJson?.data?.granular_scopes) ? dbgJson.data.granular_scopes : [];
    const wabaIds = new Set<string>();
    for (const sc of scopes) {
      if (
        (sc?.scope === 'whatsapp_business_management' || sc?.scope === 'whatsapp_business_messaging') &&
        Array.isArray(sc?.target_ids)
      ) {
        for (const tid of sc.target_ids) {
          if (tid) wabaIds.add(String(tid));
        }
      }
    }
    for (const wabaId of wabaIds) {
      const phRes = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(wabaId)}/phone_numbers?fields=id,display_phone_number,verified_name`,
        { headers: { Authorization: `Bearer ${token}` } },
        8000
      ).catch(() => null);
      const phJson: any = phRes ? await phRes.json().catch(() => ({})) : {};
      const phones: any[] = Array.isArray(phJson?.data) ? phJson.data : [];
      if (phones.length > 0 && phones[0]?.id) {
        return {
          phoneNumberId: String(phones[0].id),
          displayPhone: phones[0].display_phone_number ? String(phones[0].display_phone_number) : undefined,
          verifiedName: phones[0].verified_name ? String(phones[0].verified_name) : undefined,
          wabaId,
        };
      }
    }
  }

  return null;
}

function normalizeTelegramChatId(raw: string): { chatId: string; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { chatId: '' };

  if (/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\/(\+|joinchat\/)/i.test(trimmed)) {
    return {
      chatId: '',
      error:
        'Telegram invite links (t.me/+... or joinchat) cannot be used as a Chat ID. Enter your public channel @username (e.g. @mychannel) or numeric Chat ID (starts with -100...) for private channels.',
    };
  }

  const linkMatch = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/(?:s\/)?@?([a-zA-Z0-9_]{4,})(?:[/?#].*)?$/i.exec(
    trimmed
  );
  if (linkMatch) {
    return { chatId: `@${linkMatch[1]}` };
  }

  if (/^-?\d+$/.test(trimmed)) {
    return { chatId: trimmed };
  }

  if (/^@[a-zA-Z0-9_]{4,}$/.test(trimmed)) {
    return { chatId: trimmed };
  }

  if (/^[a-zA-Z0-9_]{4,}$/.test(trimmed)) {
    return { chatId: `@${trimmed}` };
  }

  return { chatId: trimmed };
}

interface DiscoveredTelegramChat {
  id: string;
  title: string;
  username?: string;
  type: string;
}

async function discoverTelegramChatsFromUpdates(token: string): Promise<DiscoveredTelegramChat[]> {
  try {
    const res = await fetchWithTimeout(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=50`,
      { method: 'GET' },
      7000
    );
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok || !Array.isArray(json.result)) return [];
    const byId = new Map<string, DiscoveredTelegramChat>();
    for (const upd of json.result) {
      const chat =
        upd?.my_chat_member?.chat ||
        upd?.channel_post?.chat ||
        upd?.edited_channel_post?.chat ||
        upd?.message?.chat ||
        upd?.chat_member?.chat;
      if (!chat?.id) continue;
      const type = String(chat.type || '');
      if (type !== 'channel' && type !== 'supergroup' && type !== 'group') continue;
      const id = String(chat.id);
      if (!byId.has(id)) {
        byId.set(id, {
          id,
          title: String(chat.title || chat.username || id),
          username: chat.username ? `@${chat.username}` : undefined,
          type,
        });
      }
    }
    return Array.from(byId.values());
  } catch {
    return [];
  }
}

function formatTelegramChatNotFoundHint(
  chatId: string,
  discovered: DiscoveredTelegramChat[],
  botUsername?: string
): string {
  const hintList =
    discovered.length > 0
      ? ` Detected channel(s) for this bot: ${discovered
          .slice(0, 4)
          .map((c) => `${c.title} (${c.username || c.id}, ID: ${c.id})`)
          .join(', ')}.`
      : ' For a private channel, post one message inside the channel after adding the bot, or enter its numeric Chat ID (starts with -100...).';
  const botTip = botUsername
    ? ` Make sure you entered your channel's @username or -100... ID, not the bot's username (${botUsername}).`
    : '';
  return `Telegram could not find chat "${chatId}".${botTip}${hintList}`;
}

async function verifyAndExtractSocialProfile(
  platform: SocialPlatformId,
  payload: {
    accessToken?: string;
    appPassword?: string;
    accountId?: string;
    handle?: string;
    displayName?: string;
    chatId?: string;
    phoneNumberId?: string;
    instanceUrl?: string;
    metaAppId?: string;
    metaAppSecret?: string;
    igApiHost?: string;
    pinterestApiBase?: string;
  }
): Promise<{
  ok: boolean;
  displayName: string;
  accountHandle: string;
  accountId: string;
  instanceUrl?: string;
  accessTokenOverride?: string;
  refreshTokenOverride?: string;
  expiresAtOverride?: number;
  extraConfig?: Record<string, any>;
  analytics?: SocialAccountAnalytics;
  error?: string;
}> {
  const token = String(payload.accessToken || '').trim();
  const handle = String(payload.handle || '').trim();
  const displayName = String(payload.displayName || '').trim();
  const accountId = String(payload.accountId || '').trim();

  try {
    if (platform === 'telegram') {
      const botRes = await fetchWithTimeout(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`,
        { method: 'GET' },
        9000
      );
      const botJson: any = await botRes.json().catch(() => ({}));
      if (!botRes.ok || !botJson?.ok) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: botJson?.description || 'Invalid Telegram Bot Token.',
        };
      }
      const botId = Number(botJson.result?.id || 0);
      const rawBotUsername = String(botJson.result?.username || '').trim();
      const botUsername = rawBotUsername ? `@${rawBotUsername}` : '';
      const rawChatInput = String(payload.chatId || accountId || handle || '').trim();
      const normalized = normalizeTelegramChatId(rawChatInput);
      if (normalized.error) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: normalized.error,
        };
      }

      let targetChatId = normalized.chatId;
      let resolvedChat: any = null;
      let discoveredChats: DiscoveredTelegramChat[] = [];

      if (
        targetChatId &&
        botUsername &&
        targetChatId.toLowerCase() === botUsername.toLowerCase()
      ) {
        discoveredChats = await discoverTelegramChatsFromUpdates(token);
        const suggestion =
          discoveredChats.length > 0
            ? ` Detected channel(s): ${discoveredChats
                .slice(0, 4)
                .map((c) => `${c.title} (${c.username || c.id}, ID: ${c.id})`)
                .join(', ')}.`
            : '';
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: `You entered your bot's username (${botUsername}) instead of your channel. Enter your channel's @username or numeric Chat ID (starts with -100...).${suggestion}`,
        };
      }

      if (!targetChatId) {
        discoveredChats = await discoverTelegramChatsFromUpdates(token);
        if (discoveredChats.length === 1) {
          targetChatId = discoveredChats[0].id;
        } else {
          return {
            ok: false,
            displayName: '',
            accountHandle: '',
            accountId: '',
            error:
              discoveredChats.length > 1
                ? `Enter your target channel Chat ID. Detected channels: ${discoveredChats
                    .slice(0, 4)
                    .map((c) => `${c.title} (${c.username || c.id}, ID: ${c.id})`)
                    .join(', ')}.`
                : 'Channel Username or numeric Chat ID (-100...) is required.',
          };
        }
      }

      const chatRes = await fetchWithTimeout(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/getChat?chat_id=${encodeURIComponent(targetChatId)}`,
        { method: 'GET' },
        9000
      );
      const chatJson: any = await chatRes.json().catch(() => ({}));
      if (chatRes.ok && chatJson?.ok && chatJson?.result?.id) {
        resolvedChat = chatJson.result;
      } else {
        discoveredChats = await discoverTelegramChatsFromUpdates(token);
        const titleMatch = discoveredChats.find(
          (c) =>
            c.title.toLowerCase() === rawChatInput.toLowerCase() ||
            (c.username && c.username.toLowerCase() === targetChatId.toLowerCase()) ||
            c.id === targetChatId
        );
        if (titleMatch) {
          targetChatId = titleMatch.id;
          const retryRes = await fetchWithTimeout(
            `https://api.telegram.org/bot${encodeURIComponent(token)}/getChat?chat_id=${encodeURIComponent(targetChatId)}`,
            { method: 'GET' },
            9000
          );
          const retryJson: any = await retryRes.json().catch(() => ({}));
          if (retryRes.ok && retryJson?.ok && retryJson?.result?.id) {
            resolvedChat = retryJson.result;
          }
        }
      }

      if (!resolvedChat) {
        const desc = String(chatJson?.description || '');
        const isNotFound = /chat not found/i.test(desc) || !desc;
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: isNotFound
            ? formatTelegramChatNotFoundHint(rawChatInput || targetChatId, discoveredChats, botUsername)
            : `Telegram could not verify chat "${rawChatInput}": ${desc}`,
        };
      }

      const canonicalChatId = String(resolvedChat.id);
      const chatType = String(resolvedChat.type || '');
      if (botId && (chatType === 'channel' || chatType === 'supergroup' || chatType === 'group')) {
        const memRes = await fetchWithTimeout(
          `https://api.telegram.org/bot${encodeURIComponent(token)}/getChatMember?chat_id=${encodeURIComponent(canonicalChatId)}&user_id=${botId}`,
          { method: 'GET' },
          8000
        ).catch(() => null);
        const memJson: any = memRes ? await memRes.json().catch(() => ({})) : {};
        if (memJson?.ok && memJson?.result) {
          const st = String(memJson.result.status || '');
          if (st !== 'administrator' && st !== 'creator') {
            return {
              ok: false,
              displayName: '',
              accountHandle: '',
              accountId: '',
              error: `Your bot (${botUsername || 'bot'}) is not an Administrator of "${resolvedChat.title || canonicalChatId}". Add it as an Admin with Post Messages permission and tap Save.`,
            };
          }
          if (chatType === 'channel' && memJson.result.can_post_messages === false) {
            return {
              ok: false,
              displayName: '',
              accountHandle: '',
              accountId: '',
              error: `Your bot (${botUsername || 'bot'}) does not have "Post Messages" permission in "${resolvedChat.title || canonicalChatId}". Enable it under Admin Rights and tap Save.`,
            };
          }
        }
      }

      let subscribers = 0;
      const countRes = await fetchWithTimeout(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/getChatMemberCount?chat_id=${encodeURIComponent(canonicalChatId)}`,
        { method: 'GET' },
        8000
      ).catch(() => null);
      const countJson: any = countRes ? await countRes.json().catch(() => ({})) : {};
      if (countJson?.ok && typeof countJson.result === 'number') {
        subscribers = countJson.result;
      }

      const chatUsername = resolvedChat.username ? `@${resolvedChat.username}` : '';
      return {
        ok: true,
        displayName: displayName || resolvedChat.title || botJson.result?.first_name || 'Telegram Channel',
        accountHandle: chatUsername || handle || botUsername || canonicalChatId,
        accountId: canonicalChatId,
        extraConfig: { chatId: canonicalChatId },
        analytics: {
          followers: subscribers,
          reach: subscribers,
          impressions: 0,
          engagements: 0,
          clicks: 0,
          postsPublished: 0,
        },
      };
    }

    if (platform === 'whatsapp') {
      let phoneId = String(payload.phoneNumberId || accountId || '').trim();
      let discoveredWabaId: string | undefined;
      if (!phoneId) {
        const discovered = await resolveWhatsAppPhoneNumberForToken(
          token,
          payload.metaAppId,
          payload.metaAppSecret
        );
        if (discovered?.phoneNumberId) {
          phoneId = discovered.phoneNumberId;
          discoveredWabaId = discovered.wabaId;
        }
      }
      if (!phoneId) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error:
            'No WhatsApp Business Phone Number ID was found on this Meta account. Add your Phone Number ID in WhatsApp settings.',
        };
      }
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}?fields=verified_name,display_phone_number`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.error?.message || 'Could not verify WhatsApp Cloud API Phone Number ID.',
        };
      }
      return {
        ok: true,
        displayName: displayName || data.verified_name || 'WhatsApp Business',
        accountHandle: handle || data.display_phone_number || phoneId,
        accountId: phoneId,
        extraConfig: {
          phoneNumberId: phoneId,
          ...(discoveredWabaId ? { wabaId: discoveredWabaId } : {}),
        },
      };
    }

    if (platform === 'facebook') {
      const page = await resolveFacebookPageForToken(token, accountId);
      if (!page) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error:
            'No Facebook Page was found or selected. Meta only allows apps to publish to Facebook Pages (not personal profiles). Create or select a Facebook Page and reconnect.',
        };
      }
      return {
        ok: true,
        displayName: displayName || page.pageName || 'Facebook Page',
        accountHandle: handle || page.pageName || page.pageId,
        accountId: page.pageId,
        accessTokenOverride: page.pageAccessToken,
        extraConfig: { pageId: page.pageId, pageName: page.pageName },
        analytics: {
          followers: page.followers,
          reach: 0,
          impressions: 0,
          engagements: 0,
          clicks: 0,
          postsPublished: 0,
        },
      };
    }

    if (platform === 'instagram') {
      const preferDirect = payload.igApiHost === 'graph.instagram.com';
      if (!accountId || preferDirect) {
        const resolved = await resolveInstagramAccountForToken(
          token,
          preferDirect,
          payload.metaAppId,
          payload.metaAppSecret
        );
        if (resolved?.igId) {
          return {
            ok: true,
            displayName: displayName || (resolved.username ? `@${resolved.username}` : 'Instagram Business'),
            accountHandle: handle || (resolved.username ? `@${resolved.username}` : resolved.igId),
            accountId: resolved.igId,
            extraConfig: { igAccountId: resolved.igId, igApiHost: resolved.apiHost },
            analytics: {
              followers: resolved.followers,
              reach: 0,
              impressions: 0,
              engagements: 0,
              clicks: 0,
              postsPublished: resolved.mediaCount,
            },
          };
        }
        if (!accountId) {
          return {
            ok: false,
            displayName: '',
            accountHandle: '',
            accountId: '',
            error:
              'No Instagram Business or Creator account was found in your login session. During Instagram Unified Login, select your Business Portfolio and tick your Instagram Professional account (and make sure the Instagram account accepted the Instagram Tester invite in Meta App → App roles → Instagram Testers).',
          };
        }
      }

      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(accountId)}?fields=id,username,followers_count,media_count`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.error || !data?.id) {
        // Retry via Unified Login, Business Portfolio, direct Instagram Login, or Page link lookup
        const resolved = await resolveInstagramAccountForToken(
          token,
          true,
          payload.metaAppId,
          payload.metaAppSecret
        );
        if (resolved?.igId) {
          return {
            ok: true,
            displayName: displayName || (resolved.username ? `@${resolved.username}` : 'Instagram Business'),
            accountHandle: handle || (resolved.username ? `@${resolved.username}` : resolved.igId),
            accountId: resolved.igId,
            extraConfig: { igAccountId: resolved.igId, igApiHost: resolved.apiHost },
            analytics: {
              followers: resolved.followers,
              reach: 0,
              impressions: 0,
              engagements: 0,
              clicks: 0,
              postsPublished: resolved.mediaCount,
            },
          };
        }
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.error?.message || 'Failed to verify Instagram Business Account.',
        };
      }
      return {
        ok: true,
        displayName: displayName || (data.username ? `@${data.username}` : 'Instagram Business'),
        accountHandle: handle || (data.username ? `@${data.username}` : String(data.id || '')),
        accountId: String(data.id || accountId),
        extraConfig: { igAccountId: String(data.id || accountId), igApiHost: 'graph.facebook.com' },
        analytics: {
          followers: Number(data.followers_count || 0) || 0,
          reach: 0,
          impressions: 0,
          engagements: 0,
          clicks: 0,
          postsPublished: Number(data.media_count || 0) || 0,
        },
      };
    }

    if (platform === 'threads') {
      const res = await fetch(
        `https://graph.threads.net/v1.0/me?fields=id,username,name`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.error?.message || 'Failed to verify Threads account token.',
        };
      }
      return {
        ok: true,
        displayName: displayName || data.name || data.username || 'Threads Account',
        accountHandle: handle || (data.username ? `@${data.username}` : String(data.id || '')),
        accountId: String(data.id || accountId || ''),
      };
    }

    if (platform === 'youtube') {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data: any = await res.json().catch(() => ({}));
      const ch = Array.isArray(data?.items) ? data.items[0] : null;
      if (!res.ok || data?.error || !ch) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.error?.message || 'Could not verify YouTube channel access token.',
        };
      }
      return {
        ok: true,
        displayName: displayName || ch.snippet?.title || 'YouTube Channel',
        accountHandle: handle || ch.snippet?.customUrl || ch.snippet?.title || ch.id,
        accountId: String(ch.id || accountId || ''),
        analytics: {
          followers: Number(ch.statistics?.subscriberCount || 0) || 0,
          reach: Number(ch.statistics?.viewCount || 0) || 0,
          impressions: Number(ch.statistics?.viewCount || 0) || 0,
          engagements: 0,
          clicks: 0,
          postsPublished: Number(ch.statistics?.videoCount || 0) || 0,
        },
      };
    }

    if (platform === 'tiktok') {
      const fetchTikTokUser = async (fields: string) => {
        const res = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data: any = await res.json().catch(() => ({}));
        return { res, data };
      };

      let { res, data } = await fetchTikTokUser(
        'open_id,display_name,username,follower_count,likes_count,video_count'
      );
      if (!res.ok || (data?.error?.code && data.error.code !== 'ok') || !data?.data?.user) {
        ({ res, data } = await fetchTikTokUser(
          'open_id,display_name,follower_count,likes_count,video_count'
        ));
      }
      if (!res.ok || (data?.error?.code && data.error.code !== 'ok') || !data?.data?.user) {
        ({ res, data } = await fetchTikTokUser('open_id,display_name,avatar_url'));
      }
      const u = data?.data?.user;
      if (!res.ok || (data?.error?.code && data.error.code !== 'ok') || !u) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.error?.message || 'Failed to verify TikTok access token.',
        };
      }
      return {
        ok: true,
        displayName: displayName || u.display_name || 'TikTok Business',
        accountHandle: handle || (u.username ? `@${u.username}` : u.display_name || ''),
        accountId: String(u.open_id || accountId || ''),
        analytics: {
          followers: Number(u.follower_count || 0) || 0,
          reach: 0,
          impressions: 0,
          engagements: Number(u.likes_count || 0) || 0,
          likes: Number(u.likes_count || 0) || 0,
          clicks: 0,
          postsPublished: Number(u.video_count || 0) || 0,
        },
      };
    }

    if (platform === 'linkedin') {
      const res = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.sub) {
        return {
          ok: true,
          displayName: displayName || data.name || `${data.given_name || ''} ${data.family_name || ''}`.trim() || 'LinkedIn Member',
          accountHandle: handle || data.email || data.name || String(data.sub),
          accountId: String(data.sub),
        };
      }
      const meRes = await fetch('https://api.linkedin.com/v2/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const meData: any = await meRes.json().catch(() => ({}));
      if (!meRes.ok || !meData?.id) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.message || meData?.message || 'Failed to verify LinkedIn access token.',
        };
      }
      const fullName =
        `${meData.localizedFirstName || ''} ${meData.localizedLastName || ''}`.trim() || 'LinkedIn Account';
      return {
        ok: true,
        displayName: displayName || fullName,
        accountHandle: handle || fullName,
        accountId: String(meData.id),
      };
    }

    if (platform === 'pinterest') {
      const preferredBase =
        typeof payload.pinterestApiBase === 'string' &&
        /^https:\/\/api(-sandbox)?\.pinterest\.com$/i.test(payload.pinterestApiBase)
          ? payload.pinterestApiBase
          : 'https://api.pinterest.com';
      const fallbackBase =
        preferredBase === 'https://api-sandbox.pinterest.com'
          ? 'https://api.pinterest.com'
          : 'https://api-sandbox.pinterest.com';
      const fetchPinUser = async (base: string) => {
        const r = await fetch(`${base}/v5/user_account`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const j: any = await r.json().catch(() => ({}));
        return { res: r, data: j, base };
      };
      let attempt = await fetchPinUser(preferredBase);
      if (
        !attempt.res.ok &&
        (attempt.res.status === 401 || attempt.res.status === 403)
      ) {
        const alt = await fetchPinUser(fallbackBase);
        if (alt.res.ok && !alt.data?.code && (alt.data?.username || alt.data?.id)) {
          attempt = alt;
        }
      }
      const { res, data, base: usedBase } = attempt;
      if (!res.ok || data?.code || (!data?.username && !data?.id)) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error:
            data?.message ||
            `Failed to verify Pinterest access token (HTTP ${res.status}). Check that your Pinterest token and app environment (Production vs Sandbox) match.`,
        };
      }
      return {
        ok: true,
        displayName: displayName || data.business_name || data.username || 'Pinterest Business',
        accountHandle: handle || (data.username ? `@${data.username}` : String(data.id || '')),
        accountId: String(data.id || data.username || accountId || ''),
        extraConfig: { pinterestApiBase: usedBase },
        analytics: {
          followers: Number(data.follower_count || 0) || 0,
          reach: Number(data.monthly_views || 0) || 0,
          impressions: Number(data.monthly_views || 0) || 0,
          engagements: 0,
          clicks: 0,
          postsPublished: Number(data.pin_count || 0) || 0,
        },
      };
    }

    if (platform === 'tumblr') {
      const res = await fetch('https://api.tumblr.com/v2/user/info', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data: any = await res.json().catch(() => ({}));
      const user = data?.response?.user;
      const primaryBlog = Array.isArray(user?.blogs)
        ? user.blogs.find((b: any) => b.primary) || user.blogs[0]
        : null;
      if (!res.ok || (data?.meta?.status && data.meta.status >= 400) || !user) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.meta?.msg || 'Failed to verify Tumblr access token.',
        };
      }
      const blogName = String(primaryBlog?.name || user.name || accountId || '').trim();
      return {
        ok: true,
        displayName: displayName || primaryBlog?.title || user.name || 'Tumblr Blog',
        accountHandle: handle || (blogName ? `${blogName}.tumblr.com` : user.name || ''),
        accountId: blogName || String(primaryBlog?.uuid || ''),
        analytics: {
          followers: Number(primaryBlog?.followers || 0) || 0,
          reach: 0,
          impressions: 0,
          engagements: 0,
          clicks: 0,
          postsPublished: Number(primaryBlog?.posts || 0) || 0,
        },
      };
    }

    if (platform === 'bluesky') {
      return {
        ok: false,
        displayName: '',
        accountHandle: '',
        accountId: '',
        error: 'Bluesky uses official AT Protocol OAuth. Click "Connect with Bluesky" instead of using API keys or app passwords.',
      };
    }

    if (platform === 'mastodon') {
      const instRaw = String(payload.instanceUrl || 'https://mastodon.social').trim().replace(/\/+$/, '');
      const check = validateSafeExternalHttpsUrl(instRaw);
      if (!check.valid) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: check.error || 'Enter a valid https:// Mastodon instance URL (e.g. https://mastodon.social).',
        };
      }
      const instOrigin = new URL(check.normalized!).origin;
      const res = await fetch(`${instOrigin}/api/v1/accounts/verify_credentials`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || !data?.id) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.error || 'Failed to verify Mastodon access token.',
        };
      }
      const host = new URL(instOrigin).host;
      return {
        ok: true,
        displayName: displayName || data.display_name || data.username || 'Mastodon Account',
        accountHandle: handle || `@${data.username}@${host}`,
        accountId: String(data.id),
        instanceUrl: instOrigin,
        analytics: {
          followers: Number(data.followers_count || 0) || 0,
          reach: 0,
          impressions: 0,
          engagements: 0,
          clicks: 0,
          postsPublished: Number(data.statuses_count || 0) || 0,
        },
      };
    }
  } catch (err: any) {
    return {
      ok: false,
      displayName: '',
      accountHandle: '',
      accountId: '',
      error: String(err?.message || `Failed to verify ${platform} credentials.`),
    };
  }

  return {
    ok: false,
    displayName: '',
    accountHandle: '',
    accountId: '',
    error: 'Unsupported social platform.',
  };
}

type WaDeliveryStatus = 'accepted' | 'sent' | 'delivered' | 'read' | 'failed';

const WA_STATUS_RANK: Record<WaDeliveryStatus, number> = {
  accepted: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 2,
};

function normalizeWhatsAppDeliveryStatus(raw: unknown): WaDeliveryStatus | null {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'accepted' || s === 'sent' || s === 'delivered' || s === 'read' || s === 'failed') {
    return s;
  }
  return null;
}

function shouldAdvanceWhatsAppStatus(current: unknown, next: unknown): boolean {
  const nextSt = normalizeWhatsAppDeliveryStatus(next);
  if (!nextSt) return false;
  const curSt = normalizeWhatsAppDeliveryStatus(current);
  if (!curSt) return true;
  if (curSt === nextSt) return true;
  if (nextSt === 'failed') return curSt !== 'read';
  if (curSt === 'failed') return nextSt === 'read' || nextSt === 'delivered';
  return WA_STATUS_RANK[nextSt] > WA_STATUS_RANK[curSt];
}

function formatWhatsAppMetaError(errObj: any): {
  code?: number;
  title?: string;
  message: string;
  formatted: string;
} {
  const rawCode = errObj?.code;
  const parsedCode =
    typeof rawCode === 'number' && Number.isFinite(rawCode)
      ? rawCode
      : typeof rawCode === 'string' && /^\d+$/.test(rawCode.trim())
      ? Number(rawCode.trim())
      : undefined;
  const title = typeof errObj?.title === 'string' ? errObj.title.trim().slice(0, 200) : undefined;
  const detail =
    typeof errObj?.error_data?.details === 'string' && errObj.error_data.details.trim()
      ? errObj.error_data.details.trim()
      : typeof errObj?.message === 'string' && errObj.message.trim()
      ? errObj.message.trim()
      : title || 'WhatsApp delivery failed.';
  const message = detail.slice(0, 800);
  const parts: string[] = [];
  if (parsedCode !== undefined) parts.push(`Meta error ${parsedCode}`);
  if (title && !message.toLowerCase().includes(title.toLowerCase())) parts.push(title);
  const prefix = parts.length > 0 ? `${parts.join(' — ')}: ` : '';
  return {
    code: parsedCode,
    title: title || undefined,
    message,
    formatted: `${prefix}${message}`.slice(0, 1000),
  };
}

async function seedAndMergeWhatsAppStatus(
  db: any,
  params: {
    wamid: string;
    postId: string;
    userEmail: string;
    existingResult: Record<string, any>;
    nowIso: string;
  }
): Promise<any> {
  const wamid = String(params.wamid || '').trim();
  if (!wamid || wamid.length > 256 || !db) return params.existingResult;
  try {
    const existingRow: any = await db
      .prepare(
        `SELECT wamid, post_id, user_email, recipient_phone, delivery_status, error_code, error_title, error_message, updated_at
         FROM whatsapp_message_status
         WHERE wamid = ? LIMIT 1`
      )
      .bind(wamid)
      .first();

    if (existingRow) {
      if (!existingRow.post_id || !existingRow.user_email) {
        await db
          .prepare(
            `UPDATE whatsapp_message_status
             SET post_id = CASE WHEN post_id = '' THEN ? ELSE post_id END,
                 user_email = CASE WHEN user_email = '' THEN ? ELSE user_email END,
                 recipient_phone = COALESCE(NULLIF(recipient_phone, ''), ?)
             WHERE wamid = ?`
          )
          .bind(
            params.postId,
            params.userEmail,
            params.existingResult.recipientPhone || null,
            wamid
          )
          .run()
          .catch(() => {});
      }
      if (shouldAdvanceWhatsAppStatus(params.existingResult.deliveryStatus, existingRow.delivery_status)) {
        const merged: Record<string, any> = {
          ...params.existingResult,
          deliveryStatus: existingRow.delivery_status,
          deliveryUpdatedAt: existingRow.updated_at || params.nowIso,
          recipientPhone: existingRow.recipient_phone || params.existingResult.recipientPhone,
        };
        if (existingRow.delivery_status === 'failed') {
          const errFormatted = formatWhatsAppMetaError({
            code: existingRow.error_code ?? undefined,
            title: existingRow.error_title || undefined,
            message: existingRow.error_message || undefined,
          });
          merged.ok = false;
          merged.error = errFormatted.formatted || 'WhatsApp failed to deliver message.';
          merged.deliveryError = errFormatted.message;
          merged.deliveryErrorCode = errFormatted.code;
          merged.deliveryErrorTitle = errFormatted.title;
        }
        return merged;
      }
      return params.existingResult;
    }

    await db
      .prepare(
        `INSERT INTO whatsapp_message_status
           (wamid, post_id, user_email, recipient_phone, delivery_status, error_code, error_title, error_message, raw_timestamp, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(wamid) DO NOTHING`
      )
      .bind(
        wamid,
        params.postId,
        params.userEmail,
        params.existingResult.recipientPhone || null,
        normalizeWhatsAppDeliveryStatus(params.existingResult.deliveryStatus) || 'accepted',
        params.existingResult.deliveryErrorCode ?? null,
        params.existingResult.deliveryErrorTitle || null,
        params.existingResult.deliveryError || null,
        null,
        params.nowIso
      )
      .run();
  } catch (err) {
    console.warn('WhatsApp status seed note:', err);
  }
  return params.existingResult;
}

async function applyWhatsAppWebhookStatuses(db: any, rawBody: string): Promise<number> {
  if (!rawBody || !db) return 0;
  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return 0;
  }
  if (!payload || !Array.isArray(payload.entry)) return 0;

  let processed = 0;
  const nowIso = new Date().toISOString();

  for (const entry of payload.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const change of entry.changes) {
      const statuses = change?.value?.statuses;
      if (!Array.isArray(statuses) || statuses.length === 0) continue;

      for (const st of statuses) {
        const wamid = typeof st?.id === 'string' ? st.id.trim() : '';
        const nextStatus = normalizeWhatsAppDeliveryStatus(st?.status);
        if (!wamid || wamid.length > 256 || !nextStatus) continue;

        const recipientPhone =
          typeof st?.recipient_id === 'string'
            ? st.recipient_id.replace(/[^\d]/g, '').slice(0, 30) || null
            : null;
        const rawTimestamp =
          typeof st?.timestamp === 'string' || typeof st?.timestamp === 'number'
            ? String(st.timestamp).slice(0, 32)
            : null;
        const firstErr = Array.isArray(st?.errors) && st.errors.length > 0 ? st.errors[0] : null;
        const parsedErr = firstErr ? formatWhatsAppMetaError(firstErr) : null;

        try {
          const existingStatusRow: any = await db
            .prepare(
              `SELECT wamid, post_id, user_email, recipient_phone, delivery_status, error_code, error_title, error_message
               FROM whatsapp_message_status
               WHERE wamid = ? LIMIT 1`
            )
            .bind(wamid)
            .first();

          let postRow: any = null;
          if (existingStatusRow?.post_id) {
            postRow = await db
              .prepare(
                `SELECT id, user_email, platforms_json, status, results_json
                 FROM social_posts
                 WHERE id = ? LIMIT 1`
              )
              .bind(existingStatusRow.post_id)
              .first();
          }
          if (!postRow) {
            postRow = await db
              .prepare(
                `SELECT id, user_email, platforms_json, status, results_json
                 FROM social_posts
                 WHERE results_json LIKE ? LIMIT 1`
              )
              .bind(`%${wamid}%`)
              .first();
          }

          const linkedPostId = String(postRow?.id || existingStatusRow?.post_id || '');
          const linkedUserEmail = String(postRow?.user_email || existingStatusRow?.user_email || '');

          const shouldWrite = !existingStatusRow
            ? true
            : shouldAdvanceWhatsAppStatus(existingStatusRow.delivery_status, nextStatus);

          if (shouldWrite) {
            await db
              .prepare(
                `INSERT INTO whatsapp_message_status
                   (wamid, post_id, user_email, recipient_phone, delivery_status, error_code, error_title, error_message, raw_timestamp, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(wamid) DO UPDATE SET
                   post_id = CASE WHEN excluded.post_id <> '' THEN excluded.post_id ELSE whatsapp_message_status.post_id END,
                   user_email = CASE WHEN excluded.user_email <> '' THEN excluded.user_email ELSE whatsapp_message_status.user_email END,
                   recipient_phone = COALESCE(excluded.recipient_phone, whatsapp_message_status.recipient_phone),
                   delivery_status = excluded.delivery_status,
                   error_code = COALESCE(excluded.error_code, whatsapp_message_status.error_code),
                   error_title = COALESCE(excluded.error_title, whatsapp_message_status.error_title),
                   error_message = COALESCE(excluded.error_message, whatsapp_message_status.error_message),
                   raw_timestamp = COALESCE(excluded.raw_timestamp, whatsapp_message_status.raw_timestamp),
                   updated_at = excluded.updated_at`
              )
              .bind(
                wamid,
                linkedPostId,
                linkedUserEmail,
                recipientPhone || existingStatusRow?.recipient_phone || null,
                nextStatus,
                parsedErr?.code ?? null,
                parsedErr?.title || null,
                parsedErr?.message || null,
                rawTimestamp,
                nowIso
              )
              .run();
          }

          if (postRow && shouldWrite) {
            const platforms = safeJsonParse<SocialPlatformId[]>(postRow.platforms_json, []);
            const results = safeJsonParse<Record<string, any>>(postRow.results_json, {});
            const prevWa = results?.whatsapp || { ok: true, externalPostId: wamid, at: nowIso };
            if (shouldAdvanceWhatsAppStatus(prevWa.deliveryStatus, nextStatus)) {
              const nextWa: Record<string, any> = {
                ...prevWa,
                externalPostId: prevWa.externalPostId || wamid,
                deliveryStatus: nextStatus,
                deliveryUpdatedAt: nowIso,
                recipientPhone: recipientPhone || prevWa.recipientPhone || undefined,
              };
              let nextPostStatus = postRow.status;
              if (nextStatus === 'failed') {
                nextWa.ok = false;
                nextWa.error = parsedErr?.formatted || prevWa.error || 'WhatsApp failed to deliver message.';
                nextWa.deliveryError = parsedErr?.message || prevWa.deliveryError;
                nextWa.deliveryErrorCode = parsedErr?.code ?? prevWa.deliveryErrorCode;
                nextWa.deliveryErrorTitle = parsedErr?.title || prevWa.deliveryErrorTitle;
                if (platforms.length === 1 && platforms[0] === 'whatsapp') {
                  nextPostStatus = 'failed';
                }
              }
              results.whatsapp = nextWa;
              await db
                .prepare(
                  `UPDATE social_posts SET status = ?, results_json = ?, updated_at = ? WHERE id = ?`
                )
                .bind(nextPostStatus, JSON.stringify(results), nowIso, postRow.id)
                .run();
            }
          }

          processed += 1;
        } catch (err) {
          console.warn('WhatsApp webhook status apply note:', err);
        }
      }
    }
  }

  return processed;
}

async function dispatchSocialPlatformPost(params: {
  platform: SocialPlatformId;
  accountId: string;
  config: Record<string, any>;
  secret: Record<string, any>;
  content: string;
  mediaUrl?: string;
  mediaBytes?: Uint8Array;
  mediaMimeType?: string;
  mediaAlt?: string;
  metaAppId?: string;
  metaAppSecret?: string;
  whatsappRecipient?: string;
  pinterestSandboxToken?: string;
  tiktokClientKey?: string;
  tiktokOptions?: TikTokPostOptions;
  onResolveConnection?: (patch: {
    accountId?: string;
    configPatch?: Record<string, any>;
    secretPatch?: Record<string, any>;
  }) => Promise<void>;
}): Promise<{
  ok: boolean;
  externalPostId?: string;
  error?: string;
  at: string;
  deliveryStatus?: 'accepted' | 'sent' | 'delivered' | 'read' | 'failed';
  deliveryError?: string;
  deliveryErrorCode?: number;
  deliveryErrorTitle?: string;
  deliveryUpdatedAt?: string;
  recipientPhone?: string;
}> {
  const at = new Date().toISOString();
  const token = String(params.secret?.accessToken || '').trim();
  if (!token) {
    return { ok: false, error: `No server credential stored for ${params.platform}.`, at };
  }
  const fullText = params.content.trim();
  const hasHttpsUrl = Boolean(params.mediaUrl && validateSafeExternalHttpsUrl(params.mediaUrl).valid);
  const hasMedia = Boolean(hasHttpsUrl || (params.mediaBytes && params.mediaBytes.byteLength > 0));
  const videoPost = hasMedia && isVideoMedia(params.mediaMimeType, params.mediaUrl);
  const resolvedMime =
    params.mediaMimeType || (videoPost ? 'video/mp4' : 'image/jpeg');

  const ensureBytes = async (): Promise<{ bytes: Uint8Array; mimeType: string } | null> => {
    if (params.mediaBytes && params.mediaBytes.byteLength > 0) {
      return { bytes: params.mediaBytes, mimeType: resolvedMime };
    }
    if (hasHttpsUrl && params.mediaUrl) {
      return await fetchUrlMediaBytesIfNeeded(params.mediaUrl, params.mediaMimeType);
    }
    return null;
  };

  try {
    if (params.platform === 'telegram') {
      const rawChatId = String(params.config?.chatId || params.accountId || '').trim();
      const normalizedTg = normalizeTelegramChatId(rawChatId);
      if (normalizedTg.error) {
        return { ok: false, error: normalizedTg.error, at };
      }
      const chatId = normalizedTg.chatId;
      if (!chatId) {
        return { ok: false, error: 'Telegram Channel / Group Chat ID is missing.', at };
      }
      const buildTgError = async (desc: string) => {
        if (/chat not found/i.test(desc)) {
          const discovered = await discoverTelegramChatsFromUpdates(token);
          return formatTelegramChatNotFoundHint(rawChatId || chatId, discovered);
        }
        return desc || 'Telegram failed to publish post.';
      };
      if (hasMedia) {
        const endpoint = videoPost
          ? `https://api.telegram.org/bot${encodeURIComponent(token)}/sendVideo`
          : `https://api.telegram.org/bot${encodeURIComponent(token)}/sendPhoto`;
        const mediaData = await ensureBytes();
        let res: Response;
        if (mediaData) {
          const fd = new FormData();
          fd.append('chat_id', chatId);
          fd.append('caption', fullText.slice(0, 1024));
          const ext = extForMimeType(mediaData.mimeType);
          fd.append(
            videoPost ? 'video' : 'photo',
            new Blob([mediaData.bytes as unknown as BlobPart], { type: mediaData.mimeType }),
            `briivu_post.${ext}`
          );
          res = await fetchWithTimeout(endpoint, { method: 'POST', body: fd }, 22000);
        } else {
          const body = videoPost
            ? { chat_id: chatId, video: params.mediaUrl, caption: fullText.slice(0, 1024) }
            : { chat_id: chatId, photo: params.mediaUrl, caption: fullText.slice(0, 1024) };
          res = await fetchWithTimeout(
            endpoint,
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
            15000
          );
        }
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok || !json?.ok) {
          return { ok: false, error: await buildTgError(String(json?.description || '')), at };
        }
        return { ok: true, externalPostId: String(json.result?.message_id || ''), at };
      }
      const res = await fetchWithTimeout(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: fullText.slice(0, 4096) }),
        },
        12000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        return { ok: false, error: await buildTgError(String(json?.description || '')), at };
      }
      return { ok: true, externalPostId: String(json.result?.message_id || ''), at };
    }

    if (params.platform === 'facebook') {
      const preferredPageId = String(params.config?.pageId || params.accountId || '').trim();
      let resolvedPage = await resolveFacebookPageForToken(token, preferredPageId);
      if (!resolvedPage && params.secret?.userAccessToken) {
        resolvedPage = await resolveFacebookPageForToken(
          String(params.secret.userAccessToken),
          preferredPageId
        );
      }
      if (!resolvedPage) {
        return {
          ok: false,
          error:
            'Facebook requires a Facebook Page (Meta no longer allows posting to personal timelines). Tap Reconnect on Facebook and select a Facebook Page.',
          at,
        };
      }
      const pageId = resolvedPage.pageId;
      const pageToken = resolvedPage.pageAccessToken || token;
      if (
        params.onResolveConnection &&
        (pageId !== params.accountId || pageToken !== token)
      ) {
        await params
          .onResolveConnection({
            accountId: pageId,
            configPatch: { pageId, pageName: resolvedPage.pageName },
            secretPatch: {
              accessToken: pageToken,
              ...(pageToken !== token ? { userAccessToken: token } : {}),
            },
          })
          .catch(() => {});
      }

      if (videoPost) {
        const endpoint = `https://graph-video.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`;
        const mediaData = await ensureBytes();
        let res: Response;
        if (mediaData) {
          const fd = new FormData();
          fd.append('description', fullText);
          fd.append(
            'source',
            new Blob([mediaData.bytes as unknown as BlobPart], { type: mediaData.mimeType }),
            `briivu_video.${extForMimeType(mediaData.mimeType)}`
          );
          res = await fetchWithTimeout(
            endpoint,
            { method: 'POST', headers: { Authorization: `Bearer ${pageToken}` }, body: fd },
            25000
          );
        } else {
          res = await fetchWithTimeout(
            endpoint,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pageToken}` },
              body: JSON.stringify({ file_url: params.mediaUrl, description: fullText }),
            },
            20000
          );
        }
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok || json?.error) {
          return { ok: false, error: json?.error?.message || 'Facebook failed to upload video.', at };
        }
        return { ok: true, externalPostId: String(json.id || ''), at };
      }

      if (hasMedia) {
        const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/photos`;
        const mediaData = await ensureBytes();
        let res: Response;
        if (mediaData) {
          const fd = new FormData();
          fd.append('caption', fullText);
          fd.append(
            'source',
            new Blob([mediaData.bytes as unknown as BlobPart], { type: mediaData.mimeType }),
            `briivu_photo.${extForMimeType(mediaData.mimeType)}`
          );
          res = await fetchWithTimeout(
            endpoint,
            { method: 'POST', headers: { Authorization: `Bearer ${pageToken}` }, body: fd },
            20000
          );
        } else {
          res = await fetchWithTimeout(
            endpoint,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pageToken}` },
              body: JSON.stringify({ url: params.mediaUrl, caption: fullText }),
            },
            15000
          );
        }
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok || json?.error) {
          return { ok: false, error: json?.error?.message || 'Facebook failed to publish photo.', at };
        }
        return { ok: true, externalPostId: String(json.post_id || json.id || ''), at };
      }

      const res = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pageToken}` },
          body: JSON.stringify({ message: fullText }),
        },
        12000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || json?.error) {
        return { ok: false, error: json?.error?.message || 'Facebook failed to publish post.', at };
      }
      return { ok: true, externalPostId: String(json.post_id || json.id || ''), at };
    }

    if (params.platform === 'instagram') {
      let igId = String(params.config?.igAccountId || params.accountId || '').trim();
      let apiHost: 'graph.facebook.com' | 'graph.instagram.com' =
        params.config?.igApiHost === 'graph.instagram.com'
          ? 'graph.instagram.com'
          : 'graph.facebook.com';

      if (!igId) {
        const resolved = await resolveInstagramAccountForToken(
          token,
          apiHost === 'graph.instagram.com',
          params.metaAppId,
          params.metaAppSecret
        );
        if (resolved?.igId) {
          igId = resolved.igId;
          apiHost = resolved.apiHost;
          if (params.onResolveConnection) {
            await params
              .onResolveConnection({
                accountId: igId,
                configPatch: { igAccountId: igId, igApiHost: apiHost },
              })
              .catch(() => {});
          }
        }
      }
      if (!igId) {
        return {
          ok: false,
          error:
            'No Instagram Business or Creator account was found for this connection. Tap Reconnect on Instagram, sign in with Unified Login, and tick your Business Portfolio and Instagram Professional account.',
          at,
        };
      }
      if (!hasHttpsUrl || !params.mediaUrl) {
        return {
          ok: false,
          error:
            'Instagram requires a photo or video (Reels). Please select an image or video from your device.',
          at,
        };
      }
      const containerPayload = videoPost
        ? {
            media_type: 'REELS',
            video_url: params.mediaUrl,
            caption: fullText.slice(0, 2200),
          }
        : {
            image_url: params.mediaUrl,
            caption: fullText.slice(0, 2200),
          };
      let createRes = await fetchWithTimeout(
        `https://${apiHost}/v21.0/${encodeURIComponent(igId)}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(containerPayload),
        },
        15000
      );
      let createJson: any = await createRes.json().catch(() => ({}));
      if (!createRes.ok || createJson?.error || !createJson?.id) {
        // Recover if token belongs to Unified Login Business Portfolio, direct graph.instagram.com, or another IG Business ID
        const resolved = await resolveInstagramAccountForToken(
          token,
          true,
          params.metaAppId,
          params.metaAppSecret
        );
        if (resolved?.igId && (resolved.igId !== igId || resolved.apiHost !== apiHost)) {
          igId = resolved.igId;
          apiHost = resolved.apiHost;
          if (params.onResolveConnection) {
            await params
              .onResolveConnection({
                accountId: igId,
                configPatch: { igAccountId: igId, igApiHost: apiHost },
              })
              .catch(() => {});
          }
          createRes = await fetchWithTimeout(
            `https://${apiHost}/v21.0/${encodeURIComponent(igId)}/media`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify(containerPayload),
            },
            15000
          );
          createJson = await createRes.json().catch(() => ({}));
        }
      }
      if (!createRes.ok || createJson?.error || !createJson?.id) {
        const rawErr = String(createJson?.error?.message || '');
        if (createJson?.error?.code === 190 || /session has expired|error validating access token/i.test(rawErr)) {
          return {
            ok: false,
            error: 'Instagram login session expired. Tap Reconnect on Instagram to refresh your connection.',
            at,
          };
        }
        return { ok: false, error: rawErr || 'Instagram media upload error.', at };
      }

      // Poll container readiness so Meta finishes downloading/processing the image or reel
      const maxPolls = videoPost ? 12 : 4;
      for (let i = 0; i < maxPolls; i++) {
        await new Promise((r) => setTimeout(r, videoPost ? 1500 : 1000));
        const stRes = await fetchWithTimeout(
          `https://${apiHost}/v21.0/${encodeURIComponent(createJson.id)}?fields=status_code,status`,
          { headers: { Authorization: `Bearer ${token}` } },
          8000
        ).catch(() => null);
        if (!stRes) continue;
        const stJson: any = await stRes.json().catch(() => ({}));
        const code = String(stJson?.status_code || '').toUpperCase();
        if (code === 'FINISHED' || code === 'PUBLISHED') break;
        if (code === 'ERROR' || code === 'EXPIRED') {
          return {
            ok: false,
            error: stJson?.status || 'Instagram rejected the media file format or size.',
            at,
          };
        }
      }

      const attemptMediaPublish = async () => {
        const res = await fetchWithTimeout(
          `https://${apiHost}/v21.0/${encodeURIComponent(igId)}/media_publish`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ creation_id: createJson.id }),
          },
          15000
        );
        const json: any = await res.json().catch(() => ({}));
        return { res, json };
      };

      let { res: pubRes, json: pubJson } = await attemptMediaPublish();
      const isMediaNotReady = (errObj: any) =>
        errObj?.code === 9007 ||
        errObj?.error_subcode === 2207027 ||
        /media id is not available/i.test(String(errObj?.message || ''));

      for (let retry = 0; retry < 3 && (!pubRes.ok || pubJson?.error) && isMediaNotReady(pubJson?.error); retry++) {
        await new Promise((r) => setTimeout(r, 2500));
        ({ res: pubRes, json: pubJson } = await attemptMediaPublish());
      }

      if (!pubRes.ok || pubJson?.error) {
        if (isMediaNotReady(pubJson?.error)) {
          return {
            ok: false,
            error:
              'Instagram is still finishing video processing. Wait a few seconds and try publishing to Instagram again (or use a shorter MP4 video).',
            at,
          };
        }
        return { ok: false, error: pubJson?.error?.message || 'Instagram failed to publish.', at };
      }
      return { ok: true, externalPostId: String(pubJson.id || createJson.id), at };
    }

    if (params.platform === 'threads') {
      const threadsUserId = String(params.accountId || 'me').trim();
      const containerBody =
        hasHttpsUrl && params.mediaUrl
          ? videoPost
            ? { media_type: 'VIDEO', video_url: params.mediaUrl, text: fullText.slice(0, 500) }
            : { media_type: 'IMAGE', image_url: params.mediaUrl, text: fullText.slice(0, 500) }
          : { media_type: 'TEXT', text: fullText.slice(0, 500) };
      const createRes = await fetchWithTimeout(
        `https://graph.threads.net/v1.0/${encodeURIComponent(threadsUserId)}/threads`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(containerBody),
        },
        15000
      );
      const createJson: any = await createRes.json().catch(() => ({}));
      if (!createRes.ok || createJson?.error || !createJson?.id) {
        const rawErr = String(createJson?.error?.message || '');
        if (createJson?.error?.code === 190 || /session has expired|error validating access token/i.test(rawErr)) {
          return {
            ok: false,
            error: 'Threads login session expired. Tap Reconnect on Threads to get a fresh 60-day connection.',
            at,
          };
        }
        return { ok: false, error: rawErr || 'Threads media container error.', at };
      }

      if (hasHttpsUrl) {
        const maxPolls = videoPost ? 6 : 3;
        for (let i = 0; i < maxPolls; i++) {
          await new Promise((r) => setTimeout(r, videoPost ? 1600 : 900));
          const stRes = await fetchWithTimeout(
            `https://graph.threads.net/v1.0/${encodeURIComponent(createJson.id)}?fields=status,error_message`,
            { headers: { Authorization: `Bearer ${token}` } },
            8000
          ).catch(() => null);
          if (!stRes) continue;
          const stJson: any = await stRes.json().catch(() => ({}));
          const status = String(stJson?.status || '').toUpperCase();
          if (status === 'FINISHED' || status === 'PUBLISHED') break;
          if (status === 'ERROR' || status === 'EXPIRED') {
            return { ok: false, error: stJson?.error_message || 'Threads could not process this media.', at };
          }
        }
      }

      const pubRes = await fetchWithTimeout(
        `https://graph.threads.net/v1.0/${encodeURIComponent(threadsUserId)}/threads_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ creation_id: createJson.id }),
        },
        15000
      );
      const pubJson: any = await pubRes.json().catch(() => ({}));
      if (!pubRes.ok || pubJson?.error) {
        return { ok: false, error: pubJson?.error?.message || 'Threads failed to publish.', at };
      }
      return { ok: true, externalPostId: String(pubJson.id || createJson.id), at };
    }

    if (params.platform === 'whatsapp') {
      let phoneNumberId = String(params.config?.phoneNumberId || params.accountId || '').trim();
      if (!phoneNumberId) {
        const discovered = await resolveWhatsAppPhoneNumberForToken(
          token,
          params.metaAppId,
          params.metaAppSecret
        );
        if (discovered?.phoneNumberId) {
          phoneNumberId = discovered.phoneNumberId;
          if (params.onResolveConnection) {
            await params
              .onResolveConnection({
                accountId: phoneNumberId,
                configPatch: {
                  phoneNumberId,
                  ...(discovered.wabaId ? { wabaId: discovered.wabaId } : {}),
                },
              })
              .catch(() => {});
          }
        }
      }
      const recipientPhone = String(
        params.whatsappRecipient || params.config?.defaultRecipient || ''
      ).trim();
      if (!phoneNumberId) {
        return {
          ok: false,
          error:
            'WhatsApp Phone Number ID is missing. Open WhatsApp settings (Manage -> Reconnect / Settings) and save your Phone Number ID.',
          at,
        };
      }
      const cleanRecipient = recipientPhone.replace(/[^\d]/g, '');
      if (!cleanRecipient) {
        return {
          ok: false,
          error:
            'Enter a WhatsApp recipient phone number with country code (for example +256700000000) before publishing.',
          at,
        };
      }
      if (params.whatsappRecipient && !params.config?.defaultRecipient && params.onResolveConnection) {
        await params
          .onResolveConnection({ configPatch: { defaultRecipient: recipientPhone } })
          .catch(() => {});
      }

      let uploadedWaMediaId = '';
      if (hasMedia) {
        const mediaData = await ensureBytes();
        if (mediaData) {
          const fd = new FormData();
          fd.append('messaging_product', 'whatsapp');
          fd.append('type', mediaData.mimeType);
          fd.append(
            'file',
            new Blob([mediaData.bytes as unknown as BlobPart], { type: mediaData.mimeType }),
            `briivu_media.${extForMimeType(mediaData.mimeType)}`
          );
          const upRes = await fetchWithTimeout(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/media`,
            { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd },
            20000
          ).catch(() => null);
          const upJson: any = upRes ? await upRes.json().catch(() => ({})) : {};
          if (upRes?.ok && upJson?.id) {
            uploadedWaMediaId = String(upJson.id);
          }
        }
      }

      const msgBody = uploadedWaMediaId
        ? videoPost
          ? {
              messaging_product: 'whatsapp',
              to: cleanRecipient,
              type: 'video',
              video: { id: uploadedWaMediaId, caption: fullText.slice(0, 1024) },
            }
          : {
              messaging_product: 'whatsapp',
              to: cleanRecipient,
              type: 'image',
              image: { id: uploadedWaMediaId, caption: fullText.slice(0, 1024) },
            }
        : hasHttpsUrl && params.mediaUrl
        ? videoPost
          ? {
              messaging_product: 'whatsapp',
              to: cleanRecipient,
              type: 'video',
              video: { link: params.mediaUrl, caption: fullText.slice(0, 1024) },
            }
          : {
              messaging_product: 'whatsapp',
              to: cleanRecipient,
              type: 'image',
              image: { link: params.mediaUrl, caption: fullText.slice(0, 1024) },
            }
        : {
            messaging_product: 'whatsapp',
            to: cleanRecipient,
            type: 'text',
            text: { preview_url: true, body: fullText.slice(0, 4096) },
          };
      const res = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(msgBody),
        },
        15000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || json?.error) {
        const metaErr = formatWhatsAppMetaError(json?.error);
        return {
          ok: false,
          error: metaErr.formatted || 'WhatsApp failed to dispatch message.',
          deliveryStatus: 'failed',
          deliveryError: metaErr.message || 'WhatsApp failed to dispatch message.',
          deliveryErrorCode: metaErr.code,
          deliveryErrorTitle: metaErr.title,
          deliveryUpdatedAt: at,
          recipientPhone: cleanRecipient,
          at,
        };
      }
      return {
        ok: true,
        externalPostId: String(json.messages?.[0]?.id || ''),
        deliveryStatus: 'accepted',
        deliveryUpdatedAt: at,
        recipientPhone: cleanRecipient,
        at,
      };
    }

    if (params.platform === 'tiktok') {
      if (!hasMedia) {
        return {
          ok: false,
          error: 'TikTok requires a video or photo. Select a video or image from your device to post to TikTok.',
          at,
        };
      }

      const isUnauditedErr = (errObj: any) =>
        errObj?.code === 'unaudited_client_can_only_post_to_private_accounts' ||
        /content-sharing-guidelines|unaudited/i.test(String(errObj?.message || ''));

      const formatTikTokErr = (errObj: any, fallback: string): string => {
        const code = String(errObj?.code || '');
        if (code === 'url_ownership_unverified') {
          return 'TikTok requires domain verification for photo URLs. Upload an MP4/MOV video instead or verify your domain in TikTok Developer Portal.';
        }
        if (code === 'scope_not_authorized') {
          return 'TikTok Direct Post permission (video.publish) is missing. Disconnect and reconnect TikTok, then allow direct video posting.';
        }
        if (code === 'spam_risk_too_many_posts' || code === 'spam_risk_user_banned_from_posting') {
          return 'TikTok temporarily blocked direct posting on this account due to posting limits. Please try again later.';
        }
        if (isUnauditedErr(errObj)) {
          const isSandboxKey = /^sbaw/i.test(String(params.tiktokClientKey || '').trim());
          if (isSandboxKey) {
            return 'Cloudflare is still using a TikTok Sandbox Client Key (starts with "sbaw"). Replace TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET with your Production credentials (starts with "aw"), redeploy the Worker, then disconnect and reconnect TikTok.';
          }
          return 'TikTok rejected direct posting to this Public account (error: unaudited client). Briivu is already calling TikTok’s live Production API — to fix this: (1) Disconnect and reconnect TikTok so your account uses a fresh Production token, (2) verify Cloudflare Worker was redeployed with your Production TIKTOK_CLIENT_KEY & TIKTOK_CLIENT_SECRET, and (3) confirm in the TikTok Developer Portal that Content Posting API Direct Post Audit is approved (separate from Login Kit app approval). Briivu will not send it to Drafts.';
        }
        return String(errObj?.message || fallback);
      };

      // Enforce explicit TikTok Content Sharing UX rules when options are supplied
      const ttOpts = params.tiktokOptions;
      if (ttOpts) {
        if (!ttOpts.consentConfirmed) {
          return {
            ok: false,
            error: "Please confirm TikTok's Music Usage Confirmation (and Branded Content Policy if applicable) before posting.",
            at,
          };
        }
        if (!ttOpts.privacyLevel) {
          return {
            ok: false,
            error: 'Please select who can view this TikTok post (Privacy Status).',
            at,
          };
        }
        if (ttOpts.commercialDisclosure && !ttOpts.brandOrganicToggle && !ttOpts.brandContentToggle) {
          return {
            ok: false,
            error: 'You need to indicate if your content promotes yourself, a third party, or both.',
            at,
          };
        }
        if (ttOpts.commercialDisclosure && ttOpts.brandContentToggle && ttOpts.privacyLevel === 'SELF_ONLY') {
          return {
            ok: false,
            error: 'Branded content visibility cannot be set to private.',
            at,
          };
        }
      }

      // Query latest creator privacy & interaction options so Direct Post obeys account limits
      let privacyLevel: string = ttOpts?.privacyLevel || '';
      let privacyOptions: string[] = [];
      let disableDuet = ttOpts ? !ttOpts.allowDuet : true;
      let disableComment = ttOpts ? !ttOpts.allowComment : true;
      let disableStitch = ttOpts ? !ttOpts.allowStitch : true;
      let maxVideoDurationSec = 0;
      try {
        const ciRes = await fetchWithTimeout(
          'https://open.tiktokapis.com/v2/post/publish/creator_info/query/',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          },
          8000
        );
        const ciJson: any = await ciRes.json().catch(() => ({}));
        const ciErrCode = String(ciJson?.error?.code || '');
        if (
          ciErrCode === 'spam_risk_too_many_posts' ||
          ciErrCode === 'spam_risk_user_banned_from_posting' ||
          ciErrCode === 'reached_active_user_cap'
        ) {
          return {
            ok: false,
            error: formatTikTokErr(ciJson?.error, 'TikTok says you cannot publish more posts right now. Please try again later.'),
            at,
          };
        }
        const ciData = ciJson?.data || {};
        privacyOptions = Array.isArray(ciData.privacy_level_options)
          ? ciData.privacy_level_options.map((v: any) => String(v))
          : [];
        maxVideoDurationSec = Number(ciData.max_video_post_duration_sec || 0) || 0;
        if (!privacyLevel && privacyOptions.length > 0) {
          return {
            ok: false,
            error: 'Please manually select a Privacy Status for your TikTok post before publishing.',
            at,
          };
        }
        if (privacyLevel && privacyOptions.length > 0 && !privacyOptions.includes(privacyLevel)) {
          return {
            ok: false,
            error: 'Selected TikTok privacy setting is not available for this account. Refresh TikTok account settings and pick an allowed option.',
            at,
          };
        }
        if (ciData.duet_disabled) disableDuet = true;
        if (ciData.comment_disabled) disableComment = true;
        if (ciData.stitch_disabled) disableStitch = true;
      } catch {}

      if (!privacyLevel) {
        return {
          ok: false,
          error: 'Please manually select a Privacy Status for your TikTok post before publishing.',
          at,
        };
      }

      if (
        videoPost &&
        maxVideoDurationSec > 0 &&
        typeof ttOpts?.videoDurationSec === 'number' &&
        ttOpts.videoDurationSec > maxVideoDurationSec
      ) {
        return {
          ok: false,
          error: `This video is ${Math.ceil(ttOpts.videoDurationSec)}s long, which exceeds your TikTok account's maximum allowed duration of ${maxVideoDurationSec}s.`,
          at,
        };
      }

      const brandOrganicToggle = Boolean(ttOpts?.commercialDisclosure && ttOpts?.brandOrganicToggle);
      const brandContentToggle = Boolean(ttOpts?.commercialDisclosure && ttOpts?.brandContentToggle);
      const postTitle = String(ttOpts?.title ?? fullText).trim().slice(0, videoPost ? 150 : 90);

      if (videoPost) {
        const videoPostInfo = {
          title: postTitle,
          privacy_level: privacyLevel,
          disable_duet: disableDuet,
          disable_comment: disableComment,
          disable_stitch: disableStitch,
          brand_organic_toggle: brandOrganicToggle,
          brand_content_toggle: brandContentToggle,
        };

        const mediaData = await ensureBytes();
        if (mediaData) {
          const totalBytes = mediaData.bytes.byteLength;
          if (totalBytes > 64 * 1024 * 1024) {
            return {
              ok: false,
              error: 'Video is larger than 64 MB. Please trim or compress the video before posting directly to TikTok.',
              at,
            };
          }
          const initRes = await fetchWithTimeout(
            'https://open.tiktokapis.com/v2/post/publish/video/init/',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json; charset=UTF-8',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                post_info: videoPostInfo,
                source_info: {
                  source: 'FILE_UPLOAD',
                  video_size: totalBytes,
                  chunk_size: totalBytes,
                  total_chunk_count: 1,
                },
              }),
            },
            15000
          );
          const initJson: any = await initRes.json().catch(() => ({}));
          const uploadUrl = initJson?.data?.upload_url;
          if (!initRes.ok || !uploadUrl || (initJson?.error?.code && initJson.error.code !== 'ok')) {
            return {
              ok: false,
              error: formatTikTokErr(initJson?.error, 'TikTok could not start direct video post.'),
              at,
            };
          }
          const putRes = await fetchWithTimeout(
            uploadUrl,
            {
              method: 'PUT',
              headers: {
                'Content-Type': mediaData.mimeType || 'video/mp4',
                'Content-Range': `bytes 0-${totalBytes - 1}/${totalBytes}`,
                'Content-Length': String(totalBytes),
              },
              body: mediaData.bytes as unknown as BodyInit,
            },
            25000
          );
          if (!putRes.ok) {
            return { ok: false, error: `TikTok video upload failed (HTTP ${putRes.status}).`, at };
          }
          return { ok: true, externalPostId: String(initJson?.data?.publish_id || ''), at };
        }

        const pullRes = await fetchWithTimeout(
          'https://open.tiktokapis.com/v2/post/publish/video/init/',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              post_info: videoPostInfo,
              source_info: { source: 'PULL_FROM_URL', video_url: params.mediaUrl },
            }),
          },
          15000
        );
        const pullJson: any = await pullRes.json().catch(() => ({}));
        if (!pullRes.ok || (pullJson?.error?.code && pullJson.error.code !== 'ok')) {
          return {
            ok: false,
            error: formatTikTokErr(pullJson?.error, 'TikTok failed to publish video directly.'),
            at,
          };
        }
        return { ok: true, externalPostId: String(pullJson?.data?.publish_id || ''), at };
      }

      if (!hasHttpsUrl || !params.mediaUrl) {
        return { ok: false, error: 'TikTok photo post requires an uploaded image URL.', at };
      }
      // For Photo Posts, TikTok does not support Duet or Stitch — only disable_comment applies
      const res = await fetchWithTimeout(
        'https://open.tiktokapis.com/v2/post/publish/content/init/',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=UTF-8', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            post_info: {
              title: postTitle,
              description: fullText.slice(0, 4000),
              privacy_level: privacyLevel,
              disable_comment: disableComment,
              brand_organic_toggle: brandOrganicToggle,
              brand_content_toggle: brandContentToggle,
            },
            source_info: { source: 'PULL_FROM_URL', photo_images: [params.mediaUrl], photo_cover_index: 0 },
            post_mode: 'DIRECT_POST',
            media_type: 'PHOTO',
          }),
        },
        15000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || (json?.error?.code && json.error.code !== 'ok')) {
        return {
          ok: false,
          error: formatTikTokErr(json?.error, 'TikTok failed to publish photo post.'),
          at,
        };
      }
      return { ok: true, externalPostId: String(json?.data?.publish_id || ''), at };
    }

    if (params.platform === 'youtube') {
      if (!videoPost) {
        return {
          ok: false,
          error: 'Please select a video file from your device to upload to YouTube.',
          at,
        };
      }
      const mediaData = await ensureBytes();
      if (!mediaData) {
        return { ok: false, error: 'Could not read video file for YouTube upload.', at };
      }
      const boundary = `briivu_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const metadataJson = JSON.stringify({
        snippet: {
          title: fullText.slice(0, 95) || 'Briivu Video Update',
          description: fullText.slice(0, 4900),
        },
        status: { privacyStatus: 'public' },
      });
      const enc = new TextEncoder();
      const head = enc.encode(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataJson}\r\n--${boundary}\r\nContent-Type: ${mediaData.mimeType}\r\n\r\n`
      );
      const tail = enc.encode(`\r\n--${boundary}--`);
      const combined = new Uint8Array(head.byteLength + mediaData.bytes.byteLength + tail.byteLength);
      combined.set(head, 0);
      combined.set(mediaData.bytes, head.byteLength);
      combined.set(tail, head.byteLength + mediaData.bytes.byteLength);

      const res = await fetchWithTimeout(
        'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: combined,
        },
        25000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || !json?.id) {
        return {
          ok: false,
          error: json?.error?.message || `YouTube video upload failed (HTTP ${res.status}).`,
          at,
        };
      }
      return { ok: true, externalPostId: String(json.id), at };
    }

    if (params.platform === 'linkedin') {
      const personId = String(params.accountId || '').trim();
      if (!personId) {
        return { ok: false, error: 'LinkedIn Member ID is missing. Reconnect LinkedIn.', at };
      }
      const author = personId.startsWith('urn:li:') ? personId : `urn:li:person:${personId}`;
      let mediaCategory: 'NONE' | 'IMAGE' | 'VIDEO' | 'ARTICLE' = 'NONE';
      let mediaItems: Array<Record<string, any>> | undefined;

      if (hasMedia) {
        const mediaData = await ensureBytes();
        if (mediaData) {
          const recipe = videoPost
            ? 'urn:li:digitalmediaRecipe:feedshare-video'
            : 'urn:li:digitalmediaRecipe:feedshare-image';
          const regRes = await fetchWithTimeout(
            'https://api.linkedin.com/v2/assets?action=registerUpload',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                'X-Restli-Protocol-Version': '2.0.0',
              },
              body: JSON.stringify({
                registerUploadRequest: {
                  recipes: [recipe],
                  owner: author,
                  serviceRelationships: [
                    { relationshipType: 'OWNER', identifier: 'urn:li:userGeneratedContent' },
                  ],
                },
              }),
            },
            12000
          );
          const regJson: any = await regRes.json().catch(() => ({}));
          const uploadMechanism =
            regJson?.value?.uploadMechanism?.['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'];
          const uploadUrl = uploadMechanism?.uploadUrl;
          const assetUrn = regJson?.value?.asset;
          if (regRes.ok && uploadUrl && assetUrn) {
            const upRes = await fetchWithTimeout(
              uploadUrl,
              {
                method: 'PUT',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': mediaData.mimeType,
                },
                body: mediaData.bytes as unknown as BodyInit,
              },
              22000
            );
            if (upRes.ok) {
              mediaCategory = videoPost ? 'VIDEO' : 'IMAGE';
              mediaItems = [{ status: 'READY', media: assetUrn }];
            }
          }
        }
        if (mediaCategory === 'NONE' && hasHttpsUrl && params.mediaUrl) {
          mediaCategory = 'ARTICLE';
          mediaItems = [{ status: 'READY', originalUrl: params.mediaUrl }];
        }
      }

      const payload = {
        author,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: { text: fullText.slice(0, 3000) },
            shareMediaCategory: mediaCategory,
            ...(mediaItems ? { media: mediaItems } : {}),
          },
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
        },
      };
      const res = await fetchWithTimeout(
        'https://api.linkedin.com/v2/ugcPosts',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Restli-Protocol-Version': '2.0.0',
          },
          body: JSON.stringify(payload),
        },
        15000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: json?.message || `LinkedIn publish failed (HTTP ${res.status}).`, at };
      }
      return { ok: true, externalPostId: String(json.id || res.headers.get('x-restli-id') || ''), at };
    }

    if (params.platform === 'pinterest') {
      if (!hasMedia) {
        return { ok: false, error: 'Please select an image from your device to create a Pinterest Pin.', at };
      }
      if (videoPost) {
        return { ok: false, error: 'Pinterest Pins from Briivu currently support images (not videos).', at };
      }
      const mediaSource =
        hasHttpsUrl && params.mediaUrl
          ? { source_type: 'image_url', url: params.mediaUrl }
          : params.mediaBytes
          ? {
              source_type: 'image_base64',
              content_type: resolvedMime,
              data: uint8ToBase64(params.mediaBytes),
            }
          : null;
      if (!mediaSource) {
        return { ok: false, error: 'Could not read image for Pinterest Pin.', at };
      }

      const pinBase =
        typeof params.config?.pinterestApiBase === 'string' &&
        /^https:\/\/api(-sandbox)?\.pinterest\.com$/i.test(params.config.pinterestApiBase)
          ? params.config.pinterestApiBase
          : 'https://api.pinterest.com';
      const sandboxBase = 'https://api-sandbox.pinterest.com';
      const sandboxToken = sanitizeCredential(params.pinterestSandboxToken);

      const attemptPinPublish = async (
        base: string,
        authToken: string,
        explicitBoardId?: string
      ): Promise<{ ok: boolean; externalPostId?: string; error?: string; trialBlocked?: boolean }> => {
        let boardId = String(explicitBoardId || '').trim();
        if (!boardId) {
          const bRes = await fetchWithTimeout(
            `${base}/v5/boards?page_size=1`,
            { headers: { Authorization: `Bearer ${authToken}` } },
            10000
          );
          const bJson: any = await bRes.json().catch(() => ({}));
          if (!bRes.ok) {
            const bErr =
              bJson?.message || `Could not load Pinterest boards (HTTP ${bRes.status}).`;
            return {
              ok: false,
              error: bErr,
              trialBlocked: /trial access|api-sandbox\.pinterest\.com/i.test(bErr),
            };
          }
          boardId = String(bJson?.items?.[0]?.id || '').trim();
          if (!boardId && base === sandboxBase) {
            const cRes = await fetchWithTimeout(
              `${base}/v5/boards`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${authToken}`,
                },
                body: JSON.stringify({
                  name: 'Briivu Products',
                  description: 'Product Pins published from Briivu',
                  privacy: 'PUBLIC',
                }),
              },
              10000
            );
            const cJson: any = await cRes.json().catch(() => ({}));
            if (!cRes.ok || !cJson?.id) {
              return {
                ok: false,
                error:
                  cJson?.message ||
                  `Could not create a Pinterest Sandbox board (HTTP ${cRes.status}).`,
              };
            }
            boardId = String(cJson.id).trim();
          }
        }
        if (!boardId) {
          return {
            ok: false,
            error: 'Create a Pinterest Board first (or enter a Board ID in channel settings).',
          };
        }

        const res = await fetchWithTimeout(
          `${base}/v5/pins`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              board_id: boardId,
              title: fullText.slice(0, 100),
              description: fullText.slice(0, 800),
              media_source: mediaSource,
            }),
          },
          15000
        );
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok || !json?.id) {
          const msg = json?.message || `Pinterest publish failed (HTTP ${res.status}).`;
          return {
            ok: false,
            error: msg,
            trialBlocked: /trial access|api-sandbox\.pinterest\.com/i.test(msg),
          };
        }
        return { ok: true, externalPostId: String(json.id) };
      };

      const configuredBoardId = String(params.config?.boardId || '').trim();
      const firstAttempt = await attemptPinPublish(
        pinBase,
        pinBase === sandboxBase && sandboxToken ? sandboxToken : token,
        pinBase === sandboxBase ? undefined : configuredBoardId
      );
      if (firstAttempt.ok) {
        return { ok: true, externalPostId: firstAttempt.externalPostId, at };
      }

      if (firstAttempt.trialBlocked && pinBase !== sandboxBase && sandboxToken) {
        const sandboxAttempt = await attemptPinPublish(sandboxBase, sandboxToken);
        if (sandboxAttempt.ok) {
          return { ok: true, externalPostId: sandboxAttempt.externalPostId, at };
        }
        return {
          ok: false,
          error:
            sandboxAttempt.error ||
            'Pinterest Sandbox publishing failed. Check that your PINTEREST_ACCESS_TOKEN is a valid Sandbox token with boards:read, boards:write, pins:read, and pins:write.',
          at,
        };
      }

      if (firstAttempt.trialBlocked && !sandboxToken) {
        return {
          ok: false,
          error: `${firstAttempt.error} Add your Pinterest Sandbox token as PINTEREST_ACCESS_TOKEN in Cloudflare Variables and redeploy.`,
          at,
        };
      }

      return { ok: false, error: firstAttempt.error || 'Pinterest publish failed.', at };
    }

    if (params.platform === 'tumblr') {
      const blogIdentifier = String(params.config?.blogName || params.accountId || '').trim();
      if (!blogIdentifier) {
        return { ok: false, error: 'Tumblr blog name is missing. Reconnect Tumblr.', at };
      }
      const contentBlocks: Array<Record<string, any>> = [{ type: 'text', text: fullText }];
      if (hasHttpsUrl && params.mediaUrl) {
        contentBlocks.push({
          type: videoPost ? 'video' : 'image',
          media: [{ url: params.mediaUrl, type: resolvedMime }],
        });
      }
      const res = await fetchWithTimeout(
        `https://api.tumblr.com/v2/blog/${encodeURIComponent(blogIdentifier)}/posts`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ content: contentBlocks }),
        },
        15000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || (json?.meta?.status && json.meta.status >= 400)) {
        return { ok: false, error: json?.meta?.msg || json?.errors?.[0]?.detail || 'Tumblr publish failed.', at };
      }
      return { ok: true, externalPostId: String(json?.response?.id_string || json?.response?.id || ''), at };
    }

    if (params.platform === 'bluesky') {
      return {
        ok: false,
        error: 'Bluesky publishing requires an AT Protocol session.',
        at,
      };
    }

    if (params.platform === 'mastodon') {
      const instOrigin = String(params.config?.instanceUrl || 'https://mastodon.social').replace(/\/+$/, '');
      const check = validateSafeExternalHttpsUrl(instOrigin);
      if (!check.valid) return { ok: false, error: 'Invalid Mastodon instance URL.', at };
      const origin = new URL(check.normalized!).origin;

      const mediaIds: string[] = [];
      if (hasMedia) {
        const mediaData = await ensureBytes();
        if (mediaData) {
          const fd = new FormData();
          fd.append(
            'file',
            new Blob([mediaData.bytes as unknown as BlobPart], { type: mediaData.mimeType }),
            `briivu_media.${extForMimeType(mediaData.mimeType)}`
          );
          if (params.mediaAlt || fullText) {
            fd.append('description', (params.mediaAlt || fullText).slice(0, 400));
          }
          const mRes = await fetchWithTimeout(
            `${origin}/api/v2/media`,
            {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              body: fd,
            },
            20000
          );
          const mJson: any = await mRes.json().catch(() => ({}));
          if (!mRes.ok || !mJson?.id) {
            return { ok: false, error: mJson?.error || `Mastodon media upload failed (HTTP ${mRes.status}).`, at };
          }
          if (mRes.status === 202) {
            for (let i = 0; i < 5; i++) {
              await new Promise((r) => setTimeout(r, 1200));
              const pollRes = await fetchWithTimeout(
                `${origin}/api/v1/media/${encodeURIComponent(mJson.id)}`,
                { headers: { Authorization: `Bearer ${token}` } },
                8000
              ).catch(() => null);
              if (pollRes && pollRes.status === 200) break;
            }
          }
          mediaIds.push(String(mJson.id));
        }
      }

      const res = await fetchWithTimeout(
        `${origin}/api/v1/statuses`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: fullText.slice(0, 500),
            ...(mediaIds.length > 0 ? { media_ids: mediaIds } : {}),
          }),
        },
        15000
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || !json?.id) {
        return { ok: false, error: json?.error || `Mastodon publish failed (HTTP ${res.status}).`, at };
      }
      return { ok: true, externalPostId: String(json.id), at };
    }
  } catch (err: any) {
    return { ok: false, error: String(err?.message || `Failed to publish to ${params.platform}.`), at };
  }

  return { ok: false, error: 'Unsupported platform.', at };
}

export async function runScheduledSocialPostsSweep(
  db: any,
  appUrl?: string,
  env?: IntegrationsEnv
): Promise<number> {
  if (!db) return 0;
  try {
    const nowIso = new Date().toISOString();
    const dueRows: any = await db
      .prepare(
        `SELECT * FROM social_posts WHERE status = 'scheduled' AND scheduled_for IS NOT NULL AND scheduled_for <= ? ORDER BY scheduled_for ASC LIMIT 25`
      )
      .bind(nowIso)
      .all();
    const posts = Array.isArray(dueRows?.results) ? dueRows.results : [];
    const pinCreds = env ? getPinterestCredentials(env) : null;
    let processed = 0;

    for (const post of posts) {
      const platforms = safeJsonParse<SocialPlatformId[]>(post.platforms_json, []);
      const results: Record<
        string,
        {
          ok: boolean;
          externalPostId?: string;
          error?: string;
          at: string;
          deliveryStatus?: WaDeliveryStatus;
          deliveryError?: string;
          deliveryErrorCode?: number;
          deliveryErrorTitle?: string;
          deliveryUpdatedAt?: string;
          recipientPhone?: string;
        }
      > = {};
      let successCount = 0;

      for (const platform of platforms) {
        const conn: any = await db
          .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
          .bind(post.user_email, platform)
          .first();
        if (!conn || conn.status !== 'connected') {
          results[platform] = { ok: false, error: `${platform} is not connected.`, at: nowIso };
          continue;
        }
        const config = safeJsonParse<Record<string, any>>(conn.config_json, {});
        const secret = safeJsonParse<Record<string, any>>(conn.secret_json, {});
        const res =
          platform === 'bluesky'
            ? await publishAtprotoPost({
                db,
                row: conn,
                appUrl,
                content: post.content,
                mediaUrl: post.media_url || undefined,
              })
            : await dispatchSocialPlatformPost({
                platform,
                accountId: conn.account_id || '',
                config,
                secret,
                content: post.content,
                mediaUrl: post.media_url || undefined,
                pinterestSandboxToken: platform === 'pinterest' ? pinCreds?.accessToken : undefined,
                tiktokClientKey: platform === 'tiktok' ? getTikTokCredentials(env).clientKey : undefined,
              });
        results[platform] = res;
        if (res.ok) successCount += 1;
      }

      const nextStatus: SocialPostStatus = successCount > 0 ? 'published' : 'failed';
      if (results.whatsapp?.externalPostId) {
        results.whatsapp = await seedAndMergeWhatsAppStatus(db, {
          wamid: results.whatsapp.externalPostId,
          postId: post.id,
          userEmail: post.user_email,
          existingResult: results.whatsapp,
          nowIso,
        });
      }
      const waOnlyFailed =
        platforms.length === 1 &&
        platforms[0] === 'whatsapp' &&
        results.whatsapp?.deliveryStatus === 'failed';
      const finalPostStatus: SocialPostStatus = waOnlyFailed ? 'failed' : nextStatus;
      await db
        .prepare(
          `UPDATE social_posts SET status = ?, published_at = ?, results_json = ?, updated_at = ? WHERE id = ?`
        )
        .bind(
          finalPostStatus,
          successCount > 0 ? nowIso : null,
          JSON.stringify(results),
          nowIso,
          post.id
        )
        .run();
      processed += 1;
    }

    await db
      .prepare(`DELETE FROM oauth_pending_states WHERE expires_at < ?`)
      .bind(Date.now())
      .run()
      .catch(() => {});

    return processed;
  } catch (err) {
    console.warn('Scheduled social posts sweep note:', err);
    return 0;
  }
}

export async function handleIntegrationsRoutes(params: {
  request: Request;
  url: URL;
  env: IntegrationsEnv;
  db: any;
  bucket?: any;
  ctx?: any;
  corsHeaders: Record<string, string>;
  executeD1Batch: (db: any, statements: any[], chunkSize?: number) => Promise<void>;
  verifySessionIfHeaderPresent: (
    request: Request,
    db: any,
    ctx?: any,
    claimedEmail?: string
  ) => Promise<{ ok: boolean; session: any; response?: Response }>;
  resolveStorageOwnerEmail: (session: any, fallbackEmail?: string) => string;
  generateSecureToken: (byteLength?: number) => string;
}): Promise<Response | null> {
  const {
    request,
    url,
    env,
    db,
    bucket,
    ctx,
    corsHeaders,
    executeD1Batch,
    verifySessionIfHeaderPresent,
    resolveStorageOwnerEmail,
    generateSecureToken,
  } = params;

  const isOAuthCallback =
    url.pathname === '/callback' ||
    url.pathname === '/callback/' ||
    url.pathname === '/auth/social/callback' ||
    url.pathname === '/auth/social/callback/';
  const isWhatsAppWebhook =
    url.pathname === '/api/integrations/whatsapp/webhook' ||
    url.pathname === '/api/integrations/whatsapp/webhook/';
  const isMetaWebhookPath = isOAuthCallback || isWhatsAppWebhook;
  const isApiIntegrations = url.pathname.startsWith('/api/integrations/');
  if (!isMetaWebhookPath && !isApiIntegrations) return null;

  // 0. Meta Webhook Verification (GET /callback or GET /api/integrations/whatsapp/webhook)
  if (
    isMetaWebhookPath &&
    request.method === 'GET' &&
    url.searchParams.has('hub.mode') &&
    url.searchParams.has('hub.challenge')
  ) {
    const mode = url.searchParams.get('hub.mode') || '';
    const token = url.searchParams.get('hub.verify_token') || '';
    const challenge = url.searchParams.get('hub.challenge') || '';
    const expectedToken = String(env.META_VERIFY_TOKEN || DEFAULT_META_VERIFY_TOKEN).trim();
    const tokenMatched =
      (expectedToken && timingSafeEqualStr(token, expectedToken)) ||
      (!env.META_VERIFY_TOKEN && timingSafeEqualStr(token, LEGACY_META_VERIFY_TOKEN));
    if (mode === 'subscribe' && tokenMatched) {
      return new Response(challenge, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }
    return new Response('Forbidden', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  // 0b. Meta Webhook Event Delivery (POST /callback or POST /api/integrations/whatsapp/webhook)
  if (isMetaWebhookPath && request.method === 'POST') {
    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > 1_048_576) {
      return jsonResponse({ ok: false, error: 'Payload too large.' }, 413, corsHeaders);
    }
    const rawBody = await request.text().catch(() => '');
    if (rawBody.length > 1_048_576) {
      return jsonResponse({ ok: false, error: 'Payload too large.' }, 413, corsHeaders);
    }
    const sigHeader = request.headers.get('X-Hub-Signature-256') || '';
    const metaSecret = String(env.META_APP_SECRET || '').trim();
    if (metaSecret) {
      if (!sigHeader.startsWith('sha256=')) {
        return jsonResponse({ ok: false, error: 'Missing webhook signature.' }, 403, corsHeaders);
      }
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(metaSecret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
      const expectedHex =
        'sha256=' +
        Array.from(new Uint8Array(mac))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      if (!timingSafeEqualStr(sigHeader.toLowerCase(), expectedHex.toLowerCase())) {
        return jsonResponse({ ok: false, error: 'Invalid webhook signature.' }, 403, corsHeaders);
      }
    }
    let processed = 0;
    if (db) {
      await ensureIntegrationsD1Tables(db, executeD1Batch);
      processed = await applyWhatsAppWebhookStatuses(db, rawBody);
    }
    return jsonResponse({ ok: true, processed }, 200, corsHeaders);
  }

  const isHotActionRoute =
    url.pathname === '/api/integrations/google/action' ||
    url.pathname === '/api/integrations/newsletter/unsubscribe';
  if (db && !isHotActionRoute) {
    await ensureIntegrationsD1Tables(db, executeD1Batch);
  }

  // 0c. First-party OAuth Launch Redirector (sets SameSite=Lax cookie inside popup / Chrome Custom Tab before provider redirect)
  if (url.pathname === '/api/integrations/oauth/launch' && request.method === 'GET') {
    const state = url.searchParams.get('state') || '';
    const launchToken = url.searchParams.get('t') || '';

    const renderLaunchError = (title: string, detail: string) => {
      const returnUrl = `${DEFAULT_WORKER_ORIGIN}/`;
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Briivu Authorization</title></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;"><div style="text-align:center;padding:24px;max-width:420px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 4px 20px rgba(15,23,42,0.06);"><h2 style="margin:0 0 8px;font-size:18px;">${escapeHtml(title)}</h2><p style="margin:0 0 18px;font-size:13px;color:#475569;">${escapeHtml(detail)}</p><a href="${escapeHtml(returnUrl)}" style="display:inline-block;padding:10px 18px;background:#0284c7;color:#fff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:600;">Return to Briivu</a></div></body></html>`;
      return new Response(html, {
        status: 400,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    };

    if (!db || !state || !launchToken) {
      return renderLaunchError('Authorization link incomplete', 'Please return to Briivu and try connecting again.');
    }

    const row: any = await db
      .prepare(`SELECT * FROM oauth_pending_states WHERE state = ? LIMIT 1`)
      .bind(state)
      .first()
      .catch(() => null);

    const expectedLaunchHash = row?.launch_hash ? String(row.launch_hash) : '';
    const providedLaunchHash = await sha256Hex(launchToken);
    const providerAuthUrl = row?.provider_auth_url ? String(row.provider_auth_url) : '';

    if (
      !row ||
      Number(row.expires_at) < Date.now() ||
      !expectedLaunchHash ||
      !providerAuthUrl.startsWith('https://') ||
      !timingSafeEqualStr(providedLaunchHash, expectedLaunchHash)
    ) {
      return renderLaunchError('Authorization session expired', 'Please return to Briivu and tap Connect again.');
    }

    const freshNonce = generateSecureToken(24);
    const freshNonceHash = await sha256Hex(freshNonce);
    const upd: any = await db
      .prepare(
        `UPDATE oauth_pending_states
         SET nonce_hash = ?, launch_hash = NULL, provider_auth_url = NULL
         WHERE state = ? AND launch_hash = ?`
      )
      .bind(freshNonceHash, state, expectedLaunchHash)
      .run()
      .catch(() => null);

    if (upd?.meta && Number(upd.meta.changes || 0) === 0) {
      return renderLaunchError('Authorization link already used', 'Please return to Briivu and tap Connect again.');
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: providerAuthUrl,
        'Cache-Control': 'no-store',
        'Set-Cookie': `oauth_state_nonce=${encodeURIComponent(freshNonce)}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
      },
    });
  }

  // 1. OAuth Popup Callback (/callback and /auth/social/callback)
  if (isOAuthCallback && request.method === 'GET') {
    const code = url.searchParams.get('code') || '';
    const state = url.searchParams.get('state') || '';
    const oauthErr = url.searchParams.get('error_description') || url.searchParams.get('error') || '';

    const renderCallbackHtml = (
      payload: Record<string, unknown>,
      message: string,
      targetOrigin?: string
    ) => {
      const safeJson = JSON.stringify(payload)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026');
      const isSuccess = payload.type === 'OAUTH_AUTH_SUCCESS';
      const returnBase =
        targetOrigin && isAllowedOpenerOrigin(targetOrigin, env, url.origin)
          ? targetOrigin
          : DEFAULT_WORKER_ORIGIN;
      let returnUrl = `${DEFAULT_WORKER_ORIGIN}/`;
      try {
        const ret = new URL(returnBase);
        ret.searchParams.set('integrations_oauth', isSuccess ? 'success' : 'error');
        if (payload.provider) {
          ret.searchParams.set('provider', String(payload.provider));
        }
        if (!isSuccess && payload.error) {
          ret.searchParams.set('oauth_error', String(payload.error).slice(0, 180));
        }
        returnUrl = ret.toString();
      } catch {
        returnUrl = `${DEFAULT_WORKER_ORIGIN}/`;
      }
      const safeReturnUrlJson = JSON.stringify(returnUrl)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026');
      const safeTargetOrigin =
        targetOrigin && isAllowedOpenerOrigin(targetOrigin, env, url.origin)
          ? JSON.stringify(targetOrigin)
          : 'window.location.origin';
      const badgeBg = isSuccess ? '#ecfdf5' : '#fef2f2';
      const badgeFg = isSuccess ? '#059669' : '#dc2626';
      const badgeSymbol = isSuccess ? '&#10003;' : '!';
      const subtitle = isSuccess
        ? 'Returning you to Briivu...'
        : String(payload.error || 'Please try connecting again.');
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Briivu Authorization</title></head><body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;background:#f8fafc;color:#0f172a;"><div style="text-align:center;padding:28px 24px;max-width:420px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 4px 20px rgba(15,23,42,0.06);"><div style="width:48px;height:48px;border-radius:9999px;background:${badgeBg};color:${badgeFg};display:inline-flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;margin-bottom:14px;">${badgeSymbol}</div><h2 style="margin:0 0 8px;font-size:18px;line-height:1.3;">${escapeHtml(
        message
      )}</h2><p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#475569;">${escapeHtml(
        subtitle
      )}</p><a href="${escapeHtml(
        returnUrl
      )}" style="display:inline-block;padding:10px 18px;background:#0284c7;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:600;">Return to Briivu</a><p style="margin:12px 0 0;font-size:11px;color:#94a3b8;">If you opened this from the Briivu app, you can also tap the close (X) button.</p></div><script>(function(){var payload=${safeJson};var targetOrigin=${safeTargetOrigin};var returnUrl=${safeReturnUrlJson};var hasOpener=false;try{if(window.opener&&!window.opener.closed){hasOpener=true;window.opener.postMessage(payload,targetOrigin);}}catch(e){}try{if(typeof BroadcastChannel!=='undefined'){var bc=new BroadcastChannel('briivu_oauth_channel');bc.postMessage(payload);bc.close();}}catch(e){}if(hasOpener){setTimeout(function(){try{window.close();}catch(e){}},450);}setTimeout(function(){if(!window.closed){if(${isSuccess ? 'true' : 'false'}){window.location.replace(returnUrl);}}},1100);})();</script></body></html>`;
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Set-Cookie': 'oauth_state_nonce=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax',
        },
      });
    };

    if (oauthErr) {
      const friendlyErr = /non_sandbox_target/i.test(oauthErr)
        ? 'This TikTok account is not listed under Sandbox Target Users in the TikTok Developer Portal.'
        : oauthErr;
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: friendlyErr },
        'Authorization cancelled or denied'
      );
    }
    if (!code || !state || !db) {
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: 'Missing OAuth code or state.' },
        'Authorization incomplete'
      );
    }

    const cookies = parseCookies(request);
    const cookieNonce = cookies['oauth_state_nonce'] || '';
    const stateRow: any = await db
      .prepare(`SELECT * FROM oauth_pending_states WHERE state = ? LIMIT 1`)
      .bind(state)
      .first();

    await db.prepare(`DELETE FROM oauth_pending_states WHERE state = ?`).bind(state).run().catch(() => {});

    const openerOrigin = stateRow?.opener_origin ? String(stateRow.opener_origin) : undefined;
    if (!stateRow || Number(stateRow.expires_at) < Date.now()) {
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: 'OAuth state expired. Please try again.' },
        'Session expired',
        openerOrigin
      );
    }
    const expectedNonceHash = await sha256Hex(cookieNonce);
    if (!cookieNonce || !timingSafeEqualStr(expectedNonceHash, String(stateRow.nonce_hash || ''))) {
      return renderCallbackHtml(
        {
          type: 'OAUTH_AUTH_ERROR',
          error:
            'Browser cookie verification failed. Allow cookies for this site and open Briivu on the same domain, then try again.',
        },
        'Security validation failed',
        openerOrigin
      );
    }

    const provider = String(stateRow.provider) as SocialPlatformId;
    const redirectUri = String(stateRow.redirect_uri);
    let accessToken = '';
    let refreshToken = '';
    let expiresAt = 0;

    try {
      if (provider === 'bluesky') {
        const atRes = await completeAtprotoOAuthCallback({
          db,
          appUrl: env.APP_URL || url.origin,
          stateRow,
          code,
          iss: url.searchParams.get('iss') || undefined,
        });
        if (!atRes.ok) {
          return renderCallbackHtml(
            { type: 'OAUTH_AUTH_ERROR', error: atRes.error || 'Bluesky OAuth failed.' },
            'Could not connect Bluesky',
            openerOrigin
          );
        }
        return renderCallbackHtml(
          {
            type: 'OAUTH_AUTH_SUCCESS',
            provider: 'bluesky',
            displayName: atRes.displayName || 'Bluesky',
            accountHandle: atRes.handle || '',
          },
          'Bluesky connected to Briivu',
          openerOrigin
        );
      }

      const googleServiceId = isGoogleServiceProviderKey(String(stateRow.provider || ''));
      if (googleServiceId) {
        const gRes = await exchangeGoogleOAuthCallback({
          db,
          env,
          stateRow,
          code,
          serviceId: googleServiceId,
        });
        if (!gRes.ok) {
          return renderCallbackHtml(
            { type: 'OAUTH_AUTH_ERROR', error: gRes.error || 'Google OAuth failed.' },
            `Could not connect ${GOOGLE_SERVICE_LABELS[googleServiceId]}`,
            openerOrigin
          );
        }
        return renderCallbackHtml(
          {
            type: 'OAUTH_AUTH_SUCCESS',
            provider: `google:${googleServiceId}`,
            displayName: gRes.displayName || GOOGLE_SERVICE_LABELS[googleServiceId],
            accountHandle: gRes.accountEmail || '',
          },
          `${GOOGLE_SERVICE_LABELS[googleServiceId]} connected to Briivu`,
          openerOrigin
        );
      }

      const callbackOauthMeta = safeJsonParse<Record<string, any>>(stateRow.oauth_meta_json, {});
      let igDirectUserId: string | undefined;

      if (provider === 'instagram' && callbackOauthMeta.flow === 'instagram_login') {
        const igDirect = getInstagramLoginCredentials(env);
        if (!igDirect.appId || !igDirect.appSecret) {
          throw new Error('INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET are not configured on the Cloudflare Worker.');
        }
        const form = new URLSearchParams({
          client_id: igDirect.appId,
          client_secret: igDirect.appSecret,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code,
        });
        const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const rawTokenJson: any = await tokenRes.json().catch(() => ({}));
        const tokenObj = Array.isArray(rawTokenJson?.data) ? rawTokenJson.data[0] : rawTokenJson;
        if (!tokenRes.ok || !tokenObj?.access_token) {
          throw new Error(
            rawTokenJson?.error_message ||
              rawTokenJson?.error?.message ||
              'Instagram OAuth token exchange failed.'
          );
        }
        accessToken = String(tokenObj.access_token);
        igDirectUserId = tokenObj.user_id ? String(tokenObj.user_id) : undefined;
        expiresAt = Date.now() + 3600 * 1000;

        // Upgrade 1-hour Instagram token to 60-day long-lived token
        const longIgUrl = new URL('https://graph.instagram.com/access_token');
        longIgUrl.searchParams.set('grant_type', 'ig_exchange_token');
        longIgUrl.searchParams.set('client_secret', igDirect.appSecret);
        longIgUrl.searchParams.set('access_token', accessToken);
        const longIgRes = await fetch(longIgUrl.toString()).catch(() => null);
        const longIgJson: any = longIgRes ? await longIgRes.json().catch(() => ({})) : {};
        if (longIgRes?.ok && longIgJson?.access_token) {
          accessToken = String(longIgJson.access_token);
          expiresAt = longIgJson.expires_in
            ? Date.now() + Number(longIgJson.expires_in) * 1000
            : Date.now() + 60 * 24 * 60 * 60 * 1000;
        }
        refreshToken = 'instagram_self_refresh';
      } else if (provider === 'facebook' || provider === 'instagram' || provider === 'whatsapp') {
        const { appId, appSecret } = getMetaCredentials(env);
        if (!appId || !appSecret) {
          throw new Error('META_APP_ID and META_APP_SECRET are not configured on the Cloudflare Worker.');
        }
        const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
        tokenUrl.searchParams.set('client_id', appId);
        tokenUrl.searchParams.set('client_secret', appSecret);
        tokenUrl.searchParams.set('redirect_uri', redirectUri);
        tokenUrl.searchParams.set('code', code);
        const tokenRes = await fetch(tokenUrl.toString());
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error?.message || 'Meta OAuth token exchange failed.');
        }
        accessToken = tokenJson.access_token;
        expiresAt = tokenJson.expires_in ? Date.now() + Number(tokenJson.expires_in) * 1000 : 0;

        // Upgrade short-lived Meta token to a 60-day long-lived token when supported
        const longMetaUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
        longMetaUrl.searchParams.set('grant_type', 'fb_exchange_token');
        longMetaUrl.searchParams.set('client_id', appId);
        longMetaUrl.searchParams.set('client_secret', appSecret);
        longMetaUrl.searchParams.set('fb_exchange_token', accessToken);
        const longMetaRes = await fetch(longMetaUrl.toString()).catch(() => null);
        const longMetaJson: any = longMetaRes ? await longMetaRes.json().catch(() => ({})) : {};
        if (longMetaRes?.ok && longMetaJson?.access_token) {
          accessToken = longMetaJson.access_token;
          expiresAt = longMetaJson.expires_in
            ? Date.now() + Number(longMetaJson.expires_in) * 1000
            : Date.now() + 60 * 24 * 60 * 60 * 1000;
        }
      } else if (provider === 'threads') {
        const { appId, appSecret } = getThreadsCredentials(env);
        if (!appId || !appSecret) {
          throw new Error('THREADS_APP_ID/META_APP_ID and secret are not configured on the Cloudflare Worker.');
        }
        const form = new URLSearchParams({
          client_id: appId,
          client_secret: appSecret,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code,
        });
        const tokenRes = await fetch('https://graph.threads.net/oauth/access_token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error_message || 'Threads OAuth exchange failed.');
        }
        accessToken = tokenJson.access_token;
        expiresAt = Date.now() + 3600 * 1000;

        // Immediately exchange 1-hour Threads token for 60-day long-lived token
        const longThreadsUrl = new URL('https://graph.threads.net/access_token');
        longThreadsUrl.searchParams.set('grant_type', 'th_exchange_token');
        longThreadsUrl.searchParams.set('client_secret', appSecret);
        longThreadsUrl.searchParams.set('access_token', accessToken);
        const longThreadsRes = await fetch(longThreadsUrl.toString()).catch(() => null);
        const longThreadsJson: any = longThreadsRes ? await longThreadsRes.json().catch(() => ({})) : {};
        if (longThreadsRes?.ok && longThreadsJson?.access_token) {
          accessToken = longThreadsJson.access_token;
          expiresAt = longThreadsJson.expires_in
            ? Date.now() + Number(longThreadsJson.expires_in) * 1000
            : Date.now() + 60 * 24 * 60 * 60 * 1000;
        }
        refreshToken = 'threads_self_refresh';
      } else if (provider === 'tiktok') {
        const { clientKey, clientSecret, appId } = getTikTokCredentials(env);
        const keyErr = validateTikTokClientKey(clientKey, appId);
        if (keyErr || !clientSecret) {
          throw new Error(
            keyErr || 'TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET must be configured on the Cloudflare Worker.'
          );
        }
        const form = new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        });
        const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error_description || tokenJson?.message || 'TikTok OAuth exchange failed.');
        }
        accessToken = tokenJson.access_token;
        refreshToken = tokenJson.refresh_token || '';
        expiresAt = tokenJson.expires_in ? Date.now() + Number(tokenJson.expires_in) * 1000 : 0;
      } else if (provider === 'youtube') {
        const clientId = String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim();
        const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
        if (!clientSecret) {
          throw new Error('GOOGLE_OAUTH_CLIENT_SECRET is not configured on the Cloudflare Worker.');
        }
        const form = new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        });
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error_description || 'YouTube OAuth exchange failed.');
        }
        accessToken = tokenJson.access_token;
        refreshToken = tokenJson.refresh_token || '';
        expiresAt = tokenJson.expires_in ? Date.now() + Number(tokenJson.expires_in) * 1000 : 0;
      } else if (provider === 'linkedin') {
        const clientId = String(env.LINKEDIN_CLIENT_ID || '').trim();
        const clientSecret = String(env.LINKEDIN_CLIENT_SECRET || '').trim();
        if (!clientId || !clientSecret) {
          throw new Error('LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET are not configured on the Cloudflare Worker.');
        }
        const form = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
        });
        const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error_description || 'LinkedIn OAuth exchange failed.');
        }
        accessToken = tokenJson.access_token;
        refreshToken = tokenJson.refresh_token || '';
        expiresAt = tokenJson.expires_in ? Date.now() + Number(tokenJson.expires_in) * 1000 : 0;
      } else if (provider === 'pinterest') {
        const { appId, appSecret, apiBase } = getPinterestCredentials(env);
        if (!appId || !appSecret) {
          throw new Error('PINTEREST_APP_ID and PINTEREST_APP_SECRET are required for Pinterest OAuth.');
        }
        const form = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        });
        const tokenRes = await fetch(`${apiBase}/v5/oauth/token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${safeBase64(`${appId}:${appSecret}`)}`,
          },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          const pinErr =
            tokenJson?.message ||
            tokenJson?.error_description ||
            tokenJson?.error ||
            `Pinterest OAuth exchange failed (HTTP ${tokenRes.status}).`;
          throw new Error(
            tokenRes.status === 401
              ? `${pinErr} Double-check that PINTEREST_APP_ID and PINTEREST_APP_SECRET match your Pinterest Developer Portal app.`
              : pinErr
          );
        }
        accessToken = tokenJson.access_token;
        refreshToken = tokenJson.refresh_token || '';
        expiresAt = tokenJson.expires_in ? Date.now() + Number(tokenJson.expires_in) * 1000 : 0;
      } else if (provider === 'tumblr') {
        const { key, secret } = getTumblrCredentials(env);
        if (!key || !secret) {
          throw new Error('TUMBLR_CONSUMER_KEY and TUMBLR_CONSUMER_SECRET are not configured on the Cloudflare Worker.');
        }
        const form = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          client_id: key,
          client_secret: secret,
          redirect_uri: redirectUri,
        });
        const tokenRes = await fetch('https://api.tumblr.com/v2/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error_description || tokenJson?.error || 'Tumblr OAuth exchange failed.');
        }
        accessToken = tokenJson.access_token;
        refreshToken = tokenJson.refresh_token || '';
        expiresAt = tokenJson.expires_in ? Date.now() + Number(tokenJson.expires_in) * 1000 : 0;
      } else if (provider === 'mastodon') {
        const meta = safeJsonParse<Record<string, any>>(stateRow.oauth_meta_json, {});
        const instOrigin = String(meta.instanceUrl || 'https://mastodon.social').trim().replace(/\/+$/, '');
        const instCheck = validateSafeExternalHttpsUrl(instOrigin);
        if (!instCheck.valid) {
          throw new Error(instCheck.error || 'Invalid Mastodon instance URL.');
        }
        const safeOrigin = new URL(instCheck.normalized!).origin;
        const envCreds = getMastodonCredentials(env);
        const clientKey = sanitizeCredential(meta.dynamicClientKey) || envCreds.clientKey;
        const clientSecret = sanitizeCredential(meta.dynamicClientSecret) || envCreds.clientSecret;
        if (!clientKey || !clientSecret) {
          throw new Error('MASTODON_CLIENT_KEY and MASTODON_CLIENT_SECRET are not configured on the Cloudflare Worker.');
        }
        const form = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          client_id: clientKey,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          scope: 'read write',
        });
        const tokenRes = await fetch(`${safeOrigin}/oauth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error_description || tokenJson?.error || 'Mastodon OAuth token exchange failed.');
        }
        accessToken = tokenJson.access_token;
        (stateRow as any)._mastodonInstanceUrl = safeOrigin;
      } else {
        throw new Error(`OAuth callback is not supported for ${provider}.`);
      }

      const existingConnRow: any = await db
        .prepare(`SELECT config_json FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
        .bind(stateRow.user_email, provider)
        .first()
        .catch(() => null);
      const prevCfg = safeJsonParse<Record<string, any>>(existingConnRow?.config_json, {});
      const mastodonInstanceUrl =
        provider === 'mastodon' ? String((stateRow as any)._mastodonInstanceUrl || 'https://mastodon.social') : undefined;
      const metaCreds = getMetaCredentials(env);
      const verified = await verifyAndExtractSocialProfile(provider, {
        accessToken,
        accountId: igDirectUserId,
        phoneNumberId: provider === 'whatsapp' && prevCfg.phoneNumberId ? String(prevCfg.phoneNumberId) : undefined,
        instanceUrl: mastodonInstanceUrl,
        metaAppId: metaCreds.appId,
        metaAppSecret: metaCreds.appSecret,
        igApiHost:
          provider === 'instagram' && callbackOauthMeta.flow === 'instagram_login'
            ? 'graph.instagram.com'
            : undefined,
        pinterestApiBase: provider === 'pinterest' ? getPinterestCredentials(env).apiBase : undefined,
      });
      if (
        !verified.ok &&
        (provider === 'facebook' ||
          provider === 'instagram' ||
          provider === 'whatsapp' ||
          provider === 'pinterest')
      ) {
        throw new Error(verified.error || `Could not complete ${provider} account setup.`);
      }
      const nowIso = new Date().toISOString();
      const rowId = `int_${stateRow.user_email}_${provider}`;
      const connCfg: Record<string, any> = {
        ...prevCfg,
        authMethod: 'oauth',
        ...(verified.extraConfig || {}),
        ...(provider === 'tumblr' && verified.accountId ? { blogName: verified.accountId } : {}),
        ...(provider === 'mastodon' && mastodonInstanceUrl ? { instanceUrl: verified.instanceUrl || mastodonInstanceUrl } : {}),
      };
      const storedAccessToken = verified.accessTokenOverride || accessToken;
      const secretData: Record<string, any> = {
        accessToken: storedAccessToken,
        ...(verified.accessTokenOverride ? { userAccessToken: accessToken } : {}),
        refreshToken: verified.refreshTokenOverride || refreshToken,
        expiresAt: verified.expiresAtOverride || expiresAt,
      };
      await db
        .prepare(
          `INSERT INTO integrations_connections
            (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, analytics_json, last_synced_at, updated_at)
           VALUES (?, ?, ?, 'social', 'connected', ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_email, provider) DO UPDATE SET
             status = 'connected',
             display_name = excluded.display_name,
             account_handle = excluded.account_handle,
             account_id = excluded.account_id,
             config_json = excluded.config_json,
             secret_json = excluded.secret_json,
             analytics_json = COALESCE(excluded.analytics_json, analytics_json),
             last_synced_at = excluded.last_synced_at,
             updated_at = excluded.updated_at`
        )
        .bind(
          rowId,
          stateRow.user_email,
          provider,
          verified.ok ? verified.displayName : `${provider} account`,
          verified.ok ? verified.accountHandle : '',
          verified.ok ? verified.accountId : '',
          JSON.stringify(connCfg),
          JSON.stringify(secretData),
          verified.analytics ? JSON.stringify(verified.analytics) : null,
          nowIso,
          nowIso
        )
        .run();

      return renderCallbackHtml(
        {
          type: 'OAUTH_AUTH_SUCCESS',
          provider,
          displayName: verified.displayName || provider,
          accountHandle: verified.accountHandle || '',
        },
        `${provider.toUpperCase()} connected to Briivu`,
        openerOrigin
      );
    } catch (err: any) {
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: String(err?.message || 'OAuth exchange failed') },
        'Could not complete connection',
        openerOrigin
      );
    }
  }

  // 1b. Public Newsletter Unsubscribe Endpoint (GET confirmation page / POST immediate unsubscribe & RFC 8058 one-click)
  if (url.pathname === '/api/integrations/newsletter/unsubscribe' && (request.method === 'GET' || request.method === 'POST')) {
    const renderUnsubPage = (opts: {
      title: string;
      heading: string;
      message: string;
      tone: 'neutral' | 'success' | 'error';
      email?: string;
      confirmToken?: string;
      status?: number;
    }): Response => {
      const accent =
        opts.tone === 'success' ? '#059669' : opts.tone === 'error' ? '#dc2626' : '#e11d48';
      const badgeBg =
        opts.tone === 'success' ? '#ecfdf5' : opts.tone === 'error' ? '#fef2f2' : '#fff1f2';
      const badgeBorder =
        opts.tone === 'success' ? '#a7f3d0' : opts.tone === 'error' ? '#fecaca' : '#fecdd3';
      const safeTitle = escapeHtml(opts.title);
      const safeHeading = escapeHtml(opts.heading);
      const safeMessage = escapeHtml(opts.message);
      const safeEmail = opts.email ? escapeHtml(opts.email) : '';
      const confirmFormHtml = opts.confirmToken
        ? `<form method="POST" action="/api/integrations/newsletter/unsubscribe" style="margin-top:24px;">
            <input type="hidden" name="token" value="${escapeHtml(opts.confirmToken)}" />
            <button type="submit" style="width:100%;padding:13px 20px;border:none;border-radius:12px;background:${accent};color:#ffffff;font-size:15px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(225,29,72,0.22);">
              Confirm Unsubscribe
            </button>
          </form>
          <p style="margin:14px 0 0;font-size:12px;color:#64748b;">
            You will immediately stop receiving newsletters and promotional emails at this address.
          </p>`
        : `<p style="margin:22px 0 0;font-size:12px;color:#64748b;">You can safely close this page.</p>`;

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:24px 16px;min-height:100vh;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="width:100%;max-width:440px;background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;padding:32px 26px;text-align:center;box-shadow:0 12px 32px rgba(15,23,42,0.06);">
    <div style="display:inline-flex;align-items:center;justify-content:center;padding:6px 14px;border-radius:999px;background:${badgeBg};border:1px solid ${badgeBorder};color:${accent};font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:16px;">
      Email Preferences
    </div>
    <h1 style="margin:0 0 10px;font-size:22px;font-weight:900;line-height:1.25;color:#0f172a;">${safeHeading}</h1>
    ${safeEmail ? `<div style="display:inline-block;margin:0 0 14px;padding:6px 12px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;font-weight:700;color:#334155;">${safeEmail}</div>` : ''}
    <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">${safeMessage}</p>
    ${confirmFormHtml}
  </div>
</body>
</html>`;

      return new Response(html, {
        status: opts.status ?? 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    };

    if (!db) {
      if (request.headers.get('Accept')?.includes('application/json')) {
        return jsonResponse({ ok: false, error: 'Service temporarily unavailable.' }, 503, corsHeaders);
      }
      return renderUnsubPage({
        title: 'Unsubscribe Unavailable',
        heading: 'Service Temporarily Unavailable',
        message: 'Please try again in a moment.',
        tone: 'error',
        status: 503,
      });
    }

    // Table is ensured once per isolate by ensureIntegrationsD1Tables above.

    let token = String(url.searchParams.get('token') || '').trim();
    if (!token && request.method === 'POST') {
      const ct = String(request.headers.get('Content-Type') || '').toLowerCase();
      if (ct.includes('application/json')) {
        const body: any = await request.json().catch(() => null);
        token = String(body?.token || '').trim();
      } else if (ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')) {
        const form = await request.formData().catch(() => null);
        token = String(form?.get('token') || '').trim();
      }
    }

    const wantsJson =
      String(request.headers.get('Accept') || '').includes('application/json') ||
      String(request.headers.get('Content-Type') || '').toLowerCase().includes('application/json');

    if (!token || token.length < 12) {
      if (wantsJson) {
        return jsonResponse({ ok: false, error: 'Invalid unsubscribe link.' }, 400, corsHeaders);
      }
      return renderUnsubPage({
        title: 'Invalid Unsubscribe Link',
        heading: 'Invalid Unsubscribe Link',
        message: 'This unsubscribe link is missing or no longer valid.',
        tone: 'error',
        status: 400,
      });
    }

    let row: any = null;
    try {
      row = await db
        .prepare(
          `SELECT token, owner_email, subscriber_email, newsletter_id, newsletter_name, status, unsubscribed_at
           FROM newsletter_unsubscribes
           WHERE token = ?
           LIMIT 1`
        )
        .bind(token)
        .first();
    } catch {
      await ensureIntegrationsD1Tables(db, executeD1Batch);
      row = await db
        .prepare(
          `SELECT token, owner_email, subscriber_email, newsletter_id, newsletter_name, status, unsubscribed_at
           FROM newsletter_unsubscribes
           WHERE token = ?
           LIMIT 1`
        )
        .bind(token)
        .first()
        .catch(() => null);
    }

    if (!row) {
      if (wantsJson) {
        return jsonResponse({ ok: false, error: 'Unsubscribe link not found.' }, 404, corsHeaders);
      }
      return renderUnsubPage({
        title: 'Unsubscribe Link Not Found',
        heading: 'Link Not Found',
        message: 'We could not find this email subscription. It may have already been removed.',
        tone: 'error',
        status: 404,
      });
    }

    const displayName = String(row.newsletter_name || '').trim() || 'these emails';
    const subEmail = String(row.subscriber_email || '').trim().toLowerCase();

    if (request.method === 'GET') {
      if (row.status === 'unsubscribed') {
        if (wantsJson) {
          return jsonResponse(
            { ok: true, alreadyUnsubscribed: true, email: subEmail, newsletterName: displayName },
            200,
            corsHeaders
          );
        }
        return renderUnsubPage({
          title: 'Already Unsubscribed',
          heading: 'Already Unsubscribed',
          email: subEmail,
          message: `You are already unsubscribed from ${displayName} and removed from the mailing list.`,
          tone: 'success',
        });
      }
      return renderUnsubPage({
        title: 'Unsubscribe from Emails',
        heading: 'Unsubscribe?',
        email: subEmail,
        message: `Click the button below to unsubscribe from ${displayName}. Your email will be removed immediately from the mailing list.`,
        tone: 'neutral',
        confirmToken: token,
      });
    }

    // POST: Immediately mark unsubscribed
    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `UPDATE newsletter_unsubscribes
         SET status = 'unsubscribed', unsubscribed_at = COALESCE(unsubscribed_at, ?)
         WHERE owner_email = ? AND subscriber_email = ?`
      )
      .bind(nowIso, String(row.owner_email).toLowerCase(), subEmail)
      .run();

    if (wantsJson) {
      return jsonResponse(
        { ok: true, unsubscribed: true, email: subEmail, newsletterName: displayName, unsubscribedAt: nowIso },
        200,
        corsHeaders
      );
    }

    return renderUnsubPage({
      title: 'Unsubscribed',
      heading: 'You Are Unsubscribed',
      email: subEmail,
      message: `Your email has been removed from ${displayName} and will no longer receive newsletters or promotional emails from this sender.`,
      tone: 'success',
    });
  }

  // Authenticate Briivu owner/session for all /api/integrations/* routes
  const claimedEmail = url.searchParams.get('email') || request.headers.get('X-User-Email') || '';
  const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, claimedEmail);
  if (!sessionCheck.ok && sessionCheck.response) {
    return sessionCheck.response;
  }
  const rawUserEmail = resolveStorageOwnerEmail(sessionCheck.session, claimedEmail);
  if (!rawUserEmail || !rawUserEmail.includes('@')) {
    return jsonResponse({ ok: false, error: 'Sign in to Briivu to manage integrations.' }, 401, corsHeaders);
  }
  const rawBranchId = (
    request.headers.get('X-Brivu-Branch-Id') ||
    url.searchParams.get('branchId') ||
    ''
  ).trim();
  const safeBranchId =
    rawBranchId &&
    rawBranchId !== 'main' &&
    rawBranchId !== 'all' &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(rawBranchId)
      ? rawBranchId
      : '';
  const userEmail = safeBranchId ? `${rawUserEmail}::branch::${safeBranchId}` : rawUserEmail;
  if (!db) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable.' }, 503, corsHeaders);
  }

  // 2. GET /api/integrations/status
  if (url.pathname === '/api/integrations/status' && request.method === 'GET') {
    const connRows: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ?`)
      .bind(userEmail)
      .all();
    const mapRows: any = await db
      .prepare(`SELECT * FROM efris_product_mappings WHERE user_email = ? ORDER BY updated_at DESC`)
      .bind(userEmail)
      .all();
    const postRows: any = await db
      .prepare(`SELECT * FROM social_posts WHERE user_email = ? ORDER BY created_at DESC LIMIT 100`)
      .bind(userEmail)
      .all();
    const invRows: any = await db
      .prepare(`SELECT * FROM efris_invoices WHERE user_email = ? ORDER BY created_at DESC LIMIT 50`)
      .bind(userEmail)
      .all()
      .catch(() => ({ results: [] }));

    let efrisConfig: EfrisAccountConfig | null = null;
    const socialConnections: SocialAccountConnection[] = [];

    for (const row of connRows?.results || []) {
      const cfg = safeJsonParse<Record<string, any>>(row.config_json, {});
      const sec = safeJsonParse<Record<string, any>>(row.secret_json, {});
      if (row.provider === 'efris') {
        efrisConfig = sanitizeEfrisConfig(row, cfg, sec);
      } else if (VALID_SOCIAL_PLATFORMS.has(row.provider as SocialPlatformId)) {
        socialConnections.push({
          platform: row.provider as SocialPlatformId,
          connected: row.status === 'connected',
          authMethod: cfg.authMethod === 'oauth' ? 'oauth' : 'token',
          accountName: row.display_name || undefined,
          handle: row.account_handle || undefined,
          externalAccountId: row.account_id || undefined,
          pageOrChannelId: cfg.chatId || cfg.phoneNumberId || cfg.boardId || cfg.blogName || row.account_id || undefined,
          defaultRecipient: cfg.defaultRecipient || undefined,
          instanceUrl: cfg.instanceUrl || undefined,
          hasSecret: Boolean(sec.accessToken),
          secretHint: row.provider === 'bluesky' ? undefined : maskSecret(sec.accessToken),
          connectedAt: row.updated_at,
          lastAnalyticsSyncAt: row.last_synced_at || undefined,
          analytics: safeJsonParse<SocialAccountAnalytics | undefined>(row.analytics_json, undefined),
        });
      }
    }

    const googleConnections: GoogleIntegrationConnection[] = (connRows?.results || [])
      .filter((r: any) => r.category === 'google')
      .map(mapGoogleRowToConnection)
      .filter(Boolean) as GoogleIntegrationConnection[];

    const prodMetaMap =
      (await readEfrisCache<
        Record<
          string,
          {
            havePieceUnit?: '101' | '102';
            pieceMeasureUnit?: string;
            pieceUnitPrice?: number;
            packageScaledValue?: number;
            pieceScaledValue?: number;
            haveCustomsUnit?: '101' | '102';
            customsUnitList?: EfrisCustomsUnitItem[];
          }
        >
      >(db, `efris_prod_meta:${userEmail}`)) || {};

    const efrisMappings: EfrisProductMapping[] = (mapRows?.results || []).map((row: any) => {
      const base = mapProductMappingRow(row);
      const extra = prodMetaMap[base.productId];
      return extra ? { ...base, ...extra } : base;
    });
    const efrisInvoices: EfrisInvoiceRecord[] = (invRows?.results || []).map(mapInvoiceRow);

    const dictEnv = efrisConfig?.environment || 'sandbox';
    const efrisDictionaries = await readEfrisCache<EfrisDictionaryData>(
      db,
      `efris_dict:${userEmail}:${dictEnv}`
    );

    const waStatusRows: any = await db
      .prepare(
        `SELECT wamid, post_id, recipient_phone, delivery_status, error_code, error_title, error_message, updated_at
         FROM whatsapp_message_status
         WHERE LOWER(user_email) = LOWER(?)`
      )
      .bind(userEmail)
      .all()
      .catch(() => ({ results: [] }));
    const waByWamid = new Map<string, any>();
    const waByPostId = new Map<string, any>();
    for (const st of waStatusRows?.results || []) {
      if (st?.wamid) waByWamid.set(String(st.wamid), st);
      if (st?.post_id) {
        const existing = waByPostId.get(String(st.post_id));
        if (!existing || String(st.updated_at || '') >= String(existing.updated_at || '')) {
          waByPostId.set(String(st.post_id), st);
        }
      }
    }

    const socialPosts: SocialScheduledPost[] = (postRows?.results || []).map((p: any) => {
      const platforms = safeJsonParse<SocialPlatformId[]>(p.platforms_json, []);
      const deliveryResults = safeJsonParse<Record<string, any> | undefined>(p.results_json, undefined);
      let postStatus = p.status;
      if (deliveryResults?.whatsapp) {
        const waRes = deliveryResults.whatsapp;
        const stRow =
          (waRes.externalPostId && waByWamid.get(String(waRes.externalPostId))) ||
          waByPostId.get(String(p.id));
        if (stRow && shouldAdvanceWhatsAppStatus(waRes.deliveryStatus, stRow.delivery_status)) {
          const nextWa: Record<string, any> = {
            ...waRes,
            deliveryStatus: stRow.delivery_status,
            deliveryUpdatedAt: stRow.updated_at || waRes.deliveryUpdatedAt,
            recipientPhone: stRow.recipient_phone || waRes.recipientPhone,
          };
          if (stRow.delivery_status === 'failed') {
            const errFormatted = formatWhatsAppMetaError({
              code: stRow.error_code ?? undefined,
              title: stRow.error_title || undefined,
              message: stRow.error_message || undefined,
            });
            nextWa.ok = false;
            nextWa.error = errFormatted.formatted || waRes.error || 'WhatsApp failed to deliver message.';
            nextWa.deliveryError = errFormatted.message || waRes.deliveryError;
            nextWa.deliveryErrorCode = errFormatted.code ?? waRes.deliveryErrorCode;
            nextWa.deliveryErrorTitle = errFormatted.title || waRes.deliveryErrorTitle;
            if (platforms.length === 1 && platforms[0] === 'whatsapp') {
              postStatus = 'failed';
            }
          }
          deliveryResults.whatsapp = nextWa;
        }
      }
      return {
        id: p.id,
        platforms,
        content: p.content,
        mediaUrl: p.media_url || undefined,
        linkedProductId: p.product_id || undefined,
        linkedProductName: p.product_name || undefined,
        status: postStatus,
        scheduledFor: p.scheduled_for || undefined,
        publishedAt: p.published_at || undefined,
        deliveryResults,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      };
    });

    const configuredProviders = buildConfiguredProvidersSummary(env, url);
    return jsonResponse(
      {
        ok: true,
        branchId: safeBranchId || 'main',
        efrisConfig,
        efrisMappings,
        efrisInvoices,
        efrisDictionaries,
        socialConnections,
        googleConnections,
        socialPosts,
        configuredProviders,
      },
      200,
      corsHeaders
    );
  }

  // 3. POST /api/integrations/efris/connect
  if (url.pathname === '/api/integrations/efris/connect' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const tin = String(body.tin || '').replace(/\s+/g, '').trim();
    const deviceNo = String(body.deviceNo || '').trim();
    const environment: EfrisEnvironment = body.environment === 'production' ? 'production' : 'sandbox';
    const integrationMode =
      body.integrationMode === 'efris_middleware' ? 'efris_middleware' : 'system_to_system';
    const endpointUrl = String(body.endpointUrl || '').trim() || resolveDefaultEfrisUrl(environment);

    if (!/^\d{10}$/.test(tin)) {
      return jsonResponse({ ok: false, error: 'Uganda TIN must be exactly 10 digits.' }, 400, corsHeaders);
    }
    if (!deviceNo) {
      return jsonResponse({ ok: false, error: 'URA EFRIS Device / System No. is required.' }, 400, corsHeaders);
    }
    const urlCheck = validateSafeExternalHttpsUrl(endpointUrl);
    if (!urlCheck.valid || !urlCheck.normalized) {
      return jsonResponse({ ok: false, error: urlCheck.error || 'Invalid EFRIS endpoint URL.' }, 400, corsHeaders);
    }

    const existing: any = await db
      .prepare(`SELECT config_json, secret_json, last_synced_at FROM integrations_connections WHERE user_email = ? AND provider = 'efris' LIMIT 1`)
      .bind(userEmail)
      .first();
    const prevCfg = safeJsonParse<Record<string, any>>(existing?.config_json, {});
    const prevSecret = safeJsonParse<Record<string, any>>(existing?.secret_json, {});

    const incomingPem = String(body.rsaPrivateKeyPem ?? body.privateKey ?? '').trim();
    const rsaPrivateKeyPem = incomingPem || prevSecret.rsaPrivateKeyPem || prevSecret.privateKey || '';

    if (integrationMode === 'system_to_system') {
      if (!rsaPrivateKeyPem) {
        return jsonResponse(
          {
            ok: false,
            error: 'Direct URA System-to-System Online mode requires a 2048-bit RSA Private Key (PEM).',
          },
          400,
          corsHeaders
        );
      }
      const keyCheck = validateRsaPrivateKeyPem(rsaPrivateKeyPem);
      if (!keyCheck.valid) {
        return jsonResponse({ ok: false, error: keyCheck.error || 'Invalid RSA private key PEM.' }, 400, corsHeaders);
      }
    }

    const incomingApiKey = String(body.apiSecret ?? body.apiKey ?? '').trim();
    const newSecret = {
      apiKey: incomingApiKey || prevSecret.apiKey || '',
      rsaPrivateKeyPem,
    };

    const nowIso = new Date().toISOString();
    let cfg: Record<string, any> = {
      ...prevCfg,
      tin,
      deviceNo,
      ninBrn: String(body.ninBrn ?? prevCfg.ninBrn ?? '').trim(),
      taxpayerId: String(body.taxpayerId ?? prevCfg.taxpayerId ?? '1').trim() || '1',
      legalName: String(body.legalName ?? prevCfg.legalName ?? '').trim(),
      businessName: String(body.businessName ?? body.legalName ?? prevCfg.businessName ?? '').trim(),
      branchId: String(body.branchId ?? prevCfg.branchId ?? '').trim(),
      branchName: String(body.branchName ?? prevCfg.branchName ?? 'Main Branch').trim() || 'Main Branch',
      branchCode: String(body.branchCode ?? prevCfg.branchCode ?? '').trim(),
      emailAddress: String(body.emailAddress ?? prevCfg.emailAddress ?? '').trim(),
      mobilePhone: String(body.mobilePhone ?? prevCfg.mobilePhone ?? '').trim(),
      linePhone: String(body.linePhone ?? prevCfg.linePhone ?? '').trim(),
      address: String(body.address ?? prevCfg.address ?? '').trim(),
      placeOfBusiness: String(body.placeOfBusiness ?? prevCfg.placeOfBusiness ?? '').trim(),
      vatRegistered: body.vatRegistered !== undefined ? Boolean(body.vatRegistered) : (prevCfg.vatRegistered ?? true),
      operatorName: String(body.operatorName ?? prevCfg.operatorName ?? 'Admin').trim() || 'Admin',
      longitude: String(body.longitude ?? prevCfg.longitude ?? '32.5825').trim() || '32.5825',
      latitude: String(body.latitude ?? prevCfg.latitude ?? '0.3476').trim() || '0.3476',
      environment,
      integrationMode,
      endpointUrl: urlCheck.normalized,
      autoSyncProducts: Boolean(body.autoSyncProducts ?? prevCfg.autoSyncProducts ?? true),
      autoFiscalizeReceipts: Boolean(body.autoFiscalizeReceipts ?? prevCfg.autoFiscalizeReceipts ?? true),
    };

    const clientConfig = buildConnectionConfigFromD1(cfg, newSecret);
    const warnings: string[] = [];
    let verified = false;
    let dictionaries: EfrisDictionaryData | null = null;

    if (body.skipVerify !== true) {
      try {
        const t101 = await callEfrisInterface<{ currentTime?: string }>(clientConfig, 'T101', null, {
          db,
          userEmail,
          validateUrl: assertSafeEfrisUrl,
        });
        if (!t101.ok) {
          warnings.push(`T101 check: [${t101.returnCode}] ${t101.returnMessage}`);
        } else {
          verified = true;
          const serverTime = t101.data?.currentTime || '';
          cfg.statusMessage = serverTime
            ? `Connected to URA EFRIS (server time ${serverTime})`
            : 'Connected to URA EFRIS.';
          cfg.lastTestedAt = nowIso;

          // Fetch T104 symmetric key (Online mode) and T103 profile metadata
          try {
            const t103 = await callEfrisInterface<any>(clientConfig, 'T103', null, {
              db,
              userEmail,
              validateUrl: assertSafeEfrisUrl,
            });
            if (t103.ok && t103.data) {
              cfg = hydrateConfigFromT103(cfg, t103.data);
            } else {
              warnings.push(`T103 sign-in: [${t103.returnCode}] ${t103.returnMessage}`);
            }
          } catch (t103Err: any) {
            warnings.push(`T103/T104: ${t103Err?.message || 'Could not fetch taxpayer profile'}`);
          }

          if (body.syncDictionaries !== false && verified) {
            try {
              const syncRes = await syncUserDictionariesFromUra(
                db,
                userEmail,
                cfg,
                buildConnectionConfigFromD1(cfg, newSecret)
              );
              dictionaries = syncRes.dictionaries;
              if (syncRes.warnings.length > 0) warnings.push(...syncRes.warnings);
            } catch (dictErr: any) {
              warnings.push(`Dictionaries: ${dictErr?.message || 'Skipped'}`);
            }
          }
        }
      } catch (err: any) {
        warnings.push(`Verification: ${err?.message || 'Could not reach URA endpoint'}`);
      }
    }

    if (!cfg.statusMessage) {
      cfg.statusMessage = verified
        ? 'Verified with URA EFRIS.'
        : warnings.length > 0
        ? `Saved locally. ${warnings[0]}`
        : 'Credentials saved.';
    }

    await db
      .prepare(
        `INSERT INTO integrations_connections
          (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, updated_at)
         VALUES (?, ?, 'efris', 'tax', 'connected', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_email, provider) DO UPDATE SET
           status = 'connected',
           display_name = excluded.display_name,
           account_handle = excluded.account_handle,
           account_id = excluded.account_id,
           config_json = excluded.config_json,
           secret_json = excluded.secret_json,
           updated_at = excluded.updated_at`
      )
      .bind(
        `int_${userEmail}_efris`,
        userEmail,
        cfg.legalName || `TIN ${tin}`,
        tin,
        deviceNo,
        JSON.stringify(cfg),
        JSON.stringify(newSecret),
        nowIso
      )
      .run();

    const safeConfig = sanitizeEfrisConfig(
      { status: 'connected', display_name: cfg.legalName, updated_at: nowIso, last_synced_at: existing?.last_synced_at },
      cfg,
      newSecret
    );

    return jsonResponse(
      {
        ok: true,
        verified,
        warnings,
        config: safeConfig,
        dictionaries,
        message: verified
          ? 'Connected and verified with URA EFRIS.'
          : warnings.length > 0
          ? `Credentials saved. ${warnings.join(' · ')}`
          : 'Credentials saved.',
      },
      200,
      corsHeaders
    );
  }

  // 4. POST /api/integrations/efris/test
  if (url.pathname === '/api/integrations/efris/test' && request.method === 'POST') {
    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded) {
      return jsonResponse({ ok: false, error: 'Save your URA EFRIS account details first.' }, 404, corsHeaders);
    }

    const nowIso = new Date().toISOString();
    let t101Res;
    try {
      t101Res = await callEfrisInterface<{ currentTime?: string }>(loaded.clientConfig, 'T101', null, {
        db,
        userEmail,
        validateUrl: assertSafeEfrisUrl,
      });
    } catch (err: any) {
      return jsonResponse({ ok: false, message: err?.message || 'Could not reach URA EFRIS.' }, 502, corsHeaders);
    }

    let nextCfg: Record<string, any> = { ...loaded.cfg, lastTestedAt: nowIso };
    let hydrated = false;
    let keyRefreshed = false;
    let extraNote = '';

    if (t101Res.ok) {
      try {
        const t103Res = await callEfrisInterface<any>(loaded.clientConfig, 'T103', null, {
          db,
          userEmail,
          validateUrl: assertSafeEfrisUrl,
          forceKeyRefresh: true,
        });
        keyRefreshed = Boolean(t103Res.keyRefreshed);
        if (t103Res.ok && t103Res.data) {
          nextCfg = hydrateConfigFromT103(nextCfg, t103Res.data);
          hydrated = true;
        } else {
          extraNote = ` (T103: [${t103Res.returnCode}] ${t103Res.returnMessage})`;
        }
      } catch (t103Err: any) {
        extraNote = ` (T104/T103: ${t103Err?.message || 'Key exchange failed'})`;
      }
    }

    const serverTime = t101Res.data?.currentTime;
    const statusMessage = t101Res.ok
      ? `URA EFRIS online${serverTime ? ` · Server time: ${serverTime}` : ''}${hydrated ? ' · Taxpayer profile synced' : ''}${extraNote}`
      : `[${t101Res.returnCode}] ${t101Res.returnMessage}`;

    nextCfg.statusMessage = statusMessage;
    await db
      .prepare(`UPDATE integrations_connections SET config_json = ?, updated_at = ? WHERE user_email = ? AND provider = 'efris'`)
      .bind(JSON.stringify(nextCfg), nowIso, userEmail)
      .run();

    const safeConfig = sanitizeEfrisConfig(
      { ...loaded.row, updated_at: nowIso },
      nextCfg,
      loaded.sec
    );

    return jsonResponse(
      {
        ok: t101Res.ok,
        returnCode: t101Res.returnCode,
        serverTime,
        keyRefreshed,
        hydrated,
        config: safeConfig,
        message: statusMessage,
      },
      t101Res.ok ? 200 : 502,
      corsHeaders
    );
  }

  // 5. POST /api/integrations/efris/sync-products
  if (url.pathname === '/api/integrations/efris/sync-products' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const mappings: EfrisProductMapping[] = Array.isArray(body.mappings) ? body.mappings : [];
    if (mappings.length === 0) {
      return jsonResponse({ ok: false, error: 'No products selected for URA EFRIS sync.' }, 400, corsHeaders);
    }

    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded || loaded.row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    const catCacheKey = `efris_cats:${userEmail}:${loaded.clientConfig.environment}`;
    const dictCacheKey = `efris_dict:${userEmail}:${loaded.clientConfig.environment}`;
    const prodMetaKey = `efris_prod_meta:${userEmail}`;
    const cachedCategories = (await readEfrisCache<EfrisCommodityCategory[]>(db, catCacheKey)) || [];
    const cachedDict = await readEfrisCache<EfrisDictionaryData>(db, dictCacheKey);
    const liveCustomsCodes = new Set<string>(
      [...(cachedDict?.customsPackUnits || []), ...(cachedDict?.customsPieceUnits || [])]
        .map((u) => String(u.code || '').trim().toUpperCase())
        .filter(Boolean)
    );
    const catByCode = new Map(cachedCategories.map((c) => [c.code, c]));

    // Validate 8-digit UNSPSC commodity code, leaf node, and v23.7+ customsUnitList rules
    for (const m of mappings) {
      const code = String(m.commodityCode || '').trim();
      if (!/^\d{8}$/.test(code)) {
        return jsonResponse(
          {
            ok: false,
            error: `Product "${m.productName}" needs a valid 8-digit URA commodity category code (got "${code || 'empty'}").`,
          },
          400,
          corsHeaders
        );
      }
      const cat = catByCode.get(code);
      if (cat && !cat.isLeafNode) {
        return jsonResponse(
          {
            ok: false,
            error: `Category ${cat.code} (${cat.name}) is a parent node. Choose a leaf commodity category code (URA error 619).`,
          },
          400,
          corsHeaders
        );
      }
      if (cat && cat.enabled === false) {
        return jsonResponse(
          {
            ok: false,
            error: `Category ${cat.code} (${cat.name}) is disabled by URA (URA error 618).`,
          },
          400,
          corsHeaders
        );
      }
      const isService = Boolean(m.isService ?? cat?.isService);
      if (!isService && m.haveCustomsUnit === '101') {
        const customsErr = validateT130CustomsUnits(
          m.haveCustomsUnit,
          m.customsUnitList,
          liveCustomsCodes
        );
        if (customsErr) {
          return jsonResponse(
            { ok: false, error: `${m.productName}: ${customsErr}` },
            400,
            corsHeaders
          );
        }
      }
    }

    const t130Payload = buildT130GoodsPayload(
      mappings.map((m) => {
        const cat = catByCode.get(String(m.commodityCode || '').trim());
        const isService = Boolean(m.isService ?? cat?.isService);
        const haveExciseTax =
          (m.haveExciseTax === '101' || cat?.excisable) && m.exciseDutyCode ? '101' : '102';
        const havePieceUnit: '101' | '102' = m.havePieceUnit === '101' ? '101' : '102';
        const haveCustomsUnit: '101' | '102' =
          !isService && m.haveCustomsUnit === '101' && Array.isArray(m.customsUnitList) && m.customsUnitList.length > 0
            ? '101'
            : '102';
        return {
          operationType: m.uraGoodsCode || m.uraGoodsId ? '102' : '101',
          goodsName: String(m.productName || ''),
          goodsCode: String(m.uraGoodsCode || m.sku || m.productId || ''),
          measureUnit: String(m.measureUnitCode || '101'),
          unitPrice: Number(m.sellingPrice || 0),
          currencyCode: '101',
          commodityCategoryId: String(m.commodityCode || '50202300'),
          haveExciseTax,
          exciseDutyCode: haveExciseTax === '101' ? m.exciseDutyCode : undefined,
          description: String(m.productName || ''),
          stockPrewarning: isService ? 0 : 5,
          isService,
          havePieceUnit,
          pieceMeasureUnit: havePieceUnit === '101' ? m.pieceMeasureUnit : undefined,
          pieceUnitPrice: havePieceUnit === '101' ? m.pieceUnitPrice : undefined,
          packageScaledValue: havePieceUnit === '101' ? m.packageScaledValue : undefined,
          pieceScaledValue: havePieceUnit === '101' ? m.pieceScaledValue : undefined,
          haveCustomsUnit,
          customsUnitList: haveCustomsUnit === '101' ? m.customsUnitList : undefined,
        };
      })
    );

    let efrisRes;
    try {
      efrisRes = await callEfrisInterface<any[]>(loaded.clientConfig, 'T130', t130Payload, {
        db,
        userEmail,
        validateUrl: assertSafeEfrisUrl,
      });
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || 'URA EFRIS T130 request failed.' }, 502, corsHeaders);
    }

    // Per URA v24.0.1 T130 spec: empty/null response means all items succeeded; array items indicate failures
    const failuresByCode = new Map<string, string>();
    if (Array.isArray(efrisRes.data)) {
      for (const item of efrisRes.data) {
        if (item?.goodsCode && item?.returnCode && item.returnCode !== '00') {
          failuresByCode.set(
            String(item.goodsCode),
            `[${item.returnCode}] ${item.returnMessage || 'Rejected by URA'}`
          );
        }
      }
    }

    const nowIso = new Date().toISOString();
    let successCount = 0;
    const updatedMappings: EfrisProductMapping[] = mappings.map((m) => {
      const gCode = String(m.uraGoodsCode || m.sku || m.productId || '');
      const itemErr = failuresByCode.get(gCode);
      const isOk = efrisRes.ok && !itemErr;
      if (isOk) successCount += 1;
      return {
        ...m,
        uraGoodsCode: isOk ? gCode : m.uraGoodsCode,
        syncStatus: isOk ? 'synced' : 'error',
        lastSyncedAt: isOk ? nowIso : m.lastSyncedAt,
        lastError: isOk ? undefined : itemErr || `[${efrisRes.returnCode}] ${efrisRes.returnMessage}`,
      };
    });

    const stmts = updatedMappings.map((m) =>
      db
        .prepare(
          `INSERT INTO efris_product_mappings
            (id, user_email, product_id, product_name, sku, commodity_code, commodity_name, measure_unit_code, measure_unit_label, tax_category, is_service, have_excise_tax, excise_duty_code, excise_duty_name, stock_qty, selling_price, tax_rate, ura_goods_code, ura_goods_id, sync_status, last_synced_at, last_error, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_email, product_id) DO UPDATE SET
             product_name = excluded.product_name,
             sku = excluded.sku,
             commodity_code = excluded.commodity_code,
             commodity_name = excluded.commodity_name,
             measure_unit_code = excluded.measure_unit_code,
             measure_unit_label = excluded.measure_unit_label,
             tax_category = excluded.tax_category,
             is_service = excluded.is_service,
             have_excise_tax = excluded.have_excise_tax,
             excise_duty_code = excluded.excise_duty_code,
             excise_duty_name = excluded.excise_duty_name,
             stock_qty = COALESCE(excluded.stock_qty, efris_product_mappings.stock_qty),
             selling_price = excluded.selling_price,
             tax_rate = excluded.tax_rate,
             ura_goods_code = COALESCE(excluded.ura_goods_code, efris_product_mappings.ura_goods_code),
             ura_goods_id = COALESCE(excluded.ura_goods_id, efris_product_mappings.ura_goods_id),
             sync_status = excluded.sync_status,
             last_synced_at = excluded.last_synced_at,
             last_error = excluded.last_error,
             updated_at = excluded.updated_at`
        )
        .bind(
          `efm_${userEmail}_${m.productId}`,
          userEmail,
          m.productId,
          m.productName,
          m.sku || m.productId,
          m.commodityCode,
          m.commodityName || '',
          m.measureUnitCode,
          m.measureUnitLabel || '',
          m.taxCategory,
          m.isService ? 1 : 0,
          m.haveExciseTax === '101' ? '101' : '102',
          m.exciseDutyCode || null,
          m.exciseDutyName || null,
          m.stockQty === undefined ? null : Number(m.stockQty),
          Number(m.sellingPrice || 0),
          Number(m.taxRate ?? 18),
          m.uraGoodsCode || null,
          m.uraGoodsId || null,
          m.syncStatus,
          m.lastSyncedAt || null,
          m.lastError || null,
          nowIso
        )
    );
    await executeD1Batch(db, stmts, 25);

    // Persist optional customs/piece unit metadata in efris_cache (avoids breaking unmigrated tables)
    const existingMeta = (await readEfrisCache<Record<string, any>>(db, prodMetaKey)) || {};
    for (const m of updatedMappings) {
      existingMeta[m.productId] = {
        havePieceUnit: m.havePieceUnit || '102',
        pieceMeasureUnit: m.pieceMeasureUnit || undefined,
        pieceUnitPrice: m.pieceUnitPrice,
        packageScaledValue: m.packageScaledValue,
        pieceScaledValue: m.pieceScaledValue,
        haveCustomsUnit: m.haveCustomsUnit || '102',
        customsUnitList: Array.isArray(m.customsUnitList) ? m.customsUnitList : undefined,
      };
    }
    await writeEfrisCache(db, prodMetaKey, userEmail, 'product_customs_meta', existingMeta).catch(() => {});

    if (successCount > 0) {
      await db
        .prepare(`UPDATE integrations_connections SET last_synced_at = ?, updated_at = ? WHERE user_email = ? AND provider = 'efris'`)
        .bind(nowIso, nowIso, userEmail)
        .run();
    }

    const allOk = successCount === updatedMappings.length;
    return jsonResponse(
      {
        ok: allOk,
        mappings: updatedMappings,
        successCount,
        failureCount: updatedMappings.length - successCount,
        message: allOk
          ? `Synced ${successCount} product(s) to URA EFRIS (T130).`
          : `Synced ${successCount}/${updatedMappings.length} product(s). ${
              failuresByCode.size > 0 ? Array.from(failuresByCode.values())[0] : efrisRes.returnMessage
            }`,
      },
      allOk ? 200 : successCount > 0 ? 207 : 502,
      corsHeaders
    );
  }

  // 6. POST /api/integrations/efris/disconnect
  if (url.pathname === '/api/integrations/efris/disconnect' && request.method === 'POST') {
    await db
      .prepare(`DELETE FROM integrations_connections WHERE user_email = ? AND provider = 'efris'`)
      .bind(userEmail)
      .run();
    await db
      .prepare(`DELETE FROM efris_cache WHERE user_email = ? AND cache_type = 'aes_key'`)
      .bind(userEmail)
      .run()
      .catch(() => {});
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  // 6b. POST /api/integrations/efris/sync-dictionaries
  if (url.pathname === '/api/integrations/efris/sync-dictionaries' && request.method === 'POST') {
    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded) {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }
    try {
      const res = await syncUserDictionariesFromUra(db, userEmail, loaded.cfg, loaded.clientConfig);
      return jsonResponse(
        {
          ok: true,
          dictionaries: res.dictionaries,
          categoriesSample: res.categories.slice(0, 50),
          warnings: res.warnings,
          message: `Synced ${res.dictionaries.units.length} units, ${res.categories.length} commodity categories, ${res.dictionaries.exciseDuties.length} excise codes, and ${res.dictionaries.branches.length} branches.`,
        },
        200,
        corsHeaders
      );
    } catch (err: any) {
      return jsonResponse(
        { ok: false, error: err?.message || 'Failed to sync URA dictionaries.' },
        502,
        corsHeaders
      );
    }
  }

  // 6c. GET /api/integrations/efris/categories
  if (url.pathname === '/api/integrations/efris/categories' && request.method === 'GET') {
    const loaded = await loadUserEfrisConnection(db, userEmail);
    const envName = loaded?.clientConfig.environment || 'sandbox';
    const query = String(url.searchParams.get('q') || '').trim().toLowerCase();
    const leafOnly = url.searchParams.get('leafOnly') !== '0';
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get('limit') || 60)));

    const cached = (await readEfrisCache<EfrisCommodityCategory[]>(
      db,
      `efris_cats:${userEmail}:${envName}`
    )) || [];

    const filtered = cached.filter((c) => {
      if (leafOnly && !c.isLeafNode) return false;
      if (c.enabled === false) return false;
      if (!query) return true;
      return (
        c.code.toLowerCase().includes(query) ||
        c.name.toLowerCase().includes(query)
      );
    });

    return jsonResponse(
      {
        ok: true,
        categories: filtered.slice(0, limit),
        total: filtered.length,
        cachedTotal: cached.length,
      },
      200,
      corsHeaders
    );
  }

  // 6d. POST /api/integrations/efris/lookup-tin (T119 + T137)
  if (url.pathname === '/api/integrations/efris/lookup-tin' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const tin = String(body.tin || '').replace(/\s+/g, '').trim();
    const ninBrn = String(body.ninBrn || '').trim();
    const commodityCategoryCode = String(body.commodityCategoryCode || '').trim();

    if (!tin && !ninBrn) {
      return jsonResponse({ ok: false, error: 'Provide a TIN or NIN/BRN to verify.' }, 400, corsHeaders);
    }

    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded || loaded.row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    try {
      const t119 = await callEfrisInterface<any>(
        loaded.clientConfig,
        'T119',
        { tin, ninBrn },
        { db, userEmail, validateUrl: assertSafeEfrisUrl }
      );
      if (!t119.ok || !t119.data?.taxpayer) {
        return jsonResponse(
          { ok: false, error: `[${t119.returnCode}] ${t119.returnMessage || 'Taxpayer not found.'}` },
          404,
          corsHeaders
        );
      }

      const tp = t119.data.taxpayer;
      const result: EfrisTinLookupResult = {
        tin: String(tp.tin || tin),
        ninBrn: tp.ninBrn ? String(tp.ninBrn) : undefined,
        legalName: String(tp.legalName || tp.businessName || ''),
        businessName: tp.businessName ? String(tp.businessName) : undefined,
        taxpayerType: tp.taxpayerType ? String(tp.taxpayerType) : undefined,
        governmentTIN: tp.governmentTIN ? String(tp.governmentTIN) : undefined,
        address: tp.address ? String(tp.address) : undefined,
        contactEmail: tp.contactEmail ? String(tp.contactEmail) : undefined,
        contactNumber: tp.contactNumber ? String(tp.contactNumber) : undefined,
        taxpayerStatus: tp.taxpayerStatus ? String(tp.taxpayerStatus) : undefined,
      };

      // Also check T137 exempt / deemed taxpayer status
      try {
        const t137 = await callEfrisInterface<any>(
          loaded.clientConfig,
          'T137',
          { tin: result.tin, commodityCategoryCode },
          { db, userEmail, validateUrl: assertSafeEfrisUrl }
        );
        if (t137.ok && t137.data) {
          result.exemption = {
            taxpayerType: t137.data.taxpayerType ? String(t137.data.taxpayerType) : undefined,
            exemptType: t137.data.exemptType ? String(t137.data.exemptType) : undefined,
            deemedAndExemptProjectList: Array.isArray(t137.data.deemedAndExemptProjectList)
              ? t137.data.deemedAndExemptProjectList.map((p: any) => ({
                  projectId: String(p.projectId || ''),
                  projectName: String(p.projectName || ''),
                  deemedExemptCode: String(p.deemedExemptCode || ''),
                  commodityCategoryCode: p.commodityCategoryCode ? String(p.commodityCategoryCode) : undefined,
                  currency: p.currency ? String(p.currency) : undefined,
                  currentAmount: p.currentAmount ? String(p.currentAmount) : undefined,
                }))
              : [],
          };
        }
      } catch {
        // Non-fatal; T119 succeeded
      }

      return jsonResponse({ ok: true, taxpayer: result }, 200, corsHeaders);
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || 'TIN lookup failed.' }, 502, corsHeaders);
    }
  }

  // 6e. POST /api/integrations/efris/inquire-goods (T127 + T128)
  if (url.pathname === '/api/integrations/efris/inquire-goods' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded || loaded.row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    try {
      const t127 = await callEfrisInterface<any>(
        loaded.clientConfig,
        'T127',
        {
          goodsCode: String(body.goodsCode || '').trim(),
          goodsName: String(body.goodsName || '').trim(),
          commodityCategoryName: String(body.commodityCategoryName || '').trim(),
          combineKeywords: String(body.keywords || '').trim(),
          pageNo: String(Math.max(1, Number(body.pageNo || 1))),
          pageSize: String(Math.min(50, Math.max(1, Number(body.pageSize || 25)))),
          branchId: loaded.clientConfig.branchId || '',
          goodsTypeCode: '101',
          queryType: '1',
        },
        { db, userEmail, validateUrl: assertSafeEfrisUrl }
      );

      if (!t127.ok) {
        return jsonResponse(
          { ok: false, error: `[${t127.returnCode}] ${t127.returnMessage || 'Goods inquiry failed.'}` },
          502,
          corsHeaders
        );
      }

      const records = Array.isArray(t127.data?.records) ? t127.data.records : [];
      const enriched = await Promise.all(
        records.slice(0, 25).map(async (item: any) => {
          let stock = item?.stock !== undefined ? Number(item.stock) : undefined;
          if (item?.id && item?.serviceMark !== '101' && body.includeStock === true) {
            try {
              const t128 = await callEfrisInterface<any>(
                loaded.clientConfig,
                'T128',
                { id: String(item.id), branchId: loaded.clientConfig.branchId || '' },
                { db, userEmail, validateUrl: assertSafeEfrisUrl }
              );
              if (t128.ok && t128.data?.stock !== undefined) {
                stock = Number(t128.data.stock);
              }
            } catch {
              // Keep T127 stock value
            }
          }
          return {
            uraGoodsId: String(item.id || ''),
            goodsCode: String(item.goodsCode || ''),
            goodsName: String(item.goodsName || ''),
            commodityCategoryCode: String(item.commodityCategoryCode || ''),
            commodityCategoryName: String(item.commodityCategoryName || ''),
            measureUnit: String(item.measureUnit || '101'),
            unitPrice: Number(item.unitPrice || 0),
            stock,
            isService: item.serviceMark === '101',
            haveExciseTax: item.haveExciseTax === '101' ? '101' : '102',
            exciseDutyCode: item.exciseDutyCode ? String(item.exciseDutyCode) : undefined,
            exciseDutyName: item.exciseDutyName ? String(item.exciseDutyName) : undefined,
            taxCategory: mapDomainTaxCategory(
              item.taxRate ? String(item.taxRate) : undefined,
              item.isZeroRate === '101',
              item.isExempt === '101'
            ),
            statusCode: String(item.statusCode || '101'),
          };
        })
      );

      return jsonResponse(
        { ok: true, records: enriched, page: t127.data?.page || null },
        200,
        corsHeaders
      );
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || 'Goods inquiry failed.' }, 502, corsHeaders);
    }
  }

  // 6f. POST /api/integrations/efris/stock-maintain (T131)
  if (url.pathname === '/api/integrations/efris/stock-maintain' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const operationType: '101' | '102' = body.operationType === '102' ? '102' : '101';
    const items: any[] = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return jsonResponse({ ok: false, error: 'Add at least one product for stock adjustment.' }, 400, corsHeaders);
    }

    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded || loaded.row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    // Prevent URA error 682: service products cannot operate inventory
    for (const it of items) {
      const lookupKey = String(it.productId || it.goodsCode || it.sku || '').trim();
      if (!lookupKey) continue;
      const mapped: any = await db
        .prepare(
          `SELECT product_name, is_service FROM efris_product_mappings
           WHERE user_email = ? AND (product_id = ? OR ura_goods_code = ? OR sku = ?) LIMIT 1`
        )
        .bind(userEmail, lookupKey, lookupKey, lookupKey)
        .first()
        .catch(() => null);
      if (it.isService === true || Number(mapped?.is_service) === 1) {
        return jsonResponse(
          {
            ok: false,
            error: `"${mapped?.product_name || lookupKey}" is classified as a service and cannot maintain inventory stock (URA error 682).`,
          },
          400,
          corsHeaders
        );
      }
    }

    // Validate T131 rules from URA v24.0.1
    const stockInType = body.stockInType as '101' | '102' | '103' | '104' | undefined;
    const adjustType = String(body.adjustType || '').trim();
    const remarks = String(body.remarks || '').trim();
    if (operationType === '101') {
      if (!stockInType || !['101', '102', '103', '104'].includes(stockInType)) {
        return jsonResponse({ ok: false, error: 'Select a valid Stock-In type (101-104).' }, 400, corsHeaders);
      }
      if (stockInType === '103' && !String(body.productionBatchNo || '').trim()) {
        return jsonResponse(
          { ok: false, error: 'Production batch number is required for Manufacture/Assembling (103).' },
          400,
          corsHeaders
        );
      }
      if (stockInType !== '103' && !String(body.supplierName || '').trim()) {
        return jsonResponse({ ok: false, error: 'Supplier name is required for Stock-In.' }, 400, corsHeaders);
      }
    } else {
      if (!adjustType) {
        return jsonResponse({ ok: false, error: 'Select a Stock Reduction reason (adjustType).' }, 400, corsHeaders);
      }
      if (adjustType.includes('104') && !remarks) {
        return jsonResponse(
          { ok: false, error: 'Remarks are required when reduction reason is Others (104).' },
          400,
          corsHeaders
        );
      }
    }

    const payload = buildT131StockPayload({
      operationType,
      supplierTin: operationType === '101' && stockInType !== '103' ? String(body.supplierTin || '').trim() : '',
      supplierName: operationType === '101' && stockInType !== '103' ? String(body.supplierName || '').trim() : '',
      stockInType: operationType === '101' ? stockInType : undefined,
      adjustType: operationType === '102' ? adjustType : undefined,
      productionBatchNo: stockInType === '103' ? String(body.productionBatchNo || '').trim() : '',
      productionDate: stockInType === '103' ? String(body.productionDate || formatEfrisEatDate()) : '',
      branchId: loaded.clientConfig.branchId || '',
      remarks,
      stockInDate: String(body.stockInDate || formatEfrisEatDate()),
      invoiceNo: String(body.invoiceNo || '').trim(),
      items: items.map((it) => ({
        commodityGoodsId: it.uraGoodsId ? String(it.uraGoodsId) : undefined,
        goodsCode: String(it.goodsCode || it.sku || '').trim(),
        measureUnit: String(it.measureUnitCode || it.measureUnit || '101'),
        quantity: Math.abs(Number(it.quantity || 0)),
        unitPrice: Math.max(0, Number(it.unitPrice || 0)),
        remarks: String(it.remarks || remarks || '').trim(),
      })),
    });

    try {
      const t131 = await callEfrisInterface<any[]>(loaded.clientConfig, 'T131', payload, {
        db,
        userEmail,
        validateUrl: assertSafeEfrisUrl,
      });
      const failedItems = Array.isArray(t131.data)
        ? t131.data.filter((x: any) => x?.returnCode && x.returnCode !== '00')
        : [];
      const ok = t131.ok && failedItems.length === 0;

      if (ok) {
        const nowIso = new Date().toISOString();
        for (const it of items) {
          const delta = operationType === '101' ? Math.abs(Number(it.quantity || 0)) : -Math.abs(Number(it.quantity || 0));
          const key = String(it.productId || it.goodsCode || '');
          if (key) {
            await db
              .prepare(
                `UPDATE efris_product_mappings
                 SET stock_qty = MAX(0, COALESCE(stock_qty, 0) + ?), updated_at = ?
                 WHERE user_email = ? AND (product_id = ? OR ura_goods_code = ? OR sku = ?)`
              )
              .bind(delta, nowIso, userEmail, key, key, key)
              .run()
              .catch(() => {});
          }
        }
      }

      return jsonResponse(
        {
          ok,
          failedItems,
          returnCode: t131.returnCode,
          message: ok
            ? `Stock ${operationType === '101' ? 'increased' : 'reduced'} on URA EFRIS (${items.length} item(s)).`
            : failedItems.length > 0
            ? `[${failedItems[0].returnCode}] ${failedItems[0].returnMessage || 'Stock update rejected.'}`
            : `[${t131.returnCode}] ${t131.returnMessage}`,
        },
        ok ? 200 : 502,
        corsHeaders
      );
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || 'Stock maintain request failed.' }, 502, corsHeaders);
    }
  }

  // 6g. POST /api/integrations/efris/issue-invoice (T109)
  if (url.pathname === '/api/integrations/efris/issue-invoice' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const rawItems: EfrisInvoiceItemInput[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return jsonResponse({ ok: false, error: 'Invoice must contain at least one item.' }, 400, corsHeaders);
    }

    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded || loaded.row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    const buyerType: '0' | '1' | '2' | '3' =
      body.buyerType === '0' || body.buyerType === '2' || body.buyerType === '3'
        ? body.buyerType
        : '1';
    if ((buyerType === '0' || buyerType === '3') && !String(body.buyerTin || '').trim()) {
      return jsonResponse(
        { ok: false, error: 'Buyer TIN is mandatory for B2B and B2G invoices (URA error 2246/3082).' },
        400,
        corsHeaders
      );
    }

    const referenceNo =
      String(body.referenceNo || '').trim().slice(0, 50) ||
      `BRV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // Idempotency check: prevent duplicate fiscalization of the same referenceNo
    const existingInv: any = await db
      .prepare(`SELECT * FROM efris_invoices WHERE user_email = ? AND reference_no = ? LIMIT 1`)
      .bind(userEmail, referenceNo)
      .first()
      .catch(() => null);
    if (existingInv && existingInv.status === 'fiscalized' && existingInv.invoice_no) {
      return jsonResponse(
        { ok: true, duplicate: true, invoice: mapInvoiceRow(existingInv), message: 'Invoice already fiscalized.' },
        200,
        corsHeaders
      );
    }

    const currency = String(body.currency || 'UGX').trim().toUpperCase().slice(0, 10) || 'UGX';
    const paymentMode = String(body.paymentMode || '102').trim() || '102';
    const remarks = String(body.remarks || 'Issued via Briivu').trim().slice(0, 500);
    const invoiceIndustryCode = String(body.invoiceIndustryCode || '101').trim() || '101';
    const isExportInvoice = invoiceIndustryCode === '102';
    const deliveryTermsCode = String(body.deliveryTermsCode || '').trim().toUpperCase();

    // Validate URA EFRIS v24.0.1 Export invoice requirements (errors 2834, 3155-3187)
    if (isExportInvoice) {
      if (!String(body.buyerLegalName || '').trim()) {
        return jsonResponse(
          { ok: false, error: 'Buyer legal name is mandatory for Export invoices (URA error 2834).' },
          400,
          corsHeaders
        );
      }
      if (!deliveryTermsCode) {
        return jsonResponse(
          { ok: false, error: 'Select delivery terms (Incoterms, e.g. CIF, FOB) for Export invoices (URA error 3156).' },
          400,
          corsHeaders
        );
      }
      if (deliveryTermsCode.length > 3 || !isValidDeliveryTermsCode(deliveryTermsCode)) {
        return jsonResponse(
          { ok: false, error: `Invalid delivery terms "${deliveryTermsCode}" (URA error 3157).` },
          400,
          corsHeaders
        );
      }

      const dictCacheKey = `efris_dict:${userEmail}:${loaded.clientConfig.environment}`;
      const cachedDict = await readEfrisCache<EfrisDictionaryData>(db, dictCacheKey);
      const livePieceCodes = new Set<string>(
        [...(cachedDict?.customsPieceUnits || []), ...(cachedDict?.customsPackUnits || [])]
          .map((u) => String(u.code || '').trim().toUpperCase())
          .filter(Boolean)
      );
      const liveRateUnitCodes = new Set<string>(
        (cachedDict?.units || []).map((u) => String(u.code || '').trim().toUpperCase()).filter(Boolean)
      );

      for (const it of rawItems) {
        const w = Number(it.totalWeight);
        if (!Number.isFinite(w) || w <= 0) {
          return jsonResponse(
            { ok: false, error: `Total weight (KGM) > 0 is mandatory for export line "${it.item}" (URA errors 3158/3178/3179).` },
            400,
            corsHeaders
          );
        }
        const pq = Number(it.pieceQty);
        if (!Number.isFinite(pq) || pq <= 0) {
          return jsonResponse(
            { ok: false, error: `Piece quantity > 0 is mandatory for export line "${it.item}" (URA errors 3172/3183/3184).` },
            400,
            corsHeaders
          );
        }
        const pieceErr = validateT109ExportPieceUnit(
          String(it.pieceMeasureUnit || ''),
          livePieceCodes,
          liveRateUnitCodes
        );
        if (pieceErr) {
          return jsonResponse(
            { ok: false, error: `${pieceErr} (Line "${it.item}")` },
            400,
            corsHeaders
          );
        }
      }
    }

    const t109Payload = buildT109InvoicePayload({
      config: loaded.clientConfig,
      referenceNo,
      currency,
      buyerType,
      buyerTin: String(body.buyerTin || '').trim(),
      buyerNinBrn: String(body.buyerNinBrn || '').trim(),
      buyerPassportNum: String(body.buyerPassportNum || '').trim(),
      buyerLegalName: String(body.buyerLegalName || '').trim(),
      buyerBusinessName: String(body.buyerBusinessName || body.buyerLegalName || '').trim(),
      buyerAddress: String(body.buyerAddress || '').trim(),
      buyerEmail: String(body.buyerEmail || '').trim(),
      buyerMobilePhone: String(body.buyerMobilePhone || '').trim(),
      buyerCitizenship: String(body.buyerCitizenship || '').trim(),
      invoiceIndustryCode,
      deliveryTermsCode: isExportInvoice ? deliveryTermsCode : undefined,
      paymentMode,
      remarks,
      operator: String(body.operator || loaded.clientConfig.operatorName || 'Admin').trim(),
      items: rawItems.map((it) => ({
        item: String(it.item || '').trim(),
        itemCode: String(it.itemCode || it.productId || '').trim(),
        qty: Math.max(0.0001, Number(it.qty || 1)),
        unitOfMeasure: String(it.unitOfMeasure || '101'),
        unitPrice: Math.max(0, Number(it.unitPrice || 0)),
        taxCategory: mapClientTaxCategory(it.taxCategory),
        goodsCategoryId: String(it.goodsCategoryId || '50202300'),
        goodsCategoryName: it.goodsCategoryName || '',
        discountAmount: it.discountAmount ? Number(it.discountAmount) : undefined,
        deemedExemptCode: it.deemedExemptCode,
        vatProjectId: it.vatProjectId,
        vatProjectName: it.vatProjectName,
        exciseFlag: isExportInvoice ? '2' : it.exciseFlag,
        exciseDutyCode: isExportInvoice ? undefined : it.exciseDutyCode,
        exciseDutyName: isExportInvoice ? undefined : it.exciseDutyName,
        exciseRate: isExportInvoice ? undefined : it.exciseRate,
        exciseRule: isExportInvoice ? undefined : it.exciseRule,
        exciseTax: isExportInvoice ? undefined : it.exciseTax,
        totalWeight: isExportInvoice ? Number(it.totalWeight || 0) : undefined,
        pieceQty: isExportInvoice ? Number(it.pieceQty || 0) : undefined,
        pieceMeasureUnit: isExportInvoice ? String(it.pieceMeasureUnit || '').trim().toUpperCase() : undefined,
        hsCode: it.hsCode ? String(it.hsCode).trim() : undefined,
        hsName: it.hsName ? String(it.hsName).trim() : undefined,
      })),
    });

    const summaryObj = (t109Payload.summary as Record<string, unknown>) || {};
    const basicObj = (t109Payload.basicInformation as Record<string, unknown>) || {};
    const nowIso = new Date().toISOString();
    const recordId = existingInv?.id || `efinv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    let t109Res;
    try {
      t109Res = await callEfrisInterface<any>(loaded.clientConfig, 'T109', t109Payload, {
        db,
        userEmail,
        validateUrl: assertSafeEfrisUrl,
      });
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || 'URA EFRIS T109 failed.' }, 502, corsHeaders);
    }

    const respBasic = t109Res.data?.basicInformation || {};
    const respSummary = t109Res.data?.summary || {};
    const invoiceId = respBasic.invoiceId ? String(respBasic.invoiceId) : undefined;
    const invoiceNo = respBasic.invoiceNo ? String(respBasic.invoiceNo) : undefined;
    const antifakeCode = respBasic.antifakeCode ? String(respBasic.antifakeCode) : undefined;
    const qrCode = respSummary.qrCode ? String(respSummary.qrCode) : undefined;
    const ok = t109Res.ok && Boolean(invoiceNo);
    const errorMessage = ok ? undefined : `[${t109Res.returnCode}] ${t109Res.returnMessage}`;

    const invoiceRecord: EfrisInvoiceRecord = {
      id: recordId,
      referenceNo,
      invoiceId,
      invoiceNo,
      antifakeCode,
      qrCode,
      invoiceKind: basicObj.invoiceKind === '2' ? '2' : '1',
      invoiceType: '1',
      invoiceIndustryCode,
      deliveryTermsCode: isExportInvoice ? deliveryTermsCode : undefined,
      buyerType,
      buyerTin: String(body.buyerTin || '').trim() || undefined,
      buyerNinBrn: String(body.buyerNinBrn || '').trim() || undefined,
      buyerLegalName: String(body.buyerLegalName || (buyerType === '1' ? 'Walk-in Customer' : '')).trim() || undefined,
      buyerBusinessName: String(body.buyerBusinessName || '').trim() || undefined,
      buyerEmail: String(body.buyerEmail || '').trim() || undefined,
      buyerMobilePhone: String(body.buyerMobilePhone || '').trim() || undefined,
      buyerAddress: String(body.buyerAddress || '').trim() || undefined,
      currency,
      paymentMode,
      netAmount: Number(summaryObj.netAmount || 0),
      taxAmount: Number(summaryObj.taxAmount || 0),
      grossAmount: Number(summaryObj.grossAmount || 0),
      issuedAt: String(basicObj.issuedDate || formatEfrisEatTimestamp()),
      status: ok ? 'fiscalized' : 'error',
      items: rawItems.map((it, idx) => ({
        ...it,
        orderNumber: String(idx),
        qty: Number(it.qty || 1),
        unitPrice: Number(it.unitPrice || 0),
      })),
      remarks,
      errorMessage,
      createdAt: existingInv?.created_at || nowIso,
      updatedAt: nowIso,
    };

    await db
      .prepare(
        `INSERT INTO efris_invoices
          (id, user_email, reference_no, invoice_id, invoice_no, antifake_code, qr_code, invoice_kind, invoice_type, buyer_type, buyer_tin, buyer_nin_brn, buyer_legal_name, buyer_business_name, buyer_email, buyer_mobile_phone, buyer_address, currency, payment_mode, net_amount, tax_amount, gross_amount, issued_at, status, items_json, remarks, error_message, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_email, reference_no) DO UPDATE SET
           invoice_id = excluded.invoice_id,
           invoice_no = excluded.invoice_no,
           antifake_code = excluded.antifake_code,
           qr_code = excluded.qr_code,
           net_amount = excluded.net_amount,
           tax_amount = excluded.tax_amount,
           gross_amount = excluded.gross_amount,
           status = excluded.status,
           error_message = excluded.error_message,
           updated_at = excluded.updated_at`
      )
      .bind(
        invoiceRecord.id,
        userEmail,
        invoiceRecord.referenceNo,
        invoiceRecord.invoiceId || null,
        invoiceRecord.invoiceNo || null,
        invoiceRecord.antifakeCode || null,
        invoiceRecord.qrCode || null,
        invoiceRecord.invoiceKind,
        invoiceRecord.invoiceType,
        invoiceRecord.buyerType,
        invoiceRecord.buyerTin || null,
        invoiceRecord.buyerNinBrn || null,
        invoiceRecord.buyerLegalName || null,
        invoiceRecord.buyerBusinessName || null,
        invoiceRecord.buyerEmail || null,
        invoiceRecord.buyerMobilePhone || null,
        invoiceRecord.buyerAddress || null,
        invoiceRecord.currency,
        invoiceRecord.paymentMode,
        invoiceRecord.netAmount,
        invoiceRecord.taxAmount,
        invoiceRecord.grossAmount,
        invoiceRecord.issuedAt,
        invoiceRecord.status,
        JSON.stringify(invoiceRecord.items),
        invoiceRecord.remarks || null,
        invoiceRecord.errorMessage || null,
        invoiceRecord.createdAt,
        nowIso
      )
      .run();

    // Decrement tracked EFRIS stock locally on success
    if (ok) {
      for (const it of rawItems) {
        const key = String(it.productId || it.itemCode || '');
        if (key) {
          await db
            .prepare(
              `UPDATE efris_product_mappings
               SET stock_qty = CASE WHEN stock_qty IS NOT NULL THEN MAX(0, stock_qty - ?) ELSE NULL END, updated_at = ?
               WHERE user_email = ? AND (product_id = ? OR ura_goods_code = ? OR sku = ?)`
            )
            .bind(Math.abs(Number(it.qty || 1)), nowIso, userEmail, key, key, key)
            .run()
            .catch(() => {});
        }
      }
    }

    return jsonResponse(
      {
        ok,
        invoice: invoiceRecord,
        message: ok
          ? `Fiscalized! FDN: ${invoiceNo}`
          : errorMessage || 'Invoice fiscalization rejected by URA.',
      },
      ok ? 200 : 502,
      corsHeaders
    );
  }

  // 6h. GET /api/integrations/efris/invoices
  if (url.pathname === '/api/integrations/efris/invoices' && request.method === 'GET') {
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get('limit') || 50)));
    const rows: any = await db
      .prepare(`SELECT * FROM efris_invoices WHERE user_email = ? ORDER BY created_at DESC LIMIT ?`)
      .bind(userEmail, limit)
      .all();
    return jsonResponse(
      { ok: true, invoices: (rows?.results || []).map(mapInvoiceRow) },
      200,
      corsHeaders
    );
  }

  // 6i. POST /api/integrations/efris/query-ura-invoices (T106 / T108)
  if (url.pathname === '/api/integrations/efris/query-ura-invoices' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded || loaded.row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    try {
      const fdn = String(body.invoiceNo || '').trim();
      if (fdn && body.detail === true) {
        const t108 = await callEfrisInterface<any>(
          loaded.clientConfig,
          'T108',
          { invoiceNo: fdn },
          { db, userEmail, validateUrl: assertSafeEfrisUrl }
        );
        return jsonResponse(
          {
            ok: t108.ok,
            detail: t108.data,
            message: t108.ok ? 'Loaded fiscal document details.' : `[${t108.returnCode}] ${t108.returnMessage}`,
          },
          t108.ok ? 200 : 502,
          corsHeaders
        );
      }

      const t106 = await callEfrisInterface<any>(
        loaded.clientConfig,
        'T106',
        {
          invoiceNo: fdn,
          buyerTin: String(body.buyerTin || '').trim(),
          buyerLegalName: String(body.buyerLegalName || '').trim(),
          invoiceType: String(body.invoiceType || '').trim(),
          invoiceKind: String(body.invoiceKind || (loaded.clientConfig.vatRegistered === false ? '2' : '1')),
          startDate: String(body.startDate || '').trim(),
          endDate: String(body.endDate || '').trim(),
          pageNo: String(Math.max(1, Number(body.pageNo || 1))),
          pageSize: String(Math.min(50, Math.max(1, Number(body.pageSize || 20)))),
          queryType: '1',
        },
        { db, userEmail, validateUrl: assertSafeEfrisUrl }
      );
      return jsonResponse(
        {
          ok: t106.ok,
          records: Array.isArray(t106.data?.records) ? t106.data.records : [],
          page: t106.data?.page || null,
          message: t106.ok ? 'Fetched live URA fiscal records.' : `[${t106.returnCode}] ${t106.returnMessage}`,
        },
        t106.ok ? 200 : 502,
        corsHeaders
      );
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || 'URA query failed.' }, 502, corsHeaders);
    }
  }

  // 6j. POST /api/integrations/efris/credit-note (apply T110, status T111/T112/T108, cancel T114, void T120)
  if (url.pathname === '/api/integrations/efris/credit-note' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const action = String(body.action || 'apply').trim();
    const invoiceRecordId = String(body.invoiceRecordId || '').trim();

    const loaded = await loadUserEfrisConnection(db, userEmail);
    if (!loaded || loaded.row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    const invRow: any = invoiceRecordId
      ? await db
          .prepare(`SELECT * FROM efris_invoices WHERE user_email = ? AND id = ? LIMIT 1`)
          .bind(userEmail, invoiceRecordId)
          .first()
      : body.oriInvoiceNo
      ? await db
          .prepare(`SELECT * FROM efris_invoices WHERE user_email = ? AND invoice_no = ? LIMIT 1`)
          .bind(userEmail, String(body.oriInvoiceNo).trim())
          .first()
      : null;

    if (!invRow) {
      return jsonResponse({ ok: false, error: 'Original fiscalized invoice not found.' }, 404, corsHeaders);
    }
    const inv = mapInvoiceRow(invRow);
    const nowIso = new Date().toISOString();

    try {
      if (action === 'apply') {
        if (!inv.invoiceId || !inv.invoiceNo) {
          return jsonResponse({ ok: false, error: 'Original invoice is missing URA invoiceId/FDN.' }, 400, corsHeaders);
        }
        const reasonCode = (['101', '102', '103', '104', '105'].includes(String(body.reasonCode))
          ? String(body.reasonCode)
          : '101') as '101' | '102' | '103' | '104' | '105';
        const reason = String(body.reason || '').trim();
        if (reasonCode === '105' && !reason) {
          return jsonResponse({ ok: false, error: 'Please specify a reason for code 105 (Others).' }, 400, corsHeaders);
        }

        const t110Items = inv.items.map((it, idx) => {
          const qty = Math.max(0.0001, Number(it.qty || 1));
          const unitPrice = Math.max(0, Number(it.unitPrice || 0));
          const lineTotal = truncate2(qty * unitPrice);
          const isZero = it.taxCategory === 'ZERO_RATED';
          const isExempt = it.taxCategory === 'EXEMPT';
          const isDeemed = it.taxCategory === 'DEEMED';
          const rateNum = isZero || isExempt || inv.invoiceKind === '2' ? 0 : 0.18;
          const taxAmt = rateNum > 0 ? round2(lineTotal - lineTotal / (1 + rateNum)) : 0;
          return {
            item: isDeemed ? `${it.item} (Deemed)` : it.item,
            itemCode: it.itemCode,
            qty,
            unitOfMeasure: it.unitOfMeasure || '101',
            unitPrice,
            total: lineTotal,
            taxRate: isExempt ? '-' : rateNum > 0 ? '0.18' : '0',
            tax: taxAmt,
            orderNumber: it.orderNumber ?? String(idx),
            deemedFlag: (isDeemed ? '1' : '2') as '1' | '2',
            exciseFlag: (it.exciseFlag === '1' ? '1' : '2') as '1' | '2',
            goodsCategoryId: it.goodsCategoryId || '50202300',
            goodsCategoryName: it.goodsCategoryName || '',
            taxCategoryCode: isExempt ? '03' : isZero ? '02' : isDeemed ? '04' : '01',
            taxCategory: isExempt ? 'Exempt' : isZero ? 'Zero' : isDeemed ? 'Deemed' : 'Standard',
          };
        });

        const payload = buildT110CreditNotePayload({
          config: loaded.clientConfig,
          oriInvoiceId: inv.invoiceId,
          oriInvoiceNo: inv.invoiceNo,
          reasonCode,
          reason,
          currency: inv.currency,
          sellersReferenceNo: `CN-${inv.referenceNo}`.slice(0, 50),
          remarks: String(body.remarks || reason || 'Credit note via Briivu'),
          buyerDetails: {
            buyerType: inv.buyerType,
            buyerTin: inv.buyerTin,
            buyerNinBrn: inv.buyerNinBrn,
            buyerLegalName: inv.buyerLegalName,
            buyerBusinessName: inv.buyerBusinessName,
            buyerAddress: inv.buyerAddress,
            buyerEmail: inv.buyerEmail,
            buyerMobilePhone: inv.buyerMobilePhone,
          },
          items: t110Items,
        });

        const t110 = await callEfrisInterface<{ referenceNo?: string }>(loaded.clientConfig, 'T110', payload, {
          db,
          userEmail,
          validateUrl: assertSafeEfrisUrl,
        });
        if (!t110.ok || !t110.data?.referenceNo) {
          return jsonResponse(
            { ok: false, error: `[${t110.returnCode}] ${t110.returnMessage || 'Credit note rejected.'}` },
            502,
            corsHeaders
          );
        }

        const refNo = String(t110.data.referenceNo);
        const nextStatus = inv.buyerType === '1' ? 'credited' : 'credit_pending';
        await db
          .prepare(
            `UPDATE efris_invoices
             SET status = ?, credit_note_ref_no = ?, credit_note_status = ?, updated_at = ?
             WHERE id = ? AND user_email = ?`
          )
          .bind(nextStatus, refNo, inv.buyerType === '1' ? '101' : '102', nowIso, inv.id, userEmail)
          .run();

        const updatedInv: EfrisInvoiceRecord = {
          ...inv,
          status: nextStatus,
          creditNoteRefNo: refNo,
          creditNoteStatus: inv.buyerType === '1' ? '101' : '102',
          updatedAt: nowIso,
        };
        return jsonResponse(
          {
            ok: true,
            invoice: updatedInv,
            referenceNo: refNo,
            message:
              inv.buyerType === '1'
                ? `B2C Credit Note submitted (Ref: ${refNo}). Poll status to fetch CNN.`
                : `B2B/B2G Credit Note application submitted (Ref: ${refNo}). Awaiting URA approval.`,
          },
          200,
          corsHeaders
        );
      }

      if (action === 'status') {
        const refNo = String(body.referenceNo || inv.creditNoteRefNo || '').trim();
        if (!refNo && !inv.invoiceNo) {
          return jsonResponse({ ok: false, error: 'Missing credit note reference number.' }, 400, corsHeaders);
        }
        const t111 = await callEfrisInterface<any>(
          loaded.clientConfig,
          'T111',
          {
            referenceNo: refNo,
            oriInvoiceNo: inv.invoiceNo || '',
            queryType: '1',
            pageNo: '1',
            pageSize: '10',
          },
          { db, userEmail, validateUrl: assertSafeEfrisUrl }
        );
        if (!t111.ok) {
          return jsonResponse(
            { ok: false, error: `[${t111.returnCode}] ${t111.returnMessage}` },
            502,
            corsHeaders
          );
        }
        const rec = Array.isArray(t111.data?.records) ? t111.data.records[0] : null;
        if (!rec) {
          return jsonResponse({ ok: true, invoice: inv, message: 'No credit note record found yet on URA.' }, 200, corsHeaders);
        }

        const approveStatus = String(rec.approveStatus || '');
        const appId = rec.id ? String(rec.id) : inv.creditNoteId;
        let refundInvoiceNo = rec.invoiceNo ? String(rec.invoiceNo) : inv.creditNoteNo;

        if (approveStatus === '101' && appId && !refundInvoiceNo) {
          const t112 = await callEfrisInterface<any>(
            loaded.clientConfig,
            'T112',
            { id: appId },
            { db, userEmail, validateUrl: assertSafeEfrisUrl }
          );
          if (t112.ok && t112.data?.refundInvoiceNo) {
            refundInvoiceNo = String(t112.data.refundInvoiceNo);
          }
        }

        let detailQr: string | undefined;
        if (approveStatus === '101' && refundInvoiceNo) {
          const t108 = await callEfrisInterface<any>(
            loaded.clientConfig,
            'T108',
            { invoiceNo: refundInvoiceNo },
            { db, userEmail, validateUrl: assertSafeEfrisUrl }
          ).catch(() => null);
          if (t108?.ok && t108.data?.summary?.qrCode) {
            detailQr = String(t108.data.summary.qrCode);
          }
        }

        const nextStatus: EfrisInvoiceRecord['status'] =
          approveStatus === '101'
            ? 'credited'
            : approveStatus === '103' || approveStatus === '104'
            ? 'fiscalized'
            : 'credit_pending';

        await db
          .prepare(
            `UPDATE efris_invoices
             SET status = ?, credit_note_id = ?, credit_note_no = ?, credit_note_status = ?, updated_at = ?
             WHERE id = ? AND user_email = ?`
          )
          .bind(nextStatus, appId || null, refundInvoiceNo || null, approveStatus, nowIso, inv.id, userEmail)
          .run();

        const statusLabel =
          approveStatus === '101'
            ? `Approved${refundInvoiceNo ? ` (CNN: ${refundInvoiceNo})` : ''}`
            : approveStatus === '102'
            ? 'Submitted (pending URA review)'
            : approveStatus === '103'
            ? 'Rejected'
            : approveStatus === '104'
            ? 'Voided'
            : approveStatus;

        return jsonResponse(
          {
            ok: true,
            invoice: {
              ...inv,
              status: nextStatus,
              creditNoteId: appId,
              creditNoteNo: refundInvoiceNo,
              creditNoteStatus: approveStatus,
              updatedAt: nowIso,
            },
            creditNoteQrCode: detailQr,
            message: `Credit note status: ${statusLabel}`,
          },
          200,
          corsHeaders
        );
      }

      if (action === 'cancel') {
        if (!inv.invoiceId || !inv.creditNoteNo) {
          return jsonResponse(
            { ok: false, error: 'Credit note must be approved with a CNN before cancelling (T114).' },
            400,
            corsHeaders
          );
        }
        const reasonCode = ['101', '102', '103'].includes(String(body.reasonCode))
          ? String(body.reasonCode)
          : '101';
        const t114 = await callEfrisInterface<any>(
          loaded.clientConfig,
          'T114',
          {
            oriInvoiceId: inv.invoiceId,
            invoiceNo: inv.creditNoteNo,
            invoiceApplyCategoryCode: '104',
            reasonCode,
            reason: String(body.reason || 'Credit note cancelled via Briivu').slice(0, 1024),
          },
          { db, userEmail, validateUrl: assertSafeEfrisUrl }
        );
        if (!t114.ok) {
          return jsonResponse(
            { ok: false, error: `[${t114.returnCode}] ${t114.returnMessage}` },
            502,
            corsHeaders
          );
        }
        await db
          .prepare(
            `UPDATE efris_invoices SET status = 'fiscalized', credit_note_status = '104', updated_at = ? WHERE id = ? AND user_email = ?`
          )
          .bind(nowIso, inv.id, userEmail)
          .run();
        return jsonResponse(
          {
            ok: true,
            invoice: { ...inv, status: 'fiscalized', creditNoteStatus: '104', updatedAt: nowIso },
            message: 'Approved credit note cancelled on URA EFRIS.',
          },
          200,
          corsHeaders
        );
      }

      if (action === 'void') {
        const businessKey = String(body.businessKey || inv.creditNoteId || '').trim();
        const referenceNo = String(body.referenceNo || inv.creditNoteRefNo || '').trim();
        if (!businessKey || !referenceNo) {
          return jsonResponse(
            { ok: false, error: 'Poll status first so URA application ID (businessKey) is available to void (T120).' },
            400,
            corsHeaders
          );
        }
        const t120 = await callEfrisInterface<any>(
          loaded.clientConfig,
          'T120',
          { businessKey, referenceNo },
          { db, userEmail, validateUrl: assertSafeEfrisUrl }
        );
        if (!t120.ok) {
          return jsonResponse(
            { ok: false, error: `[${t120.returnCode}] ${t120.returnMessage}` },
            502,
            corsHeaders
          );
        }
        await db
          .prepare(
            `UPDATE efris_invoices SET status = 'fiscalized', credit_note_status = '104', updated_at = ? WHERE id = ? AND user_email = ?`
          )
          .bind(nowIso, inv.id, userEmail)
          .run();
        return jsonResponse(
          {
            ok: true,
            invoice: { ...inv, status: 'fiscalized', creditNoteStatus: '104', updatedAt: nowIso },
            message: 'Pending credit note application voided on URA EFRIS.',
          },
          200,
          corsHeaders
        );
      }

      return jsonResponse({ ok: false, error: `Unsupported credit note action: ${action}` }, 400, corsHeaders);
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || 'Credit note request failed.' }, 502, corsHeaders);
    }
  }

  // 7. GET /api/integrations/social/oauth/url
  if (url.pathname === '/api/integrations/social/oauth/url' && request.method === 'GET') {
    const platform = String(url.searchParams.get('platform') || '').trim() as SocialPlatformId;
    if (!VALID_SOCIAL_PLATFORMS.has(platform) || platform === 'telegram') {
      return jsonResponse({ ok: false, error: 'OAuth popup is not used for this platform. Use the direct form below.' }, 400, corsHeaders);
    }

    const reqOrigin = request.headers.get('Origin') || '';
    const openerOrigin = isAllowedOpenerOrigin(reqOrigin, env, url.origin) ? reqOrigin : '';
    const state = generateSecureToken(24);
    const nonce = generateSecureToken(24);
    const nonceHash = await sha256Hex(nonce);

    const launchToken = generateSecureToken(24);
    const launchHash = await sha256Hex(launchToken);
    const launchBase =
      platform === 'bluesky'
        ? getAtprotoClientOrigin(env.APP_URL || url.origin)
        : normalizeIntegrationsOrigin(env.APP_URL) ||
          normalizeIntegrationsOrigin(url.origin) ||
          DEFAULT_WORKER_ORIGIN;
    const launchUrl = `${launchBase}/api/integrations/oauth/launch?state=${encodeURIComponent(state)}&t=${encodeURIComponent(launchToken)}`;

    if (platform === 'bluesky') {
      const identifier = String(url.searchParams.get('identifier') || '').trim();
      try {
        const atStart = await startAtprotoOAuth({
          db,
          appUrl: env.APP_URL || url.origin,
          userEmail,
          identifier,
          openerOrigin: openerOrigin || undefined,
          state,
          nonceHash,
        });
        if (!atStart.ok || !atStart.authUrl) {
          return jsonResponse(
            { ok: false, error: atStart.error || 'Could not start Bluesky AT Protocol OAuth.' },
            400,
            corsHeaders
          );
        }
        await db
          .prepare(`UPDATE oauth_pending_states SET launch_hash = ?, provider_auth_url = ? WHERE state = ?`)
          .bind(launchHash, atStart.authUrl, state)
          .run();
        return jsonResponse(
          { ok: true, authUrl: launchUrl, directAuthUrl: atStart.authUrl, redirectUri: atStart.redirectUri },
          200,
          corsHeaders,
          {
            'Set-Cookie': `oauth_state_nonce=${encodeURIComponent(nonce)}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=None`,
          }
        );
      } catch (err: any) {
        return jsonResponse(
          { ok: false, error: String(err?.message || 'Failed to discover AT Protocol server.') },
          400,
          corsHeaders
        );
      }
    }

    const redirectUri = getProviderRedirectUri(platform, env, url);

    let authUrl = '';
    let oauthMetaJson: string | null = null;
    if (platform === 'facebook' || platform === 'instagram' || platform === 'whatsapp') {
      const igDirect = platform === 'instagram' ? getInstagramLoginCredentials(env) : null;
      if (platform === 'instagram' && igDirect?.appId && igDirect?.appSecret) {
        // Official Instagram API with Instagram Login (no Facebook account/Page required)
        const u = new URL('https://www.instagram.com/oauth/authorize');
        u.searchParams.set('enable_fb_login', '0');
        u.searchParams.set('force_authentication', '1');
        u.searchParams.set('client_id', igDirect.appId);
        u.searchParams.set('redirect_uri', redirectUri);
        u.searchParams.set('response_type', 'code');
        u.searchParams.set('scope', 'instagram_business_basic,instagram_business_content_publish');
        u.searchParams.set('state', state);
        authUrl = u.toString();
        oauthMetaJson = JSON.stringify({ flow: 'instagram_login' });
      } else {
        const { appId, instagramConfigId } = getMetaCredentials(env);
        if (!appId) {
          return jsonResponse(
            { ok: false, error: 'META_APP_ID is not configured on the Cloudflare Worker yet. Add META_APP_ID and META_APP_SECRET in Cloudflare settings or use Direct Token connect.' },
            400,
            corsHeaders
          );
        }
        if (platform === 'instagram' && instagramConfigId) {
          // Meta Instagram API with Unified Login (Instagram Login Compatible — no Facebook Page required)
          const u = new URL('https://www.facebook.com/dialog/oauth');
          u.searchParams.set('client_id', appId);
          u.searchParams.set('config_id', instagramConfigId);
          u.searchParams.set('display', 'page');
          u.searchParams.set('extras', JSON.stringify({ setup: { channel: 'IG_API_ONBOARDING' } }));
          u.searchParams.set('override_default_response_type', 'true');
          u.searchParams.set('redirect_uri', redirectUri);
          u.searchParams.set('response_type', 'code');
          u.searchParams.set('state', state);
          u.searchParams.set('prompt', 'login');
          authUrl = u.toString();
        } else {
          const scopes =
            platform === 'whatsapp'
              ? 'business_management,whatsapp_business_management,whatsapp_business_messaging'
              : 'pages_manage_posts,pages_read_engagement,pages_show_list';
          const u = new URL('https://www.facebook.com/v21.0/dialog/oauth');
          u.searchParams.set('client_id', appId);
          u.searchParams.set('redirect_uri', redirectUri);
          u.searchParams.set('state', state);
          u.searchParams.set('scope', scopes);
          u.searchParams.set('response_type', 'code');
          u.searchParams.set('display', 'page');
          authUrl = u.toString();
        }
      }
    } else if (platform === 'threads') {
      const { appId } = getThreadsCredentials(env);
      if (!appId) {
        return jsonResponse(
          { ok: false, error: 'THREADS_APP_ID / META_APP_ID is not configured on the Cloudflare Worker yet. Add it in Cloudflare settings or use Direct Token connect.' },
          400,
          corsHeaders
        );
      }
      const u = new URL('https://threads.net/oauth/authorize');
      u.searchParams.set('client_id', appId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', 'threads_basic,threads_content_publish');
      u.searchParams.set('response_type', 'code');
      authUrl = u.toString();
    } else if (platform === 'tiktok') {
      const { clientKey, appId } = getTikTokCredentials(env);
      const keyErr = validateTikTokClientKey(clientKey, appId);
      if (keyErr) {
        return jsonResponse({ ok: false, error: keyErr }, 400, corsHeaders);
      }
      const u = new URL('https://www.tiktok.com/v2/auth/authorize/');
      u.searchParams.set('client_key', clientKey);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', 'user.info.basic,user.info.stats,video.publish');
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('disable_auto_auth', '1');
      authUrl = u.toString();
    } else if (platform === 'youtube') {
      const clientId = String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim();
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload');
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('access_type', 'offline');
      u.searchParams.set('prompt', 'consent');
      authUrl = u.toString();
    } else if (platform === 'linkedin') {
      const clientId = String(env.LINKEDIN_CLIENT_ID || '').trim();
      if (!clientId) {
        return jsonResponse(
          { ok: false, error: 'LINKEDIN_CLIENT_ID is not configured on the Cloudflare Worker.' },
          400,
          corsHeaders
        );
      }
      const u = new URL('https://www.linkedin.com/oauth/v2/authorization');
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', 'openid profile email w_member_social');
      authUrl = u.toString();
    } else if (platform === 'pinterest') {
      const { appId, appSecret, accessToken: envPinToken } = getPinterestCredentials(env);
      if (!appId || !appSecret) {
        const missing =
          !appId && !appSecret
            ? 'PINTEREST_APP_ID and PINTEREST_APP_SECRET'
            : !appId
            ? 'PINTEREST_APP_ID'
            : 'PINTEREST_APP_SECRET';
        return jsonResponse(
          {
            ok: false,
            error: envPinToken
              ? `${missing} is not set on the Cloudflare Worker. Click "Use Cloudflare Saved Pinterest Token" to connect immediately, or add ${missing} and redeploy.`
              : `${missing} is not configured on the Cloudflare Worker. Add it in Cloudflare Variables and redeploy.`,
          },
          400,
          corsHeaders
        );
      }
      const u = new URL('https://www.pinterest.com/oauth/');
      u.searchParams.set('client_id', appId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'user_accounts:read,boards:read,boards:write,pins:read,pins:write');
      u.searchParams.set('state', state);
      authUrl = u.toString();
    } else if (platform === 'tumblr') {
      const { key, secret } = getTumblrCredentials(env);
      if (!key || !secret) {
        return jsonResponse(
          { ok: false, error: 'TUMBLR_CONSUMER_KEY and TUMBLR_CONSUMER_SECRET are not configured on the Cloudflare Worker.' },
          400,
          corsHeaders
        );
      }
      const u = new URL('https://www.tumblr.com/oauth2/authorize');
      u.searchParams.set('client_id', key);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'basic write offline_access');
      u.searchParams.set('state', state);
      u.searchParams.set('redirect_uri', redirectUri);
      authUrl = u.toString();
    } else if (platform === 'mastodon') {
      const rawInst = String(url.searchParams.get('identifier') || url.searchParams.get('instanceUrl') || 'https://mastodon.social').trim();
      const normalizedInst = rawInst.startsWith('http://') || rawInst.startsWith('https://') ? rawInst : `https://${rawInst}`;
      const instCheck = validateSafeExternalHttpsUrl(normalizedInst);
      if (!instCheck.valid) {
        return jsonResponse(
          { ok: false, error: instCheck.error || 'Enter a valid https:// Mastodon server URL (e.g. https://mastodon.social).' },
          400,
          corsHeaders
        );
      }
      const instOrigin = new URL(instCheck.normalized!).origin;
      const instHost = new URL(instOrigin).hostname.toLowerCase();
      let { clientKey, clientSecret } = getMastodonCredentials(env);
      let dynamicClientKey = '';
      let dynamicClientSecret = '';

      // Use Cloudflare env credentials on mastodon.social (or when present); register dynamically for other servers
      if (!clientKey || !clientSecret || (instHost !== 'mastodon.social' && instHost !== 'www.mastodon.social')) {
        try {
          const appRes = await fetch(`${instOrigin}/api/v1/apps`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_name: 'Briivu',
              redirect_uris: redirectUri,
              scopes: 'read write',
              website: 'https://briivu.com',
            }),
          });
          const appData: any = await appRes.json().catch(() => ({}));
          if (appRes.ok && appData?.client_id && appData?.client_secret) {
            dynamicClientKey = String(appData.client_id);
            dynamicClientSecret = String(appData.client_secret);
            clientKey = dynamicClientKey;
            clientSecret = dynamicClientSecret;
          }
        } catch {
          // Fall back to configured env credentials if dynamic app registration is unavailable
        }
      }

      if (!clientKey || !clientSecret) {
        return jsonResponse(
          { ok: false, error: 'MASTODON_CLIENT_KEY and MASTODON_CLIENT_SECRET are not configured on the Cloudflare Worker.' },
          400,
          corsHeaders
        );
      }

      const u = new URL(`${instOrigin}/oauth/authorize`);
      u.searchParams.set('client_id', clientKey);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('scope', 'read write');
      u.searchParams.set('state', state);
      authUrl = u.toString();

      oauthMetaJson = JSON.stringify({
        instanceUrl: instOrigin,
        ...(dynamicClientKey && dynamicClientSecret
          ? { dynamicClientKey, dynamicClientSecret }
          : {}),
      });
    }

    const nowMs = Date.now();
    await db
      .prepare(
        `INSERT INTO oauth_pending_states (state, nonce_hash, user_email, provider, redirect_uri, opener_origin, launch_hash, provider_auth_url, oauth_meta_json, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        state,
        nonceHash,
        userEmail,
        platform,
        redirectUri,
        openerOrigin || null,
        launchHash,
        authUrl,
        oauthMetaJson || null,
        nowMs,
        nowMs + 10 * 60 * 1000
      )
      .run();

    return jsonResponse(
      { ok: true, authUrl: launchUrl, directAuthUrl: authUrl, redirectUri },
      200,
      corsHeaders,
      {
        'Set-Cookie': `oauth_state_nonce=${encodeURIComponent(nonce)}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=None`,
      }
    );
  }

  // 7b. POST /api/integrations/social/connect-env (uses server-side saved token without exposing it to the frontend)
  if (url.pathname === '/api/integrations/social/connect-env' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const platform = String(body.platform || '').trim() as SocialPlatformId;
    if (platform !== 'pinterest') {
      return jsonResponse({ ok: false, error: 'Server token connect is only available for Pinterest.' }, 400, corsHeaders);
    }
    const { accessToken: envToken, apiBase: pinApiBase } = getPinterestCredentials(env);
    if (!envToken) {
      return jsonResponse({ ok: false, error: 'PINTEREST_ACCESS_TOKEN is not configured on the Cloudflare Worker.' }, 400, corsHeaders);
    }
    const verified = await verifyAndExtractSocialProfile('pinterest', {
      accessToken: envToken,
      handle: body.handle,
      displayName: body.displayName,
      pinterestApiBase: pinApiBase,
    });
    if (!verified.ok) {
      return jsonResponse({ ok: false, error: verified.error || 'Could not verify saved Pinterest token.' }, 400, corsHeaders);
    }
    const nowIso = new Date().toISOString();
    const cfg = {
      authMethod: 'token',
      source: 'env',
      boardId: body.boardId ? String(body.boardId).trim() : undefined,
      ...(verified.extraConfig || {}),
    };
    await db
      .prepare(
        `INSERT INTO integrations_connections
          (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, analytics_json, last_synced_at, updated_at)
         VALUES (?, ?, 'pinterest', 'social', 'connected', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_email, provider) DO UPDATE SET
           status = 'connected',
           display_name = excluded.display_name,
           account_handle = excluded.account_handle,
           account_id = excluded.account_id,
           config_json = excluded.config_json,
           secret_json = excluded.secret_json,
           analytics_json = COALESCE(excluded.analytics_json, analytics_json),
           last_synced_at = excluded.last_synced_at,
           updated_at = excluded.updated_at`
      )
      .bind(
        `int_${userEmail}_pinterest`,
        userEmail,
        verified.displayName,
        verified.accountHandle,
        verified.accountId,
        JSON.stringify(cfg),
        JSON.stringify({ accessToken: envToken }),
        verified.analytics ? JSON.stringify(verified.analytics) : null,
        nowIso,
        nowIso
      )
      .run();

    const connection: SocialAccountConnection = {
      platform: 'pinterest',
      connected: true,
      authMethod: 'token',
      accountName: verified.displayName,
      handle: verified.accountHandle,
      externalAccountId: verified.accountId,
      pageOrChannelId: cfg.boardId || verified.accountId,
      hasSecret: true,
      secretHint: maskSecret(envToken),
      connectedAt: nowIso,
      lastAnalyticsSyncAt: nowIso,
      analytics: verified.analytics,
    };
    return jsonResponse({ ok: true, connection }, 200, corsHeaders);
  }

  // 8. POST /api/integrations/social/connect
  if (url.pathname === '/api/integrations/social/connect' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const platform = String(body.platform || '').trim() as SocialPlatformId;
    if (!VALID_SOCIAL_PLATFORMS.has(platform)) {
      return jsonResponse({ ok: false, error: 'Unsupported social platform.' }, 400, corsHeaders);
    }
    if (platform === 'bluesky') {
      return jsonResponse(
        {
          ok: false,
          error: 'Bluesky uses official AT Protocol OAuth. API keys and app passwords are not permitted.',
        },
        400,
        corsHeaders
      );
    }
    const existingRow: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE LOWER(user_email) = LOWER(?) AND provider = ? LIMIT 1`)
      .bind(userEmail, platform)
      .first()
      .catch(() => null);
    const existingCfg = safeJsonParse<Record<string, any>>(existingRow?.config_json, {});
    const existingSec = safeJsonParse<Record<string, any>>(existingRow?.secret_json, {});
    const providedToken = String(body.accessToken || '').trim();
    const accessToken = providedToken || String(existingSec.accessToken || '').trim();
    const appPassword = String(body.appPassword || '').trim();
    if (!accessToken) {
      return jsonResponse(
        {
          ok: false,
          error: 'Access token / Bot token is required.',
        },
        400,
        corsHeaders
      );
    }

    const metaCreds = getMetaCredentials(env);
    const verified = await verifyAndExtractSocialProfile(platform, {
      accessToken,
      appPassword: appPassword || undefined,
      accountId: body.accountId || existingRow?.account_id,
      handle: body.handle,
      displayName: body.displayName,
      chatId: body.chatId || existingCfg.chatId,
      phoneNumberId: body.phoneNumberId || existingCfg.phoneNumberId,
      instanceUrl: body.instanceUrl || existingCfg.instanceUrl,
      metaAppId: metaCreds.appId,
      metaAppSecret: metaCreds.appSecret,
      pinterestApiBase: platform === 'pinterest' ? existingCfg.pinterestApiBase || getPinterestCredentials(env).apiBase : undefined,
    });
    if (!verified.ok) {
      return jsonResponse({ ok: false, error: verified.error || 'Verification failed.' }, 400, corsHeaders);
    }

    const finalAccessToken = verified.accessTokenOverride || accessToken;
    const nowIso = new Date().toISOString();
    const cfg = {
      ...existingCfg,
      ...(verified.extraConfig || {}),
      authMethod: providedToken ? 'token' : existingCfg.authMethod || 'token',
      chatId:
        verified.extraConfig?.chatId ||
        (body.chatId ? String(body.chatId).trim() : existingCfg.chatId),
      phoneNumberId: body.phoneNumberId
        ? String(body.phoneNumberId).trim()
        : verified.extraConfig?.phoneNumberId || existingCfg.phoneNumberId,
      defaultRecipient:
        body.defaultRecipient !== undefined
          ? String(body.defaultRecipient).trim() || undefined
          : existingCfg.defaultRecipient,
      instanceUrl: verified.instanceUrl || (body.instanceUrl ? String(body.instanceUrl).trim() : existingCfg.instanceUrl),
      boardId: body.boardId ? String(body.boardId).trim() : existingCfg.boardId,
      blogName: body.blogName ? String(body.blogName).trim() : platform === 'tumblr' ? verified.accountId : existingCfg.blogName,
    };

    const secretPayload: Record<string, any> = {
      ...existingSec,
      accessToken: finalAccessToken,
      ...(verified.refreshTokenOverride ? { refreshToken: verified.refreshTokenOverride } : {}),
      ...(verified.expiresAtOverride ? { expiresAt: verified.expiresAtOverride } : {}),
    };

    await db
      .prepare(
        `INSERT INTO integrations_connections
          (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, analytics_json, last_synced_at, updated_at)
         VALUES (?, ?, ?, 'social', 'connected', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_email, provider) DO UPDATE SET
           status = 'connected',
           display_name = excluded.display_name,
           account_handle = excluded.account_handle,
           account_id = excluded.account_id,
           config_json = excluded.config_json,
           secret_json = excluded.secret_json,
           analytics_json = COALESCE(excluded.analytics_json, analytics_json),
           last_synced_at = excluded.last_synced_at,
           updated_at = excluded.updated_at`
      )
      .bind(
        `int_${userEmail}_${platform}`,
        userEmail,
        platform,
        verified.displayName,
        verified.accountHandle,
        verified.accountId,
        JSON.stringify(cfg),
        JSON.stringify(secretPayload),
        verified.analytics ? JSON.stringify(verified.analytics) : null,
        nowIso,
        nowIso
      )
      .run();

    const connection: SocialAccountConnection = {
      platform,
      connected: true,
      authMethod: cfg.authMethod === 'oauth' ? 'oauth' : 'token',
      accountName: verified.displayName,
      handle: verified.accountHandle,
      externalAccountId: verified.accountId,
      pageOrChannelId: cfg.chatId || cfg.phoneNumberId || cfg.boardId || cfg.blogName || verified.accountId,
      defaultRecipient: cfg.defaultRecipient || undefined,
      instanceUrl: cfg.instanceUrl,
      hasSecret: true,
      secretHint: maskSecret(finalAccessToken),
      connectedAt: nowIso,
      lastAnalyticsSyncAt: nowIso,
      analytics: verified.analytics,
    };

    return jsonResponse({ ok: true, connection }, 200, corsHeaders);
  }

  // 9. POST /api/integrations/social/disconnect
  if (url.pathname === '/api/integrations/social/disconnect' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const platform = String(body.platform || '').trim() as SocialPlatformId;
    if (!VALID_SOCIAL_PLATFORMS.has(platform)) {
      return jsonResponse({ ok: false, error: 'Invalid platform.' }, 400, corsHeaders);
    }
    if (platform === 'bluesky') {
      const existingRow: any = await db
        .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = 'bluesky' LIMIT 1`)
        .bind(userEmail)
        .first()
        .catch(() => null);
      if (existingRow) {
        await revokeAtprotoSession(db, existingRow, env.APP_URL).catch(() => {});
      }
    }
    await db
      .prepare(`DELETE FROM integrations_connections WHERE user_email = ? AND provider = ?`)
      .bind(userEmail, platform)
      .run();
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  // 9b. POST /api/integrations/social/upload-media (binary upload for device photos & videos)
  if (url.pathname === '/api/integrations/social/upload-media' && request.method === 'POST') {
    if (!bucket) {
      return jsonResponse({ ok: false, error: 'Media storage bucket is not configured.' }, 503, corsHeaders);
    }
    try {
      const formData = await request.formData();
      const fileEntry = formData.get('file');
      if (!fileEntry || typeof fileEntry === 'string') {
        return jsonResponse({ ok: false, error: 'No image or video file received.' }, 400, corsHeaders);
      }
      const fileObj = fileEntry as File;
      const mimeType = String(fileObj.type || '').split(';')[0].trim().toLowerCase();
      if (
        (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) ||
        mimeType.includes('svg') ||
        mimeType.includes('html')
      ) {
        return jsonResponse(
          { ok: false, error: 'Only photo (JPG, PNG, WebP, GIF) and video (MP4, MOV, WebM) files are allowed.' },
          400,
          corsHeaders
        );
      }
      if (!fileObj.size || fileObj.size > MAX_SOCIAL_MEDIA_BYTES) {
        return jsonResponse(
          { ok: false, error: 'File must be between 1 byte and 40 MB.' },
          400,
          corsHeaders
        );
      }
      const ext = extForMimeType(mimeType);
      const safeName = String(fileObj.name || `media.${ext}`)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 80);
      const r2Key = `social-media/${encodeURIComponent(userEmail)}/${Date.now()}_${generateSecureToken(4)}_${safeName}`;
      const buf = await fileObj.arrayBuffer();
      await bucket.put(r2Key, buf, {
        httpMetadata: { contentType: mimeType },
      });

      const appUrlOrigin =
        env.APP_URL && /^https:\/\//i.test(String(env.APP_URL))
          ? String(env.APP_URL).replace(/\/+$/, '')
          : '';
      const publicOrigin =
        url.protocol === 'https:' && !/^localhost|^127\.0\.0\.1/i.test(url.hostname)
          ? url.origin
          : appUrlOrigin || url.origin;
      const mediaUrl = `${publicOrigin}/api/files/${encodeURIComponent(r2Key)}`;

      return jsonResponse(
        {
          ok: true,
          mediaUrl,
          mimeType,
          size: buf.byteLength,
          isVideo: mimeType.startsWith('video/'),
        },
        200,
        corsHeaders
      );
    } catch (err: any) {
      return jsonResponse(
        { ok: false, error: String(err?.message || 'Could not upload media file.') },
        500,
        corsHeaders
      );
    }
  }

  // 9c. GET /api/integrations/social/tiktok/creator-info
  if (url.pathname === '/api/integrations/social/tiktok/creator-info' && request.method === 'GET') {
    const conn: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE LOWER(user_email) = LOWER(?) AND provider = 'tiktok' LIMIT 1`)
      .bind(userEmail)
      .first();
    if (!conn || conn.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'TikTok is not connected. Connect your TikTok account first.' }, 400, corsHeaders);
    }
    const sec = await refreshSocialAccessTokenIfNeeded(db, conn, env);
    const token = String(sec?.accessToken || '').trim();
    if (!token) {
      return jsonResponse({ ok: false, error: 'TikTok session expired. Reconnect TikTok and try again.' }, 401, corsHeaders);
    }
    const ciRes = await fetchWithTimeout(
      'https://open.tiktokapis.com/v2/post/publish/creator_info/query/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8', Authorization: `Bearer ${token}` },
      },
      10000
    );
    const ciJson: any = await ciRes.json().catch(() => ({}));
    const errCode = String(ciJson?.error?.code || '');
    const errMsg = String(ciJson?.error?.message || '');
    const cannotPost =
      errCode === 'spam_risk_too_many_posts' ||
      errCode === 'spam_risk_user_banned_from_posting' ||
      errCode === 'reached_active_user_cap';
    if (!ciRes.ok && !cannotPost) {
      return jsonResponse(
        { ok: false, error: errMsg || `Could not load TikTok creator info (HTTP ${ciRes.status}).` },
        400,
        corsHeaders
      );
    }
    const d = ciJson?.data || {};
    const validPriv = new Set([
      'PUBLIC_TO_EVERYONE',
      'MUTUAL_FOLLOW_FRIENDS',
      'FOLLOWER_OF_CREATOR',
      'SELF_ONLY',
    ]);
    const privacyLevelOptions = Array.isArray(d.privacy_level_options)
      ? d.privacy_level_options.map((v: any) => String(v)).filter((v: string) => validPriv.has(v))
      : [];
    return jsonResponse(
      {
        ok: true,
        creatorInfo: {
          creatorNickname: String(d.creator_nickname || conn.display_name || 'TikTok Creator'),
          creatorUsername: String(d.creator_username || conn.account_handle || '').replace(/^@/, '') || undefined,
          creatorAvatarUrl: typeof d.creator_avatar_url === 'string' ? d.creator_avatar_url : undefined,
          privacyLevelOptions,
          commentDisabled: Boolean(d.comment_disabled),
          duetDisabled: Boolean(d.duet_disabled),
          stitchDisabled: Boolean(d.stitch_disabled),
          maxVideoPostDurationSec: Number(d.max_video_post_duration_sec || 0) || 0,
          canPost: !cannotPost,
          cannotPostReason: cannotPost
            ? errMsg || 'You cannot publish more posts to this TikTok account right now. Please try again later.'
            : undefined,
        },
      },
      200,
      corsHeaders
    );
  }

  // 9d. GET /api/integrations/social/tiktok/publish-status?publishId=...
  if (url.pathname === '/api/integrations/social/tiktok/publish-status' && request.method === 'GET') {
    const publishId = String(url.searchParams.get('publishId') || '').trim();
    if (!publishId) {
      return jsonResponse({ ok: false, error: 'Missing publishId parameter.' }, 400, corsHeaders);
    }
    const conn: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE LOWER(user_email) = LOWER(?) AND provider = 'tiktok' LIMIT 1`)
      .bind(userEmail)
      .first();
    if (!conn || conn.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'TikTok is not connected.' }, 400, corsHeaders);
    }
    const sec = await refreshSocialAccessTokenIfNeeded(db, conn, env);
    const token = String(sec?.accessToken || '').trim();
    if (!token) {
      return jsonResponse({ ok: false, error: 'TikTok session expired.' }, 401, corsHeaders);
    }
    const stRes = await fetchWithTimeout(
      'https://open.tiktokapis.com/v2/post/publish/status/fetch/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ publish_id: publishId }),
      },
      10000
    );
    const stJson: any = await stRes.json().catch(() => ({}));
    if (!stRes.ok || (stJson?.error?.code && stJson.error.code !== 'ok')) {
      return jsonResponse(
        { ok: false, error: stJson?.error?.message || `Could not check TikTok publish status (HTTP ${stRes.status}).` },
        400,
        corsHeaders
      );
    }
    const d = stJson?.data || {};
    return jsonResponse(
      {
        ok: true,
        publishStatus: {
          status: String(d.status || 'PROCESSING_UPLOAD'),
          failReason: typeof d.fail_reason === 'string' && d.fail_reason ? d.fail_reason : undefined,
          publiclyAvailablePostId: Array.isArray(d.publicaly_available_post_id)
            ? d.publicaly_available_post_id.map(String)
            : Array.isArray(d.publicly_available_post_id)
              ? d.publicly_available_post_id.map(String)
              : undefined,
          uploadedBytes: Number(d.uploaded_bytes || 0) || undefined,
        },
      },
      200,
      corsHeaders
    );
  }

  // 10. POST /api/integrations/social/publish
  if (url.pathname === '/api/integrations/social/publish' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const platforms = (Array.isArray(body.platforms) ? body.platforms : []).filter((p: any) =>
      VALID_SOCIAL_PLATFORMS.has(p)
    ) as SocialPlatformId[];
    const content = String(body.content || '').trim();
    const mode = body.mode === 'schedule' ? 'schedule' : body.mode === 'draft' ? 'draft' : 'publish';
    const scheduledFor = body.scheduledFor ? String(body.scheduledFor).trim() : undefined;

    if (platforms.length === 0) {
      return jsonResponse({ ok: false, error: 'Select at least one social platform.' }, 400, corsHeaders);
    }
    if (!content) {
      return jsonResponse({ ok: false, error: 'Post caption/content is required.' }, 400, corsHeaders);
    }
    if (mode === 'schedule' && (!scheduledFor || Number.isNaN(Date.parse(scheduledFor)))) {
      return jsonResponse({ ok: false, error: 'Choose a valid future schedule date and time.' }, 400, corsHeaders);
    }

    const postId = String(body.id || `sp_${generateSecureToken(10)}`);
    const nowIso = new Date().toISOString();

    if (mode === 'schedule' || mode === 'draft') {
      const status: SocialPostStatus = mode === 'schedule' ? 'scheduled' : 'draft';
      await db
        .prepare(
          `INSERT INTO social_posts
            (id, user_email, platforms_json, content, media_url, product_id, product_name, status, scheduled_for, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             platforms_json = excluded.platforms_json,
             content = excluded.content,
             media_url = excluded.media_url,
             product_id = excluded.product_id,
             product_name = excluded.product_name,
             status = excluded.status,
             scheduled_for = excluded.scheduled_for,
             updated_at = excluded.updated_at`
        )
        .bind(
          postId,
          userEmail,
          JSON.stringify(platforms),
          content,
          body.mediaUrl || null,
          body.linkedProductId || null,
          body.linkedProductName || null,
          status,
          scheduledFor || null,
          nowIso,
          nowIso
        )
        .run();

      const post: SocialScheduledPost = {
        id: postId,
        platforms,
        content,
        mediaUrl: body.mediaUrl || undefined,
        linkedProductId: body.linkedProductId || undefined,
        linkedProductName: body.linkedProductName || undefined,
        status,
        scheduledFor,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return jsonResponse({ ok: true, post }, 200, corsHeaders);
    }

    // Immediate publish across selected connected accounts IN PARALLEL with bounded timeouts
    const sharedMedia = await resolveSharedMediaAsset({
      bucket,
      mediaUrl: typeof body.mediaUrl === 'string' ? body.mediaUrl : undefined,
      mediaDataUrl: typeof body.mediaDataUrl === 'string' ? body.mediaDataUrl : undefined,
      mediaMimeType: typeof body.mediaMimeType === 'string' ? body.mediaMimeType : undefined,
    });

    const results: Partial<
      Record<
        SocialPlatformId,
        {
          ok: boolean;
          externalPostId?: string;
          error?: string;
          at: string;
          deliveryStatus?: 'accepted' | 'sent' | 'delivered' | 'read' | 'failed';
          deliveryError?: string;
          deliveryErrorCode?: number;
          deliveryErrorTitle?: string;
          deliveryUpdatedAt?: string;
          recipientPhone?: string;
        }
      >
    > = {};
    let successCount = 0;

    await Promise.all(
      platforms.map(async (platform) => {
        const withPlatformCap = async () => {
          const conn: any = await db
            .prepare(`SELECT * FROM integrations_connections WHERE LOWER(user_email) = LOWER(?) AND provider = ? LIMIT 1`)
            .bind(userEmail, platform)
            .first();
          if (!conn || conn.status !== 'connected') {
            return { ok: false, error: `${platform} is not connected.`, at: nowIso };
          }
          const cfg = safeJsonParse<Record<string, any>>(conn.config_json, {});
          if (platform === 'bluesky') {
            return await publishAtprotoPost({
              db,
              row: conn,
              appUrl: env.APP_URL,
              content,
              mediaUrl: sharedMedia.mediaUrl,
              mediaDataUrl: typeof body.mediaDataUrl === 'string' ? body.mediaDataUrl : undefined,
              mediaMimeType: sharedMedia.mediaMimeType,
              mediaAlt: typeof body.mediaAlt === 'string' ? body.mediaAlt : undefined,
              mediaBytes: sharedMedia.mediaBytes,
            });
          }
          const sec = await refreshSocialAccessTokenIfNeeded(db, conn, env);
          const metaCreds = getMetaCredentials(env);
          return await dispatchSocialPlatformPost({
            platform,
            accountId: conn.account_id || '',
            config: cfg,
            secret: sec,
            content,
            mediaUrl: sharedMedia.mediaUrl,
            mediaBytes: sharedMedia.mediaBytes,
            mediaMimeType: sharedMedia.mediaMimeType,
            mediaAlt: typeof body.mediaAlt === 'string' ? body.mediaAlt : undefined,
            metaAppId: metaCreds.appId,
            metaAppSecret: metaCreds.appSecret,
            whatsappRecipient:
              typeof body.whatsappRecipient === 'string' ? body.whatsappRecipient.trim() : undefined,
            pinterestSandboxToken:
              platform === 'pinterest' ? getPinterestCredentials(env).accessToken : undefined,
            tiktokClientKey:
              platform === 'tiktok' ? getTikTokCredentials(env).clientKey : undefined,
            tiktokOptions:
              platform === 'tiktok' && body.tiktokOptions ? (body.tiktokOptions as TikTokPostOptions) : undefined,
            onResolveConnection: async (patch) => {
              const nextCfg = patch.configPatch ? { ...cfg, ...patch.configPatch } : cfg;
              const nextSec = patch.secretPatch ? { ...sec, ...patch.secretPatch } : sec;
              const nextAccountId = patch.accountId ?? conn.account_id ?? '';
              await db
                .prepare(
                  `UPDATE integrations_connections
                   SET account_id = ?, config_json = ?, secret_json = ?, updated_at = ?
                   WHERE id = ?`
                )
                .bind(
                  nextAccountId,
                  JSON.stringify(nextCfg),
                  JSON.stringify(nextSec),
                  new Date().toISOString(),
                  conn.id
                )
                .run();
            },
          });
        };

        let timer: any;
        try {
          const res = await Promise.race([
            withPlatformCap(),
            new Promise<{ ok: false; error: string; at: string }>((resolve) => {
              timer = setTimeout(
                () => resolve({ ok: false, error: `${platform} took too long to respond.`, at: nowIso }),
                40000
              );
            }),
          ]);
          results[platform] = res;
          if (res.ok) successCount += 1;
        } catch (err: any) {
          results[platform] = {
            ok: false,
            error: String(err?.message || `Failed to publish to ${platform}.`),
            at: nowIso,
          };
        } finally {
          if (timer) clearTimeout(timer);
        }
      })
    );

    if (results.whatsapp?.externalPostId) {
      results.whatsapp = await seedAndMergeWhatsAppStatus(db, {
        wamid: results.whatsapp.externalPostId,
        postId,
        userEmail,
        existingResult: results.whatsapp,
        nowIso,
      });
    }
    const waOnlyFailed =
      platforms.length === 1 &&
      platforms[0] === 'whatsapp' &&
      results.whatsapp?.deliveryStatus === 'failed';
    const effectiveSuccessCount = waOnlyFailed ? 0 : successCount;

    const finalStatus: SocialPostStatus = effectiveSuccessCount > 0 ? 'published' : 'failed';
    const firstFailedEntry = Object.entries(results).find(([, r]) => r && !r.ok);
    const firstErr = firstFailedEntry?.[1]?.error
      ? platforms.length > 1
        ? `${firstFailedEntry[0].toUpperCase()}: ${firstFailedEntry[1].error}`
        : firstFailedEntry[1].error
      : undefined;

    await db
      .prepare(
        `INSERT INTO social_posts
          (id, user_email, platforms_json, content, media_url, product_id, product_name, status, published_at, results_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           platforms_json = excluded.platforms_json,
           content = excluded.content,
           media_url = excluded.media_url,
           status = excluded.status,
           published_at = excluded.published_at,
           results_json = excluded.results_json,
           updated_at = excluded.updated_at`
      )
      .bind(
        postId,
        userEmail,
        JSON.stringify(platforms),
        content,
        sharedMedia.mediaUrl || body.mediaUrl || null,
        body.linkedProductId || null,
        body.linkedProductName || null,
        finalStatus,
        effectiveSuccessCount > 0 ? nowIso : null,
        JSON.stringify(results),
        nowIso,
        nowIso
      )
      .run();

    const post: SocialScheduledPost = {
      id: postId,
      platforms,
      content,
      mediaUrl: sharedMedia.mediaUrl || body.mediaUrl || undefined,
      linkedProductId: body.linkedProductId || undefined,
      linkedProductName: body.linkedProductName || undefined,
      status: finalStatus,
      publishedAt: effectiveSuccessCount > 0 ? nowIso : undefined,
      deliveryResults: results,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    return jsonResponse(
      {
        ok: effectiveSuccessCount > 0,
        post,
        error: effectiveSuccessCount === 0 ? firstErr || 'Publishing failed.' : undefined,
      },
      effectiveSuccessCount > 0 ? 200 : 502,
      corsHeaders
    );
  }

  // 11. DELETE /api/integrations/social/posts/:id & POST fallback /api/integrations/social/posts/delete
  if (
    (url.pathname.startsWith('/api/integrations/social/posts/') && request.method === 'DELETE') ||
    (url.pathname === '/api/integrations/social/posts/delete' && request.method === 'POST')
  ) {
    let postId = '';
    if (request.method === 'DELETE') {
      postId = decodeURIComponent(url.pathname.split('/api/integrations/social/posts/')[1] || '').trim();
    } else {
      const delBody: any = await request.json().catch(() => ({}));
      postId = String(delBody?.id || '').trim();
    }
    if (!postId) {
      return jsonResponse({ ok: false, error: 'Missing post ID.' }, 400, corsHeaders);
    }
    await db
      .prepare(`DELETE FROM social_posts WHERE id = ? AND LOWER(user_email) = LOWER(?)`)
      .bind(postId, userEmail)
      .run();
    return jsonResponse({ ok: true, deletedId: postId }, 200, corsHeaders);
  }

  // 12. GET /api/integrations/social/analytics
  if (url.pathname === '/api/integrations/social/analytics' && request.method === 'GET') {
    const allowedRanges = new Set(['today', 'yesterday', 'this_week', 'this_month', 'this_year', 'custom']);
    const rawRange = String(url.searchParams.get('range') || '').trim().toLowerCase();
    const rawStart = String(url.searchParams.get('startDate') || '').trim();
    const rawEnd = String(url.searchParams.get('endDate') || '').trim();

    const formatYmd = (d: Date): string => {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      const day = String(d.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    const parseYmdUtc = (str: string): Date | null => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
      const [yStr, mStr, dStr] = str.split('-');
      const y = Number(yStr);
      const m = Number(mStr);
      const day = Number(dStr);
      const dt = new Date(Date.UTC(y, m - 1, day, 0, 0, 0, 0));
      if (
        dt.getUTCFullYear() !== y ||
        dt.getUTCMonth() !== m - 1 ||
        dt.getUTCDate() !== day
      ) {
        return null;
      }
      return dt;
    };

    let rangeApplied: {
      preset: string;
      startDate: string;
      endDate: string;
      startMs: number;
      endMs: number;
      sinceSec: number;
      untilSec: number;
    } | null = null;

    if (rawRange) {
      if (!allowedRanges.has(rawRange)) {
        return jsonResponse({ ok: false, error: 'Invalid analytics date range.' }, 400, corsHeaders);
      }
      const now = new Date();
      let startDt: Date | null = null;
      let endDt: Date | null = null;

      if (rawRange === 'custom' || (rawStart && rawEnd)) {
        startDt = parseYmdUtc(rawStart);
        endDt = parseYmdUtc(rawEnd);
        if (!startDt || !endDt) {
          return jsonResponse({ ok: false, error: 'Invalid custom date format. Use YYYY-MM-DD.' }, 400, corsHeaders);
        }
        if (startDt.getTime() > endDt.getTime()) {
          return jsonResponse({ ok: false, error: 'Start date must be on or before end date.' }, 400, corsHeaders);
        }
        const diffDays = (endDt.getTime() - startDt.getTime()) / (24 * 60 * 60 * 1000);
        if (diffDays > 366) {
          return jsonResponse({ ok: false, error: 'Date range cannot exceed 366 days.' }, 400, corsHeaders);
        }
      } else if (rawRange === 'today') {
        startDt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        endDt = new Date(startDt.getTime());
      } else if (rawRange === 'yesterday') {
        startDt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
        endDt = new Date(startDt.getTime());
      } else if (rawRange === 'this_week') {
        const dayOfWeek = now.getUTCDay(); // 0 = Sun
        const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        startDt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - mondayOffset));
        endDt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      } else if (rawRange === 'this_month') {
        startDt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        endDt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      } else if (rawRange === 'this_year') {
        startDt = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
        endDt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      }

      if (startDt && endDt) {
        const endExclusiveMs = endDt.getTime() + 24 * 60 * 60 * 1000 - 1;
        rangeApplied = {
          preset: rawRange,
          startDate: formatYmd(startDt),
          endDate: formatYmd(endDt),
          startMs: startDt.getTime(),
          endMs: endExclusiveMs,
          sinceSec: Math.floor(startDt.getTime() / 1000),
          untilSec: Math.floor((endDt.getTime() + 24 * 60 * 60 * 1000) / 1000),
        };
      }
    }

    const fetchMetaRangeMetrics = async (
      platform: 'facebook' | 'instagram',
      accountId: string,
      apiHost: string | undefined,
      accessToken: string,
      sinceSec: number,
      untilSec: number
    ): Promise<{ views?: number; likes?: number } | null> => {
      if (!accountId) return null;
      try {
        if (platform === 'facebook') {
          const fbUrl = new URL(`https://graph.facebook.com/v21.0/${encodeURIComponent(accountId)}/insights`);
          fbUrl.searchParams.set('metric', 'page_views_total,page_actions_post_reactions_like_total');
          fbUrl.searchParams.set('period', 'day');
          fbUrl.searchParams.set('since', String(sinceSec));
          fbUrl.searchParams.set('until', String(untilSec));
          const res = await fetch(fbUrl.toString(), {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!res.ok) return null;
          const data: any = await res.json().catch(() => null);
          const items = Array.isArray(data?.data) ? data.data : [];
          let views: number | undefined;
          let likes: number | undefined;
          for (const item of items) {
            const vals = Array.isArray(item?.values) ? item.values : [];
            const sum = vals.reduce((acc: number, v: any) => acc + (Number(v?.value || 0) || 0), 0);
            if (item?.name === 'page_views_total') views = sum;
            if (item?.name === 'page_actions_post_reactions_like_total') likes = sum;
          }
          return views !== undefined || likes !== undefined ? { views, likes } : null;
        }

        const host = apiHost === 'graph.instagram.com' ? 'graph.instagram.com' : 'graph.facebook.com';
        const igUrl = new URL(`https://${host}/v21.0/${encodeURIComponent(accountId)}/insights`);
        igUrl.searchParams.set('metric', 'views,likes');
        igUrl.searchParams.set('metric_type', 'total_value');
        igUrl.searchParams.set('period', 'day');
        igUrl.searchParams.set('since', String(sinceSec));
        igUrl.searchParams.set('until', String(untilSec));
        const res = await fetch(igUrl.toString(), {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) return null;
        const data: any = await res.json().catch(() => null);
        const items = Array.isArray(data?.data) ? data.data : [];
        let views: number | undefined;
        let likes: number | undefined;
        for (const item of items) {
          const val = Number(item?.total_value?.value);
          if (!Number.isFinite(val)) continue;
          if (item?.name === 'views') views = val;
          if (item?.name === 'likes') likes = val;
        }
        return views !== undefined || likes !== undefined ? { views, likes } : null;
      } catch {
        return null;
      }
    };

    const connRows: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND category = 'social'`)
      .bind(userEmail)
      .all();
    const postCountRes: any = await db
      .prepare(`SELECT status, platforms_json, published_at, created_at FROM social_posts WHERE user_email = ?`)
      .bind(userEmail)
      .all();

    const postCountsByPlatform: Record<string, number> = {};
    for (const p of postCountRes?.results || []) {
      if (p.status !== 'published') continue;
      if (rangeApplied) {
        const tsRaw = p.published_at || p.created_at;
        const tsMs = tsRaw ? Date.parse(String(tsRaw)) : NaN;
        if (!Number.isFinite(tsMs) || tsMs < rangeApplied.startMs || tsMs > rangeApplied.endMs) {
          continue;
        }
      }
      for (const plat of safeJsonParse<string[]>(p.platforms_json, [])) {
        postCountsByPlatform[plat] = (postCountsByPlatform[plat] || 0) + 1;
      }
    }

    const updatedConnections: any[] = [];
    const nowIso = new Date().toISOString();

    for (const row of connRows?.results || []) {
      const platform = row.provider as SocialPlatformId;
      const cfg = safeJsonParse<Record<string, any>>(row.config_json, {});
      const prevAnalytics = safeJsonParse<SocialAccountAnalytics>(row.analytics_json, {
        followers: 0,
        reach: 0,
        impressions: 0,
        engagements: 0,
        clicks: 0,
        postsPublished: 0,
      });

      if (platform === 'bluesky') {
        const bsky = await fetchAtprotoAuthorPostsAndMetrics({
          db,
          row,
          appUrl: env.APP_URL,
          limit: 50,
        }).catch(() => null);

        let likes = bsky?.ok && bsky.analytics ? Number(bsky.analytics.likes || 0) : Number(prevAnalytics.likes || 0);
        let reposts = bsky?.ok && bsky.analytics ? Number(bsky.analytics.reposts || 0) : Number(prevAnalytics.reposts || 0);
        let replies = bsky?.ok && bsky.analytics ? Number(bsky.analytics.replies || 0) : Number(prevAnalytics.replies || 0);
        let quotes = bsky?.ok && bsky.analytics ? Number(bsky.analytics.quotes || 0) : Number(prevAnalytics.quotes || 0);
        let engagements = bsky?.ok && bsky.analytics ? Number(bsky.analytics.engagements || 0) : Number(prevAnalytics.engagements || 0);
        let postsPublished = bsky?.ok && bsky.analytics ? Number(bsky.analytics.postsPublished || 0) : Number(prevAnalytics.postsPublished || 0);

        if (rangeApplied && bsky?.ok && Array.isArray(bsky.posts)) {
          const filtered = bsky.posts.filter((p) => {
            const ms = Date.parse(String(p.createdAt || ''));
            return Number.isFinite(ms) && ms >= rangeApplied!.startMs && ms <= rangeApplied!.endMs;
          });
          likes = filtered.reduce((s, p) => s + Number(p.likeCount || 0), 0);
          reposts = filtered.reduce((s, p) => s + Number(p.repostCount || 0), 0);
          replies = filtered.reduce((s, p) => s + Number(p.replyCount || 0), 0);
          quotes = filtered.reduce((s, p) => s + Number(p.quoteCount || 0), 0);
          engagements = likes + reposts + replies + quotes;
          postsPublished = filtered.length;
        }

        const mergedBluesky: SocialAccountAnalytics = {
          followers: bsky?.ok && bsky.analytics ? bsky.analytics.followers : prevAnalytics.followers || 0,
          reach: 0,
          impressions: 0,
          engagements,
          clicks: 0,
          postsPublished: Math.max(postsPublished, postCountsByPlatform[platform] || 0),
          likes,
          reposts,
          replies,
          quotes,
        };
        updatedConnections.push({
          platform,
          connected: row.status === 'connected',
          accountName: (bsky?.ok && bsky.displayName) || row.display_name,
          handle: (bsky?.ok && bsky.handle) || row.account_handle,
          externalAccountId: row.account_id,
          analytics: mergedBluesky,
        });
        continue;
      }

      const sec = await refreshSocialAccessTokenIfNeeded(db, row, env);
      const metaCredsAnalytics = getMetaCredentials(env);
      const live = sec.accessToken
        ? await verifyAndExtractSocialProfile(platform, {
            accessToken: sec.accessToken,
            accountId: row.account_id,
            handle: row.account_handle,
            displayName: row.display_name,
            chatId: cfg.chatId,
            phoneNumberId: cfg.phoneNumberId,
            instanceUrl: cfg.instanceUrl,
            metaAppId: metaCredsAnalytics.appId,
            metaAppSecret: metaCredsAnalytics.appSecret,
            igApiHost: cfg.igApiHost,
            pinterestApiBase: platform === 'pinterest' ? cfg.pinterestApiBase || getPinterestCredentials(env).apiBase : undefined,
          })
        : null;

      let metaRange: { views?: number; likes?: number } | null = null;
      if ((platform === 'facebook' || platform === 'instagram') && sec.accessToken && rangeApplied) {
        metaRange = await fetchMetaRangeMetrics(
          platform,
          row.account_id,
          cfg.igApiHost,
          sec.accessToken,
          rangeApplied.sinceSec,
          rangeApplied.untilSec
        );
      }

      const baseReach = live?.ok && live.analytics ? live.analytics.reach : prevAnalytics.reach || 0;
      const baseImpressions = live?.ok && live.analytics ? live.analytics.impressions : prevAnalytics.impressions || 0;
      const baseLikes = live?.ok && live.analytics && live.analytics.likes !== undefined
        ? live.analytics.likes
        : prevAnalytics.likes;

      const mergedAnalytics: SocialAccountAnalytics = {
        followers: live?.ok && live.analytics ? live.analytics.followers : prevAnalytics.followers || 0,
        reach: metaRange?.views !== undefined ? metaRange.views : baseReach,
        impressions: metaRange?.views !== undefined ? metaRange.views : baseImpressions,
        engagements: live?.ok && live.analytics ? live.analytics.engagements : prevAnalytics.engagements || 0,
        clicks: prevAnalytics.clicks || 0,
        postsPublished: rangeApplied
          ? postCountsByPlatform[platform] || 0
          : Math.max(
              live?.ok && live.analytics ? live.analytics.postsPublished : prevAnalytics.postsPublished || 0,
              postCountsByPlatform[platform] || 0
            ),
        likes: metaRange?.likes !== undefined ? metaRange.likes : baseLikes,
      };

      if (!rangeApplied) {
        await db
          .prepare(`UPDATE integrations_connections SET analytics_json = ?, last_synced_at = ? WHERE id = ?`)
          .bind(JSON.stringify(mergedAnalytics), nowIso, row.id)
          .run()
          .catch(() => {});
      }

      updatedConnections.push({
        platform,
        connected: row.status === 'connected',
        accountName: (live?.ok && live.displayName) || row.display_name,
        handle: (live?.ok && live.accountHandle) || row.account_handle,
        externalAccountId: row.account_id,
        analytics: mergedAnalytics,
      });
    }

    return jsonResponse(
      {
        ok: true,
        analytics: updatedConnections,
        refreshedAt: nowIso,
        rangeApplied: rangeApplied
          ? { startDate: rangeApplied.startDate, endDate: rangeApplied.endDate, preset: rangeApplied.preset }
          : null,
      },
      200,
      corsHeaders
    );
  }

  // 13. GET /api/integrations/bluesky/posts
  if (url.pathname === '/api/integrations/bluesky/posts' && request.method === 'GET') {
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 20)));
    const row: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = 'bluesky' LIMIT 1`)
      .bind(userEmail)
      .first();
    if (!row || row.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Bluesky is not connected via AT Protocol OAuth.' }, 404, corsHeaders);
    }
    const feedRes = await fetchAtprotoAuthorPostsAndMetrics({
      db,
      row,
      appUrl: env.APP_URL,
      limit,
    });
    if (!feedRes.ok) {
      return jsonResponse({ ok: false, error: feedRes.error || 'Could not load Bluesky posts.' }, 502, corsHeaders);
    }
    return jsonResponse(
      {
        ok: true,
        posts: feedRes.posts,
        analytics: feedRes.analytics,
        displayName: feedRes.displayName || row.display_name,
        handle: feedRes.handle || row.account_handle,
      },
      200,
      corsHeaders
    );
  }

  // 14. /api/integrations/google/* (All 10 Google Cloud APIs including Ads & AdSense)
  if (url.pathname.startsWith('/api/integrations/google/')) {
    const gRes = await handleGoogleIntegrationsRoutes({
      request,
      url,
      env,
      db,
      bucket,
      ctx,
      userEmail,
      corsHeaders,
      generateSecureToken,
      isAllowedOpenerOrigin,
      sha256Hex,
    });
    if (gRes) return gRes;
  }

  return jsonResponse({ ok: false, error: 'Integration endpoint not found.' }, 404, corsHeaders);
}
