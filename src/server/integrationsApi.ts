import {
  EfrisAccountConfig,
  EfrisEnvironment,
  EfrisProductMapping,
  SocialAccountAnalytics,
  SocialAccountConnection,
  SocialConfiguredProviders,
  SocialPlatformId,
  SocialPostStatus,
  SocialScheduledPost,
} from '../types';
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
import { GoogleIntegrationConnection } from '../types';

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
  PINTEREST_APP_SECRET?: string;
  PINTEREST_CLIENT_SECRET?: string;
  PINTEREST_ACCESS_TOKEN?: string;
  PINTEREST_REDIRECT_URI?: string;
  TUMBLR_CONSUMER_KEY?: string;
  TUMBLR_CONSUMER_SECRET?: string;
  TUMBLR_CLIENT_ID?: string;
  TUMBLR_CLIENT_SECRET?: string;
  TUMBLR_REDIRECT_URI?: string;
  TELEGRAM_API_ID?: string;
  TELEGRAM_APP_API_HASH?: string;
  TELEGRAM_API_URI?: string;
}

const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '97897075021-g672moeae0a7i2834ipcjpot5u7fur8e.apps.googleusercontent.com';
const DEFAULT_WORKER_ORIGIN = 'https://brivu.shapesmm7.workers.dev';
const DEFAULT_META_VERIFY_TOKEN = 'BRIVU_VERIFY_2026';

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

const DEFAULT_EFRIS_SANDBOX_URL = 'https://efristest.ura.go.ug/efrisws/ws/taapp/getInformation';
const DEFAULT_EFRIS_PRODUCTION_URL = 'https://efris.ura.go.ug/efrisws/ws/taapp/getInformation';

export async function ensureIntegrationsD1Tables(
  db: any,
  executeD1Batch: (db: any, statements: any[], chunkSize?: number) => Promise<void>
): Promise<void> {
  if (!db) return;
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
      CREATE TABLE IF NOT EXISTS oauth_pending_states (
        state TEXT PRIMARY KEY,
        nonce_hash TEXT NOT NULL,
        user_email TEXT NOT NULL,
        provider TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        code_verifier TEXT,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_oauth_states_exp ON oauth_pending_states(expires_at)`),
  ];
  await executeD1Batch(db, statements, 20);
  // Safe additive migration for opener_origin used to target postMessage accurately
  try {
    await db.prepare(`ALTER TABLE oauth_pending_states ADD COLUMN opener_origin TEXT`).run();
  } catch {
    // Column already exists
  }
  await ensureAtprotoD1Tables(db);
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
  const host = parsed.hostname.toLowerCase();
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
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { valid: false, error: 'Internal or loopback endpoint URLs are not permitted.' };
  }
  return { valid: true, normalized: parsed.toString() };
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
    /^https:\/\/(briivu\.com|www\.briivu\.com|brivu\.shapesmm\.com|www\.brivu\.shapesmm\.com|brivu\.shapesmm7\.workers\.dev|ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i.test(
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

function getProviderRedirectUri(
  platform: SocialPlatformId,
  env: IntegrationsEnv,
  url: URL
): string {
  const defaultBase = String(env.APP_URL || DEFAULT_WORKER_ORIGIN || url.origin).replace(/\/+$/, '');
  const cleanOverride = (raw?: string) =>
    String(raw || '')
      .trim()
      .replace(/\s+/g, '')
      .replace(/\/auth\/social\/callback\/?$/i, '/callback');
  switch (platform) {
    case 'youtube':
      return cleanOverride(env.YOUTUBE_REDIRECT_URI) || `${DEFAULT_WORKER_ORIGIN}/callback`;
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
    case 'facebook':
    case 'instagram':
    case 'whatsapp':
      return cleanOverride(env.META_REDIRECT_URI) || `${defaultBase}/callback`;
    default:
      return `${defaultBase}/callback`;
  }
}

function getPinterestSecret(env: IntegrationsEnv): string {
  return String(env.PINTEREST_APP_SECRET || env.PINTEREST_CLIENT_SECRET || '').trim();
}

function getTumblrCredentials(env: IntegrationsEnv): { key: string; secret: string } {
  return {
    key: String(env.TUMBLR_CONSUMER_KEY || env.TUMBLR_CLIENT_ID || '').trim(),
    secret: String(env.TUMBLR_CONSUMER_SECRET || env.TUMBLR_CLIENT_SECRET || '').trim(),
  };
}

function getMetaCredentials(env: IntegrationsEnv): { appId: string; appSecret: string } {
  return {
    appId: String(env.META_APP_ID || '').trim(),
    appSecret: String(env.META_APP_SECRET || '').trim(),
  };
}

function getThreadsCredentials(env: IntegrationsEnv): { appId: string; appSecret: string } {
  return {
    appId: String(env.THREADS_APP_ID || env.META_APP_ID || '').trim(),
    appSecret: String(env.THREADS_APP_SECRET || env.META_APP_SECRET || '').trim(),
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
  const threads = getThreadsCredentials(env);
  const tumblr = getTumblrCredentials(env);
  const pinSecret = getPinterestSecret(env);
  return {
    metaOAuth: Boolean(meta.appId && meta.appSecret),
    threadsOAuth: Boolean(threads.appId && threads.appSecret),
    tiktokOAuth: Boolean(String(env.TIKTOK_CLIENT_KEY || '').trim() && String(env.TIKTOK_CLIENT_SECRET || '').trim()),
    youtubeOAuth: Boolean(
      String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim() &&
        String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim()
    ),
    linkedinOAuth: Boolean(
      String(env.LINKEDIN_CLIENT_ID || '').trim() && String(env.LINKEDIN_CLIENT_SECRET || '').trim()
    ),
    pinterestOAuth: Boolean(String(env.PINTEREST_APP_ID || '').trim() && pinSecret),
    pinterestEnvToken: Boolean(String(env.PINTEREST_ACCESS_TOKEN || '').trim()),
    tumblrOAuth: Boolean(tumblr.key && tumblr.secret),
    telegramApiConfigured: Boolean(
      String(env.TELEGRAM_API_ID || '').trim() && String(env.TELEGRAM_APP_API_HASH || '').trim()
    ),
    googleOAuthConfigured: Boolean(
      String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID).trim() &&
        String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim()
    ),
    googleMapsEnvKey: Boolean(String(env.GOOGLE_MAPS_API_KEY || '').trim()),
    googleAdsEnvDeveloperToken: Boolean(String(env.GOOGLE_ADS_DEVELOPER_TOKEN || '').trim()),
    callbackUrl: `${String(env.APP_URL || DEFAULT_WORKER_ORIGIN || url.origin).replace(/\/+$/, '')}/callback`,
    youtubeCallbackUrl: getProviderRedirectUri('youtube', env, url),
    blueskyOAuth: true,
    blueskyClientMetadataUrl: `${getAtprotoClientOrigin(env.APP_URL)}${ATPROTO_CLIENT_METADATA_PATH}`,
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
  const refreshToken = String(sec.refreshToken || '').trim();
  const expiresAt = Number(sec.expiresAt || 0);
  if (!refreshToken) return sec;
  if (!force && expiresAt > 0 && expiresAt - Date.now() > 2 * 60 * 1000) return sec;
  if (!force && expiresAt === 0) return sec;

  try {
    let nextAccessToken = '';
    let nextRefreshToken = refreshToken;
    let nextExpiresAt = 0;

    if (platform === 'tiktok') {
      const clientKey = String(env.TIKTOK_CLIENT_KEY || '').trim();
      const clientSecret = String(env.TIKTOK_CLIENT_SECRET || '').trim();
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
      const appId = String(env.PINTEREST_APP_ID || '').trim();
      const appSecret = getPinterestSecret(env);
      if (!appId || !appSecret) return sec;
      const res = await fetch('https://api.pinterest.com/v5/oauth/token', {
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

function mapEfrisTaxRateCode(taxCategory: string): { rateCode: string; taxRate: string } {
  switch (taxCategory) {
    case 'ZERO_RATED':
      return { rateCode: '02', taxRate: '0' };
    case 'EXEMPT':
      return { rateCode: '03', taxRate: '-' };
    case 'DEEMED':
      return { rateCode: '04', taxRate: '0.18' };
    case 'STANDARD':
    default:
      return { rateCode: '01', taxRate: '0.18' };
  }
}

function formatEfrisTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

async function callEfrisEndpoint(params: {
  endpointUrl: string;
  interfaceCode: 'T101' | 'T103' | 'T130' | 'T109';
  tin: string;
  deviceNo: string;
  apiKey?: string;
  contentObj: unknown;
}): Promise<{
  ok: boolean;
  httpStatus?: number;
  returnCode?: string;
  returnMessage?: string;
  raw?: any;
  error?: string;
}> {
  const urlCheck = validateSafeExternalHttpsUrl(params.endpointUrl);
  if (!urlCheck.valid || !urlCheck.normalized) {
    return { ok: false, error: urlCheck.error || 'Unsafe EFRIS URL.' };
  }

  const contentJson = JSON.stringify(params.contentObj ?? {});
  const contentB64 = btoa(unescape(encodeURIComponent(contentJson)));
  const envelope = {
    data: {
      content: contentB64,
      signature: '',
      dataDescription: {
        codeType: '0',
        encryptCode: '0',
        zipCode: '0',
      },
    },
    globalInfo: {
      appId: 'AP04',
      version: '1.1.20191201',
      dataExchangeId: `${Date.now()}${Math.floor(Math.random() * 1000)}`,
      interfaceCode: params.interfaceCode,
      requestCode: 'TP',
      requestTime: formatEfrisTimestamp(),
      responseCode: 'TA',
      userName: 'admin',
      deviceMAC: 'FFFFFFFFFFFF',
      deviceNo: params.deviceNo,
      tin: params.tin,
      brn: '',
      taxpayerID: '1',
      longitude: '32.5825',
      latitude: '0.3476',
      agentType: '0',
      extendField: {
        responseDateFormat: 'dd/MM/yyyy',
        responseTimeFormat: 'dd/MM/yyyy HH:mm:ss',
      },
    },
    returnStateInfo: {
      returnCode: '',
      returnMessage: '',
    },
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (params.apiKey && params.apiKey.trim()) {
    headers.Authorization = `Bearer ${params.apiKey.trim()}`;
    headers['X-EFRIS-API-Key'] = params.apiKey.trim();
  }

  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(urlCheck.normalized, {
      method: 'POST',
      headers,
      body: JSON.stringify(envelope),
      signal: ctrl.signal,
    });
    const text = await res.text().catch(() => '');
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    const returnCode = json?.returnStateInfo?.returnCode;
    const returnMessage =
      json?.returnStateInfo?.returnMessage ||
      json?.message ||
      json?.error ||
      (res.ok ? 'Responded' : `HTTP ${res.status}`);

    const accepted =
      res.ok &&
      (returnCode === '00' ||
        returnCode === undefined ||
        json?.ok === true ||
        json?.success === true);

    return {
      ok: Boolean(accepted),
      httpStatus: res.status,
      returnCode: returnCode ? String(returnCode) : undefined,
      returnMessage: String(returnMessage || ''),
      raw: json,
      ...(accepted ? {} : { error: `${returnCode ? `[${returnCode}] ` : ''}${returnMessage}` }),
    };
  } catch (err: any) {
    return {
      ok: false,
      error:
        err?.name === 'AbortError'
          ? 'URA EFRIS endpoint timed out after 9 seconds.'
          : String(err?.message || 'Failed to reach URA EFRIS endpoint.'),
    };
  } finally {
    clearTimeout(timeout);
  }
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
  analytics?: SocialAccountAnalytics;
  error?: string;
}> {
  const token = String(payload.accessToken || '').trim();
  const handle = String(payload.handle || '').trim();
  const displayName = String(payload.displayName || '').trim();
  const accountId = String(payload.accountId || '').trim();

  try {
    if (platform === 'telegram') {
      const botRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`);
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
      const chatId = String(payload.chatId || accountId || handle || '').trim();
      let subscribers = 0;
      if (chatId) {
        const countRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(token)}/getChatMemberCount?chat_id=${encodeURIComponent(chatId)}`
        );
        const countJson: any = await countRes.json().catch(() => ({}));
        if (countJson?.ok && typeof countJson.result === 'number') {
          subscribers = countJson.result;
        }
      }
      const botUsername = botJson.result?.username ? `@${botJson.result.username}` : handle;
      return {
        ok: true,
        displayName: displayName || botJson.result?.first_name || 'Telegram Business Bot',
        accountHandle: handle || botUsername || chatId || 'telegram',
        accountId: chatId || String(botJson.result?.id || ''),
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
      const phoneId = String(payload.phoneNumberId || accountId || '').trim();
      if (!phoneId) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: 'WhatsApp Phone Number ID is required.',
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
      };
    }

    if (platform === 'facebook') {
      const targetId = accountId || 'me';
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(targetId)}?fields=id,name,fan_count,followers_count`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.error?.message || 'Failed to verify Facebook Page access token.',
        };
      }
      const followers = Number(data.followers_count ?? data.fan_count ?? 0) || 0;
      return {
        ok: true,
        displayName: displayName || data.name || 'Facebook Page',
        accountHandle: handle || data.name || String(data.id || ''),
        accountId: String(data.id || targetId),
        analytics: {
          followers,
          reach: 0,
          impressions: 0,
          engagements: 0,
          clicks: 0,
          postsPublished: 0,
        },
      };
    }

    if (platform === 'instagram') {
      const targetId = accountId || 'me';
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(targetId)}?fields=id,username,followers_count,media_count`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) {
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
        accountId: String(data.id || targetId),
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
      const res = await fetch(
        `https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username,follower_count,likes_count,video_count`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data: any = await res.json().catch(() => ({}));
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
      const res = await fetch('https://api.pinterest.com/v5/user_account', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.code || (!data?.username && !data?.id)) {
        return {
          ok: false,
          displayName: '',
          accountHandle: '',
          accountId: '',
          error: data?.message || 'Failed to verify Pinterest access token.',
        };
      }
      return {
        ok: true,
        displayName: displayName || data.business_name || data.username || 'Pinterest Business',
        accountHandle: handle || (data.username ? `@${data.username}` : String(data.id || '')),
        accountId: String(data.id || data.username || accountId || ''),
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

async function dispatchSocialPlatformPost(params: {
  platform: SocialPlatformId;
  accountId: string;
  config: Record<string, any>;
  secret: Record<string, any>;
  content: string;
  mediaUrl?: string;
}): Promise<{ ok: boolean; externalPostId?: string; error?: string; at: string }> {
  const at = new Date().toISOString();
  const token = String(params.secret?.accessToken || '').trim();
  if (!token) {
    return { ok: false, error: `No server credential stored for ${params.platform}.`, at };
  }
  const fullText = params.content.trim();

  try {
    if (params.platform === 'telegram') {
      const chatId = String(params.config?.chatId || params.accountId || '').trim();
      if (!chatId) {
        return { ok: false, error: 'Telegram Channel / Group Chat ID is missing.', at };
      }
      const isPhoto = Boolean(params.mediaUrl && /^https:\/\//i.test(params.mediaUrl));
      const endpoint = isPhoto
        ? `https://api.telegram.org/bot${encodeURIComponent(token)}/sendPhoto`
        : `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
      const body = isPhoto
        ? { chat_id: chatId, photo: params.mediaUrl, caption: fullText.slice(0, 1024) }
        : { chat_id: chatId, text: fullText.slice(0, 4096) };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        return { ok: false, error: json?.description || 'Telegram failed to publish post.', at };
      }
      return { ok: true, externalPostId: String(json.result?.message_id || ''), at };
    }

    if (params.platform === 'facebook') {
      const pageId = String(params.accountId || 'me').trim();
      const usePhoto = Boolean(params.mediaUrl && /^https:\/\//i.test(params.mediaUrl));
      const endpoint = usePhoto
        ? `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/photos`
        : `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`;
      const body = usePhoto ? { url: params.mediaUrl, caption: fullText } : { message: fullText };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || json?.error) {
        return { ok: false, error: json?.error?.message || 'Facebook failed to publish post.', at };
      }
      return { ok: true, externalPostId: String(json.post_id || json.id || ''), at };
    }

    if (params.platform === 'instagram') {
      const igId = String(params.accountId || '').trim();
      if (!igId) return { ok: false, error: 'Instagram Business Account ID is missing.', at };
      if (!params.mediaUrl || !/^https:\/\//i.test(params.mediaUrl)) {
        return { ok: false, error: 'Instagram Graph API requires a public https:// image URL.', at };
      }
      const createRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ image_url: params.mediaUrl, caption: fullText.slice(0, 2200) }),
        }
      );
      const createJson: any = await createRes.json().catch(() => ({}));
      if (!createRes.ok || createJson?.error || !createJson?.id) {
        return { ok: false, error: createJson?.error?.message || 'Instagram media container error.', at };
      }
      const pubRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ creation_id: createJson.id }),
        }
      );
      const pubJson: any = await pubRes.json().catch(() => ({}));
      if (!pubRes.ok || pubJson?.error) {
        return { ok: false, error: pubJson?.error?.message || 'Instagram failed to publish.', at };
      }
      return { ok: true, externalPostId: String(pubJson.id || createJson.id), at };
    }

    if (params.platform === 'threads') {
      const threadsUserId = String(params.accountId || 'me').trim();
      const useImage = Boolean(params.mediaUrl && /^https:\/\//i.test(params.mediaUrl));
      const containerBody = useImage
        ? { media_type: 'IMAGE', image_url: params.mediaUrl, text: fullText.slice(0, 500) }
        : { media_type: 'TEXT', text: fullText.slice(0, 500) };
      const createRes = await fetch(
        `https://graph.threads.net/v1.0/${encodeURIComponent(threadsUserId)}/threads`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(containerBody),
        }
      );
      const createJson: any = await createRes.json().catch(() => ({}));
      if (!createRes.ok || createJson?.error || !createJson?.id) {
        return { ok: false, error: createJson?.error?.message || 'Threads container error.', at };
      }
      const pubRes = await fetch(
        `https://graph.threads.net/v1.0/${encodeURIComponent(threadsUserId)}/threads_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ creation_id: createJson.id }),
        }
      );
      const pubJson: any = await pubRes.json().catch(() => ({}));
      if (!pubRes.ok || pubJson?.error) {
        return { ok: false, error: pubJson?.error?.message || 'Threads failed to publish.', at };
      }
      return { ok: true, externalPostId: String(pubJson.id || createJson.id), at };
    }

    if (params.platform === 'whatsapp') {
      const phoneNumberId = String(params.config?.phoneNumberId || params.accountId || '').trim();
      const recipientPhone = String(params.config?.defaultRecipient || '').trim();
      if (!phoneNumberId || !recipientPhone) {
        return {
          ok: false,
          error: 'WhatsApp requires Phone Number ID & Broadcast/Recipient number in channel settings.',
          at,
        };
      }
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: recipientPhone.replace(/[^\d]/g, ''),
            type: 'text',
            text: { preview_url: true, body: fullText.slice(0, 4096) },
          }),
        }
      );
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || json?.error) {
        return { ok: false, error: json?.error?.message || 'WhatsApp failed to dispatch message.', at };
      }
      return { ok: true, externalPostId: String(json.messages?.[0]?.id || ''), at };
    }

    if (params.platform === 'tiktok') {
      if (!params.mediaUrl || !/^https:\/\//i.test(params.mediaUrl)) {
        return {
          ok: false,
          error: 'TikTok Content Posting API requires a public https:// photo or video URL.',
          at,
        };
      }
      const res = await fetch(`https://open.tiktokapis.com/v2/post/publish/content/init/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          post_info: { title: params.content.slice(0, 150), privacy_level: 'PUBLIC_TO_EVERYONE' },
          source_info: { source: 'PULL_FROM_URL', photo_images: [params.mediaUrl], photo_cover_index: 0 },
          post_mode: 'DIRECT_POST',
          media_type: 'PHOTO',
        }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || (json?.error?.code && json.error.code !== 'ok')) {
        return { ok: false, error: json?.error?.message || 'TikTok failed to publish photo post.', at };
      }
      return { ok: true, externalPostId: String(json?.data?.publish_id || ''), at };
    }

    if (params.platform === 'youtube') {
      return {
        ok: false,
        error: 'YouTube Data API v3 requires a video upload; Community text posts are not exposed via public API.',
        at,
      };
    }

    if (params.platform === 'linkedin') {
      const personId = String(params.accountId || '').trim();
      if (!personId) {
        return { ok: false, error: 'LinkedIn Member ID is missing. Reconnect LinkedIn.', at };
      }
      const author = personId.startsWith('urn:li:') ? personId : `urn:li:person:${personId}`;
      const hasUrl = Boolean(params.mediaUrl && /^https:\/\//i.test(params.mediaUrl));
      const payload = {
        author,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: { text: fullText.slice(0, 3000) },
            shareMediaCategory: hasUrl ? 'ARTICLE' : 'NONE',
            ...(hasUrl
              ? {
                  media: [
                    {
                      status: 'READY',
                      originalUrl: params.mediaUrl,
                    },
                  ],
                }
              : {}),
          },
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
        },
      };
      const res = await fetch('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Restli-Protocol-Version': '2.0.0',
        },
        body: JSON.stringify(payload),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: json?.message || `LinkedIn publish failed (HTTP ${res.status}).`, at };
      }
      return { ok: true, externalPostId: String(json.id || res.headers.get('x-restli-id') || ''), at };
    }

    if (params.platform === 'pinterest') {
      if (!params.mediaUrl || !/^https:\/\//i.test(params.mediaUrl)) {
        return { ok: false, error: 'Pinterest API requires a public https:// image URL to create a Pin.', at };
      }
      let boardId = String(params.config?.boardId || '').trim();
      if (!boardId) {
        const bRes = await fetch('https://api.pinterest.com/v5/boards?page_size=1', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const bJson: any = await bRes.json().catch(() => ({}));
        boardId = String(bJson?.items?.[0]?.id || '').trim();
      }
      if (!boardId) {
        return { ok: false, error: 'Create a Pinterest Board first (or enter a Board ID in channel settings).', at };
      }
      const res = await fetch('https://api.pinterest.com/v5/pins', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          board_id: boardId,
          title: fullText.slice(0, 100),
          description: fullText.slice(0, 800),
          media_source: {
            source_type: 'image_url',
            url: params.mediaUrl,
          },
        }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || !json?.id) {
        return { ok: false, error: json?.message || `Pinterest publish failed (HTTP ${res.status}).`, at };
      }
      return { ok: true, externalPostId: String(json.id), at };
    }

    if (params.platform === 'tumblr') {
      const blogIdentifier = String(params.config?.blogName || params.accountId || '').trim();
      if (!blogIdentifier) {
        return { ok: false, error: 'Tumblr blog name is missing. Reconnect Tumblr.', at };
      }
      const contentBlocks: Array<Record<string, any>> = [{ type: 'text', text: fullText }];
      if (params.mediaUrl && /^https:\/\//i.test(params.mediaUrl)) {
        contentBlocks.push({
          type: 'image',
          media: [{ url: params.mediaUrl }],
        });
      }
      const res = await fetch(
        `https://api.tumblr.com/v2/blog/${encodeURIComponent(blogIdentifier)}/posts`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ content: contentBlocks }),
        }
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
        error: 'Bluesky publishing requires an AT Protocol OAuth session.',
        at,
      };
    }

    if (params.platform === 'mastodon') {
      const instOrigin = String(params.config?.instanceUrl || 'https://mastodon.social').replace(/\/+$/, '');
      const check = validateSafeExternalHttpsUrl(instOrigin);
      if (!check.valid) return { ok: false, error: 'Invalid Mastodon instance URL.', at };
      const res = await fetch(`${new URL(check.normalized!).origin}/api/v1/statuses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: fullText.slice(0, 500),
        }),
      });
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

export async function runScheduledSocialPostsSweep(db: any, appUrl?: string): Promise<number> {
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
    let processed = 0;

    for (const post of posts) {
      const platforms = safeJsonParse<SocialPlatformId[]>(post.platforms_json, []);
      const results: Record<string, { ok: boolean; externalPostId?: string; error?: string; at: string }> = {};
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
              });
        results[platform] = res;
        if (res.ok) successCount += 1;
      }

      const nextStatus: SocialPostStatus = successCount > 0 ? 'published' : 'failed';
      await db
        .prepare(
          `UPDATE social_posts SET status = ?, published_at = ?, results_json = ?, updated_at = ? WHERE id = ?`
        )
        .bind(
          nextStatus,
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
  const isApiIntegrations = url.pathname.startsWith('/api/integrations/');
  if (!isOAuthCallback && !isApiIntegrations) return null;

  // 0. Meta Webhook Verification (GET /callback?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...)
  if (
    isOAuthCallback &&
    request.method === 'GET' &&
    url.searchParams.has('hub.mode') &&
    url.searchParams.has('hub.challenge')
  ) {
    const mode = url.searchParams.get('hub.mode') || '';
    const token = url.searchParams.get('hub.verify_token') || '';
    const challenge = url.searchParams.get('hub.challenge') || '';
    const expectedToken = String(env.META_VERIFY_TOKEN || DEFAULT_META_VERIFY_TOKEN).trim();
    if (mode === 'subscribe' && expectedToken && timingSafeEqualStr(token, expectedToken)) {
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

  // 0b. Meta Webhook Event Delivery (POST /callback)
  if (isOAuthCallback && request.method === 'POST') {
    const rawBody = await request.text().catch(() => '');
    const sigHeader = request.headers.get('X-Hub-Signature-256') || '';
    const metaSecret = String(env.META_APP_SECRET || '').trim();
    if (metaSecret && sigHeader.startsWith('sha256=')) {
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
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  if (db) {
    await ensureIntegrationsD1Tables(db, executeD1Batch);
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
      const safeTargetOrigin =
        targetOrigin && isAllowedOpenerOrigin(targetOrigin, env, url.origin)
          ? JSON.stringify(targetOrigin)
          : 'window.location.origin';
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Briivu Authorization</title></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;"><div style="text-align:center;padding:24px;max-width:420px;"><h2 style="margin:0 0 8px;font-size:18px;">${escapeHtml(
        message
      )}</h2><p style="margin:0;font-size:13px;color:#475569;">${escapeHtml(
        String(payload.error || 'You can close this window now.')
      )}</p></div><script>(function(){try{if(window.opener){window.opener.postMessage(${safeJson},${safeTargetOrigin});}}catch(e){}setTimeout(function(){window.close();},900);})();</script></body></html>`;
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Set-Cookie': 'oauth_state_nonce=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None',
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
          appUrl: env.APP_URL,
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

      if (provider === 'facebook' || provider === 'instagram' || provider === 'whatsapp') {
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
      } else if (provider === 'tiktok') {
        const clientKey = String(env.TIKTOK_CLIENT_KEY || '').trim();
        const clientSecret = String(env.TIKTOK_CLIENT_SECRET || '').trim();
        if (!clientKey || !clientSecret) {
          throw new Error('TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET must be configured on the Cloudflare Worker.');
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
        const appId = String(env.PINTEREST_APP_ID || '').trim();
        const appSecret = getPinterestSecret(env);
        if (!appId || !appSecret) {
          throw new Error('PINTEREST_APP_ID and PINTEREST_APP_SECRET are required for Pinterest OAuth.');
        }
        const form = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        });
        const tokenRes = await fetch('https://api.pinterest.com/v5/oauth/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${safeBase64(`${appId}:${appSecret}`)}`,
          },
          body: form.toString(),
        });
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.message || 'Pinterest OAuth exchange failed.');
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
      } else {
        throw new Error(`OAuth callback is not supported for ${provider}.`);
      }

      const verified = await verifyAndExtractSocialProfile(provider, { accessToken });
      const nowIso = new Date().toISOString();
      const rowId = `int_${stateRow.user_email}_${provider}`;
      const connCfg: Record<string, any> = {
        authMethod: 'oauth',
        ...(provider === 'tumblr' && verified.accountId ? { blogName: verified.accountId } : {}),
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
          JSON.stringify({ accessToken, refreshToken, expiresAt }),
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

  // Authenticate Briivu owner/session for all /api/integrations/* routes
  const claimedEmail = url.searchParams.get('email') || request.headers.get('X-User-Email') || '';
  const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, claimedEmail);
  if (!sessionCheck.ok && sessionCheck.response) {
    return sessionCheck.response;
  }
  const userEmail = resolveStorageOwnerEmail(sessionCheck.session, claimedEmail);
  if (!userEmail || !userEmail.includes('@')) {
    return jsonResponse({ ok: false, error: 'Sign in to Briivu to manage integrations.' }, 401, corsHeaders);
  }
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

    let efrisConfig: Partial<EfrisAccountConfig> | null = null;
    const socialConnections: SocialAccountConnection[] = [];

    for (const row of connRows?.results || []) {
      const cfg = safeJsonParse<Record<string, any>>(row.config_json, {});
      const sec = safeJsonParse<Record<string, any>>(row.secret_json, {});
      if (row.provider === 'efris') {
        efrisConfig = {
          connected: row.status === 'connected',
          tin: cfg.tin || '',
          deviceNo: cfg.deviceNo || '',
          legalName: cfg.legalName || row.display_name || '',
          branchName: cfg.branchName || 'Main Branch',
          environment: (cfg.environment as EfrisEnvironment) || 'sandbox',
          integrationMode:
            cfg.integrationMode === 'efris_middleware' ? 'efris_middleware' : 'system_to_system',
          endpointUrl: cfg.endpointUrl || DEFAULT_EFRIS_SANDBOX_URL,
          autoSyncProducts: cfg.autoSyncProducts ?? true,
          autoFiscalizeReceipts: cfg.autoFiscalizeReceipts ?? true,
          hasApiSecret: Boolean(sec.apiKey || sec.privateKey),
          secretHint: maskSecret(sec.apiKey || sec.privateKey),
          lastTestedAt: cfg.lastTestedAt,
          lastSyncAt: row.last_synced_at || undefined,
          statusMessage: cfg.statusMessage,
        };
      } else if (VALID_SOCIAL_PLATFORMS.has(row.provider as SocialPlatformId)) {
        socialConnections.push({
          platform: row.provider as SocialPlatformId,
          connected: row.status === 'connected',
          authMethod: cfg.authMethod === 'oauth' ? 'oauth' : 'token',
          accountName: row.display_name || undefined,
          handle: row.account_handle || undefined,
          externalAccountId: row.account_id || undefined,
          pageOrChannelId: cfg.chatId || cfg.phoneNumberId || cfg.boardId || cfg.blogName || row.account_id || undefined,
          instanceUrl: cfg.instanceUrl || undefined,
          hasSecret: Boolean(sec.accessToken),
          secretHint: row.provider === 'bluesky' ? undefined : maskSecret(sec.accessToken),
          connectedAt: row.updated_at,
          lastAnalyticsSyncAt: row.last_synced_at || undefined,
          analytics: safeJsonParse<SocialAccountAnalytics | undefined>(row.analytics_json, undefined),
        });
      } else if (row.category === 'google') {
        // Collected separately below
      }
    }

    const googleConnections: GoogleIntegrationConnection[] = (connRows?.results || [])
      .filter((r: any) => r.category === 'google')
      .map(mapGoogleRowToConnection)
      .filter(Boolean) as GoogleIntegrationConnection[];

    const efrisMappings: EfrisProductMapping[] = (mapRows?.results || []).map((r: any) => ({
      productId: r.product_id,
      productName: r.product_name,
      sku: r.sku || r.product_id,
      commodityCode: r.commodity_code || '50202300',
      commodityName: r.commodity_name || 'General Retail & Consumer Goods',
      measureUnitCode: r.measure_unit_code || '101',
      measureUnitLabel: r.measure_unit_label || 'Piece (pcs)',
      taxCategory: r.tax_category,
      sellingPrice: Number(r.selling_price || 0),
      taxRate: Number(r.tax_rate ?? 18),
      uraGoodsCode: r.ura_goods_code || undefined,
      syncStatus: r.sync_status,
      lastSyncedAt: r.last_synced_at || undefined,
      lastError: r.last_error || undefined,
    }));

    const socialPosts: SocialScheduledPost[] = (postRows?.results || []).map((p: any) => ({
      id: p.id,
      platforms: safeJsonParse<SocialPlatformId[]>(p.platforms_json, []),
      content: p.content,
      mediaUrl: p.media_url || undefined,
      linkedProductId: p.product_id || undefined,
      linkedProductName: p.product_name || undefined,
      status: p.status,
      scheduledFor: p.scheduled_for || undefined,
      publishedAt: p.published_at || undefined,
      deliveryResults: safeJsonParse(p.results_json, undefined),
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));

    const configuredProviders = buildConfiguredProvidersSummary(env, url);
    return jsonResponse(
      { ok: true, efrisConfig, efrisMappings, socialConnections, googleConnections, socialPosts, configuredProviders },
      200,
      corsHeaders
    );
  }

  // 3. POST /api/integrations/efris/connect
  if (url.pathname === '/api/integrations/efris/connect' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const tin = String(body.tin || '').replace(/\s+/g, '').trim();
    const deviceNo = String(body.deviceNo || '').trim();
    const legalName = String(body.legalName || '').trim();
    const branchName = String(body.branchName || 'Main Branch').trim() || 'Main Branch';
    const environment: EfrisEnvironment = body.environment === 'production' ? 'production' : 'sandbox';
    const integrationMode =
      body.integrationMode === 'efris_middleware' ? 'efris_middleware' : 'system_to_system';
    const endpointUrl =
      String(body.endpointUrl || '').trim() ||
      (environment === 'production' ? DEFAULT_EFRIS_PRODUCTION_URL : DEFAULT_EFRIS_SANDBOX_URL);

    if (!/^\d{10}$/.test(tin)) {
      return jsonResponse({ ok: false, error: 'Uganda TIN must be exactly 10 digits.' }, 400, corsHeaders);
    }
    if (!deviceNo) {
      return jsonResponse({ ok: false, error: 'URA EFRIS Device / System No. is required.' }, 400, corsHeaders);
    }
    const urlCheck = validateSafeExternalHttpsUrl(endpointUrl);
    if (!urlCheck.valid) {
      return jsonResponse({ ok: false, error: urlCheck.error }, 400, corsHeaders);
    }

    const existing: any = await db
      .prepare(`SELECT secret_json FROM integrations_connections WHERE user_email = ? AND provider = 'efris' LIMIT 1`)
      .bind(userEmail)
      .first();
    const prevSecret = safeJsonParse<Record<string, any>>(existing?.secret_json, {});
    const newSecret = {
      apiKey:
        body.apiSecret !== undefined && String(body.apiSecret).trim()
          ? String(body.apiSecret).trim()
          : prevSecret.apiKey || '',
      privateKey:
        body.privateKey !== undefined && String(body.privateKey).trim()
          ? String(body.privateKey).trim()
          : prevSecret.privateKey || '',
    };

    const nowIso = new Date().toISOString();
    const cfg = {
      tin,
      deviceNo,
      legalName,
      branchName,
      environment,
      integrationMode,
      endpointUrl: urlCheck.normalized,
      autoSyncProducts: Boolean(body.autoSyncProducts ?? true),
      autoFiscalizeReceipts: Boolean(body.autoFiscalizeReceipts ?? true),
    };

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
        legalName || `TIN ${tin}`,
        tin,
        deviceNo,
        JSON.stringify(cfg),
        JSON.stringify(newSecret),
        nowIso
      )
      .run();

    return jsonResponse(
      {
        ok: true,
        config: {
          connected: true,
          ...cfg,
          hasApiSecret: Boolean(newSecret.apiKey || newSecret.privateKey),
          secretHint: maskSecret(newSecret.apiKey || newSecret.privateKey),
          updatedAt: nowIso,
        },
      },
      200,
      corsHeaders
    );
  }

  // 4. POST /api/integrations/efris/test
  if (url.pathname === '/api/integrations/efris/test' && request.method === 'POST') {
    const conn: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = 'efris' LIMIT 1`)
      .bind(userEmail)
      .first();
    if (!conn) {
      return jsonResponse({ ok: false, error: 'Save your URA EFRIS account details first.' }, 404, corsHeaders);
    }
    const cfg = safeJsonParse<Record<string, any>>(conn.config_json, {});
    const sec = safeJsonParse<Record<string, any>>(conn.secret_json, {});
    const res = await callEfrisEndpoint({
      endpointUrl: cfg.endpointUrl || DEFAULT_EFRIS_SANDBOX_URL,
      interfaceCode: 'T101',
      tin: cfg.tin || '',
      deviceNo: cfg.deviceNo || '',
      apiKey: sec.apiKey,
      contentObj: {},
    });
    const nowIso = new Date().toISOString();
    const statusMessage = res.ok
      ? `URA EFRIS responded (${res.returnMessage || 'OK'}).`
      : res.error || 'Could not reach URA EFRIS.';
    const nextCfg = { ...cfg, lastTestedAt: nowIso, statusMessage };
    await db
      .prepare(`UPDATE integrations_connections SET config_json = ?, updated_at = ? WHERE user_email = ? AND provider = 'efris'`)
      .bind(JSON.stringify(nextCfg), nowIso, userEmail)
      .run();

    return jsonResponse(
      { ok: res.ok, returnCode: res.returnCode, message: statusMessage },
      res.ok ? 200 : 502,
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

    const conn: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = 'efris' LIMIT 1`)
      .bind(userEmail)
      .first();
    if (!conn || conn.status !== 'connected') {
      return jsonResponse({ ok: false, error: 'Connect your URA EFRIS account first.' }, 400, corsHeaders);
    }

    const cfg = safeJsonParse<Record<string, any>>(conn.config_json, {});
    const sec = safeJsonParse<Record<string, any>>(conn.secret_json, {});
    const t130Items = mappings.map((m) => {
      const rateInfo = mapEfrisTaxRateCode(m.taxCategory || 'STANDARD');
      return {
        operationType: m.uraGoodsCode ? '102' : '101',
        goodsName: String(m.productName || '').slice(0, 200),
        goodsCode: String(m.sku || m.productId || '').slice(0, 50),
        measureUnit: String(m.measureUnitCode || '101'),
        unitPrice: String(Number(m.sellingPrice || 0)),
        currency: '101',
        commodityCategoryId: String(m.commodityCode || '50202300'),
        haveExciseTax: '102',
        stockPrewarning: '5',
        havePieceUnit: '102',
        goodsTypeCode: '101',
        taxRateCode: rateInfo.rateCode,
        taxRate: rateInfo.taxRate,
      };
    });

    const efrisRes = await callEfrisEndpoint({
      endpointUrl: cfg.endpointUrl || DEFAULT_EFRIS_SANDBOX_URL,
      interfaceCode: 'T130',
      tin: cfg.tin || '',
      deviceNo: cfg.deviceNo || '',
      apiKey: sec.apiKey,
      contentObj: t130Items,
    });

    const nowIso = new Date().toISOString();
    const updatedMappings: EfrisProductMapping[] = mappings.map((m) => ({
      ...m,
      syncStatus: efrisRes.ok ? 'synced' : 'error',
      lastSyncedAt: efrisRes.ok ? nowIso : m.lastSyncedAt,
      lastError: efrisRes.ok ? undefined : efrisRes.error || 'EFRIS sync rejected',
    }));

    const stmts = updatedMappings.map((m) =>
      db
        .prepare(
          `INSERT INTO efris_product_mappings
            (id, user_email, product_id, product_name, sku, commodity_code, commodity_name, measure_unit_code, measure_unit_label, tax_category, selling_price, tax_rate, ura_goods_code, sync_status, last_synced_at, last_error, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_email, product_id) DO UPDATE SET
             product_name = excluded.product_name,
             sku = excluded.sku,
             commodity_code = excluded.commodity_code,
             commodity_name = excluded.commodity_name,
             measure_unit_code = excluded.measure_unit_code,
             measure_unit_label = excluded.measure_unit_label,
             tax_category = excluded.tax_category,
             selling_price = excluded.selling_price,
             tax_rate = excluded.tax_rate,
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
          Number(m.sellingPrice || 0),
          Number(m.taxRate ?? 18),
          m.uraGoodsCode || null,
          m.syncStatus,
          m.lastSyncedAt || null,
          m.lastError || null,
          nowIso
        )
    );
    await executeD1Batch(db, stmts, 25);

    if (efrisRes.ok) {
      await db
        .prepare(`UPDATE integrations_connections SET last_synced_at = ?, updated_at = ? WHERE user_email = ? AND provider = 'efris'`)
        .bind(nowIso, nowIso, userEmail)
        .run();
    }

    return jsonResponse(
      {
        ok: efrisRes.ok,
        mappings: updatedMappings,
        message: efrisRes.ok
          ? `Synced ${updatedMappings.length} product(s) to URA EFRIS.`
          : efrisRes.error || 'URA EFRIS sync failed.',
      },
      efrisRes.ok ? 200 : 502,
      corsHeaders
    );
  }

  // 6. POST /api/integrations/efris/disconnect
  if (url.pathname === '/api/integrations/efris/disconnect' && request.method === 'POST') {
    await db
      .prepare(`DELETE FROM integrations_connections WHERE user_email = ? AND provider = 'efris'`)
      .bind(userEmail)
      .run();
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  // 7. GET /api/integrations/social/oauth/url
  if (url.pathname === '/api/integrations/social/oauth/url' && request.method === 'GET') {
    const platform = String(url.searchParams.get('platform') || '').trim() as SocialPlatformId;
    if (
      !VALID_SOCIAL_PLATFORMS.has(platform) ||
      platform === 'telegram' ||
      platform === 'mastodon'
    ) {
      return jsonResponse({ ok: false, error: 'OAuth popup is not used for this platform. Use the direct form below.' }, 400, corsHeaders);
    }

    const reqOrigin = request.headers.get('Origin') || '';
    const openerOrigin = isAllowedOpenerOrigin(reqOrigin, env, url.origin) ? reqOrigin : '';
    const state = generateSecureToken(24);
    const nonce = generateSecureToken(24);
    const nonceHash = await sha256Hex(nonce);

    if (platform === 'bluesky') {
      const identifier = String(url.searchParams.get('identifier') || '').trim();
      try {
        const atStart = await startAtprotoOAuth({
          db,
          appUrl: env.APP_URL,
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
        return jsonResponse(
          { ok: true, authUrl: atStart.authUrl, redirectUri: atStart.redirectUri },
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
    if (platform === 'facebook' || platform === 'instagram' || platform === 'whatsapp') {
      const { appId } = getMetaCredentials(env);
      if (!appId) {
        return jsonResponse(
          { ok: false, error: 'META_APP_ID is not configured on the Cloudflare Worker yet. Add META_APP_ID and META_APP_SECRET in Cloudflare settings or use Direct Token connect.' },
          400,
          corsHeaders
        );
      }
      const scopes =
        platform === 'whatsapp'
          ? 'whatsapp_business_management,whatsapp_business_messaging'
          : platform === 'instagram'
          ? 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement'
          : 'pages_manage_posts,pages_read_engagement,pages_show_list';
      const u = new URL('https://www.facebook.com/v21.0/dialog/oauth');
      u.searchParams.set('client_id', appId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', scopes);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('display', 'page');
      authUrl = u.toString();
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
      u.searchParams.set('scope', 'threads_basic,threads_content_publish,threads_manage_insights');
      u.searchParams.set('response_type', 'code');
      authUrl = u.toString();
    } else if (platform === 'tiktok') {
      const clientKey = String(env.TIKTOK_CLIENT_KEY || '').trim();
      if (!clientKey) {
        return jsonResponse(
          { ok: false, error: 'TIKTOK_CLIENT_KEY is not configured on the Cloudflare Worker.' },
          400,
          corsHeaders
        );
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
      const appId = String(env.PINTEREST_APP_ID || '').trim();
      const appSecret = getPinterestSecret(env);
      if (!appId || !appSecret) {
        return jsonResponse(
          {
            ok: false,
            error: env.PINTEREST_ACCESS_TOKEN
              ? 'PINTEREST_APP_SECRET is not set yet. Click "Use Cloudflare Saved Token" to connect Pinterest immediately, or add PINTEREST_APP_SECRET in Cloudflare.'
              : 'PINTEREST_APP_ID and PINTEREST_APP_SECRET are not configured on the Cloudflare Worker.',
          },
          400,
          corsHeaders
        );
      }
      const u = new URL('https://www.pinterest.com/oauth/');
      u.searchParams.set('client_id', appId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', 'user_accounts:read,boards:read,pins:read,pins:write');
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
    }

    const nowMs = Date.now();
    await db
      .prepare(
        `INSERT INTO oauth_pending_states (state, nonce_hash, user_email, provider, redirect_uri, opener_origin, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(state, nonceHash, userEmail, platform, redirectUri, openerOrigin || null, nowMs, nowMs + 10 * 60 * 1000)
      .run();

    return jsonResponse(
      { ok: true, authUrl, redirectUri },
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
    const envToken = String(env.PINTEREST_ACCESS_TOKEN || '').trim();
    if (!envToken) {
      return jsonResponse({ ok: false, error: 'PINTEREST_ACCESS_TOKEN is not configured on the Cloudflare Worker.' }, 400, corsHeaders);
    }
    const verified = await verifyAndExtractSocialProfile('pinterest', {
      accessToken: envToken,
      handle: body.handle,
      displayName: body.displayName,
    });
    if (!verified.ok) {
      return jsonResponse({ ok: false, error: verified.error || 'Could not verify saved Pinterest token.' }, 400, corsHeaders);
    }
    const nowIso = new Date().toISOString();
    const cfg = {
      authMethod: 'token',
      source: 'env',
      boardId: body.boardId ? String(body.boardId).trim() : undefined,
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
    const accessToken = String(body.accessToken || '').trim();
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

    const verified = await verifyAndExtractSocialProfile(platform, {
      accessToken,
      appPassword: appPassword || undefined,
      accountId: body.accountId,
      handle: body.handle,
      displayName: body.displayName,
      chatId: body.chatId,
      phoneNumberId: body.phoneNumberId,
      instanceUrl: body.instanceUrl,
    });
    if (!verified.ok) {
      return jsonResponse({ ok: false, error: verified.error || 'Verification failed.' }, 400, corsHeaders);
    }

    const finalAccessToken = verified.accessTokenOverride || accessToken;
    const nowIso = new Date().toISOString();
    const cfg = {
      authMethod: 'token',
      chatId: body.chatId ? String(body.chatId).trim() : undefined,
      phoneNumberId: body.phoneNumberId ? String(body.phoneNumberId).trim() : undefined,
      defaultRecipient: body.defaultRecipient ? String(body.defaultRecipient).trim() : undefined,
      instanceUrl: verified.instanceUrl || (body.instanceUrl ? String(body.instanceUrl).trim() : undefined),
      boardId: body.boardId ? String(body.boardId).trim() : undefined,
      blogName: body.blogName ? String(body.blogName).trim() : platform === 'tumblr' ? verified.accountId : undefined,
    };

    const secretPayload: Record<string, any> = {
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
      authMethod: 'token',
      accountName: verified.displayName,
      handle: verified.accountHandle,
      externalAccountId: verified.accountId,
      pageOrChannelId: cfg.chatId || cfg.phoneNumberId || cfg.boardId || cfg.blogName || verified.accountId,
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

    // Immediate publish across selected connected accounts
    const results: Partial<
      Record<SocialPlatformId, { ok: boolean; externalPostId?: string; error?: string; at: string }>
    > = {};
    let successCount = 0;

    for (const platform of platforms) {
      const conn: any = await db
        .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
        .bind(userEmail, platform)
        .first();
      if (!conn || conn.status !== 'connected') {
        results[platform] = { ok: false, error: `${platform} is not connected.`, at: nowIso };
        continue;
      }
      const cfg = safeJsonParse<Record<string, any>>(conn.config_json, {});
      let res: { ok: boolean; externalPostId?: string; error?: string; at: string };
      if (platform === 'bluesky') {
        res = await publishAtprotoPost({
          db,
          row: conn,
          appUrl: env.APP_URL,
          content,
          mediaUrl: body.mediaUrl || undefined,
          mediaDataUrl: typeof body.mediaDataUrl === 'string' ? body.mediaDataUrl : undefined,
          mediaMimeType: typeof body.mediaMimeType === 'string' ? body.mediaMimeType : undefined,
          mediaAlt: typeof body.mediaAlt === 'string' ? body.mediaAlt : undefined,
        });
      } else {
        const sec = await refreshSocialAccessTokenIfNeeded(db, conn, env);
        res = await dispatchSocialPlatformPost({
          platform,
          accountId: conn.account_id || '',
          config: cfg,
          secret: sec,
          content,
          mediaUrl: body.mediaUrl || undefined,
        });
      }
      results[platform] = res;
      if (res.ok) successCount += 1;
    }

    const finalStatus: SocialPostStatus = successCount > 0 ? 'published' : 'failed';
    const firstErr = Object.values(results).find((r) => r && !r.ok)?.error;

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
        body.mediaUrl || null,
        body.linkedProductId || null,
        body.linkedProductName || null,
        finalStatus,
        successCount > 0 ? nowIso : null,
        JSON.stringify(results),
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
      status: finalStatus,
      publishedAt: successCount > 0 ? nowIso : undefined,
      deliveryResults: results,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    return jsonResponse(
      {
        ok: successCount > 0,
        post,
        error: successCount === 0 ? firstErr || 'Publishing failed.' : undefined,
      },
      successCount > 0 ? 200 : 502,
      corsHeaders
    );
  }

  // 11. DELETE /api/integrations/social/posts/:id
  if (url.pathname.startsWith('/api/integrations/social/posts/') && request.method === 'DELETE') {
    const postId = decodeURIComponent(url.pathname.split('/api/integrations/social/posts/')[1] || '').trim();
    if (!postId) {
      return jsonResponse({ ok: false, error: 'Missing post ID.' }, 400, corsHeaders);
    }
    await db
      .prepare(`DELETE FROM social_posts WHERE id = ? AND user_email = ?`)
      .bind(postId, userEmail)
      .run();
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  // 12. GET /api/integrations/social/analytics
  if (url.pathname === '/api/integrations/social/analytics' && request.method === 'GET') {
    const connRows: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND category = 'social'`)
      .bind(userEmail)
      .all();
    const postCountRes: any = await db
      .prepare(`SELECT status, platforms_json FROM social_posts WHERE user_email = ?`)
      .bind(userEmail)
      .all();

    const postCountsByPlatform: Record<string, number> = {};
    for (const p of postCountRes?.results || []) {
      if (p.status !== 'published') continue;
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
          limit: 25,
        }).catch(() => null);
        const mergedBluesky: SocialAccountAnalytics = {
          followers: bsky?.ok && bsky.analytics ? bsky.analytics.followers : prevAnalytics.followers || 0,
          reach: 0,
          impressions: 0,
          engagements: bsky?.ok && bsky.analytics ? bsky.analytics.engagements : prevAnalytics.engagements || 0,
          clicks: 0,
          postsPublished: Math.max(
            bsky?.ok && bsky.analytics ? bsky.analytics.postsPublished : prevAnalytics.postsPublished || 0,
            postCountsByPlatform[platform] || 0
          ),
          likes: bsky?.ok && bsky.analytics ? bsky.analytics.likes : prevAnalytics.likes,
          reposts: bsky?.ok && bsky.analytics ? bsky.analytics.reposts : prevAnalytics.reposts,
          replies: bsky?.ok && bsky.analytics ? bsky.analytics.replies : prevAnalytics.replies,
          quotes: bsky?.ok && bsky.analytics ? bsky.analytics.quotes : prevAnalytics.quotes,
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
      const live = sec.accessToken
        ? await verifyAndExtractSocialProfile(platform, {
            accessToken: sec.accessToken,
            accountId: row.account_id,
            handle: row.account_handle,
            displayName: row.display_name,
            chatId: cfg.chatId,
            phoneNumberId: cfg.phoneNumberId,
            instanceUrl: cfg.instanceUrl,
          })
        : null;

      const mergedAnalytics: SocialAccountAnalytics = {
        followers: live?.ok && live.analytics ? live.analytics.followers : prevAnalytics.followers || 0,
        reach: live?.ok && live.analytics ? live.analytics.reach : prevAnalytics.reach || 0,
        impressions: live?.ok && live.analytics ? live.analytics.impressions : prevAnalytics.impressions || 0,
        engagements: live?.ok && live.analytics ? live.analytics.engagements : prevAnalytics.engagements || 0,
        clicks: prevAnalytics.clicks || 0,
        postsPublished: Math.max(
          live?.ok && live.analytics ? live.analytics.postsPublished : prevAnalytics.postsPublished || 0,
          postCountsByPlatform[platform] || 0
        ),
      };

      await db
        .prepare(`UPDATE integrations_connections SET analytics_json = ?, last_synced_at = ? WHERE id = ?`)
        .bind(JSON.stringify(mergedAnalytics), nowIso, row.id)
        .run()
        .catch(() => {});

      updatedConnections.push({
        platform,
        connected: row.status === 'connected',
        accountName: (live?.ok && live.displayName) || row.display_name,
        handle: (live?.ok && live.accountHandle) || row.account_handle,
        externalAccountId: row.account_id,
        analytics: mergedAnalytics,
      });
    }

    return jsonResponse({ ok: true, analytics: updatedConnections, refreshedAt: nowIso }, 200, corsHeaders);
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
