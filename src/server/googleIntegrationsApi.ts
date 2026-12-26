import { GoogleIntegrationConnection, GoogleIntegrationId } from '../types';

export interface GoogleIntegrationsEnv {
  APP_URL?: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_MAPS_API_KEY?: string;
  GOOGLE_ADS_DEVELOPER_TOKEN?: string;
  YOUTUBE_REDIRECT_URI?: string;
}

const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '97897075021-g672moeae0a7i2834ipcjpot5u7fur8e.apps.googleusercontent.com';
const DEFAULT_WORKER_ORIGIN = 'https://briivu.com';

export const VALID_GOOGLE_SERVICES = new Set<GoogleIntegrationId>([
  'google-hotels',
  'google-maps',
  'google-classroom',
  'google-merchant',
  'google-analytics',
  'google-business-profile',
  'google-sheets',
  'gmail-api',
  'google-ads',
  'google-adsense',
]);

export const GOOGLE_SERVICE_LABELS: Record<GoogleIntegrationId, string> = {
  'google-hotels': 'Google Hotels',
  'google-maps': 'Google Maps',
  'google-classroom': 'Google Classroom',
  'google-merchant': 'Google Merchant Center',
  'google-analytics': 'Google Analytics',
  'google-business-profile': 'Google Business Profile',
  'google-sheets': 'Google Sheets',
  'gmail-api': 'Gmail',
  'google-ads': 'Google Ads',
  'google-adsense': 'Google AdSense',
};

const GOOGLE_SERVICE_SCOPES: Record<GoogleIntegrationId, string[]> = {
  'google-hotels': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/business.manage',
  ],
  'google-maps': ['openid', 'email', 'profile'],
  'google-classroom': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/classroom.courses.readonly',
  ],
  'google-merchant': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/content',
  ],
  'google-analytics': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/analytics.readonly',
  ],
  'google-business-profile': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/business.manage',
  ],
  'google-sheets': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/spreadsheets',
  ],
  'gmail-api': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/gmail.send',
  ],
  'google-ads': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/adwords',
  ],
  'google-adsense': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/adsense.readonly',
  ],
};

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function maskSecret(val?: string | null): string | undefined {
  const clean = String(val || '').trim();
  if (!clean) return undefined;
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

function encodeBase64UrlBytes(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let bin = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeBase64Standard(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let bin = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin);
}

function encodeBase64UrlStr(str: string): string {
  return encodeBase64UrlBytes(new TextEncoder().encode(str));
}

function encodeMimeHeaderUtf8(value: string): string {
  const clean = String(value || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const b64 = encodeBase64Standard(new TextEncoder().encode(clean));
  return `=?UTF-8?B?${b64}?=`;
}

function foldBase64(b64: string): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 76) {
    lines.push(b64.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

function buildMimeMessage(params: {
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  replyTo?: string;
  attachments?: Array<{ filename: string; mimeType: string; contentBase64: string; contentId?: string }>;
}): string {
  const safeTo = params.to.replace(/[\r\n]+/g, '').trim();
  const safeCc = String(params.cc || '').replace(/[\r\n]+/g, '').trim();
  const safeBcc = String(params.bcc || '').replace(/[\r\n]+/g, '').trim();
  const headers: string[] = [];
  if (safeTo) headers.push(`To: ${safeTo}`);
  if (safeCc) headers.push(`Cc: ${safeCc}`);
  if (safeBcc) headers.push(`Bcc: ${safeBcc}`);
  headers.push(`Subject: ${encodeMimeHeaderUtf8(params.subject)}`, 'MIME-Version: 1.0');
  if (params.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.replyTo.trim())) {
    headers.push(`Reply-To: ${params.replyTo.trim()}`);
  }

  const hasHtml = Boolean(params.htmlBody && params.htmlBody.trim());
  const validAttachments = Array.isArray(params.attachments)
    ? params.attachments
        .filter((a) => a && a.filename && a.contentBase64)
        .slice(0, 5)
    : [];

  const inlineAttachments = validAttachments.filter((a) => Boolean(a.contentId && a.contentId.trim()));
  const fileAttachments = validAttachments.filter((a) => !a.contentId || !a.contentId.trim());

  const textPart = [
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    foldBase64(encodeBase64Standard(new TextEncoder().encode(params.textBody || ''))),
  ].join('\r\n');

  const altBoundary = `briivu_alt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const altOrTextPart = hasHtml
    ? [
        `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
        '',
        `--${altBoundary}`,
        textPart,
        `--${altBoundary}`,
        'Content-Type: text/html; charset="utf-8"',
        'Content-Transfer-Encoding: base64',
        '',
        foldBase64(encodeBase64Standard(new TextEncoder().encode(params.htmlBody!))),
        `--${altBoundary}--`,
      ].join('\r\n')
    : textPart;

  let bodyPart = altOrTextPart;
  if (inlineAttachments.length > 0 && hasHtml) {
    const relBoundary = `briivu_rel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const relParts: string[] = [
      `Content-Type: multipart/related; boundary="${relBoundary}"`,
      '',
      `--${relBoundary}`,
      altOrTextPart,
    ];
    for (const att of inlineAttachments) {
      const safeName = String(att.filename).replace(/["\r\n]+/g, '_').slice(0, 120);
      const safeMime = String(att.mimeType || 'image/jpeg').replace(/[\r\n]+/g, '');
      const safeCid = String(att.contentId || '').replace(/[^a-zA-Z0-9._@-]/g, '').slice(0, 80);
      const cleanB64 = String(att.contentBase64).replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
      relParts.push(
        `--${relBoundary}`,
        `Content-Type: ${safeMime}; name="${safeName}"`,
        'Content-Transfer-Encoding: base64',
        `Content-ID: <${safeCid}>`,
        `Content-Disposition: inline; filename="${safeName}"`,
        '',
        foldBase64(cleanB64)
      );
    }
    relParts.push(`--${relBoundary}--`);
    bodyPart = relParts.join('\r\n');
  }

  if (fileAttachments.length === 0) {
    return [...headers, bodyPart].join('\r\n');
  }

  const mixBoundary = `briivu_mix_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const parts: string[] = [
    `Content-Type: multipart/mixed; boundary="${mixBoundary}"`,
    '',
    `--${mixBoundary}`,
    bodyPart,
  ];
  for (const att of fileAttachments) {
    const safeName = String(att.filename).replace(/["\r\n]+/g, '_').slice(0, 120);
    const safeMime = String(att.mimeType || 'application/octet-stream').replace(/[\r\n]+/g, '');
    const cleanB64 = String(att.contentBase64).replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    parts.push(
      `--${mixBoundary}`,
      `Content-Type: ${safeMime}; name="${safeName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${safeName}"`,
      '',
      foldBase64(cleanB64)
    );
  }
  parts.push(`--${mixBoundary}--`);
  return [...headers, parts.join('\r\n')].join('\r\n');
}

export function getGoogleClientId(env: GoogleIntegrationsEnv): string {
  return String(env.GOOGLE_WEB_CLIENT_ID || DEFAULT_GOOGLE_WEB_CLIENT_ID)
    .trim()
    .replace(/^['"]|['"]$/g, '');
}

export function getGoogleClientSecret(env: GoogleIntegrationsEnv): string {
  return String(env.GOOGLE_OAUTH_CLIENT_SECRET || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
}

function normalizeGoogleWorkerOrigin(raw?: string): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\/(brivu\.shapesmm7\.workers\.dev|(www\.)?brivu\.shapesmm\.com)$/i.test(trimmed)) {
    return DEFAULT_WORKER_ORIGIN;
  }
  return trimmed;
}

export function getGoogleCallbackUri(env: GoogleIntegrationsEnv, url?: URL): string {
  const override = String(env.YOUTUBE_REDIRECT_URI || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\/auth\/social\/callback\/?$/i, '/callback')
    .replace(
      /^https?:\/\/(brivu\.shapesmm7\.workers\.dev|(www\.)?brivu\.shapesmm\.com)(?=\/|$)/i,
      DEFAULT_WORKER_ORIGIN
    );
  if (override && /^https:\/\//i.test(override)) return override;
  const base =
    normalizeGoogleWorkerOrigin(env.APP_URL) ||
    normalizeGoogleWorkerOrigin(url?.origin) ||
    DEFAULT_WORKER_ORIGIN;
  return `${base}/callback`;
}

export function isGoogleServiceProviderKey(provider: string): GoogleIntegrationId | null {
  if (!provider.startsWith('google:')) return null;
  const id = provider.slice('google:'.length) as GoogleIntegrationId;
  return VALID_GOOGLE_SERVICES.has(id) ? id : null;
}

export function buildGoogleOAuthUrl(params: {
  serviceId: GoogleIntegrationId;
  env: GoogleIntegrationsEnv;
  state: string;
  redirectUri: string;
}): string {
  const clientId = getGoogleClientId(params.env);
  const scopes = GOOGLE_SERVICE_SCOPES[params.serviceId];
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('redirect_uri', params.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', scopes.join(' '));
  u.searchParams.set('state', params.state);
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('include_granted_scopes', 'true');
  u.searchParams.set('prompt', 'consent');
  return u.toString();
}

export async function refreshGoogleAccessTokenIfNeeded(
  db: any,
  row: any,
  env: GoogleIntegrationsEnv,
  force = false
): Promise<Record<string, any>> {
  const sec = safeJsonParse<Record<string, any>>(row?.secret_json, {});
  const refreshToken = String(sec.refreshToken || '').trim();
  const expiresAt = Number(sec.expiresAt || 0);
  if (!refreshToken) return sec;
  if (!force && expiresAt > 0 && expiresAt - Date.now() > 2 * 60 * 1000) return sec;

  const clientId = getGoogleClientId(env);
  const clientSecret = getGoogleClientSecret(env);
  if (!clientId || !clientSecret) return sec;

  try {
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
      const nextSec = {
        ...sec,
        accessToken: String(data.access_token),
        expiresAt: data.expires_in ? Date.now() + Number(data.expires_in) * 1000 : Date.now() + 3500 * 1000,
      };
      if (db && row?.id) {
        await db
          .prepare(`UPDATE integrations_connections SET secret_json = ?, updated_at = ? WHERE id = ?`)
          .bind(JSON.stringify(nextSec), new Date().toISOString(), row.id)
          .run()
          .catch(() => {});
      }
      return nextSec;
    }
  } catch (err) {
    console.warn(`Google token refresh note (${row?.provider}):`, err);
  }
  return sec;
}

export async function exchangeGoogleOAuthCallback(params: {
  db: any;
  env: GoogleIntegrationsEnv;
  stateRow: any;
  code: string;
  serviceId: GoogleIntegrationId;
}): Promise<{ ok: boolean; displayName?: string; accountEmail?: string; error?: string }> {
  const { db, env, stateRow, code, serviceId } = params;
  const clientId = getGoogleClientId(env);
  const clientSecret = getGoogleClientSecret(env);
  if (!clientSecret) {
    return {
      ok: false,
      error: 'GOOGLE_OAUTH_CLIENT_SECRET is not configured on the Cloudflare Worker.',
    };
  }

  const redirectUri = String(stateRow.redirect_uri || getGoogleCallbackUri(env)).trim();
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code,
    }).toString(),
  });
  const tokenJson: any = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson?.access_token) {
    return {
      ok: false,
      error: tokenJson?.error_description || tokenJson?.error || `Google OAuth exchange failed (HTTP ${tokenRes.status}).`,
    };
  }

  const accessToken = String(tokenJson.access_token);
  const refreshToken = String(tokenJson.refresh_token || '');
  const expiresAt = tokenJson.expires_in
    ? Date.now() + Number(tokenJson.expires_in) * 1000
    : Date.now() + 3500 * 1000;

  let accountName = GOOGLE_SERVICE_LABELS[serviceId];
  let accountEmail = '';
  let externalId = '';

  try {
    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (infoRes.ok) {
      const info: any = await infoRes.json().catch(() => ({}));
      accountEmail = String(info.email || '');
      accountName = String(info.name || info.email || accountName);
      externalId = String(info.sub || '');
    }
  } catch {
    // Non-fatal profile lookup
  }

  const userEmail = String(stateRow.user_email || '').toLowerCase().trim();
  const existingRow: any = await db
    .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
    .bind(userEmail, serviceId)
    .first()
    .catch(() => null);

  const prevCfg = safeJsonParse<Record<string, any>>(existingRow?.config_json, {});
  const prevSec = safeJsonParse<Record<string, any>>(existingRow?.secret_json, {});

  const nextCfg = {
    ...prevCfg,
    authMethod: prevSec.developerToken || prevSec.mapsApiKey ? 'both' : 'oauth',
  };
  const nextSec = {
    ...prevSec,
    accessToken,
    refreshToken: refreshToken || prevSec.refreshToken || '',
    expiresAt,
  };

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO integrations_connections
        (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, analytics_json, last_synced_at, updated_at)
       VALUES (?, ?, ?, 'google', 'connected', ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_email, provider) DO UPDATE SET
         status = 'connected',
         display_name = excluded.display_name,
         account_handle = excluded.account_handle,
         account_id = excluded.account_id,
         config_json = excluded.config_json,
         secret_json = excluded.secret_json,
         last_synced_at = excluded.last_synced_at,
         updated_at = excluded.updated_at`
    )
    .bind(
      `int_${userEmail}_${serviceId}`,
      userEmail,
      serviceId,
      accountName,
      accountEmail,
      externalId,
      JSON.stringify(nextCfg),
      JSON.stringify(nextSec),
      existingRow?.analytics_json || null,
      nowIso,
      nowIso
    )
    .run();

  return { ok: true, displayName: accountName, accountEmail };
}

export function mapGoogleRowToConnection(row: any): GoogleIntegrationConnection | null {
  const serviceId = String(row?.provider || '') as GoogleIntegrationId;
  if (!VALID_GOOGLE_SERVICES.has(serviceId)) return null;
  const cfg = safeJsonParse<Record<string, any>>(row.config_json, {});
  const sec = safeJsonParse<Record<string, any>>(row.secret_json, {});
  const summary = safeJsonParse<Record<string, any> | undefined>(row.analytics_json, undefined);
  return {
    serviceId,
    connected: row.status === 'connected',
    authMethod: cfg.authMethod === 'apikey' ? 'apikey' : cfg.authMethod === 'both' ? 'both' : 'oauth',
    accountName: row.display_name || undefined,
    accountEmail: row.account_handle || undefined,
    externalAccountId: row.account_id || undefined,
    config: {
      propertyId: cfg.propertyId || undefined,
      measurementId: cfg.measurementId || undefined,
      customerId: cfg.customerId || undefined,
      loginCustomerId: cfg.loginCustomerId || undefined,
      hotelCenterAccountId: cfg.hotelCenterAccountId || undefined,
      merchantId: cfg.merchantId || undefined,
      spreadsheetId: cfg.spreadsheetId || undefined,
      publisherId: cfg.publisherId || undefined,
      defaultAddress: cfg.defaultAddress || undefined,
      hasDeveloperToken: Boolean(sec.developerToken),
      developerTokenHint: maskSecret(sec.developerToken),
      hasMapsApiKey: Boolean(sec.mapsApiKey),
      mapsApiKeyHint: maskSecret(sec.mapsApiKey),
    },
    hasOAuthToken: Boolean(sec.accessToken),
    connectedAt: row.updated_at || undefined,
    lastSyncedAt: row.last_synced_at || undefined,
    lastSummary: summary,
  };
}

export async function fetchGoogleConnectionsForUser(
  db: any,
  userEmail: string
): Promise<GoogleIntegrationConnection[]> {
  if (!db || !userEmail) return [];
  const res: any = await db
    .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND category = 'google'`)
    .bind(userEmail)
    .all()
    .catch(() => ({ results: [] }));
  const rows: any[] = Array.isArray(res?.results) ? res.results : [];
  return rows.map(mapGoogleRowToConnection).filter(Boolean) as GoogleIntegrationConnection[];
}

function sanitizeJsonResponse(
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

function parseApiError(data: any, fallback: string): string {
  if (data?.error?.message) return String(data.error.message);
  if (typeof data?.error === 'string') return data.error;
  if (Array.isArray(data) && data[0]?.error?.message) return String(data[0].error.message);
  return fallback;
}

export async function handleGoogleIntegrationsRoutes(params: {
  request: Request;
  url: URL;
  env: GoogleIntegrationsEnv;
  db: any;
  userEmail: string;
  corsHeaders: Record<string, string>;
  generateSecureToken: (bytes?: number) => string;
  isAllowedOpenerOrigin: (origin: string, env: any, selfOrigin: string) => boolean;
  sha256Hex: (input: string) => Promise<string>;
}): Promise<Response | null> {
  const { request, url, env, db, userEmail, corsHeaders, generateSecureToken, isAllowedOpenerOrigin, sha256Hex } = params;

  if (!url.pathname.startsWith('/api/integrations/google/')) {
    return null;
  }

  // 1. GET /api/integrations/google/oauth/url?service=...
  if (url.pathname === '/api/integrations/google/oauth/url' && request.method === 'GET') {
    const serviceId = String(url.searchParams.get('service') || '').trim() as GoogleIntegrationId;
    if (!VALID_GOOGLE_SERVICES.has(serviceId)) {
      return sanitizeJsonResponse({ ok: false, error: 'Unsupported Google integration service.' }, 400, corsHeaders);
    }
    const clientSecret = getGoogleClientSecret(env);
    if (!clientSecret) {
      return sanitizeJsonResponse(
        {
          ok: false,
          error: 'GOOGLE_OAUTH_CLIENT_SECRET is not configured on your Cloudflare Worker.',
        },
        400,
        corsHeaders
      );
    }

    const redirectUri = getGoogleCallbackUri(env, url);
    const reqOrigin = request.headers.get('Origin') || '';
    const openerOrigin = isAllowedOpenerOrigin(reqOrigin, env, url.origin) ? reqOrigin : '';
    const state = generateSecureToken(24);
    const nonce = generateSecureToken(24);
    const nonceHash = await sha256Hex(nonce);
    const launchToken = generateSecureToken(24);
    const launchHash = await sha256Hex(launchToken);
    const nowMs = Date.now();

    const authUrl = buildGoogleOAuthUrl({ serviceId, env, state, redirectUri });
    const launchBase =
      normalizeGoogleWorkerOrigin(env.APP_URL) ||
      normalizeGoogleWorkerOrigin(url.origin) ||
      DEFAULT_WORKER_ORIGIN;
    const launchUrl = `${launchBase}/api/integrations/oauth/launch?state=${encodeURIComponent(state)}&t=${encodeURIComponent(launchToken)}`;

    await db
      .prepare(
        `INSERT INTO oauth_pending_states (state, nonce_hash, user_email, provider, redirect_uri, opener_origin, launch_hash, provider_auth_url, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        state,
        nonceHash,
        userEmail,
        `google:${serviceId}`,
        redirectUri,
        openerOrigin || null,
        launchHash,
        authUrl,
        nowMs,
        nowMs + 10 * 60 * 1000
      )
      .run();

    return sanitizeJsonResponse(
      { ok: true, authUrl: launchUrl, directAuthUrl: authUrl, redirectUri },
      200,
      corsHeaders,
      {
        'Set-Cookie': `oauth_state_nonce=${encodeURIComponent(nonce)}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=None`,
      }
    );
  }

  // 2. POST /api/integrations/google/save-config
  if (url.pathname === '/api/integrations/google/save-config' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const serviceId = String(body.serviceId || '').trim() as GoogleIntegrationId;
    if (!VALID_GOOGLE_SERVICES.has(serviceId)) {
      return sanitizeJsonResponse({ ok: false, error: 'Invalid Google service.' }, 400, corsHeaders);
    }

    const existingRow: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
      .bind(userEmail, serviceId)
      .first()
      .catch(() => null);

    const prevCfg = safeJsonParse<Record<string, any>>(existingRow?.config_json, {});
    const prevSec = safeJsonParse<Record<string, any>>(existingRow?.secret_json, {});

    const cleanField = (val: unknown, prev?: string) => {
      if (val === undefined) return prev;
      const s = String(val || '').trim();
      return s || undefined;
    };

    const nextCfg: Record<string, any> = {
      ...prevCfg,
      propertyId: cleanField(body.propertyId, prevCfg.propertyId)?.replace(/^properties\//i, ''),
      measurementId: cleanField(body.measurementId, prevCfg.measurementId),
      customerId: cleanField(body.customerId, prevCfg.customerId)?.replace(/[^0-9]/g, ''),
      loginCustomerId: cleanField(body.loginCustomerId, prevCfg.loginCustomerId)?.replace(/[^0-9]/g, ''),
      hotelCenterAccountId: cleanField(body.hotelCenterAccountId, prevCfg.hotelCenterAccountId),
      merchantId: cleanField(body.merchantId, prevCfg.merchantId),
      spreadsheetId: cleanField(body.spreadsheetId, prevCfg.spreadsheetId),
      publisherId: cleanField(body.publisherId, prevCfg.publisherId),
      defaultAddress: cleanField(body.defaultAddress, prevCfg.defaultAddress),
    };

    const nextSec: Record<string, any> = { ...prevSec };
    if (typeof body.developerToken === 'string' && body.developerToken.trim()) {
      nextSec.developerToken = body.developerToken.trim();
    }
    if (typeof body.mapsApiKey === 'string' && body.mapsApiKey.trim()) {
      nextSec.mapsApiKey = body.mapsApiKey.trim();
    }

    const hasOAuth = Boolean(nextSec.accessToken);
    const hasKey = Boolean(nextSec.mapsApiKey || nextSec.developerToken);
    nextCfg.authMethod = hasOAuth && hasKey ? 'both' : hasOAuth ? 'oauth' : 'apikey';

    const nowIso = new Date().toISOString();
    const isConnected = hasOAuth || Boolean(nextSec.mapsApiKey) || Boolean(serviceId === 'google-maps' && env.GOOGLE_MAPS_API_KEY) || Boolean(existingRow?.status === 'connected');
    await db
      .prepare(
        `INSERT INTO integrations_connections
          (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, analytics_json, last_synced_at, updated_at)
         VALUES (?, ?, ?, 'google', ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_email, provider) DO UPDATE SET
           status = excluded.status,
           config_json = excluded.config_json,
           secret_json = excluded.secret_json,
           updated_at = excluded.updated_at`
      )
      .bind(
        `int_${userEmail}_${serviceId}`,
        userEmail,
        serviceId,
        isConnected ? 'connected' : 'configured',
        existingRow?.display_name || GOOGLE_SERVICE_LABELS[serviceId],
        existingRow?.account_handle || '',
        existingRow?.account_id || '',
        JSON.stringify(nextCfg),
        JSON.stringify(nextSec),
        existingRow?.analytics_json || null,
        existingRow?.last_synced_at || nowIso,
        nowIso
      )
      .run();

    const updated: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
      .bind(userEmail, serviceId)
      .first();
    return sanitizeJsonResponse({ ok: true, connection: mapGoogleRowToConnection(updated) }, 200, corsHeaders);
  }

  // 3. POST /api/integrations/google/disconnect
  if (url.pathname === '/api/integrations/google/disconnect' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const serviceId = String(body.serviceId || '').trim() as GoogleIntegrationId;
    if (!VALID_GOOGLE_SERVICES.has(serviceId)) {
      return sanitizeJsonResponse({ ok: false, error: 'Invalid Google service.' }, 400, corsHeaders);
    }

    const row: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
      .bind(userEmail, serviceId)
      .first()
      .catch(() => null);
    if (row) {
      const sec = safeJsonParse<Record<string, any>>(row.secret_json, {});
      const tokenToRevoke = sec.refreshToken || sec.accessToken;
      if (tokenToRevoke) {
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: String(tokenToRevoke) }).toString(),
        }).catch(() => {});
      }
    }

    await db
      .prepare(`DELETE FROM integrations_connections WHERE user_email = ? AND provider = ?`)
      .bind(userEmail, serviceId)
      .run();
    return sanitizeJsonResponse({ ok: true }, 200, corsHeaders);
  }

  // 4. POST /api/integrations/google/action
  if (url.pathname === '/api/integrations/google/action' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const serviceId = String(body.serviceId || '').trim() as GoogleIntegrationId;
    const action = String(body.action || 'fetch').trim();
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
    if (!VALID_GOOGLE_SERVICES.has(serviceId)) {
      return sanitizeJsonResponse({ ok: false, error: 'Invalid Google service.' }, 400, corsHeaders);
    }

    const row: any = await db
      .prepare(`SELECT * FROM integrations_connections WHERE user_email = ? AND provider = ? LIMIT 1`)
      .bind(userEmail, serviceId)
      .first()
      .catch(() => null);
    const cfg = safeJsonParse<Record<string, any>>(row?.config_json, {});
    const sec = row ? await refreshGoogleAccessTokenIfNeeded(db, row, env) : {};
    const accessToken = String(sec.accessToken || '').trim();
    const nowIso = new Date().toISOString();

    const persistSummary = async (summary: Record<string, any>, extraCfg?: Record<string, any>) => {
      if (!row) return;
      const mergedCfg = extraCfg ? { ...cfg, ...extraCfg } : cfg;
      await db
        .prepare(
          `UPDATE integrations_connections SET config_json = ?, analytics_json = ?, last_synced_at = ?, updated_at = ? WHERE id = ?`
        )
        .bind(JSON.stringify(mergedCfg), JSON.stringify(summary), nowIso, nowIso, row.id)
        .run()
        .catch(() => {});
    };

    try {
      // --- GOOGLE MAPS PLATFORM ---
      if (serviceId === 'google-maps') {
        const mapsKey = String(sec.mapsApiKey || env.GOOGLE_MAPS_API_KEY || '').trim();
        if (!mapsKey) {
          return sanitizeJsonResponse(
            {
              ok: false,
              error: 'Add a Google Maps API Key in the settings form below (or set GOOGLE_MAPS_API_KEY in Cloudflare Worker variables).',
            },
            400,
            corsHeaders
          );
        }
        const address = String(payload.address || cfg.defaultAddress || '').trim();
        if (!address) {
          return sanitizeJsonResponse({ ok: false, error: 'Enter a business address or city to verify with Google Maps.' }, 400, corsHeaders);
        }
        const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${encodeURIComponent(mapsKey)}`;
        const res = await fetch(geoUrl);
        const data: any = await res.json().catch(() => ({}));
        if (data?.status !== 'OK' || !Array.isArray(data.results) || data.results.length === 0) {
          return sanitizeJsonResponse(
            { ok: false, error: data?.error_message || `Google Maps returned status: ${data?.status || res.status}` },
            400,
            corsHeaders
          );
        }
        const top = data.results[0];
        const summary = {
          formattedAddress: top.formatted_address,
          lat: top.geometry?.location?.lat,
          lng: top.geometry?.location?.lng,
          placeId: top.place_id,
        };
        await persistSummary(summary, { defaultAddress: address });
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // All remaining services require OAuth access token
      if (!accessToken) {
        return sanitizeJsonResponse(
          {
            ok: false,
            error: `Connect ${GOOGLE_SERVICE_LABELS[serviceId]} with Google OAuth first.`,
          },
          401,
          corsHeaders
        );
      }

      const authHeaders = {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };

      // --- GOOGLE ANALYTICS (GA4) ---
      if (serviceId === 'google-analytics') {
        if (action === 'run_report') {
          const propId = String(payload.propertyId || cfg.propertyId || '').replace(/^properties\//i, '').trim();
          if (!propId) {
            return sanitizeJsonResponse({ ok: false, error: 'Select or enter a GA4 Property ID first.' }, 400, corsHeaders);
          }
          const res = await fetch(
            `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propId)}:runReport`,
            {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({
                dateRanges: [{ startDate: '30daysAgo', endDate: 'today' }],
                metrics: [
                  { name: 'activeUsers' },
                  { name: 'sessions' },
                  { name: 'screenPageViews' },
                  { name: 'eventCount' },
                ],
              }),
            }
          );
          const data: any = await res.json().catch(() => ({}));
          if (!res.ok) {
            return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `GA4 report failed (HTTP ${res.status}).`) }, 400, corsHeaders);
          }
          const vals = data?.rows?.[0]?.metricValues || [];
          const summary = {
            propertyId: propId,
            activeUsers: Number(vals[0]?.value || 0),
            sessions: Number(vals[1]?.value || 0),
            screenPageViews: Number(vals[2]?.value || 0),
            eventCount: Number(vals[3]?.value || 0),
            range: 'Last 30 days',
          };
          await persistSummary(summary, { propertyId: propId });
          return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
        }

        const res = await fetch('https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=25', {
          headers: authHeaders,
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `GA4 accounts lookup failed (HTTP ${res.status}).`) }, 400, corsHeaders);
        }
        const properties: { propertyId: string; displayName: string; accountName: string }[] = [];
        for (const acc of data?.accountSummaries || []) {
          for (const p of acc?.propertySummaries || []) {
            properties.push({
              propertyId: String(p.property || '').replace(/^properties\//i, ''),
              displayName: String(p.displayName || p.property),
              accountName: String(acc.displayName || ''),
            });
          }
        }
        const summary = { properties };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE ADS API ---
      if (serviceId === 'google-ads') {
        const devToken = String(sec.developerToken || env.GOOGLE_ADS_DEVELOPER_TOKEN || '').trim();
        if (!devToken) {
          return sanitizeJsonResponse(
            {
              ok: false,
              error: 'Google Ads requires a Developer Token. Save it in the settings form below or set GOOGLE_ADS_DEVELOPER_TOKEN in Cloudflare.',
            },
            400,
            corsHeaders
          );
        }
        const adsHeaders: Record<string, string> = {
          Authorization: `Bearer ${accessToken}`,
          'developer-token': devToken,
          'Content-Type': 'application/json',
        };
        const loginCustomerId = String(payload.loginCustomerId || cfg.loginCustomerId || '').replace(/[^0-9]/g, '');
        if (loginCustomerId) {
          adsHeaders['login-customer-id'] = loginCustomerId;
        }

        if (action === 'campaigns') {
          const customerId = String(payload.customerId || cfg.customerId || '').replace(/[^0-9]/g, '');
          if (!customerId) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter your 10-digit Google Ads Customer ID (without dashes).' }, 400, corsHeaders);
          }
          const res = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/googleAds:search`,
            {
              method: 'POST',
              headers: adsHeaders,
              body: JSON.stringify({
                query:
                  'SELECT campaign.id, campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros FROM campaign ORDER BY metrics.impressions DESC LIMIT 20',
              }),
            }
          );
          const data: any = await res.json().catch(() => ({}));
          if (!res.ok) {
            return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Google Ads query failed (HTTP ${res.status}).`) }, 400, corsHeaders);
          }
          const campaigns = (data?.results || []).map((r: any) => ({
            id: String(r.campaign?.id || ''),
            name: String(r.campaign?.name || ''),
            status: String(r.campaign?.status || ''),
            impressions: Number(r.metrics?.impressions || 0),
            clicks: Number(r.metrics?.clicks || 0),
            cost: Number(r.metrics?.costMicros || 0) / 1_000_000,
          }));
          const summary = { customerId, campaigns };
          await persistSummary(summary, { customerId });
          return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
        }

        const res = await fetch('https://googleads.googleapis.com/v18/customers:listAccessibleCustomers', {
          headers: adsHeaders,
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Could not list Google Ads customers (HTTP ${res.status}).`) }, 400, corsHeaders);
        }
        const customerIds = (data?.resourceNames || []).map((rn: string) => rn.replace(/^customers\//i, ''));
        const summary = { customerIds };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE ADSENSE MANAGEMENT API ---
      if (serviceId === 'google-adsense') {
        const accRes = await fetch('https://adsense.googleapis.com/v2/accounts', { headers: authHeaders });
        const accData: any = await accRes.json().catch(() => ({}));
        if (!accRes.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(accData, `AdSense accounts lookup failed (HTTP ${accRes.status}).`) }, 400, corsHeaders);
        }
        const accounts = (accData?.accounts || []).map((a: any) => ({
          name: String(a.name || ''),
          displayName: String(a.displayName || a.name || ''),
          state: String(a.state || ''),
          timeZone: String(a.timeZone?.id || ''),
        }));

        let report: Record<string, any> | undefined;
        const targetAccount = String(payload.accountName || accounts[0]?.name || '').trim();
        if (action === 'report' && targetAccount) {
          const repUrl = `https://adsense.googleapis.com/v2/${targetAccount}/reports:generate?dateRange=LAST_30_DAYS&metrics=ESTIMATED_EARNINGS&metrics=PAGE_VIEWS&metrics=CLICKS&metrics=IMPRESSIONS&metrics=PAGE_VIEWS_RPM`;
          const repRes = await fetch(repUrl, { headers: authHeaders });
          const repData: any = await repRes.json().catch(() => ({}));
          if (repRes.ok) {
            const cells = repData?.totals?.cells || repData?.rows?.[0]?.cells || [];
            report = {
              estimatedEarnings: cells[0]?.value || '0',
              pageViews: Number(cells[1]?.value || 0),
              clicks: Number(cells[2]?.value || 0),
              impressions: Number(cells[3]?.value || 0),
              pageViewsRpm: cells[4]?.value || '0',
              range: 'Last 30 days',
            };
          } else {
            return sanitizeJsonResponse({ ok: false, error: parseApiError(repData, `AdSense report failed (HTTP ${repRes.status}).`) }, 400, corsHeaders);
          }
        }
        const summary = { accounts, report };
        await persistSummary(summary, targetAccount ? { publisherId: targetAccount.replace(/^accounts\//i, '') } : undefined);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE BUSINESS PROFILE / HOTELS ---
      if (serviceId === 'google-business-profile' || serviceId === 'google-hotels') {
        const accRes = await fetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', {
          headers: authHeaders,
        });
        const accData: any = await accRes.json().catch(() => ({}));
        if (!accRes.ok) {
          return sanitizeJsonResponse(
            { ok: false, error: parseApiError(accData, `Google Business Profile lookup failed (HTTP ${accRes.status}).`) },
            400,
            corsHeaders
          );
        }
        const accounts = Array.isArray(accData?.accounts) ? accData.accounts : [];
        const locations: { name: string; title: string; storeCode?: string; websiteUri?: string }[] = [];
        for (const acc of accounts.slice(0, 3)) {
          const locRes = await fetch(
            `https://mybusinessbusinessinformation.googleapis.com/v1/${acc.name}/locations?readMask=name,title,storeCode,websiteUri&pageSize=20`,
            { headers: authHeaders }
          );
          if (locRes.ok) {
            const locData: any = await locRes.json().catch(() => ({}));
            for (const loc of locData?.locations || []) {
              locations.push({
                name: String(loc.name || ''),
                title: String(loc.title || loc.name || ''),
                storeCode: loc.storeCode,
                websiteUri: loc.websiteUri,
              });
            }
          }
        }
        const summary = {
          accountsCount: accounts.length,
          hotelCenterAccountId: cfg.hotelCenterAccountId,
          locations,
        };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE CLASSROOM ---
      if (serviceId === 'google-classroom') {
        const res = await fetch('https://classroom.googleapis.com/v1/courses?pageSize=20', { headers: authHeaders });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Classroom lookup failed (HTTP ${res.status}).`) }, 400, corsHeaders);
        }
        const courses = (data?.courses || []).map((c: any) => ({
          id: String(c.id || ''),
          name: String(c.name || ''),
          section: c.section || '',
          courseState: String(c.courseState || ''),
        }));
        const summary = { courses };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE MERCHANT CENTER (Merchant API v1) ---
      if (serviceId === 'google-merchant') {
        let res = await fetch('https://merchantapi.googleapis.com/accounts/v1/accounts', {
          headers: authHeaders,
        });
        if (res.status === 404) {
          res = await fetch('https://merchantapi.googleapis.com/accounts/v1beta/accounts', {
            headers: authHeaders,
          });
        }
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse(
            { ok: false, error: parseApiError(data, `Merchant API lookup failed (HTTP ${res.status}).`) },
            400,
            corsHeaders
          );
        }
        const rawAccounts: any[] = Array.isArray(data?.accounts) ? data.accounts : [];
        const accounts = rawAccounts.map((acc: any) => {
          const name = String(acc.name || '');
          const extractedId = String(acc.accountId || name.replace(/^accounts\//, '') || '');
          return {
            name,
            accountId: extractedId,
            accountName: String(acc.accountName || ''),
            timeZone: acc.timeZone?.id || undefined,
            languageCode: acc.languageCode || undefined,
          };
        });
        const accountIdentifiers = accounts.map((a) => ({
          merchantId: a.accountId,
          accountName: a.accountName || undefined,
        }));
        const summary = { accounts, accountIdentifiers };
        await persistSummary(
          summary,
          accountIdentifiers[0]?.merchantId ? { merchantId: accountIdentifiers[0].merchantId } : undefined
        );
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE SHEETS ---
      if (serviceId === 'google-sheets') {
        if (action === 'create') {
          const title = String(payload.title || 'Briivu Business Export').trim();
          const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              properties: { title },
              sheets: [{ properties: { title: 'Briivu Export' } }],
            }),
          });
          const data: any = await res.json().catch(() => ({}));
          if (!res.ok || !data?.spreadsheetId) {
            return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Could not create Google Sheet (HTTP ${res.status}).`) }, 400, corsHeaders);
          }
          const summary = {
            spreadsheetId: String(data.spreadsheetId),
            spreadsheetUrl: String(data.spreadsheetUrl || ''),
            title,
          };
          await persistSummary(summary, { spreadsheetId: String(data.spreadsheetId) });
          return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
        }
        const sheetId = String(payload.spreadsheetId || cfg.spreadsheetId || '').trim();
        if (!sheetId) {
          return sanitizeJsonResponse({ ok: false, error: 'Create a new Google Sheet or enter an existing Spreadsheet ID.' }, 400, corsHeaders);
        }
        const res = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title`,
          { headers: authHeaders }
        );
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Could not read Google Sheet (HTTP ${res.status}).`) }, 400, corsHeaders);
        }
        const summary = {
          spreadsheetId: String(data.spreadsheetId),
          spreadsheetUrl: String(data.spreadsheetUrl || ''),
          title: String(data.properties?.title || ''),
        };
        await persistSummary(summary, { spreadsheetId: sheetId });
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GMAIL API (Send-only: no inbox reading or mailbox analytics) ---
      if (serviceId === 'gmail-api') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const rawAttachments = Array.isArray(payload.attachments) ? payload.attachments : [];

        if (action === 'send_bulk') {
          const rawRecipients: Array<any> = Array.isArray(payload.recipients) ? payload.recipients : [];
          const seen = new Set<string>();
          const recipients: Array<{ email: string; name?: string }> = [];
          for (const r of rawRecipients) {
            const email = String(typeof r === 'string' ? r : r?.email || '').trim().toLowerCase();
            if (!emailRegex.test(email) || seen.has(email)) continue;
            seen.add(email);
            const name = typeof r === 'object' && r?.name ? String(r.name).trim() : undefined;
            recipients.push({ email, name });
          }
          if (recipients.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Add at least one valid recipient email address.' }, 400, corsHeaders);
          }
          const batch = recipients.slice(0, 50);
          const subjectTpl = String(payload.subject || 'Update from Briivu').trim();
          const textTpl = String(
            payload.body || 'Sent from Briivu using your connected Gmail account.'
          ).trim();
          const htmlTpl = payload.htmlBody ? String(payload.htmlBody) : undefined;
          const replyTo = payload.replyTo ? String(payload.replyTo).trim() : undefined;

          const sentEmails: string[] = [];
          const failed: Array<{ email: string; error: string }> = [];
          const applyTokens = (tpl: string, name?: string) =>
            tpl.replace(/\{name\}/gi, name || 'Valued Customer');

          for (const rec of batch) {
            const mime = buildMimeMessage({
              to: rec.email,
              subject: applyTokens(subjectTpl, rec.name),
              textBody: applyTokens(textTpl, rec.name),
              htmlBody: htmlTpl ? applyTokens(htmlTpl, rec.name) : undefined,
              replyTo,
              attachments: rawAttachments,
            });
            try {
              const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
                method: 'POST',
                headers: authHeaders,
                body: JSON.stringify({ raw: encodeBase64UrlStr(mime) }),
              });
              const data: any = await res.json().catch(() => ({}));
              if (!res.ok) {
                failed.push({
                  email: rec.email,
                  error: parseApiError(data, `HTTP ${res.status}`),
                });
              } else {
                sentEmails.push(rec.email);
              }
            } catch (err: any) {
              failed.push({
                email: rec.email,
                error: String(err?.message || 'Network error'),
              });
            }
          }

          const summary = {
            sentCount: sentEmails.length,
            failedCount: failed.length,
            sentEmails,
            failed,
            lastSentTo: sentEmails[sentEmails.length - 1] || '',
            sentAt: nowIso,
          };
          if (sentEmails.length > 0) {
            await persistSummary({
              lastSentTo: summary.lastSentTo,
              lastBulkCount: sentEmails.length,
              sentAt: nowIso,
            });
          }
          return sanitizeJsonResponse(
            {
              ok: sentEmails.length > 0 || failed.length === 0,
              result: summary,
              error:
                sentEmails.length === 0 && failed.length > 0
                  ? `All ${failed.length} email(s) failed: ${failed[0].error}`
                  : undefined,
            },
            sentEmails.length > 0 ? 200 : 400,
            corsHeaders
          );
        }

        if (action === 'send_test' || action === 'send') {
          const parseAddressList = (val: unknown): string[] => {
            const rawList = Array.isArray(val)
              ? val.map((v) => String(v || ''))
              : String(val || '').split(/[\s,;]+/);
            const uniq = new Set<string>();
            for (const item of rawList) {
              const clean = item.trim().toLowerCase();
              if (emailRegex.test(clean)) uniq.add(clean);
            }
            return Array.from(uniq).slice(0, 50);
          };

          const toList = parseAddressList(payload.to || (action === 'send_test' ? row?.account_handle || userEmail : ''));
          const ccList = parseAddressList(payload.cc);
          const bccList = parseAddressList(payload.bcc);
          const totalCount = toList.length + ccList.length + bccList.length;

          const subject = String(payload.subject || 'Message from Briivu').trim();
          const textBody = String(
            payload.body || 'Sent from Briivu using your connected Gmail account.'
          ).trim();
          const htmlBody = payload.htmlBody ? String(payload.htmlBody) : undefined;
          const replyTo = payload.replyTo ? String(payload.replyTo).trim() : undefined;

          if (totalCount === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter at least one valid recipient email address.' }, 400, corsHeaders);
          }

          const rawMime = buildMimeMessage({
            to: toList.join(', '),
            cc: ccList.join(', '),
            bcc: bccList.join(', '),
            subject,
            textBody,
            htmlBody,
            replyTo,
            attachments: rawAttachments,
          });
          const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ raw: encodeBase64UrlStr(rawMime) }),
          });
          const data: any = await res.json().catch(() => ({}));
          if (!res.ok) {
            return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Gmail send failed (HTTP ${res.status}).`) }, 400, corsHeaders);
          }
          const summary = {
            lastSentTo: toList[0] || ccList[0] || bccList[0] || '',
            recipientCount: totalCount,
            sentCount: totalCount,
            messageId: String(data.id || ''),
            sentAt: nowIso,
          };
          await persistSummary(summary);
          return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
        }

        return sanitizeJsonResponse(
          {
            ok: false,
            error: 'Gmail is configured for sending emails only. Reading emails and mailbox analytics are disabled.',
          },
          400,
          corsHeaders
        );
      }

      return sanitizeJsonResponse({ ok: false, error: 'Unsupported Google integration action.' }, 400, corsHeaders);
    } catch (err: any) {
      return sanitizeJsonResponse({ ok: false, error: String(err?.message || 'Google API request failed.') }, 502, corsHeaders);
    }
  }

  return sanitizeJsonResponse({ ok: false, error: 'Google integration endpoint not found.' }, 404, corsHeaders);
}
