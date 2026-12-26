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
  'google-business-profile',
  'google-sheets',
  'gmail-api',
  'google-ads',
]);

export const GOOGLE_SERVICE_LABELS: Record<GoogleIntegrationId, string> = {
  'google-hotels': 'Google Hotels',
  'google-maps': 'Google Maps',
  'google-classroom': 'Google Classroom',
  'google-business-profile': 'Google Business Profile',
  'google-sheets': 'Google Sheets',
  'gmail-api': 'Gmail',
  'google-ads': 'Google Ads',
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
    'https://www.googleapis.com/auth/classroom.rosters.readonly',
    'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
    'https://www.googleapis.com/auth/classroom.announcements.readonly',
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
              error: 'Add a Google Maps API Key in settings (or set GOOGLE_MAPS_API_KEY in Cloudflare Worker variables).',
            },
            400,
            corsHeaders
          );
        }

        if (action === 'distance') {
          const origin = String(payload.origin || cfg.defaultAddress || '').trim();
          const destination = String(payload.destination || '').trim();
          if (!origin || !destination) {
            return sanitizeJsonResponse(
              { ok: false, error: 'Provide both your business address and a delivery destination.' },
              400,
              corsHeaders
            );
          }

          const directionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`;
          const dmUrl = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(origin)}&destinations=${encodeURIComponent(destination)}&units=metric&key=${encodeURIComponent(mapsKey)}`;
          const dmRes = await fetch(dmUrl);
          const dmData: any = await dmRes.json().catch(() => ({}));
          const element = dmData?.rows?.[0]?.elements?.[0];
          if (dmData?.status === 'OK' && element?.status === 'OK') {
            return sanitizeJsonResponse(
              {
                ok: true,
                result: {
                  mode: 'driving',
                  originAddress: String(dmData.origin_addresses?.[0] || origin),
                  destinationAddress: String(dmData.destination_addresses?.[0] || destination),
                  distanceText: String(element.distance?.text || ''),
                  distanceMeters: Number(element.distance?.value || 0),
                  durationText: String(element.duration?.text || ''),
                  durationSeconds: Number(element.duration?.value || 0),
                  directionsUrl,
                },
              },
              200,
              corsHeaders
            );
          }

          // Fallback to dual geocoding + Haversine estimate if Distance Matrix API is not enabled on the key
          const [oRes, dRes] = await Promise.all([
            fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(origin)}&key=${encodeURIComponent(mapsKey)}`),
            fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(destination)}&key=${encodeURIComponent(mapsKey)}`),
          ]);
          const [oData, dData]: [any, any] = await Promise.all([
            oRes.json().catch(() => ({})),
            dRes.json().catch(() => ({})),
          ]);
          const oLoc = oData?.results?.[0]?.geometry?.location;
          const dLoc = dData?.results?.[0]?.geometry?.location;
          if (!oLoc || !dLoc) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: dmData?.error_message || oData?.error_message || dData?.error_message || 'Could not calculate route between those two addresses.',
              },
              400,
              corsHeaders
            );
          }
          const toRad = (deg: number) => (deg * Math.PI) / 180;
          const rKm = 6371;
          const dLat = toRad(Number(dLoc.lat) - Number(oLoc.lat));
          const dLng = toRad(Number(dLoc.lng) - Number(oLoc.lng));
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(Number(oLoc.lat))) *
              Math.cos(toRad(Number(dLoc.lat))) *
              Math.sin(dLng / 2) ** 2;
          const km = rKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                mode: 'straight-line',
                originAddress: String(oData.results[0].formatted_address || origin),
                destinationAddress: String(dData.results[0].formatted_address || destination),
                distanceText: `${km.toFixed(1)} km (direct)`,
                distanceMeters: Math.round(km * 1000),
                durationText: 'Open Google Maps for live traffic',
                directionsUrl,
              },
            },
            200,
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
        const lat = top.geometry?.location?.lat;
        const lng = top.geometry?.location?.lng;
        const placeId = top.place_id;
        const mapsUrl =
          lat !== undefined && lng !== undefined
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}${placeId ? `&query_place_id=${encodeURIComponent(String(placeId))}` : ''}`
            : undefined;
        const summary = {
          formattedAddress: String(top.formatted_address || address),
          lat,
          lng,
          placeId,
          mapsUrl,
          types: Array.isArray(top.types) ? top.types.slice(0, 4) : [],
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

      // --- GOOGLE ADS API ---
      if (serviceId === 'google-ads') {
        const devToken = String(sec.developerToken || env.GOOGLE_ADS_DEVELOPER_TOKEN || '').trim();
        if (!devToken) {
          return sanitizeJsonResponse(
            {
              ok: false,
              error: 'Google Ads requires a Developer Token. Save it in settings or set GOOGLE_ADS_DEVELOPER_TOKEN in Cloudflare.',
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

        if (action === 'toggle_campaign') {
          const customerId = String(payload.customerId || cfg.customerId || '').replace(/[^0-9]/g, '');
          const campaignId = String(payload.campaignId || '').replace(/[^0-9]/g, '');
          const targetStatus = payload.status === 'PAUSED' ? 'PAUSED' : 'ENABLED';
          if (!customerId || !campaignId) {
            return sanitizeJsonResponse({ ok: false, error: 'Missing Ad Account ID or Campaign ID.' }, 400, corsHeaders);
          }
          const mutateRes = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/campaigns:mutate`,
            {
              method: 'POST',
              headers: adsHeaders,
              body: JSON.stringify({
                operations: [
                  {
                    updateMask: 'status',
                    update: {
                      resourceName: `customers/${customerId}/campaigns/${campaignId}`,
                      status: targetStatus,
                    },
                  },
                ],
              }),
            }
          );
          const mutateData: any = await mutateRes.json().catch(() => ({}));
          if (!mutateRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(mutateData, `Could not update campaign (HTTP ${mutateRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            { ok: true, result: { campaignId, status: targetStatus, updatedAt: nowIso } },
            200,
            corsHeaders
          );
        }

        if (action === 'campaigns') {
          const customerId = String(payload.customerId || cfg.customerId || '').replace(/[^0-9]/g, '');
          if (!customerId) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter your 10-digit Google Ads Customer ID (without dashes).' }, 400, corsHeaders);
          }
          const allowedRanges = new Set(['LAST_7_DAYS', 'LAST_30_DAYS', 'THIS_MONTH']);
          const range = allowedRanges.has(String(payload.dateRange || '')) ? String(payload.dateRange) : 'LAST_30_DAYS';
          const dateClause = `segments.date DURING ${range}`;

          const res = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/googleAds:search`,
            {
              method: 'POST',
              headers: adsHeaders,
              body: JSON.stringify({
                query: `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros, metrics.impressions, metrics.clicks, metrics.ctr, metrics.average_cpc, metrics.conversions, metrics.cost_micros FROM campaign WHERE ${dateClause} ORDER BY metrics.impressions DESC LIMIT 30`,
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
            channelType: String(r.campaign?.advertisingChannelType || ''),
            dailyBudget: r.campaignBudget?.amountMicros ? Number(r.campaignBudget.amountMicros) / 1_000_000 : undefined,
            impressions: Number(r.metrics?.impressions || 0),
            clicks: Number(r.metrics?.clicks || 0),
            ctr: Number(r.metrics?.ctr || 0),
            averageCpc: Number(r.metrics?.averageCpc || 0) / 1_000_000,
            conversions: Number(r.metrics?.conversions || 0),
            cost: Number(r.metrics?.costMicros || 0) / 1_000_000,
          }));
          const totals = campaigns.reduce(
            (acc: any, c: any) => ({
              impressions: acc.impressions + c.impressions,
              clicks: acc.clicks + c.clicks,
              conversions: acc.conversions + c.conversions,
              cost: acc.cost + c.cost,
            }),
            { impressions: 0, clicks: 0, conversions: 0, cost: 0 }
          );
          const summary = { customerId, dateRange: range, totals, campaigns };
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
        const customerIds: string[] = (data?.resourceNames || []).map((rn: string) => rn.replace(/^customers\//i, ''));
        const customers = await Promise.all(
          customerIds.slice(0, 10).map(async (cid) => {
            try {
              const infoRes = await fetch(
                `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(cid)}/googleAds:search`,
                {
                  method: 'POST',
                  headers: adsHeaders,
                  body: JSON.stringify({
                    query: 'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager FROM customer LIMIT 1',
                  }),
                }
              );
              const infoData: any = await infoRes.json().catch(() => ({}));
              const c = infoData?.results?.[0]?.customer;
              if (infoRes.ok && c) {
                return {
                  id: String(c.id || cid),
                  descriptiveName: String(c.descriptiveName || `Ad Account ${cid}`),
                  currencyCode: String(c.currencyCode || ''),
                  manager: Boolean(c.manager),
                };
              }
            } catch {
              // Fallback to bare ID
            }
            return { id: cid, descriptiveName: `Ad Account ${cid}`, currencyCode: '', manager: false };
          })
        );
        const summary = { customerIds, customers };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE BUSINESS PROFILE / HOTELS ---
      if (serviceId === 'google-business-profile' || serviceId === 'google-hotels') {
        if (action === 'update_location' && serviceId === 'google-business-profile') {
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Google Business Profile location first.' }, 400, corsHeaders);
          }
          const updateFields: string[] = [];
          const patchBody: Record<string, any> = {};
          if (typeof payload.primaryPhone === 'string' && payload.primaryPhone.trim()) {
            patchBody.phoneNumbers = { primaryPhone: payload.primaryPhone.trim() };
            updateFields.push('phoneNumbers');
          }
          if (typeof payload.websiteUri === 'string' && payload.websiteUri.trim()) {
            const site = payload.websiteUri.trim();
            if (!/^https?:\/\//i.test(site)) {
              return sanitizeJsonResponse({ ok: false, error: 'Website URL must start with https:// or http://' }, 400, corsHeaders);
            }
            patchBody.websiteUri = site;
            updateFields.push('websiteUri');
          }
          if (typeof payload.description === 'string') {
            patchBody.profile = { description: payload.description.trim().slice(0, 750) };
            updateFields.push('profile.description');
          }
          if (updateFields.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter at least one detail to update.' }, 400, corsHeaders);
          }
          const patchUrl = `https://mybusinessbusinessinformation.googleapis.com/v1/${locationName}?updateMask=${encodeURIComponent(updateFields.join(','))}`;
          const patchRes = await fetch(patchUrl, {
            method: 'PATCH',
            headers: authHeaders,
            body: JSON.stringify(patchBody),
          });
          const patchData: any = await patchRes.json().catch(() => ({}));
          if (!patchRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(patchData, `Could not update location (HTTP ${patchRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { updatedLocation: patchData, updatedAt: nowIso } }, 200, corsHeaders);
        }

        if (action === 'reviews' && serviceId === 'google-business-profile') {
          const accountName = String(payload.accountName || '').trim();
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName) || !/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Business Profile account and location.' }, 400, corsHeaders);
          }
          const revRes = await fetch(
            `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/reviews?pageSize=25`,
            { headers: authHeaders }
          );
          const revData: any = await revRes.json().catch(() => ({}));
          if (!revRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(revData, `Could not load customer reviews (HTTP ${revRes.status}).`) },
              400,
              corsHeaders
            );
          }
          const reviews = (revData?.reviews || []).map((r: any) => ({
            reviewId: String(r.reviewId || ''),
            name: String(r.name || ''),
            reviewerName: String(r.reviewer?.displayName || 'Google User'),
            starRating: String(r.starRating || 'FIVE'),
            comment: String(r.comment || ''),
            createTime: String(r.createTime || ''),
            replyComment: r.reviewReply?.comment ? String(r.reviewReply.comment) : undefined,
            replyUpdateTime: r.reviewReply?.updateTime ? String(r.reviewReply.updateTime) : undefined,
          }));
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                reviews,
                averageRating: Number(revData?.averageRating || 0),
                totalReviewCount: Number(revData?.totalReviewCount || reviews.length),
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'reply_review' && serviceId === 'google-business-profile') {
          const reviewName = String(payload.reviewName || '').trim();
          const comment = String(payload.comment || '').trim();
          if (!/^accounts\/[A-Za-z0-9_-]+\/locations\/[A-Za-z0-9_-]+\/reviews\/[A-Za-z0-9_-]+$/.test(reviewName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid review reference.' }, 400, corsHeaders);
          }
          if (!comment) {
            return sanitizeJsonResponse({ ok: false, error: 'Write a reply message before sending.' }, 400, corsHeaders);
          }
          const replyRes = await fetch(`https://mybusiness.googleapis.com/v4/${reviewName}/reply`, {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({ comment: comment.slice(0, 4000) }),
          });
          const replyData: any = await replyRes.json().catch(() => ({}));
          if (!replyRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(replyData, `Could not send review reply (HTTP ${replyRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            { ok: true, result: { reviewName, replyComment: replyData?.comment || comment, updatedAt: nowIso } },
            200,
            corsHeaders
          );
        }

        if (action === 'sync_rooms' && serviceId === 'google-hotels') {
          const snapshot = {
            syncedAt: nowIso,
            hotelCenterAccountId: cfg.hotelCenterAccountId || undefined,
            totalRooms: Number(payload.totalRooms || 0),
            availableRooms: Number(payload.availableRooms || 0),
            occupiedRooms: Number(payload.occupiedRooms || 0),
            currency: String(payload.currency || 'UGX'),
            minOvernightRate: Number(payload.minOvernightRate || 0),
            maxOvernightRate: Number(payload.maxOvernightRate || 0),
            rooms: Array.isArray(payload.rooms) ? payload.rooms.slice(0, 50) : [],
          };
          const prevSummary = safeJsonParse<Record<string, any>>(row?.analytics_json, {});
          const merged = { ...prevSummary, hotelSnapshot: snapshot };
          await persistSummary(merged);
          return sanitizeJsonResponse({ ok: true, result: merged }, 200, corsHeaders);
        }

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
        const locations: Array<Record<string, any>> = [];
        for (const acc of accounts.slice(0, 3)) {
          const locRes = await fetch(
            `https://mybusinessbusinessinformation.googleapis.com/v1/${acc.name}/locations?readMask=name,title,storeCode,websiteUri,phoneNumbers,storefrontAddress,categories,profile,metadata&pageSize=20`,
            { headers: authHeaders }
          );
          if (locRes.ok) {
            const locData: any = await locRes.json().catch(() => ({}));
            for (const loc of locData?.locations || []) {
              const addr = loc.storefrontAddress;
              const addressText = addr
                ? [
                    ...(Array.isArray(addr.addressLines) ? addr.addressLines : []),
                    addr.locality,
                    addr.administrativeArea,
                    addr.regionCode,
                  ]
                    .filter(Boolean)
                    .join(', ')
                : '';
              locations.push({
                accountName: String(acc.name || ''),
                accountDisplayName: String(acc.accountName || acc.name || ''),
                name: String(loc.name || ''),
                title: String(loc.title || loc.name || ''),
                storeCode: loc.storeCode || undefined,
                websiteUri: loc.websiteUri || undefined,
                primaryPhone: loc.phoneNumbers?.primaryPhone || undefined,
                address: addressText || undefined,
                primaryCategory: loc.categories?.primaryCategory?.displayName || undefined,
                description: loc.profile?.description || undefined,
                mapsUri: loc.metadata?.mapsUri || undefined,
                newReviewUri: loc.metadata?.newReviewUri || undefined,
              });
            }
          }
        }
        const prevSummary = safeJsonParse<Record<string, any>>(row?.analytics_json, {});
        const summary = {
          ...(serviceId === 'google-hotels' && prevSummary?.hotelSnapshot
            ? { hotelSnapshot: prevSummary.hotelSnapshot }
            : {}),
          accountsCount: accounts.length,
          hotelCenterAccountId: cfg.hotelCenterAccountId,
          locations,
        };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE CLASSROOM ---
      if (serviceId === 'google-classroom') {
        if (action === 'course_details') {
          const courseId = String(payload.courseId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Google Classroom course.' }, 400, corsHeaders);
          }
          const [studentsRes, workRes, annRes] = await Promise.all([
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/students?pageSize=60`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=25`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements?pageSize=15`, {
              headers: authHeaders,
            }),
          ]);
          const [studentsData, workData, annData]: [any, any, any] = await Promise.all([
            studentsRes.json().catch(() => ({})),
            workRes.json().catch(() => ({})),
            annRes.json().catch(() => ({})),
          ]);
          const scopeWarning =
            studentsRes.status === 403 || workRes.status === 403
              ? 'Reconnect Google Classroom once to grant roster and coursework permissions.'
              : undefined;
          const students = studentsRes.ok
            ? (studentsData?.students || []).map((s: any) => ({
                userId: String(s.userId || ''),
                fullName: String(s.profile?.name?.fullName || 'Student'),
                emailAddress: String(s.profile?.emailAddress || ''),
                photoUrl: s.profile?.photoUrl ? String(s.profile.photoUrl) : undefined,
              }))
            : [];
          const courseWork = workRes.ok
            ? (workData?.courseWork || []).map((w: any) => ({
                id: String(w.id || ''),
                title: String(w.title || ''),
                description: w.description ? String(w.description) : undefined,
                state: String(w.state || ''),
                maxPoints: w.maxPoints ?? undefined,
                alternateLink: w.alternateLink ? String(w.alternateLink) : undefined,
              }))
            : [];
          const announcements = annRes.ok
            ? (annData?.announcements || []).map((a: any) => ({
                id: String(a.id || ''),
                text: String(a.text || ''),
                updateTime: String(a.updateTime || ''),
                alternateLink: a.alternateLink ? String(a.alternateLink) : undefined,
              }))
            : [];
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                courseId,
                students,
                courseWork,
                announcements,
                scopeWarning,
              },
            },
            200,
            corsHeaders
          );
        }

        const res = await fetch('https://classroom.googleapis.com/v1/courses?pageSize=30', { headers: authHeaders });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Classroom lookup failed (HTTP ${res.status}).`) }, 400, corsHeaders);
        }
        const courses = (data?.courses || []).map((c: any) => ({
          id: String(c.id || ''),
          name: String(c.name || ''),
          section: c.section || '',
          room: c.room || '',
          descriptionHeading: c.descriptionHeading || '',
          courseState: String(c.courseState || ''),
          alternateLink: c.alternateLink || '',
          updateTime: c.updateTime || '',
        }));
        const summary = { courses };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE SHEETS ---
      if (serviceId === 'google-sheets') {
        const cleanTabName = (raw: unknown, fallback = 'Briivu Export') =>
          String(raw || fallback)
            .replace(/[\[\]*?/\\:']/g, ' ')
            .trim()
            .slice(0, 60) || fallback;

        if (action === 'create') {
          const title = String(payload.title || 'Briivu Business Export').trim().slice(0, 120);
          const tabName = cleanTabName(payload.sheetName, 'Briivu Export');
          const rows = Array.isArray(payload.rows) ? payload.rows.slice(0, 1000) : [];
          const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              properties: { title },
              sheets: [{ properties: { title: tabName } }],
            }),
          });
          const data: any = await res.json().catch(() => ({}));
          if (!res.ok || !data?.spreadsheetId) {
            return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Could not create Google Sheet (HTTP ${res.status}).`) }, 400, corsHeaders);
          }
          const newId = String(data.spreadsheetId);
          let exportedRows = 0;
          if (rows.length > 0) {
            const valRes = await fetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(newId)}/values/${encodeURIComponent(`'${tabName}'!A1`)}?valueInputOption=USER_ENTERED`,
              {
                method: 'PUT',
                headers: authHeaders,
                body: JSON.stringify({ values: rows }),
              }
            );
            if (valRes.ok) {
              exportedRows = rows.length;
            }
          }
          const summary = {
            spreadsheetId: newId,
            spreadsheetUrl: String(data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${newId}/edit`),
            title,
            tabs: [tabName],
            lastExportedTab: rows.length > 0 ? tabName : undefined,
            lastExportedRows: exportedRows,
            lastExportedAt: rows.length > 0 ? nowIso : undefined,
          };
          await persistSummary(summary, { spreadsheetId: newId });
          return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
        }

        if (action === 'export_rows') {
          const sheetId = String(payload.spreadsheetId || cfg.spreadsheetId || '').trim();
          const tabName = cleanTabName(payload.sheetName, 'Briivu Export');
          const mode = payload.mode === 'append' ? 'append' : 'replace';
          const rows = Array.isArray(payload.rows) ? payload.rows.slice(0, 1500) : [];
          if (!sheetId) {
            return sanitizeJsonResponse({ ok: false, error: 'Create a new Google Sheet or enter an existing Spreadsheet ID first.' }, 400, corsHeaders);
          }
          if (rows.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'There are no rows to export.' }, 400, corsHeaders);
          }

          // Inspect spreadsheet metadata so we ensure the target tab exists
          const metaRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
            { headers: authHeaders }
          );
          const metaData: any = await metaRes.json().catch(() => ({}));
          if (!metaRes.ok) {
            return sanitizeJsonResponse({ ok: false, error: parseApiError(metaData, `Could not access Google Sheet (HTTP ${metaRes.status}).`) }, 400, corsHeaders);
          }
          const existingTabs: string[] = (metaData?.sheets || []).map((s: any) => String(s.properties?.title || ''));
          if (!existingTabs.includes(tabName)) {
            const addRes = await fetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}:batchUpdate`,
              {
                method: 'POST',
                headers: authHeaders,
                body: JSON.stringify({
                  requests: [{ addSheet: { properties: { title: tabName } } }],
                }),
              }
            );
            if (addRes.ok) existingTabs.push(tabName);
          }

          if (mode === 'append') {
            const appRes = await fetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(`'${tabName}'!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
              {
                method: 'POST',
                headers: authHeaders,
                body: JSON.stringify({ values: rows }),
              }
            );
            const appData: any = await appRes.json().catch(() => ({}));
            if (!appRes.ok) {
              return sanitizeJsonResponse({ ok: false, error: parseApiError(appData, `Could not append rows (HTTP ${appRes.status}).`) }, 400, corsHeaders);
            }
          } else {
            await fetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(`'${tabName}'!A:ZZ`)}:clear`,
              { method: 'POST', headers: authHeaders, body: '{}' }
            ).catch(() => {});
            const putRes = await fetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(`'${tabName}'!A1`)}?valueInputOption=USER_ENTERED`,
              {
                method: 'PUT',
                headers: authHeaders,
                body: JSON.stringify({ values: rows }),
              }
            );
            const putData: any = await putRes.json().catch(() => ({}));
            if (!putRes.ok) {
              return sanitizeJsonResponse({ ok: false, error: parseApiError(putData, `Could not write rows (HTTP ${putRes.status}).`) }, 400, corsHeaders);
            }
          }

          const summary = {
            spreadsheetId: String(metaData.spreadsheetId || sheetId),
            spreadsheetUrl: String(metaData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${sheetId}/edit`),
            title: String(metaData.properties?.title || 'Google Sheet'),
            tabs: existingTabs,
            lastExportedTab: tabName,
            lastExportedRows: rows.length,
            lastExportedAt: nowIso,
            previewRows: rows.slice(0, 15),
          };
          await persistSummary(summary, { spreadsheetId: sheetId });
          return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
        }

        const sheetId = String(payload.spreadsheetId || cfg.spreadsheetId || '').trim();
        if (!sheetId) {
          return sanitizeJsonResponse({ ok: false, error: 'Create a new Google Sheet or enter an existing Spreadsheet ID.' }, 400, corsHeaders);
        }
        const res = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
          { headers: authHeaders }
        );
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Could not read Google Sheet (HTTP ${res.status}).`) }, 400, corsHeaders);
        }
        const tabs: string[] = (data?.sheets || []).map((s: any) => String(s.properties?.title || '')).filter(Boolean);
        const activeTab = cleanTabName(payload.sheetName || tabs[0] || 'Sheet1', 'Sheet1');
        let previewRows: any[][] = [];
        if (tabs.length > 0) {
          const valRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(`'${activeTab}'!A1:M20`)}`,
            { headers: authHeaders }
          );
          if (valRes.ok) {
            const valData: any = await valRes.json().catch(() => ({}));
            previewRows = Array.isArray(valData?.values) ? valData.values : [];
          }
        }
        const summary = {
          spreadsheetId: String(data.spreadsheetId),
          spreadsheetUrl: String(data.spreadsheetUrl || ''),
          title: String(data.properties?.title || ''),
          tabs,
          activeTab,
          previewRows,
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
