import { GoogleIntegrationConnection, GoogleIntegrationId } from '../types';

export interface GoogleIntegrationsEnv {
  APP_URL?: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_MAPS_API_KEY?: string;
  GOOGLE_PICKER_API_KEY?: string;
  GOOGLE_ADS_DEVELOPER_TOKEN?: string;
  GOOGLE_ADS_MANAGER_CUSTOMER_ID?: string;
  YOUTUBE_REDIRECT_URI?: string;
}

const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '97897075021-g672moeae0a7i2834ipcjpot5u7fur8e.apps.googleusercontent.com';
const DEFAULT_WORKER_ORIGIN = 'https://briivu.com';
const newsletterUnsubReadyCache = new WeakMap<object, Promise<void>>();

async function ensureNewsletterUnsubTableOnce(db: any): Promise<void> {
  if (!db) return;
  const cached = newsletterUnsubReadyCache.get(db);
  if (cached) return cached;
  const p = (async () => {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS newsletter_unsubscribes (
          token TEXT PRIMARY KEY,
          owner_email TEXT NOT NULL,
          subscriber_email TEXT NOT NULL,
          newsletter_id TEXT,
          newsletter_name TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          created_at TEXT NOT NULL,
          unsubscribed_at TEXT
        )`
      )
      .run();
    await db
      .prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_newsletter_unsub_owner_sub
         ON newsletter_unsubscribes (owner_email, subscriber_email)`
      )
      .run();
  })();
  newsletterUnsubReadyCache.set(db, p);
  try {
    await p;
  } catch (err) {
    newsletterUnsubReadyCache.delete(db);
    throw err;
  }
}

export const VALID_GOOGLE_SERVICES = new Set<GoogleIntegrationId>([
  'google-maps',
  'google-classroom',
  'google-business-profile',
  'google-sheets',
  'gmail-api',
  'google-ads',
]);

export const GOOGLE_SERVICE_LABELS: Record<GoogleIntegrationId, string> = {
  'google-maps': 'Google Maps',
  'google-classroom': 'Google Classroom',
  'google-business-profile': 'Google Business Profile',
  'google-sheets': 'Google Sheets',
  'gmail-api': 'Gmail',
  'google-ads': 'Google Ads',
};

const GOOGLE_SERVICE_SCOPES: Record<GoogleIntegrationId, string[]> = {
  'google-maps': ['openid', 'email', 'profile'],
  'google-classroom': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/classroom.courses',
    'https://www.googleapis.com/auth/classroom.rosters',
    'https://www.googleapis.com/auth/classroom.profile.emails',
    'https://www.googleapis.com/auth/classroom.profile.photos',
    'https://www.googleapis.com/auth/classroom.coursework.students',
    'https://www.googleapis.com/auth/classroom.courseworkmaterials',
    'https://www.googleapis.com/auth/classroom.topics',
    'https://www.googleapis.com/auth/classroom.announcements',
    'https://www.googleapis.com/auth/drive.file',
  ],
  'google-business-profile': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/business.manage',
    'https://www.googleapis.com/auth/content',
  ],
  'google-sheets': [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/drive.file',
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

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 20000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function encodeBase64UrlBytes(bytes: Uint8Array): string {
  const chunkSize = 0x4000;
  let bin = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    bin += String.fromCharCode(...slice);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeBase64Standard(bytes: Uint8Array): string {
  const chunkSize = 0x4000;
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
  listUnsubscribeUrl?: string;
  attachments?: Array<{ filename: string; mimeType: string; contentBase64: string; contentId?: string; preFolded?: boolean }>;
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
  const safeUnsubUrl = String(params.listUnsubscribeUrl || '').replace(/[\r\n<>]+/g, '').trim();
  if (safeUnsubUrl && /^https?:\/\//i.test(safeUnsubUrl)) {
    headers.push(
      `List-Unsubscribe: <${safeUnsubUrl}>`,
      'List-Unsubscribe-Post: List-Unsubscribe=One-Click'
    );
  }

  const hasHtml = Boolean(params.htmlBody && params.htmlBody.trim());
  const validAttachments = Array.isArray(params.attachments)
    ? params.attachments.filter((a) => a && a.filename && a.contentBase64)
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
      const foldedB64 = att.preFolded
        ? String(att.contentBase64)
        : foldBase64(String(att.contentBase64).replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, ''));
      relParts.push(
        `--${relBoundary}`,
        `Content-Type: ${safeMime}; name="${safeName}"`,
        'Content-Transfer-Encoding: base64',
        `Content-ID: <${safeCid}>`,
        `Content-Disposition: inline; filename="${safeName}"`,
        '',
        foldedB64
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
    const foldedB64 = att.preFolded
      ? String(att.contentBase64)
      : foldBase64(String(att.contentBase64).replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, ''));
    parts.push(
      `--${mixBoundary}`,
      `Content-Type: ${safeMime}; name="${safeName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${safeName}"`,
      '',
      foldedB64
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
    const res = await fetchWithTimeout(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret,
        }).toString(),
      },
      10000
    );
    const data: any = await res.json().catch(() => ({}));
    if (res.ok && data?.access_token) {
      const grantedScopes =
        typeof data.scope === 'string' && data.scope.trim()
          ? data.scope
              .split(/\s+/)
              .map((s: string) => s.trim())
              .filter(Boolean)
          : sec.grantedScopes;
      const nextSec = {
        ...sec,
        accessToken: String(data.access_token),
        ...(Array.isArray(grantedScopes) ? { grantedScopes } : {}),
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
    return {
      ...sec,
      _refreshError: String(data?.error_description || data?.error || `HTTP ${res.status}`),
    };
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
  const grantedScopes = String(tokenJson.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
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
  const prevAnalytics = safeJsonParse<Record<string, any>>(existingRow?.analytics_json, {});

  let nextCfg: Record<string, any> = {
    ...prevCfg,
    authMethod: prevSec.developerToken || prevSec.mapsApiKey ? 'both' : 'oauth',
  };
  let nextAnalyticsJson: string | null = existingRow?.analytics_json || null;

  if (serviceId === 'google-ads') {
    const devToken = String(env.GOOGLE_ADS_DEVELOPER_TOKEN || prevSec.developerToken || '').trim();
    if (devToken) {
      try {
        const discovered = await discoverGoogleAdsAccounts(accessToken, devToken);
        if (discovered.ok && discovered.customers.length > 0) {
          const preferred =
            discovered.customers.find((c) => !c.manager) || discovered.customers[0];
          const chosenCustomerId = nextCfg.customerId || preferred?.id || '';
          const chosenObj = discovered.customers.find((c) => c.id === chosenCustomerId) || preferred;
          nextCfg = {
            ...nextCfg,
            customerId: chosenCustomerId || undefined,
            loginCustomerId: chosenObj?.managerId || nextCfg.loginCustomerId || undefined,
          };
          nextAnalyticsJson = JSON.stringify({
            ...prevAnalytics,
            customerIds: discovered.customers.map((c) => c.id),
            customers: discovered.customers,
            customerId: chosenCustomerId || undefined,
          });
        }
      } catch {
        // Non-fatal: user can also discover inside workspace
      }
    }
  }

  if (serviceId === 'google-business-profile') {
    try {
      const discovered = await discoverGoogleBusinessLocations(accessToken);
      if (discovered.ok) {
        nextAnalyticsJson = JSON.stringify({
          ...prevAnalytics,
          accountsCount: discovered.accounts.length,
          accounts: discovered.accounts,
          locations: discovered.locations,
          locationError: discovered.locationError || undefined,
        });
      } else if (discovered.error) {
        nextAnalyticsJson = JSON.stringify({
          ...prevAnalytics,
          accountsCount: 0,
          accounts: [],
          locations: [],
          locationError: discovered.error,
        });
      }
    } catch {
      // Non-fatal: user can also refresh inside workspace
    }
  }

  if (serviceId === 'google-classroom') {
    try {
      const cRes = await fetch('https://classroom.googleapis.com/v1/courses?pageSize=40', {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      if (cRes.ok) {
        const cData: any = await cRes.json().catch(() => ({}));
        const courses = (cData?.courses || []).map((c: any) => ({
          id: String(c.id || ''),
          name: String(c.name || ''),
          section: c.section || '',
          room: c.room || '',
          descriptionHeading: c.descriptionHeading || '',
          description: c.description || '',
          courseState: String(c.courseState || ''),
          enrollmentCode: c.enrollmentCode || '',
          alternateLink: c.alternateLink || '',
          updateTime: c.updateTime || '',
        }));
        nextAnalyticsJson = JSON.stringify({ ...prevAnalytics, courses });
      }
    } catch {
      // Non-fatal
    }
  }

  const nowIso = new Date().toISOString();
  const nextSec = {
    ...prevSec,
    accessToken,
    refreshToken: refreshToken || prevSec.refreshToken || '',
    expiresAt,
    lastOAuthAt: nowIso,
    ...(grantedScopes.length > 0 ? { grantedScopes } : {}),
  };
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
         analytics_json = COALESCE(excluded.analytics_json, integrations_connections.analytics_json),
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
      nextAnalyticsJson,
      nowIso,
      nowIso
    )
    .run();

  return { ok: true, displayName: accountName, accountEmail };
}

interface DiscoveredAdsAccount {
  id: string;
  descriptiveName: string;
  currencyCode?: string;
  manager: boolean;
  managerId?: string;
}

async function discoverGoogleAdsAccounts(
  accessToken: string,
  devToken: string
): Promise<{ ok: boolean; customers: DiscoveredAdsAccount[]; error?: string }> {
  const baseHeaders: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'developer-token': devToken,
    'Content-Type': 'application/json',
  };
  const listRes = await fetch('https://googleads.googleapis.com/v18/customers:listAccessibleCustomers', {
    headers: baseHeaders,
  });
  const listData: any = await listRes.json().catch(() => ({}));
  if (!listRes.ok) {
    const detailErr = listData?.error?.details?.[0]?.errors?.[0]?.message || listData?.error?.message;
    return {
      ok: false,
      customers: [],
      error: detailErr || `Could not list Google Ads accounts (HTTP ${listRes.status}).`,
    };
  }
  const topIds: string[] = (listData?.resourceNames || [])
    .map((rn: string) => String(rn).replace(/^customers\//i, '').replace(/[^0-9]/g, ''))
    .filter(Boolean);

  const accountMap = new Map<string, DiscoveredAdsAccount>();

  await Promise.all(
    topIds.slice(0, 10).map(async (cid) => {
      try {
        const infoRes = await fetch(
          `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(cid)}/googleAds:search`,
          {
            method: 'POST',
            headers: baseHeaders,
            body: JSON.stringify({
              query: 'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager FROM customer LIMIT 1',
            }),
          }
        );
        const infoData: any = await infoRes.json().catch(() => ({}));
        const c = infoData?.results?.[0]?.customer;
        if (infoRes.ok && c) {
          const isManager = Boolean(c.manager);
          const id = String(c.id || cid).replace(/[^0-9]/g, '');
          accountMap.set(id, {
            id,
            descriptiveName: String(c.descriptiveName || `Ad Account ${id}`),
            currencyCode: String(c.currencyCode || ''),
            manager: isManager,
          });

          // If this is a manager account (MCC), also pull its enabled client accounts
          if (isManager) {
            const subRes = await fetch(
              `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(id)}/googleAds:search`,
              {
                method: 'POST',
                headers: { ...baseHeaders, 'login-customer-id': id },
                body: JSON.stringify({
                  query:
                    "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.manager FROM customer_client WHERE customer_client.status = 'ENABLED' LIMIT 25",
                }),
              }
            );
            const subData: any = await subRes.json().catch(() => ({}));
            if (subRes.ok && Array.isArray(subData?.results)) {
              for (const row of subData.results) {
                const sc = row?.customerClient;
                const scId = String(sc?.id || '').replace(/[^0-9]/g, '');
                if (!scId || scId === id || accountMap.has(scId)) continue;
                accountMap.set(scId, {
                  id: scId,
                  descriptiveName: String(sc?.descriptiveName || `Ad Account ${scId}`),
                  currencyCode: String(sc?.currencyCode || ''),
                  manager: Boolean(sc?.manager),
                  managerId: id,
                });
              }
            }
          }
          return;
        }
      } catch {
        // Fallback to bare ID
      }
      if (!accountMap.has(cid)) {
        accountMap.set(cid, {
          id: cid,
          descriptiveName: `Ad Account ${cid}`,
          currencyCode: '',
          manager: false,
        });
      }
    })
  );

  return { ok: true, customers: Array.from(accountMap.values()) };
}

function mapGoogleBusinessLocation(
  accName: string,
  accDisplayName: string,
  loc: any
): Record<string, any> {
  const addr = loc.storefrontAddress;
  const serviceAreaPlaces = Array.isArray(loc.serviceArea?.places?.placeInfos)
    ? loc.serviceArea.places.placeInfos
        .map((p: any) => String(p?.placeName || '').trim())
        .filter(Boolean)
    : [];
  const addressText = addr
    ? [
        ...(Array.isArray(addr.addressLines) ? addr.addressLines : []),
        addr.locality,
        addr.administrativeArea,
        addr.regionCode,
      ]
        .filter(Boolean)
        .join(', ')
    : serviceAreaPlaces.length > 0
      ? `Service area: ${serviceAreaPlaces.slice(0, 4).join(', ')}`
      : '';
  return {
    accountName: String(accName || ''),
    accountDisplayName: String(accDisplayName || accName || ''),
    name: String(loc.name || ''),
    title: String(loc.title || loc.name || ''),
    storeCode: loc.storeCode || undefined,
    websiteUri: loc.websiteUri || undefined,
    primaryPhone: loc.phoneNumbers?.primaryPhone || undefined,
    additionalPhones: Array.isArray(loc.phoneNumbers?.additionalPhones)
      ? loc.phoneNumbers.additionalPhones
      : [],
    address: addressText || undefined,
    storefrontAddress: addr || undefined,
    serviceAreaPlaces: serviceAreaPlaces.length > 0 ? serviceAreaPlaces : undefined,
    primaryCategory: loc.categories?.primaryCategory?.displayName || undefined,
    primaryCategoryId: loc.categories?.primaryCategory?.name || undefined,
    additionalCategories: Array.isArray(loc.categories?.additionalCategories)
      ? loc.categories.additionalCategories
          .map((c: any) => ({
            name: String(c?.name || ''),
            displayName: String(c?.displayName || c?.name || ''),
          }))
          .filter((c: any) => c.name)
      : [],
    description: loc.profile?.description || undefined,
    regularHours: loc.regularHours || undefined,
    specialHours: loc.specialHours || undefined,
    openStatus: loc.openInfo?.status || 'OPEN',
    openingDate: loc.openInfo?.openingDate || undefined,
    labels: Array.isArray(loc.labels) ? loc.labels : [],
    serviceItems: Array.isArray(loc.serviceItems) ? loc.serviceItems : [],
    hasPendingEdits: Boolean(loc.metadata?.hasPendingEdits),
    mapsUri: loc.metadata?.mapsUri || undefined,
    newReviewUri: loc.metadata?.newReviewUri || undefined,
    placeId: loc.metadata?.placeId || undefined,
  };
}

function formatGbpDiscoveryError(rawMsg: string, status: number): string {
  const lower = String(rawMsg || '').toLowerCase();
  if (lower.includes('quota') && (lower.includes('0') || lower.includes('exceeded'))) {
    return 'Google Business Profile API access is not approved yet on this Google Cloud project (quota is 0). Request Business Profile API Basic Access in Google Cloud Console, then click Sync Profiles.';
  }
  if (lower.includes('has not been used in project') || lower.includes('is disabled')) {
    return `Enable the My Business Business Information API in Google Cloud Console (${rawMsg}).`;
  }
  if (status === 401 || lower.includes('invalid authentication')) {
    return 'Your Google Business Profile session expired. Click Reconnect above and try again.';
  }
  return rawMsg || `Google Business Profile API returned HTTP ${status}.`;
}

function formatGbpActionError(data: any, fallback: string, status: number): string {
  const rawMsg = parseApiError(data, fallback);
  const lower = rawMsg.toLowerCase();
  if (status === 401 || lower.includes('invalid authentication') || lower.includes('unauthenticated')) {
    return 'Your Google Business Profile session expired. Click Reconnect Google above and try again.';
  }
  if (lower.includes('mybusiness.googleapis.com') && (lower.includes('has not been used') || lower.includes('disabled'))) {
    const projectMatch = rawMsg.match(/project[=/](\d+)/i);
    const projectId = projectMatch?.[1];
    const consoleLink = projectId
      ? ` https://console.developers.google.com/apis/api/mybusiness.googleapis.com/overview?project=${projectId}`
      : '';
    return `Posts, Photos, and Reviews use Google's legacy Google My Business API (mybusiness.googleapis.com), which is separate from My Business Business Information API and stays hidden/disabled until Google approves your Business Profile API Basic Access form (or once approved, enable it in Google Cloud).${consoleLink}`;
  }
  if (lower.includes('has not been used in project') || lower.includes('is disabled')) {
    return `This Google Business Profile API is disabled on your Google Cloud project: ${rawMsg}`;
  }
  if (lower.includes('quota') && (lower.includes('0') || lower.includes('exceeded') || lower.includes('rate limit'))) {
    return 'Google Business Profile write/edit quota on this Google Cloud project is still 0 pending Google Basic Access approval. Reading profiles & analytics works now; editing and posting activate as soon as Google approves your API access request.';
  }
  return rawMsg;
}

function parseMerchantApiError(
  data: any,
  fallback: string,
  status: number
): {
  error: string;
  needsMerchantReauth?: boolean;
  needsMerchantApiEnable?: boolean;
  needsMerchantId?: boolean;
} {
  const rawMsg = parseApiError(data, fallback);
  const lower = rawMsg.toLowerCase();
  if (
    lower.includes('insufficient') ||
    lower.includes('scope') ||
    lower.includes('access_token_scope_insufficient')
  ) {
    return {
      error:
        'Grant Google Products permission so Briivu can publish directly to Google Products (not Posts). Click Reconnect Google for Products and make sure all permission boxes are checked.',
      needsMerchantReauth: true,
    };
  }
  if (status === 401 || lower.includes('invalid authentication') || lower.includes('unauthenticated')) {
    return {
      error:
        rawMsg && rawMsg !== fallback
          ? `Google authentication could not be verified (${rawMsg}). Click Reconnect Google above and try again.`
          : 'Your Google session expired. Click Reconnect Google above and try again.',
      needsMerchantReauth: true,
    };
  }
  if (status === 403 && lower.includes('permission')) {
    return {
      error:
        rawMsg && rawMsg !== fallback
          ? `Google Merchant permission denied (${rawMsg}). Confirm your signed-in Google account has Admin access in merchants.google.com, or click Reconnect Google for Products.`
          : 'Grant Google Products permission so Briivu can publish directly to Google Products (not Posts). Click Reconnect Google for Products and approve access.',
      needsMerchantReauth: true,
    };
  }
  if (lower.includes('merchantapi.googleapis.com') && (lower.includes('has not been used') || lower.includes('disabled'))) {
    const projectMatch = rawMsg.match(/project[=/](\d+)/i);
    const projectId = projectMatch?.[1];
    const consoleLink = projectId
      ? ` https://console.developers.google.com/apis/api/merchantapi.googleapis.com/overview?project=${projectId}`
      : '';
    return {
      error: `Enable the Google Merchant API (merchantapi.googleapis.com) in Google Cloud Console to publish products directly to Google Products.${consoleLink}`,
      needsMerchantApiEnable: true,
    };
  }
  return { error: rawMsg };
}

interface MerchantAuthContext {
  db: any;
  row: any;
  env: GoogleIntegrationsEnv;
  userEmail: string;
  accessToken: string;
  authHeaders: Record<string, string>;
  sec: Record<string, any>;
}

async function verifyGoogleTokenStatus(
  accessToken: string
): Promise<{ valid: boolean; scopes: string[]; email?: string }> {
  try {
    const res = await fetchWithTimeout(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
      { method: 'GET' },
      6000
    );
    if (!res.ok) {
      return { valid: false, scopes: [] };
    }
    const info: any = await res.json().catch(() => ({}));
    const scopes = String(info?.scope || '')
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      valid: true,
      scopes,
      email: info?.email ? String(info.email) : undefined,
    };
  } catch {
    return { valid: true, scopes: [] };
  }
}

async function registerMerchantGcpProject(
  merchantId: string,
  authHeaders: Record<string, string>,
  developerEmail?: string
): Promise<{ ok: boolean; justRegistered?: boolean; alreadyRegistered?: boolean; error?: string; status?: number }> {
  const cleanId = String(merchantId || '').replace(/[^0-9]/g, '');
  if (!cleanId) {
    return { ok: false, error: 'Missing numeric Google Merchant Center ID.' };
  }
  const cleanEmail = String(developerEmail || '').trim();
  const bodyPayload =
    cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) && !cleanEmail.endsWith('.gserviceaccount.com')
      ? { developerEmail: cleanEmail }
      : {};
  try {
    const regRes = await fetchWithTimeout(
      `https://merchantapi.googleapis.com/accounts/v1/accounts/${cleanId}/developerRegistration:registerGcp`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(bodyPayload),
      },
      10000
    );
    const regData: any = await regRes.json().catch(() => ({}));
    if (regRes.ok) {
      return { ok: true, justRegistered: true };
    }
    const rawMsg = parseApiError(regData, `Developer registration returned HTTP ${regRes.status}.`);
    const lower = rawMsg.toLowerCase();
    if (regRes.status === 409 || lower.includes('already') || lower.includes('exists')) {
      return { ok: true, alreadyRegistered: true };
    }
    if (regRes.status === 403) {
      return {
        ok: false,
        status: 403,
        error: `Your Google account needs Admin permission in Google Merchant Center #${cleanId} (and an added store website) to connect Google Products. (${rawMsg})`,
      };
    }
    return { ok: false, status: regRes.status, error: rawMsg };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || 'Could not register Merchant Center API access.') };
  }
}

async function merchantFetchWithRecovery(
  ctxAuth: MerchantAuthContext,
  merchantIdHint: string | undefined,
  fallbackError: string,
  requestFn: (headers: Record<string, string>) => Promise<Response>
): Promise<{
  ok: boolean;
  res?: Response;
  data?: any;
  error?: string;
  needsMerchantReauth?: boolean;
  needsMerchantApiEnable?: boolean;
  needsMerchantId?: boolean;
}> {
  const knownScopes: string[] = Array.isArray(ctxAuth.sec?.grantedScopes) ? ctxAuth.sec.grantedScopes : [];
  if (knownScopes.length > 0 && !knownScopes.includes('https://www.googleapis.com/auth/content')) {
    return {
      ok: false,
      needsMerchantReauth: true,
      error:
        'Google Products permission is not granted yet on this Google login. Click "Reconnect Google for Products" below and make sure all permission checkboxes are ticked on Google.',
    };
  }

  let res = await requestFn(ctxAuth.authHeaders);
  let data: any = await res.json().catch(() => ({}));
  if (res.ok) {
    return { ok: true, res, data };
  }

  const rawMsg = parseApiError(data, fallbackError);
  const lower = rawMsg.toLowerCase();
  const isUnauth =
    res.status === 401 || lower.includes('invalid authentication') || lower.includes('unauthenticated');

  if (!isUnauth) {
    const parsed = parseMerchantApiError(data, fallbackError, res.status);
    return { ok: false, res, data, ...parsed };
  }

  // 1. Try forced OAuth access token refresh first
  if (ctxAuth.row) {
    const refreshed = await refreshGoogleAccessTokenIfNeeded(ctxAuth.db, ctxAuth.row, ctxAuth.env, true);
    if (refreshed?.accessToken && String(refreshed.accessToken) !== ctxAuth.accessToken) {
      ctxAuth.accessToken = String(refreshed.accessToken);
      ctxAuth.sec = refreshed;
      ctxAuth.authHeaders = {
        ...ctxAuth.authHeaders,
        Authorization: `Bearer ${ctxAuth.accessToken}`,
      };
      res = await requestFn(ctxAuth.authHeaders);
      data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { ok: true, res, data };
      }
    } else if (refreshed?._refreshError && /invalid_grant|revoked|expired/i.test(String(refreshed._refreshError))) {
      return {
        ok: false,
        res,
        data,
        needsMerchantReauth: true,
        error: 'Your Google session expired or was revoked. Click Reconnect Google above and try again.',
      };
    }
  }

  // 2. Verify whether the token itself is actually valid and whether Merchant scope is present
  const tokenInfo = await verifyGoogleTokenStatus(ctxAuth.accessToken);
  if (!tokenInfo.valid) {
    return {
      ok: false,
      res,
      data,
      needsMerchantReauth: true,
      error: 'Your Google session expired. Click Reconnect Google above and try again.',
    };
  }
  if (tokenInfo.scopes.length > 0 && !tokenInfo.scopes.includes('https://www.googleapis.com/auth/content')) {
    return {
      ok: false,
      res,
      data,
      needsMerchantReauth: true,
      error:
        'Google Products permission was not granted during Google sign-in. Click "Reconnect Google for Products" below and tick all Google permission checkboxes.',
    };
  }

  // 3. Token IS valid & has content scope! Google Merchant API v1 returns 401 when GCP project is not yet registered to the Merchant account.
  const cleanHint = String(merchantIdHint || '').replace(/[^0-9]/g, '');
  if (cleanHint) {
    const cleanFallbackUserEmail = String(ctxAuth.userEmail || '').replace(/::branch::.*$/, '');
    const devEmail = String(ctxAuth.row?.account_handle || tokenInfo.email || cleanFallbackUserEmail || '').trim();
    const reg = await registerMerchantGcpProject(cleanHint, ctxAuth.authHeaders, devEmail);
    if (reg.ok) {
      await new Promise((r) => setTimeout(r, 450));
      res = await requestFn(ctxAuth.authHeaders);
      data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { ok: true, res, data };
      }
      if (reg.justRegistered && res.status === 401) {
        return {
          ok: false,
          res,
          data,
          needsMerchantReauth: false,
          error: `Google Merchant API was just linked to Merchant Center #${cleanHint} for the first time. Google takes 1–5 minutes to activate new API access — please wait 2 minutes and click Retry Sync or Publish again.`,
        };
      }
      const postRegParsed = parseMerchantApiError(data, fallbackError, res.status);
      return { ok: false, res, data, ...postRegParsed };
    }
    return {
      ok: false,
      res,
      data,
      needsMerchantReauth: false,
      error: reg.error || parseApiError(data, fallbackError),
    };
  }

  return {
    ok: false,
    res,
    data,
    needsMerchantId: true,
    needsMerchantReauth: false,
    error: `Your Google account is connected, but Google Merchant API needs your numeric Merchant Center ID (shown at the top-right of merchants.google.com) to link your store. Paste your Merchant Center ID below and click Save & Connect.${rawMsg && rawMsg !== fallbackError ? ` (Google: ${rawMsg})` : ''}`,
  };
}

function parseMerchantProductStatus(rawProduct: any, fallback?: Record<string, any>) {
  const attrs = rawProduct?.productAttributes || {};
  const statusObj = rawProduct?.productStatus || {};
  const destList: any[] = Array.isArray(statusObj.destinationStatuses) ? statusObj.destinationStatuses : [];
  const issues: any[] = Array.isArray(statusObj.itemLevelIssues) ? statusObj.itemLevelIssues : [];

  const formatIssueText = (iss: any): string => {
    const desc = String(iss?.description || '').trim();
    const detail = String(iss?.detail || '').trim();
    const attr = String(iss?.attribute || '').trim();
    const code = String(iss?.code || '').trim();
    const main = [desc, detail].filter(Boolean).join(' — ') || code || 'Rejected by Google policy or data check.';
    return attr ? `${main} (Field: ${attr})` : main;
  };

  const blockingIssues = issues.filter((iss) => {
    const sev = String(iss?.severity || '').toUpperCase();
    return sev === 'DISAPPROVED' || sev === 'NOT_APPROVED' || sev === 'ERROR';
  });
  const warningIssues = issues.filter((iss) => {
    const sev = String(iss?.severity || '').toUpperCase();
    return sev !== 'DISAPPROVED' && sev !== 'NOT_APPROVED' && sev !== 'ERROR';
  });

  const preferredDests = destList.filter((d) =>
    ['FREE_LOCAL_LISTINGS', 'FREE_LISTINGS', 'SHOPPING_ADS'].includes(String(d?.reportingContext || ''))
  );
  const checkDests = preferredDests.length > 0 ? preferredDests : destList;

  const hasApproved = checkDests.some(
    (d) => Array.isArray(d?.approvedCountries) && d.approvedCountries.length > 0
  );
  const disapprovedCountries = Array.from(
    new Set(
      checkDests.flatMap((d) => (Array.isArray(d?.disapprovedCountries) ? d.disapprovedCountries.map(String) : []))
    )
  );
  const hasPending = checkDests.some(
    (d) => Array.isArray(d?.pendingCountries) && d.pendingCountries.length > 0
  );

  let approvalStatus: 'PENDING' | 'PUBLISHED' | 'NOT_APPROVED' = 'PENDING';
  let statusLabel: 'Pending' | 'Published' | 'Not approved' = 'Pending';
  let statusDetail = 'Google is processing the product.';
  let rejectionReasons: string[] = [];

  if (hasApproved) {
    approvalStatus = 'PUBLISHED';
    statusLabel = 'Published';
    statusDetail = 'Product has been accepted and published.';
  } else if (blockingIssues.length > 0 || (disapprovedCountries.length > 0 && !hasPending)) {
    approvalStatus = 'NOT_APPROVED';
    statusLabel = 'Not approved';
    statusDetail = 'Google rejected the product.';
    rejectionReasons = blockingIssues.map(formatIssueText).filter(Boolean);
    if (rejectionReasons.length === 0 && disapprovedCountries.length > 0) {
      rejectionReasons = [
        `Google disapproved this product for ${disapprovedCountries.join(', ')}. Review product title, price, photo, and landing page URL in Google Merchant Center.`,
      ];
    }
  }

  const warningReasons = warningIssues.map(formatIssueText).filter(Boolean);
  const priceObj = attrs?.price;
  const priceAmount =
    priceObj?.amountMicros !== undefined && Number.isFinite(Number(priceObj.amountMicros))
      ? String(Math.round((Number(priceObj.amountMicros) / 1_000_000) * 100) / 100)
      : fallback?.price
        ? String(fallback.price)
        : undefined;

  return {
    name: String(rawProduct?.name || fallback?.name || ''),
    offerId: String(rawProduct?.offerId || fallback?.offerId || ''),
    title: String(attrs?.title || fallback?.title || ''),
    category:
      (Array.isArray(attrs?.productTypes) && attrs.productTypes[0]
        ? String(attrs.productTypes[0])
        : String(attrs?.googleProductCategory || fallback?.category || '')) || 'General',
    description: String(attrs?.description || fallback?.description || ''),
    price: priceAmount,
    currency: String(priceObj?.currencyCode || fallback?.currency || ''),
    imageUrl: String(attrs?.imageLink || fallback?.imageUrl || ''),
    landingUrl: String(attrs?.link || fallback?.landingUrl || ''),
    dataSource: String(rawProduct?.dataSource || fallback?.dataSource || ''),
    contentLanguage: String(rawProduct?.contentLanguage || fallback?.contentLanguage || 'en'),
    feedLabel: String(rawProduct?.feedLabel || fallback?.feedLabel || ''),
    approvalStatus,
    statusLabel,
    statusDetail,
    rejectionReasons,
    warningReasons,
    lastUpdateDate: statusObj?.lastUpdateDate || rawProduct?.lastUpdateDate || fallback?.lastUpdateDate || undefined,
  };
}

function normalizeMerchantFeedLabel(raw: unknown, fallback = 'UG'): string {
  const clean = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
  if (clean) return clean;
  const fb = String(fallback || 'UG')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
  return fb || 'UG';
}

function normalizeMerchantContentLanguage(raw: unknown, fallback = 'en'): string {
  const normalized = String(raw ?? '')
    .trim()
    .replace(/_/g, '-')
    .toLowerCase()
    .replace(/[^a-z-]/g, '');
  const isoMatch = normalized.match(/^([a-z]{2})(?:-([a-z]{2}))?$/);
  if (isoMatch) {
    return isoMatch[1];
  }
  const fb = String(fallback || 'en')
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .slice(0, 2);
  return fb.length === 2 ? fb : 'en';
}

async function resolveMerchantProductEnvironment(
  ctxAuth: MerchantAuthContext,
  configuredMerchantId: string | undefined,
  countryCode: string,
  contentLanguage = 'en',
  feedLabel?: string
): Promise<{
  ok: boolean;
  merchantId?: string;
  merchantAccounts?: Array<{ merchantId: string; accountName: string }>;
  gbpLinked?: boolean;
  dataSourceName?: string;
  error?: string;
  needsMerchantReauth?: boolean;
  needsMerchantApiEnable?: boolean;
  needsMerchantId?: boolean;
  noMerchantAccount?: boolean;
}> {
  const cleanCfgId = String(configuredMerchantId || '').replace(/[^0-9]/g, '');
  const normalizedCountry =
    String(countryCode || 'UG')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 2) || 'UG';
  const normalizedFeedLabel = normalizeMerchantFeedLabel(feedLabel || normalizedCountry, normalizedCountry);
  const normalizedLang = normalizeMerchantContentLanguage(contentLanguage, 'en');

  const accCall = await merchantFetchWithRecovery(
    ctxAuth,
    cleanCfgId || undefined,
    'Could not access Google Merchant accounts.',
    (headers) =>
      fetch('https://merchantapi.googleapis.com/accounts/v1/accounts?pageSize=50', {
        headers,
      })
  );

  let merchantAccounts: Array<{ merchantId: string; accountName: string }> = [];
  if (accCall.ok) {
    merchantAccounts = (Array.isArray(accCall.data?.accounts) ? accCall.data.accounts : [])
      .map((a: any) => ({
        merchantId: String(a?.accountId || String(a?.name || '').replace(/^accounts\//, '')).trim(),
        accountName: String(a?.accountName || a?.name || 'Merchant Center Account').trim(),
      }))
      .filter((a: any) => Boolean(a.merchantId));
  } else if (!cleanCfgId || accCall.needsMerchantReauth || accCall.needsMerchantApiEnable) {
    return {
      ok: false,
      error: accCall.error,
      needsMerchantReauth: accCall.needsMerchantReauth,
      needsMerchantApiEnable: accCall.needsMerchantApiEnable,
      needsMerchantId: accCall.needsMerchantId,
    };
  }

  const activeMerchantId =
    (cleanCfgId && (merchantAccounts.length === 0 || merchantAccounts.some((a: any) => a.merchantId === cleanCfgId))
      ? cleanCfgId
      : merchantAccounts[0]?.merchantId) || '';

  if (!activeMerchantId) {
    return {
      ok: false,
      merchantAccounts: [],
      noMerchantAccount: true,
      error:
        'No Google Merchant Center account was found for this Google user. Create a free Merchant Center account at merchants.google.com (or paste your Merchant Center ID below) to publish products directly to Google Products.',
    };
  }

  // Ensure GBP links and dataSources are checked with recovery (auto-registers GCP if needed)
  const dsCall = await merchantFetchWithRecovery(
    ctxAuth,
    activeMerchantId,
    'Could not load Merchant Center product data sources.',
    (headers) =>
      fetch(
        `https://merchantapi.googleapis.com/datasources/v1/accounts/${activeMerchantId}/dataSources?pageSize=50`,
        { headers }
      )
  );

  if (!dsCall.ok) {
    return {
      ok: false,
      merchantId: activeMerchantId,
      merchantAccounts,
      error: dsCall.error || 'Could not load Merchant Center product data sources.',
      needsMerchantReauth: dsCall.needsMerchantReauth,
      needsMerchantApiEnable: dsCall.needsMerchantApiEnable,
      needsMerchantId: dsCall.needsMerchantId,
    };
  }

  const gbpRes = await fetch(
    `https://merchantapi.googleapis.com/accounts/v1/accounts/${activeMerchantId}/gbpAccounts`,
    { headers: ctxAuth.authHeaders }
  ).catch(() => null);

  let gbpLinked = false;
  if (gbpRes && gbpRes.ok) {
    const gbpData: any = await gbpRes.json().catch(() => ({}));
    const list = Array.isArray(gbpData?.gbpAccounts) ? gbpData.gbpAccounts : [];
    gbpLinked = list.length > 0;
  }

  let dataSourceName = '';
  const sources: any[] = Array.isArray(dsCall.data?.dataSources) ? dsCall.data.dataSources : [];
  const apiPrimarySources = sources.filter(
    (s) => s?.primaryProductDataSource && (!s?.input || s.input === 'API') && Boolean(s?.name)
  );
  const countryCompatible = (s: any) => {
    const countries: string[] = Array.isArray(s?.primaryProductDataSource?.countries)
      ? s.primaryProductDataSource.countries.map((c: any) => String(c).toUpperCase())
      : [];
    return countries.length === 0 || countries.includes(normalizedCountry);
  };
  const exactMatch = apiPrimarySources.find((s) => {
    const dsFeedLabel = String(s?.primaryProductDataSource?.feedLabel || '').trim().toUpperCase();
    const dsLang = String(s?.primaryProductDataSource?.contentLanguage || '').trim().toLowerCase();
    return dsFeedLabel === normalizedFeedLabel && dsLang === normalizedLang && countryCompatible(s);
  });
  const unrestrictedMatch = apiPrimarySources.find((s) => {
    const dsFeedLabel = String(s?.primaryProductDataSource?.feedLabel || '').trim();
    const dsLang = String(s?.primaryProductDataSource?.contentLanguage || '').trim();
    return !dsFeedLabel && !dsLang && countryCompatible(s);
  });
  const chosen = exactMatch || unrestrictedMatch;
  if (chosen?.name) dataSourceName = String(chosen.name);

  if (!dataSourceName) {
    // Google Merchant API requires feedLabel and contentLanguage to be either both set or both omitted.
    // Creating an unrestricted API primary data source with `{}` lets each product specify its own
    // feedLabel and contentLanguage so one data source works across businesses, countries, and languages.
    const createDsPayload = {
      displayName: 'Briivu Products',
      primaryProductDataSource: {},
    };
    const createDsCall = await merchantFetchWithRecovery(
      ctxAuth,
      activeMerchantId,
      'Could not create Merchant Center API data source.',
      (headers) =>
        fetch(
          `https://merchantapi.googleapis.com/datasources/v1/accounts/${activeMerchantId}/dataSources`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify(createDsPayload),
          }
        )
    );
    if (createDsCall.ok && createDsCall.data?.name) {
      dataSourceName = String(createDsCall.data.name);
    } else if (!createDsCall.ok) {
      return {
        ok: false,
        merchantId: activeMerchantId,
        merchantAccounts,
        gbpLinked,
        error: createDsCall.error || 'Could not create Merchant Center API data source.',
        needsMerchantReauth: createDsCall.needsMerchantReauth,
        needsMerchantApiEnable: createDsCall.needsMerchantApiEnable,
      };
    }
  }

  return {
    ok: true,
    merchantId: activeMerchantId,
    merchantAccounts,
    gbpLinked,
    dataSourceName,
  };
}

async function discoverGoogleBusinessLocations(accessToken: string): Promise<{
  ok: boolean;
  accounts: Array<{ name: string; accountName: string; type?: string; role?: string }>;
  locations: Array<Record<string, any>>;
  error?: string;
  locationError?: string;
  statusCode?: number;
}> {
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
  const rawAccounts: any[] = [];
  let accPageToken = '';

  // 1. Fetch all pages of Google Business accounts
  for (let page = 0; page < 5; page++) {
    const accUrl = `https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20${
      accPageToken ? `&pageToken=${encodeURIComponent(accPageToken)}` : ''
    }`;
    const accRes = await fetch(accUrl, { headers });
    const accData: any = await accRes.json().catch(() => ({}));
    if (!accRes.ok) {
      if (rawAccounts.length === 0) {
        const msg = parseApiError(accData, `Google Business Profile account lookup failed (HTTP ${accRes.status}).`);
        return {
          ok: false,
          accounts: [],
          locations: [],
          statusCode: accRes.status,
          error: formatGbpDiscoveryError(msg, accRes.status),
        };
      }
      break;
    }
    if (Array.isArray(accData?.accounts)) {
      rawAccounts.push(...accData.accounts);
    }
    accPageToken = accData?.nextPageToken ? String(accData.nextPageToken) : '';
    if (!accPageToken) break;
  }

  const accounts = rawAccounts.map((acc: any) => ({
    name: String(acc.name || ''),
    accountName: String(acc.accountName || acc.name || ''),
    type: acc.type ? String(acc.type) : undefined,
    role: acc.role ? String(acc.role) : undefined,
  }));

  const FULL_READ_MASK =
    'name,title,storeCode,websiteUri,phoneNumbers,storefrontAddress,serviceArea,regularHours,specialHours,openInfo,categories,profile,labels,serviceItems,metadata';
  const MINIMAL_READ_MASK =
    'name,title,storefrontAddress,serviceArea,phoneNumbers,websiteUri,categories,openInfo,metadata';

  const seenLocNames = new Set<string>();
  const locations: Array<Record<string, any>> = [];
  const locationErrors: string[] = [];
  let firstErrorStatus = 0;

  const fetchLocationsForParent = async (parentName: string, parentDisplay: string) => {
    let readMask = FULL_READ_MASK;
    let nextPageToken = '';

    for (let page = 0; page < 5; page++) {
      const locUrl = `https://mybusinessbusinessinformation.googleapis.com/v1/${parentName}/locations?readMask=${encodeURIComponent(
        readMask
      )}&pageSize=100${nextPageToken ? `&pageToken=${encodeURIComponent(nextPageToken)}` : ''}`;
      let locRes = await fetch(locUrl, { headers });
      let locData: any = await locRes.json().catch(() => ({}));

      // If Google rejected one of the optional fields in FULL_READ_MASK, retry with MINIMAL_READ_MASK
      if (!locRes.ok && locRes.status === 400 && readMask === FULL_READ_MASK) {
        readMask = MINIMAL_READ_MASK;
        const retryUrl = `https://mybusinessbusinessinformation.googleapis.com/v1/${parentName}/locations?readMask=${encodeURIComponent(
          readMask
        )}&pageSize=100${nextPageToken ? `&pageToken=${encodeURIComponent(nextPageToken)}` : ''}`;
        locRes = await fetch(retryUrl, { headers });
        locData = await locRes.json().catch(() => ({}));
      }

      if (!locRes.ok) {
        if (!firstErrorStatus) firstErrorStatus = locRes.status;
        const errText = parseApiError(locData, `Could not load locations for ${parentDisplay} (HTTP ${locRes.status}).`);
        locationErrors.push(formatGbpDiscoveryError(errText, locRes.status));
        break;
      }

      for (const loc of locData?.locations || []) {
        const locName = String(loc?.name || '');
        if (!locName || seenLocNames.has(locName)) continue;
        seenLocNames.add(locName);
        locations.push(mapGoogleBusinessLocation(parentName, parentDisplay, loc));
      }

      nextPageToken = locData?.nextPageToken ? String(locData.nextPageToken) : '';
      if (!nextPageToken) break;
    }
  };

  // 2. Fetch locations across ALL returned accounts (up to 25)
  for (const acc of rawAccounts.slice(0, 25)) {
    const accName = String(acc.name || '');
    if (!accName) continue;
    await fetchLocationsForParent(accName, String(acc.accountName || accName));
  }

  // 3. Fallback: try Google's wildcard accounts/-/locations endpoint if per-account lookup found nothing
  if (locations.length === 0) {
    const wildcardParent = rawAccounts[0]?.name ? String(rawAccounts[0].name) : 'accounts/-';
    await fetchLocationsForParent('accounts/-', String(rawAccounts[0]?.accountName || 'Google Business'));
    // Keep accountName accurate on wildcard hits so posts/reviews/photos calls work
    if (wildcardParent.startsWith('accounts/') && wildcardParent !== 'accounts/-') {
      for (const loc of locations) {
        if (loc.accountName === 'accounts/-') {
          loc.accountName = wildcardParent;
        }
      }
    }
  }

  const locationError = locations.length === 0 && locationErrors.length > 0
    ? locationErrors[0]
    : undefined;

  return {
    ok: true,
    accounts,
    locations,
    locationError,
    statusCode: locations.length === 0 && firstErrorStatus ? firstErrorStatus : 200,
  };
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
      merchantId: cfg.merchantId || undefined,
      siteVerificationToken: cfg.siteVerificationToken || undefined,
      siteVerificationFile: cfg.siteVerificationFile || undefined,
      merchantStoreUrl: cfg.merchantStoreUrl || undefined,
      spreadsheetId: cfg.spreadsheetId || undefined,
      publisherId: cfg.publisherId || undefined,
      defaultAddress: cfg.defaultAddress || undefined,
      hasDeveloperToken: Boolean(sec.developerToken),
      developerTokenHint: maskSecret(sec.developerToken),
      hasMapsApiKey: Boolean(sec.mapsApiKey),
      mapsApiKeyHint: maskSecret(sec.mapsApiKey),
    },
    hasOAuthToken: Boolean(sec.accessToken),
    hasMerchantScope: Array.isArray(sec.grantedScopes)
      ? sec.grantedScopes.includes('https://www.googleapis.com/auth/content')
      : undefined,
    lastOAuthAt: sec.lastOAuthAt || undefined,
    connectedAt: row.updated_at || undefined,
    lastSyncedAt: row.last_synced_at || undefined,
    lastSummary: summary,
  };
}

function parseGoogleVerificationInput(rawInput?: string): {
  metaToken?: string;
  fileName?: string;
} {
  const clean = String(rawInput || '').trim();
  if (!clean) return {};
  const fileMatch = clean.match(/\b(google[a-zA-Z0-9_-]{4,80}\.html)\b/i);
  if (fileMatch?.[1]) {
    return { fileName: fileMatch[1].toLowerCase() };
  }
  const metaContentMatch = clean.match(/content\s*=\s*["']([^"']{6,200})["']/i);
  if (metaContentMatch?.[1]) {
    const token = metaContentMatch[1].trim().replace(/[^a-zA-Z0-9_=-]/g, '');
    return token ? { metaToken: token } : {};
  }
  const prefixMatch = clean.match(/google-site-verification\s*[:=]\s*([a-zA-Z0-9_=-]{6,200})/i);
  if (prefixMatch?.[1]) {
    return { metaToken: prefixMatch[1].trim() };
  }
  if (/^[a-zA-Z0-9_=-]{8,160}$/.test(clean)) {
    return { metaToken: clean };
  }
  return {};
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
  const errObj = data?.error && typeof data.error === 'object' ? data.error : Array.isArray(data) ? data[0]?.error : null;
  const baseMsg = errObj?.message
    ? String(errObj.message)
    : typeof data?.error === 'string'
      ? data.error
      : fallback;
  const details: string[] = [];
  if (Array.isArray(errObj?.details)) {
    for (const d of errObj.details) {
      if (Array.isArray(d?.errorDetails)) {
        for (const ed of d.errorDetails) {
          const field = ed?.field ? String(ed.field) : '';
          const msg = ed?.message ? String(ed.message) : '';
          if (field && msg) details.push(`${field}: ${msg}`);
          else if (msg) details.push(msg);
          else if (field) details.push(field);
        }
      }
      if (Array.isArray(d?.fieldViolations)) {
        for (const fv of d.fieldViolations) {
          const field = fv?.field ? String(fv.field) : '';
          const desc = fv?.description ? String(fv.description) : '';
          if (field && desc) details.push(`${field}: ${desc}`);
          else if (desc) details.push(desc);
        }
      }
    }
  }
  if (details.length > 0) {
    return `${baseMsg} (${details.slice(0, 3).join('; ')})`;
  }
  return baseMsg;
}

function normalizeGbpHttpUrl(raw?: string): string | null {
  let clean = String(raw || '').trim();
  if (!clean) return null;
  if (/^https?:?\/{0,3}:?$/i.test(clean)) return null;
  clean = clean
    .replace(/^(https?)\/\/:*/i, '$1://')
    .replace(/^(https?):\/\/:+/i, '$1://')
    .replace(/^(https?):\/\/\/+/i, '$1://')
    .replace(/^(https?):(?![\/])/i, '$1://')
    .replace(/^:+/, '');
  if (!/^https?:\/\//i.test(clean)) {
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([\/?#].*)?$/i.test(clean)) {
      clean = `https://${clean}`;
    } else {
      return null;
    }
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || /\s/.test(parsed.hostname) || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function isGbpPhotoTagRejected(data: any): boolean {
  const blob = JSON.stringify(data || '');
  return /photo tag .* does not apply|tag .* not applicable|invalid.*location_?association|category .* does not apply/i.test(blob);
}

async function uploadGbpPhotoViaStartUpload(params: {
  accessToken: string;
  authHeaders: Record<string, string>;
  accountName: string;
  locationName: string;
  category: string;
  imageDataUrl?: string;
  rawSourceUrl?: string;
  selfOrigin: string;
}): Promise<{
  ok: boolean;
  mediaItem?: { name: string; mediaFormat: string; category: string; googleUrl: string; createTime: string };
  fallbackSourceUrl?: string;
  error?: string;
  status?: number;
}> {
  const { accessToken, authHeaders, accountName, locationName, category, imageDataUrl, rawSourceUrl, selfOrigin } = params;
  let uploadBytes: Uint8Array | null = null;
  let uploadMime: 'image/jpeg' | 'image/png' = 'image/jpeg';

  if (imageDataUrl) {
    const m = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
    if (!m) {
      return { ok: false, error: 'Google Business Profile only accepts JPG or PNG images. Please choose a JPG or PNG photo.' };
    }
    uploadMime = /png/i.test(m[1]) ? 'image/png' : 'image/jpeg';
    try {
      const bin = atob(m[2].replace(/\s+/g, ''));
      if (bin.length < 1024 || bin.length > 5 * 1024 * 1024) {
        return { ok: false, error: 'Photo file must be between 10 KB and 5 MB for Google Business Profile.' };
      }
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      uploadBytes = arr;
    } catch {
      return { ok: false, error: 'Could not read the selected image data.' };
    }
  }

  const cleanSourceUrl = rawSourceUrl ? normalizeGbpHttpUrl(rawSourceUrl) : null;
  if (!uploadBytes && cleanSourceUrl) {
    try {
      const parsedSrc = new URL(cleanSourceUrl);
      if (parsedSrc.origin === selfOrigin && parsedSrc.pathname.startsWith('/api/files/')) {
        const fileRes = await fetch(cleanSourceUrl);
        if (fileRes.ok) {
          const ct = String(fileRes.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
          if (ct === 'image/jpeg' || ct === 'image/jpg' || ct === 'image/png') {
            const buf = await fileRes.arrayBuffer();
            if (buf.byteLength >= 1024 && buf.byteLength <= 5 * 1024 * 1024) {
              uploadBytes = new Uint8Array(buf);
              uploadMime = ct === 'image/png' ? 'image/png' : 'image/jpeg';
            }
          }
        }
      }
    } catch {
      // Ignore fetch errors and fall back to sourceUrl
    }
  }

  if (uploadBytes) {
    const startRes = await fetch(
      `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media:startUpload`,
      {
        method: 'POST',
        headers: authHeaders,
        body: '{}',
      }
    );
    const startData: any = await startRes.json().catch(() => ({}));
    if (startRes.ok && startData?.resourceName) {
      const resourceName = String(startData.resourceName);
      const bytesRes = await fetch(
        `https://mybusiness.googleapis.com/upload/v1/media/${resourceName}?upload_type=media`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': uploadMime,
          },
          body: uploadBytes,
        }
      );
      if (bytesRes.ok) {
        let usedCategory = category;
        let addRes = await fetch(
          `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media`,
          {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              mediaFormat: 'PHOTO',
              locationAssociation: { category: usedCategory },
              dataRef: { resourceName },
            }),
          }
        );
        let addData: any = await addRes.json().catch(() => ({}));
        if (
          !addRes.ok &&
          usedCategory !== 'ADDITIONAL' &&
          usedCategory !== 'LOGO' &&
          usedCategory !== 'COVER' &&
          isGbpPhotoTagRejected(addData)
        ) {
          usedCategory = 'ADDITIONAL';
          addRes = await fetch(
            `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media`,
            {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({
                mediaFormat: 'PHOTO',
                locationAssociation: { category: usedCategory },
                dataRef: { resourceName },
              }),
            }
          );
          addData = await addRes.json().catch(() => ({}));
        }
        if (addRes.ok) {
          return {
            ok: true,
            mediaItem: {
              name: String(addData.name || ''),
              mediaFormat: String(addData.mediaFormat || 'PHOTO'),
              category: String(addData.locationAssociation?.category || usedCategory),
              googleUrl: String(addData.googleUrl || cleanSourceUrl || ''),
              createTime: String(addData.createTime || new Date().toISOString()),
            },
          };
        }
        if (!cleanSourceUrl || /\.webp(?:[?#]|$)/i.test(cleanSourceUrl)) {
          return {
            ok: false,
            error: formatGbpActionError(addData, `Could not add photo to profile (HTTP ${addRes.status}).`, addRes.status),
            status: addRes.status,
          };
        }
      } else if (!cleanSourceUrl || /\.webp(?:[?#]|$)/i.test(cleanSourceUrl)) {
        const errText = await bytesRes.text().catch(() => '');
        return {
          ok: false,
          error: `Could not upload image bytes to Google (HTTP ${bytesRes.status}): ${errText.slice(0, 180) || 'Upload rejected.'}`,
          status: bytesRes.status,
        };
      }
    } else if (!cleanSourceUrl || /\.webp(?:[?#]|$)/i.test(cleanSourceUrl)) {
      return {
        ok: false,
        error: formatGbpActionError(startData, `Could not start Google photo upload (HTTP ${startRes.status}).`, startRes.status),
        status: startRes.status,
      };
    }
  }

  if (cleanSourceUrl) {
    if (/\.webp(?:[?#]|$)/i.test(cleanSourceUrl)) {
      return {
        ok: false,
        error: 'Google Business Profile does not support WebP images. Please select a JPG or PNG photo.',
      };
    }
    return { ok: true, fallbackSourceUrl: cleanSourceUrl };
  }

  return { ok: false, error: 'Upload a JPG/PNG photo from your device or enter a valid public image URL.' };
}

export async function handleGoogleIntegrationsRoutes(params: {
  request: Request;
  url: URL;
  env: GoogleIntegrationsEnv;
  db: any;
  bucket?: any;
  ctx?: any;
  userEmail: string;
  corsHeaders: Record<string, string>;
  generateSecureToken: (bytes?: number) => string;
  isAllowedOpenerOrigin: (origin: string, env: any, selfOrigin: string) => boolean;
  sha256Hex: (input: string) => Promise<string>;
}): Promise<Response | null> {
  const { request, url, env, db, bucket, ctx, userEmail, corsHeaders, generateSecureToken, isAllowedOpenerOrigin, sha256Hex } = params;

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
      merchantId: cleanField(body.merchantId, prevCfg.merchantId),
      siteVerificationToken: cleanField(body.siteVerificationToken, prevCfg.siteVerificationToken),
      siteVerificationFile: cleanField(body.siteVerificationFile, prevCfg.siteVerificationFile),
      merchantStoreUrl: cleanField(body.merchantStoreUrl, prevCfg.merchantStoreUrl),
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
    let sec = row ? await refreshGoogleAccessTokenIfNeeded(db, row, env) : {};
    let accessToken = String(sec.accessToken || '').trim();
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

      // --- STORE VERIFICATION (Google Merchant Center HTML tag / HTML file + homepage claim) ---
      if (serviceId === 'google-business-profile' && action === 'verify_store') {
        const rawTagInput = String(payload.verificationTag || payload.verificationInput || '').trim();
        const rawFileInput = String(payload.verificationFile || '').trim();
        const parsedPrimary = parseGoogleVerificationInput(rawTagInput);
        const parsedFile = parseGoogleVerificationInput(rawFileInput);

        const nextMetaToken =
          parsedPrimary.metaToken ||
          (payload.clearTag ? '' : String(cfg.siteVerificationToken || '').trim());
        const nextFileName =
          parsedFile.fileName ||
          parsedPrimary.fileName ||
          (payload.clearTag ? '' : String(cfg.siteVerificationFile || '').trim());

        if (!payload.claimOnly && !nextMetaToken && !nextFileName) {
          return sanitizeJsonResponse(
            {
              ok: false,
              error:
                'Paste the Google HTML tag (<meta name="google-site-verification" content="..." />) or verification filename (googleXXXX.html) from Google Merchant Center.',
            },
            400,
            corsHeaders
          );
        }

        const rawStoreUrl = String(payload.storeUrl || cfg.merchantStoreUrl || '').trim();
        let cleanStoreUrl = rawStoreUrl ? normalizeGbpHttpUrl(rawStoreUrl) : null;
        if (rawStoreUrl && !cleanStoreUrl) {
          return sanitizeJsonResponse(
            {
              ok: false,
              error: 'Enter a valid store URL starting with https:// (for example your Briivu store URL).',
            },
            400,
            corsHeaders
          );
        }
        if (!cleanStoreUrl) {
          cleanStoreUrl = cfg.merchantStoreUrl || null;
        }

        const requestedMerchantId = String(payload.merchantId || cfg.merchantId || '').replace(/[^0-9]/g, '');
        const mergedCfg: Record<string, any> = {
          ...cfg,
          ...(requestedMerchantId ? { merchantId: requestedMerchantId } : {}),
          siteVerificationToken: nextMetaToken || undefined,
          siteVerificationFile: nextFileName || undefined,
          merchantStoreUrl: cleanStoreUrl || undefined,
        };

        if (db) {
          await db
            .prepare(
              `CREATE TABLE IF NOT EXISTS site_verifications (
                user_email TEXT PRIMARY KEY,
                meta_token TEXT,
                file_name TEXT,
                store_url TEXT,
                updated_at TEXT NOT NULL
              )`
            )
            .run()
            .catch(() => {});
          await db
            .prepare(
              `INSERT OR REPLACE INTO site_verifications (user_email, meta_token, file_name, store_url, updated_at)
               VALUES (?, ?, ?, ?, ?)`
            )
            .bind(
              userEmail,
              nextMetaToken || null,
              nextFileName || null,
              cleanStoreUrl || null,
              nowIso
            )
            .run()
            .catch(() => {});

          if (row?.id) {
            await db
              .prepare(`UPDATE integrations_connections SET config_json = ?, updated_at = ? WHERE id = ?`)
              .bind(JSON.stringify(mergedCfg), nowIso, row.id)
              .run()
              .catch(() => {});
          } else {
            await db
              .prepare(
                `INSERT INTO integrations_connections
                  (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, analytics_json, last_synced_at, updated_at)
                 VALUES (?, ?, 'google-business-profile', 'google', 'configured', ?, '', '', ?, '{}', NULL, ?, ?)
                 ON CONFLICT(user_email, provider) DO UPDATE SET
                   config_json = excluded.config_json,
                   updated_at = excluded.updated_at`
              )
              .bind(
                `int_${userEmail}_google-business-profile`,
                userEmail,
                GOOGLE_SERVICE_LABELS['google-business-profile'],
                JSON.stringify(mergedCfg),
                nowIso,
                nowIso
              )
              .run()
              .catch(() => {});
          }
        }

        let homepageUri: string | undefined = cleanStoreUrl || undefined;
        let homepageClaimed = false;
        let claimMessage = '';
        let claimError = '';

        if (accessToken && requestedMerchantId) {
          const verifyCtx: MerchantAuthContext = {
            db,
            row,
            env,
            userEmail,
            accessToken,
            authHeaders: {
              Authorization: `Bearer ${accessToken}`,
              Accept: 'application/json',
              'Content-Type': 'application/json',
            },
            sec,
          };

          const getHpCall = await merchantFetchWithRecovery(
            verifyCtx,
            requestedMerchantId,
            'Could not read homepage status in Merchant Center.',
            (headers) =>
              fetch(
                `https://merchantapi.googleapis.com/accounts/v1/accounts/${requestedMerchantId}/homepage`,
                { headers }
              )
          );
          const currentHp: any = getHpCall.ok ? getHpCall.data || {} : {};
          const existingUri = currentHp?.uri ? String(currentHp.uri) : '';
          homepageUri = existingUri || cleanStoreUrl || undefined;
          homepageClaimed = Boolean(currentHp?.claimed);

          if (cleanStoreUrl && cleanStoreUrl !== existingUri) {
            const patchHpCall = await merchantFetchWithRecovery(
              verifyCtx,
              requestedMerchantId,
              'Could not update store URL in Merchant Center.',
              (headers) =>
                fetch(
                  `https://merchantapi.googleapis.com/accounts/v1/accounts/${requestedMerchantId}/homepage?updateMask=uri`,
                  {
                    method: 'PATCH',
                    headers,
                    body: JSON.stringify({ uri: cleanStoreUrl }),
                  }
                )
            );
            if (patchHpCall.ok) {
              homepageUri = String(patchHpCall.data?.uri || cleanStoreUrl);
              homepageClaimed = Boolean(patchHpCall.data?.claimed);
            } else {
              claimError = patchHpCall.error || 'Could not update store URL in Merchant Center.';
            }
          }

          if (!homepageClaimed && homepageUri) {
            const claimCall = await merchantFetchWithRecovery(
              verifyCtx,
              requestedMerchantId,
              'Google could not complete claiming yet.',
              (headers) =>
                fetch(
                  `https://merchantapi.googleapis.com/accounts/v1/accounts/${requestedMerchantId}/homepage:claim`,
                  {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ overwrite: false }),
                  }
                )
            );
            if (claimCall.ok) {
              homepageClaimed = true;
              homepageUri = String(claimCall.data?.uri || homepageUri);
              claimMessage = 'Store verified & claimed in Google Merchant Center!';
            } else {
              claimError = claimCall.error || 'Google could not complete claiming yet.';
            }
          } else if (homepageClaimed) {
            claimMessage = 'Your store is already verified & claimed in Google Merchant Center.';
          }
        }

        return sanitizeJsonResponse(
          {
            ok: true,
            result: {
              saved: true,
              merchantId: requestedMerchantId || undefined,
              siteVerificationToken: nextMetaToken || undefined,
              siteVerificationFile: nextFileName || undefined,
              merchantStoreUrl: cleanStoreUrl || homepageUri || undefined,
              homepageUri,
              homepageClaimed,
              claimMessage:
                claimMessage ||
                'Verification tag saved & live on your Briivu store page! Open Google Merchant Center and click "Verify website" / "Continue" to confirm.',
              claimError: claimError || undefined,
            },
          },
          200,
          corsHeaders
        );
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
        const parseAdsApiError = (errData: any, fallback: string): string => {
          const detailErr = errData?.error?.details?.[0]?.errors?.[0]?.message;
          if (detailErr) return String(detailErr);
          return parseApiError(errData, fallback);
        };

        const devToken = String(env.GOOGLE_ADS_DEVELOPER_TOKEN || sec.developerToken || '').trim();
        if (!devToken) {
          return sanitizeJsonResponse(
            {
              ok: false,
              error: 'Google Ads integration is waiting on the server GOOGLE_ADS_DEVELOPER_TOKEN setting in Cloudflare.',
            },
            400,
            corsHeaders
          );
        }
        const prevSummary = safeJsonParse<Record<string, any>>(row?.analytics_json, {});
        const prevCustomers: any[] = Array.isArray(prevSummary?.customers) ? prevSummary.customers : [];
        const targetCidHint = String(payload.customerId || cfg.customerId || '').replace(/[^0-9]/g, '');
        const matchedAccount = prevCustomers.find((c: any) => c.id === targetCidHint);
        const adsHeaders: Record<string, string> = {
          Authorization: `Bearer ${accessToken}`,
          'developer-token': devToken,
          'Content-Type': 'application/json',
        };
        const loginCustomerId = String(
          payload.loginCustomerId || matchedAccount?.managerId || cfg.loginCustomerId || ''
        ).replace(/[^0-9]/g, '');
        if (loginCustomerId && loginCustomerId !== targetCidHint) {
          adsHeaders['login-customer-id'] = loginCustomerId;
        }

        if (action === 'create_account') {
          const discoveredManager = prevCustomers.find((c: any) => c.manager)?.id || '';
          const managerId = String(
            payload.managerCustomerId ||
              cfg.loginCustomerId ||
              discoveredManager ||
              env.GOOGLE_ADS_MANAGER_CUSTOMER_ID ||
              ''
          ).replace(/[^0-9]/g, '');
          const descriptiveName = String(payload.descriptiveName || '').trim().slice(0, 100);
          const currencyCode = String(payload.currencyCode || 'USD').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'USD';
          const timeZone = String(payload.timeZone || 'Africa/Kampala').trim().slice(0, 60) || 'Africa/Kampala';
          if (!managerId) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: 'Your connected Google account does not have a Google Ads Manager account yet. Click "Create on Google Ads" to create an account, then click Refresh Ad Accounts.',
              },
              400,
              corsHeaders
            );
          }
          if (!descriptiveName) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a name for the new Google Ads account.' }, 400, corsHeaders);
          }
          const createHeaders: Record<string, string> = {
            ...adsHeaders,
            'login-customer-id': managerId,
          };
          const createRes = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(managerId)}:createCustomerClient`,
            {
              method: 'POST',
              headers: createHeaders,
              body: JSON.stringify({
                customerClient: {
                  descriptiveName,
                  currencyCode,
                  timeZone,
                },
              }),
            }
          );
          const createData: any = await createRes.json().catch(() => ({}));
          if (!createRes.ok || !createData?.resourceName) {
            return sanitizeJsonResponse(
              { ok: false, error: parseAdsApiError(createData, `Could not create Google Ads account (HTTP ${createRes.status}).`) },
              400,
              corsHeaders
            );
          }
          const newCustomerId = String(createData.resourceName).replace(/^customers\//i, '').replace(/[^0-9]/g, '');
          const nextCustomers = [
            { id: newCustomerId, descriptiveName, currencyCode, manager: false, managerId },
            ...prevCustomers.filter((c: any) => c.id !== newCustomerId),
          ];
          const nextSummary = {
            ...prevSummary,
            customerIds: nextCustomers.map((c: any) => c.id),
            customers: nextCustomers,
            customerId: newCustomerId,
          };
          await persistSummary(nextSummary, { customerId: newCustomerId, loginCustomerId: managerId });
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                customerId: newCustomerId,
                descriptiveName,
                currencyCode,
                timeZone,
                managerCustomerId: managerId,
                customers: nextCustomers,
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'create_boost_campaign') {
          const customerId = String(payload.customerId || cfg.customerId || '').replace(/[^0-9]/g, '');
          if (!customerId) {
            return sanitizeJsonResponse({ ok: false, error: 'Connect or select a 10-digit Google Ads Account ID first.' }, 400, corsHeaders);
          }
          const landingUrl = String(payload.landingUrl || '').trim();
          if (!/^https?:\/\/[^\s]+$/i.test(landingUrl)) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a valid destination URL starting with https:// or http://' }, 400, corsHeaders);
          }
          const campaignName = String(payload.campaignName || 'Briivu Product Boost').trim().slice(0, 120);
          const dailyBudget = Number(payload.dailyBudget || 0);
          if (!Number.isFinite(dailyBudget) || dailyBudget <= 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a valid daily ad budget greater than 0.' }, 400, corsHeaders);
          }
          const targetStatus = payload.status === 'ENABLED' ? 'ENABLED' : 'PAUSED';

          const rawHeadlines: string[] = Array.isArray(payload.headlines)
            ? payload.headlines.map((h: any) => String(h || '').trim().slice(0, 30)).filter(Boolean)
            : [];
          const rawDescriptions: string[] = Array.isArray(payload.descriptions)
            ? payload.descriptions.map((d: any) => String(d || '').trim().slice(0, 90)).filter(Boolean)
            : [];
          if (rawHeadlines.length < 3 || rawDescriptions.length < 2) {
            return sanitizeJsonResponse(
              { ok: false, error: 'Provide at least 3 headlines (max 30 chars each) and 2 descriptions (max 90 chars each).' },
              400,
              corsHeaders
            );
          }

          // Google Ads micros must be aligned to currency minimum unit (safest multiple of 10,000 micros)
          const budgetMicros = Math.max(100_000, Math.round(dailyBudget * 100) * 10_000);
          const cpcBidMicros = Math.max(50_000, Math.round((dailyBudget * 0.1) * 100) * 10_000);

          // 1. Create Campaign Budget
          const budgetRes = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/campaignBudgets:mutate`,
            {
              method: 'POST',
              headers: adsHeaders,
              body: JSON.stringify({
                operations: [
                  {
                    create: {
                      name: `${campaignName.slice(0, 80)} Budget ${Date.now().toString().slice(-5)}`,
                      amountMicros: String(budgetMicros),
                      deliveryMethod: 'STANDARD',
                      explicitlyShared: false,
                    },
                  },
                ],
              }),
            }
          );
          const budgetData: any = await budgetRes.json().catch(() => ({}));
          const budgetResourceName = budgetData?.results?.[0]?.resourceName;
          if (!budgetRes.ok || !budgetResourceName) {
            return sanitizeJsonResponse(
              { ok: false, error: parseAdsApiError(budgetData, `Could not create campaign budget (HTTP ${budgetRes.status}).`) },
              400,
              corsHeaders
            );
          }

          // 2. Create Search Campaign
          const campRes = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/campaigns:mutate`,
            {
              method: 'POST',
              headers: adsHeaders,
              body: JSON.stringify({
                operations: [
                  {
                    create: {
                      name: `${campaignName.slice(0, 95)} (${Date.now().toString().slice(-4)})`,
                      status: targetStatus,
                      advertisingChannelType: 'SEARCH',
                      campaignBudget: budgetResourceName,
                      manualCpc: {},
                      networkSettings: {
                        targetGoogleSearch: true,
                        targetSearchNetwork: true,
                        targetContentNetwork: false,
                        targetPartnerSearchNetwork: false,
                      },
                      containsEuPoliticalAdvertising: 'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING',
                    },
                  },
                ],
              }),
            }
          );
          const campData: any = await campRes.json().catch(() => ({}));
          const campaignResourceName = campData?.results?.[0]?.resourceName;
          if (!campRes.ok || !campaignResourceName) {
            return sanitizeJsonResponse(
              { ok: false, error: parseAdsApiError(campData, `Could not create campaign (HTTP ${campRes.status}).`) },
              400,
              corsHeaders
            );
          }
          const createdCampaignId = String(campaignResourceName).split('/').pop() || '';

          // 3. Create Ad Group
          const adGroupRes = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/adGroups:mutate`,
            {
              method: 'POST',
              headers: adsHeaders,
              body: JSON.stringify({
                operations: [
                  {
                    create: {
                      name: `${String(payload.productName || 'Product').trim().slice(0, 70)} Ad Group`,
                      campaign: campaignResourceName,
                      status: 'ENABLED',
                      type: 'SEARCH_STANDARD',
                      cpcBidMicros: String(cpcBidMicros),
                    },
                  },
                ],
              }),
            }
          );
          const adGroupData: any = await adGroupRes.json().catch(() => ({}));
          const adGroupResourceName = adGroupData?.results?.[0]?.resourceName;
          if (!adGroupRes.ok || !adGroupResourceName) {
            return sanitizeJsonResponse(
              { ok: false, error: parseAdsApiError(adGroupData, `Campaign created, but ad group setup failed (HTTP ${adGroupRes.status}).`) },
              400,
              corsHeaders
            );
          }

          // 4. Create Responsive Search Ad
          const adRes = await fetch(
            `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/adGroupAds:mutate`,
            {
              method: 'POST',
              headers: adsHeaders,
              body: JSON.stringify({
                operations: [
                  {
                    create: {
                      status: 'ENABLED',
                      adGroup: adGroupResourceName,
                      ad: {
                        finalUrls: [landingUrl],
                        responsiveSearchAd: {
                          headlines: rawHeadlines.slice(0, 5).map((text) => ({ text })),
                          descriptions: rawDescriptions.slice(0, 4).map((text) => ({ text })),
                        },
                      },
                    },
                  },
                ],
              }),
            }
          );
          const adData: any = await adRes.json().catch(() => ({}));
          if (!adRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseAdsApiError(adData, `Ad group created, but ad creative failed (HTTP ${adRes.status}).`) },
              400,
              corsHeaders
            );
          }

          // 5. Add Keywords (best-effort)
          const keywords: string[] = Array.isArray(payload.keywords)
            ? payload.keywords.map((k: any) => String(k || '').trim().slice(0, 80)).filter(Boolean).slice(0, 12)
            : [];
          if (keywords.length > 0) {
            await fetch(
              `https://googleads.googleapis.com/v18/customers/${encodeURIComponent(customerId)}/adGroupCriteria:mutate`,
              {
                method: 'POST',
                headers: adsHeaders,
                body: JSON.stringify({
                  operations: keywords.map((kw) => ({
                    create: {
                      adGroup: adGroupResourceName,
                      status: 'ENABLED',
                      keyword: { text: kw, matchType: 'BROAD' },
                    },
                  })),
                }),
              }
            ).catch(() => {});
          }

          const boostEntry = {
            campaignId: createdCampaignId,
            campaignName,
            source: payload.source === 'external' ? 'external' : 'briivu',
            productId: payload.productId ? String(payload.productId) : undefined,
            productName: String(payload.productName || campaignName).slice(0, 120),
            price: payload.price !== undefined ? Number(payload.price) : undefined,
            currency: payload.currency ? String(payload.currency) : undefined,
            landingUrl,
            dailyBudget,
            durationDays: Number(payload.durationDays || 7),
            status: targetStatus,
            createdAt: nowIso,
          };

          const existingBoosts = Array.isArray(prevSummary?.boostedProducts) ? prevSummary.boostedProducts : [];
          const nextBoosts = [boostEntry, ...existingBoosts.filter((b: any) => b.campaignId !== createdCampaignId)].slice(0, 30);
          const existingCampaigns = Array.isArray(prevSummary?.campaigns) ? prevSummary.campaigns : [];
          const newCampRow = {
            id: createdCampaignId,
            name: campaignName,
            status: targetStatus,
            channelType: 'SEARCH',
            dailyBudget,
            impressions: 0,
            clicks: 0,
            ctr: 0,
            averageCpc: 0,
            conversions: 0,
            cost: 0,
          };
          const nextSummary = {
            ...prevSummary,
            customerId,
            boostedProducts: nextBoosts,
            campaigns: [newCampRow, ...existingCampaigns.filter((c: any) => c.id !== createdCampaignId)],
          };
          await persistSummary(nextSummary, { customerId });
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                boost: boostEntry,
                campaign: newCampRow,
                boostedProducts: nextBoosts,
              },
            },
            200,
            corsHeaders
          );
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
              { ok: false, error: parseAdsApiError(mutateData, `Could not update campaign (HTTP ${mutateRes.status}).`) },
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
            return sanitizeJsonResponse({ ok: false, error: parseAdsApiError(data, `Google Ads query failed (HTTP ${res.status}).`) }, 400, corsHeaders);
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
          const summary = {
            ...prevSummary,
            customerId,
            dateRange: range,
            totals,
            campaigns,
          };
          await persistSummary(summary, { customerId });
          return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
        }

        const discovered = await discoverGoogleAdsAccounts(accessToken, devToken);
        if (!discovered.ok) {
          return sanitizeJsonResponse(
            { ok: false, error: discovered.error || 'Could not list Google Ads accounts.' },
            400,
            corsHeaders
          );
        }
        const customers = discovered.customers;
        const customerIds = customers.map((c) => c.id);
        const preferred = customers.find((c) => !c.manager) || customers[0];
        const activeCid =
          cfg.customerId && customerIds.includes(cfg.customerId)
            ? cfg.customerId
            : preferred?.id || '';
        const activeAcct = customers.find((c) => c.id === activeCid) || preferred;
        const summary = {
          ...prevSummary,
          customerIds,
          customers,
          customerId: activeCid || undefined,
        };
        await persistSummary(
          summary,
          activeCid
            ? {
                customerId: activeCid,
                loginCustomerId: activeAcct?.managerId || undefined,
              }
            : undefined
        );
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE BUSINESS PROFILE ---
      if (serviceId === 'google-business-profile') {
        if (action === 'search_categories' && serviceId === 'google-business-profile') {
          const query = String(payload.query || '').trim();
          const regionCode = String(payload.regionCode || 'UG').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'UG';
          if (query.length < 2) {
            return sanitizeJsonResponse({ ok: false, error: 'Type at least 2 characters to search Google categories.' }, 400, corsHeaders);
          }
          const catRes = await fetch(
            `https://mybusinessbusinessinformation.googleapis.com/v1/categories?regionCode=${encodeURIComponent(regionCode)}&languageCode=en&view=BASIC&filter=${encodeURIComponent(query)}&pageSize=20`,
            { headers: authHeaders }
          );
          const catData: any = await catRes.json().catch(() => ({}));
          if (!catRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(catData, `Category search failed (HTTP ${catRes.status}).`) },
              400,
              corsHeaders
            );
          }
          const categories = (catData?.categories || []).map((c: any) => ({
            name: String(c.name || ''),
            displayName: String(c.displayName || c.name || ''),
          }));
          return sanitizeJsonResponse({ ok: true, result: { categories } }, 200, corsHeaders);
        }

        if (action === 'create_location' && serviceId === 'google-business-profile') {
          let accountName = String(payload.accountName || '').trim();
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName)) {
            const existing = await discoverGoogleBusinessLocations(accessToken);
            if (existing.ok && existing.accounts[0]?.name) {
              accountName = existing.accounts[0].name;
            }
          }
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName)) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: 'No Google Business account was found under this Google login yet. Click "Open Google Business Manager" to activate your profile account first, then Refresh.',
              },
              400,
              corsHeaders
            );
          }
          const title = String(payload.title || '').trim().slice(0, 120);
          if (!title) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter your business name.' }, 400, corsHeaders);
          }
          const regionCode = String(payload.regionCode || 'UG').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'UG';
          const locality = String(payload.locality || '').trim().slice(0, 100);
          const addrLine = String(payload.addressLine || '').trim().slice(0, 150);
          if (!locality && !addrLine) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter your city/town or street address.' }, 400, corsHeaders);
          }
          const categoryName = String(payload.primaryCategoryId || '').trim();
          if (!categoryName) {
            return sanitizeJsonResponse({ ok: false, error: 'Search and pick a Google Business Category first.' }, 400, corsHeaders);
          }
          const locationBody: Record<string, any> = {
            languageCode: 'en',
            title,
            storefrontAddress: {
              regionCode,
              addressLines: addrLine ? [addrLine] : [locality],
              locality: locality || addrLine,
              ...(payload.administrativeArea ? { administrativeArea: String(payload.administrativeArea).trim().slice(0, 80) } : {}),
              ...(payload.postalCode ? { postalCode: String(payload.postalCode).trim().slice(0, 20) } : {}),
            },
            categories: {
              primaryCategory: {
                name: categoryName.startsWith('categories/') ? categoryName : `categories/${categoryName}`,
              },
            },
          };
          if (payload.primaryPhone && String(payload.primaryPhone).trim()) {
            locationBody.phoneNumbers = { primaryPhone: String(payload.primaryPhone).trim() };
          }
          if (payload.websiteUri && String(payload.websiteUri).trim()) {
            const site = normalizeGbpHttpUrl(String(payload.websiteUri));
            if (!site) {
              return sanitizeJsonResponse({ ok: false, error: 'Enter a valid website URL (for example: https://briivu.com).' }, 400, corsHeaders);
            }
            locationBody.websiteUri = site;
          }
          if (payload.description && String(payload.description).trim()) {
            locationBody.profile = { description: String(payload.description).trim().slice(0, 750) };
          }
          if (payload.storeCode && String(payload.storeCode).trim()) {
            locationBody.storeCode = String(payload.storeCode).trim().slice(0, 60);
          }

          const requestId = generateSecureToken(12);
          const createRes = await fetch(
            `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?validateOnly=false&requestId=${encodeURIComponent(requestId)}`,
            {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify(locationBody),
            }
          );
          const createData: any = await createRes.json().catch(() => ({}));
          if (!createRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(createData, `Could not create Google Business Profile (HTTP ${createRes.status}).`, createRes.status) },
              400,
              corsHeaders
            );
          }
          const refreshed = await discoverGoogleBusinessLocations(accessToken);
          const prevSummary = safeJsonParse<Record<string, any>>(row?.analytics_json, {});
          const summary = {
            ...prevSummary,
            accountsCount: refreshed.ok ? refreshed.accounts.length : (prevSummary.accountsCount || 1),
            accounts: refreshed.ok ? refreshed.accounts : prevSummary.accounts,
            locations: refreshed.ok ? refreshed.locations : prevSummary.locations,
          };
          await persistSummary(summary);
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                createdLocation: createData,
                accounts: summary.accounts,
                locations: summary.locations,
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'update_location' && serviceId === 'google-business-profile') {
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Google Business Profile location first.' }, 400, corsHeaders);
          }
          const updateFields: string[] = [];
          const patchBody: Record<string, any> = {};

          if (typeof payload.title === 'string' && payload.title.trim()) {
            patchBody.title = payload.title.trim().slice(0, 120);
            updateFields.push('title');
          }
          if (typeof payload.storeCode === 'string') {
            patchBody.storeCode = payload.storeCode.trim().slice(0, 60);
            updateFields.push('storeCode');
          }
          if (typeof payload.primaryPhone === 'string' || Array.isArray(payload.additionalPhones)) {
            const additionalPhones = Array.isArray(payload.additionalPhones)
              ? payload.additionalPhones.map((p: any) => String(p || '').trim()).filter(Boolean).slice(0, 2)
              : undefined;
            patchBody.phoneNumbers = {
              ...(typeof payload.primaryPhone === 'string' && payload.primaryPhone.trim()
                ? { primaryPhone: payload.primaryPhone.trim() }
                : {}),
              ...(additionalPhones ? { additionalPhones } : {}),
            };
            if (patchBody.phoneNumbers.primaryPhone || additionalPhones) {
              updateFields.push('phoneNumbers');
            }
          }
          if (typeof payload.websiteUri === 'string' && payload.websiteUri.trim()) {
            const site = normalizeGbpHttpUrl(payload.websiteUri);
            if (!site) {
              return sanitizeJsonResponse({ ok: false, error: 'Enter a valid website URL (for example: https://briivu.com).' }, 400, corsHeaders);
            }
            patchBody.websiteUri = site;
            updateFields.push('websiteUri');
          }
          if (typeof payload.description === 'string') {
            patchBody.profile = { description: payload.description.trim().slice(0, 750) };
            updateFields.push('profile.description');
          }
          if (
            (payload.primaryCategoryId && typeof payload.primaryCategoryId === 'string') ||
            Array.isArray(payload.additionalCategoryIds)
          ) {
            const primaryCat = String(payload.primaryCategoryId || '').trim();
            if (primaryCat) {
              const additionalList = Array.isArray(payload.additionalCategoryIds)
                ? payload.additionalCategoryIds
                    .map((c: any) => String(c || '').trim())
                    .filter((c: string) => c && c !== primaryCat)
                    .slice(0, 9)
                    .map((c: string) => ({
                      name: c.startsWith('categories/') ? c : `categories/${c}`,
                    }))
                : undefined;
              patchBody.categories = {
                primaryCategory: {
                  name: primaryCat.startsWith('categories/') ? primaryCat : `categories/${primaryCat}`,
                },
                ...(additionalList ? { additionalCategories: additionalList } : {}),
              };
              updateFields.push('categories');
            }
          }
          if (payload.storefrontAddress && typeof payload.storefrontAddress === 'object') {
            const sa = payload.storefrontAddress;
            const regionCode = String(sa.regionCode || 'UG').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'UG';
            const lines = Array.isArray(sa.addressLines)
              ? sa.addressLines.map((l: any) => String(l || '').trim()).filter(Boolean).slice(0, 5)
              : [];
            const locality = sa.locality ? String(sa.locality).trim().slice(0, 100) : '';
            const safeLines = lines.length > 0 ? lines : locality ? [locality] : [];
            if (safeLines.length > 0) {
              patchBody.storefrontAddress = {
                regionCode,
                addressLines: safeLines,
                ...(locality ? { locality } : {}),
                ...(sa.administrativeArea ? { administrativeArea: String(sa.administrativeArea).trim().slice(0, 100) } : {}),
                ...(sa.postalCode ? { postalCode: String(sa.postalCode).trim().slice(0, 20) } : {}),
              };
              updateFields.push('storefrontAddress');
            }
          }
          if (payload.openStatus || payload.openingDate) {
            const allowedStatuses = new Set(['OPEN', 'CLOSED_TEMPORARILY', 'CLOSED_PERMANENTLY']);
            const openInfo: Record<string, any> = {};
            if (payload.openStatus && allowedStatuses.has(String(payload.openStatus))) {
              openInfo.status = String(payload.openStatus);
            }
            if (payload.openingDate && typeof payload.openingDate === 'object' && Number(payload.openingDate.year) > 1900) {
              openInfo.openingDate = {
                year: Math.floor(Number(payload.openingDate.year)),
                month: Math.min(12, Math.max(1, Math.floor(Number(payload.openingDate.month || 1)))),
                day: Math.min(31, Math.max(1, Math.floor(Number(payload.openingDate.day || 1)))),
              };
            }
            if (Object.keys(openInfo).length > 0) {
              patchBody.openInfo = openInfo;
              updateFields.push('openInfo');
            }
          }
          const WEEK_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
          const clampGbpTime = (t: any, fallbackHour: number) => {
            const rawH = Number(t?.hours ?? fallbackHour);
            const rawM = Number(t?.minutes ?? 0);
            const hours = Number.isFinite(rawH) ? Math.min(24, Math.max(0, Math.floor(rawH))) : fallbackHour;
            const minutes = hours === 24 ? 0 : Number.isFinite(rawM) ? Math.min(59, Math.max(0, Math.floor(rawM))) : 0;
            return { hours, minutes };
          };
          if (payload.regularHours && Array.isArray(payload.regularHours.periods)) {
            patchBody.regularHours = {
              periods: payload.regularHours.periods.slice(0, 14).map((p: any) => {
                const openDay = WEEK_DAYS.includes(String(p.openDay)) ? String(p.openDay) : 'MONDAY';
                const openTime = clampGbpTime(p.openTime, 8);
                const closeTime = clampGbpTime(p.closeTime, 18);
                let closeDay = WEEK_DAYS.includes(String(p.closeDay)) ? String(p.closeDay) : openDay;
                if (
                  closeDay === openDay &&
                  closeTime.hours * 60 + closeTime.minutes <= openTime.hours * 60 + openTime.minutes
                ) {
                  closeDay = WEEK_DAYS[(WEEK_DAYS.indexOf(openDay) + 1) % 7];
                }
                return { openDay, openTime, closeDay, closeTime };
              }),
            };
            updateFields.push('regularHours');
          }
          if (payload.specialHours && Array.isArray(payload.specialHours.specialHourPeriods)) {
            patchBody.specialHours = {
              specialHourPeriods: payload.specialHours.specialHourPeriods
                .slice(0, 30)
                .filter((sp: any) => sp?.startDate?.year && sp?.startDate?.month && sp?.startDate?.day)
                .map((sp: any) => {
                  const startDate = {
                    year: Math.floor(Number(sp.startDate.year)),
                    month: Math.min(12, Math.max(1, Math.floor(Number(sp.startDate.month)))),
                    day: Math.min(31, Math.max(1, Math.floor(Number(sp.startDate.day)))),
                  };
                  if (sp.closed) {
                    return { startDate, endDate: startDate, closed: true };
                  }
                  return {
                    startDate,
                    endDate: startDate,
                    closed: false,
                    openTime: clampGbpTime(sp.openTime, 8),
                    closeTime: clampGbpTime(sp.closeTime, 18),
                  };
                }),
            };
            updateFields.push('specialHours');
          }
          if (Array.isArray(payload.labels)) {
            patchBody.labels = payload.labels.map((l: any) => String(l || '').trim().slice(0, 50)).filter(Boolean).slice(0, 10);
            updateFields.push('labels');
          }
          if (Array.isArray(payload.serviceAreaPlaces)) {
            // Google Business Information API v1 requires placeId inside serviceArea.places.placeInfos.
            const validPlaceInfos = payload.serviceAreaPlaces
              .filter((p: any) => p && typeof p === 'object' && typeof p.placeId === 'string' && p.placeId.trim())
              .map((p: any) => ({
                placeId: String(p.placeId).trim(),
                ...(p.placeName ? { placeName: String(p.placeName).trim().slice(0, 120) } : {}),
              }))
              .slice(0, 20);
            if (validPlaceInfos.length > 0) {
              patchBody.serviceArea = {
                businessType: payload.showStorefrontAddress ? 'CUSTOMER_AND_BUSINESS_LOCATION' : 'CUSTOMER_LOCATION_ONLY',
                places: { placeInfos: validPlaceInfos },
              };
              updateFields.push('serviceArea');
            } else if (updateFields.length === 0 && payload.serviceAreaPlaces.length > 0) {
              return sanitizeJsonResponse(
                {
                  ok: false,
                  error:
                    'Google requires verified Place IDs to change Service Areas through the API. You can update Service Areas directly in Google Business Manager, or save your storefront address here.',
                },
                400,
                corsHeaders
              );
            }
          }
          if (Array.isArray(payload.serviceItems)) {
            const normalizedServices: Array<Record<string, any>> = [];
            for (const item of payload.serviceItems.slice(0, 50)) {
              if (!item || typeof item !== 'object') continue;
              const entry: Record<string, any> = {};
              if (item.structuredServiceItem && typeof item.structuredServiceItem === 'object' && item.structuredServiceItem.serviceTypeId) {
                entry.structuredServiceItem = {
                  serviceTypeId: String(item.structuredServiceItem.serviceTypeId).trim(),
                  ...(item.structuredServiceItem.description
                    ? { description: String(item.structuredServiceItem.description).trim().slice(0, 300) }
                    : {}),
                };
              } else if (item.freeFormServiceItem && typeof item.freeFormServiceItem === 'object') {
                const displayName = String(item.freeFormServiceItem?.label?.displayName || '').trim().slice(0, 100);
                const rawCat = String(item.freeFormServiceItem?.category || '').trim();
                if (!displayName || !rawCat) continue;
                const category = rawCat.startsWith('categories/') ? rawCat : `categories/${rawCat}`;
                const desc = String(item.freeFormServiceItem?.label?.description || '').trim().slice(0, 300);
                entry.freeFormServiceItem = {
                  category,
                  label: {
                    displayName,
                    ...(desc ? { description: desc } : {}),
                  },
                };
              } else {
                continue;
              }
              if (item.price && typeof item.price === 'object' && item.price.currencyCode) {
                const currencyCode = String(item.price.currencyCode).trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
                const unitsNum = Number(item.price.units ?? 0);
                if (currencyCode.length === 3 && Number.isFinite(unitsNum) && unitsNum >= 0) {
                  entry.price = {
                    currencyCode,
                    units: String(Math.floor(unitsNum)),
                    nanos: Number.isFinite(Number(item.price.nanos)) ? Number(item.price.nanos) : 0,
                  };
                }
              }
              if (typeof item.isOffered === 'boolean') {
                entry.isOffered = item.isOffered;
              }
              normalizedServices.push(entry);
            }
            patchBody.serviceItems = normalizedServices;
            updateFields.push('serviceItems');
          }
          if (updateFields.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Make at least one change before saving.' }, 400, corsHeaders);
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
              { ok: false, error: formatGbpActionError(patchData, `Could not update location (HTTP ${patchRes.status}).`, patchRes.status) },
              400,
              corsHeaders
            );
          }
          // Refresh locations snapshot cleanly
          const refreshed = await discoverGoogleBusinessLocations(accessToken);
          const prevSummary = safeJsonParse<Record<string, any>>(row?.analytics_json, {});
          if (refreshed.ok) {
            await persistSummary({
              ...prevSummary,
              accountsCount: refreshed.accounts.length,
              accounts: refreshed.accounts,
              locations: refreshed.locations,
            });
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                updatedLocation: patchData,
                locations: refreshed.ok ? refreshed.locations : undefined,
                updatedAt: nowIso,
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'attributes' && serviceId === 'google-business-profile') {
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Google Business Profile location first.' }, 400, corsHeaders);
          }
          const regionCode = String(payload.regionCode || 'UG').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'UG';
          const rawCat = String(payload.primaryCategoryId || '').trim();
          const catName = rawCat ? (rawCat.startsWith('categories/') ? rawCat : `categories/${rawCat}`) : '';

          const [locAttrRes, metaRes] = await Promise.all([
            fetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${locationName}/attributes`, {
              headers: authHeaders,
            }),
            catName
              ? fetch(
                  `https://mybusinessbusinessinformation.googleapis.com/v1/attributes?categoryName=${encodeURIComponent(
                    catName
                  )}&regionCode=${encodeURIComponent(regionCode)}&languageCode=en&pageSize=100`,
                  { headers: authHeaders }
                )
              : Promise.resolve(null),
          ]);

          const locAttrData: any = await locAttrRes.json().catch(() => ({}));
          if (!locAttrRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(locAttrData, `Could not load business attributes (HTTP ${locAttrRes.status}).`, locAttrRes.status) },
              400,
              corsHeaders
            );
          }

          const metaData: any = metaRes && metaRes.ok ? await metaRes.json().catch(() => ({})) : {};
          const attributes = Array.isArray(locAttrData?.attributes) ? locAttrData.attributes : [];
          const metadata = Array.isArray(metaData?.attributeMetadata) ? metaData.attributeMetadata : [];
          return sanitizeJsonResponse({ ok: true, result: { attributes, metadata } }, 200, corsHeaders);
        }

        if (action === 'update_attributes' && serviceId === 'google-business-profile') {
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Google Business Profile location first.' }, 400, corsHeaders);
          }
          const incomingMask = Array.isArray(payload.attributeMask)
            ? payload.attributeMask.map((m: any) => String(m || '').trim()).filter(Boolean)
            : [];
          const incomingAttrs = Array.isArray(payload.attributes) ? payload.attributes.slice(0, 80) : [];
          if (incomingMask.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Select at least one attribute change before saving.' }, 400, corsHeaders);
          }
          const patchAttrRes = await fetch(
            `https://mybusinessbusinessinformation.googleapis.com/v1/${locationName}/attributes?attributeMask=${encodeURIComponent(
              incomingMask.join(',')
            )}`,
            {
              method: 'PATCH',
              headers: authHeaders,
              body: JSON.stringify({
                name: `${locationName}/attributes`,
                attributes: incomingAttrs,
              }),
            }
          );
          const patchAttrData: any = await patchAttrRes.json().catch(() => ({}));
          if (!patchAttrRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(patchAttrData, `Could not save business attributes (HTTP ${patchAttrRes.status}).`, patchAttrRes.status) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            { ok: true, result: { attributes: Array.isArray(patchAttrData?.attributes) ? patchAttrData.attributes : incomingAttrs } },
            200,
            corsHeaders
          );
        }

        if (action === 'posts' && serviceId === 'google-business-profile') {
          const accountName = String(payload.accountName || '').trim();
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName) || !/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Business Profile account and location.' }, 400, corsHeaders);
          }
          const postsRes = await fetch(
            `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/localPosts?pageSize=25`,
            { headers: authHeaders }
          );
          const postsData: any = await postsRes.json().catch(() => ({}));
          if (!postsRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(postsData, `Could not load Google Posts (HTTP ${postsRes.status}).`, postsRes.status) },
              400,
              corsHeaders
            );
          }
          const posts = (postsData?.localPosts || []).map((p: any) => ({
            name: String(p.name || ''),
            topicType: String(p.topicType || 'STANDARD'),
            summary: String(p.summary || ''),
            state: String(p.state || 'LIVE'),
            createTime: String(p.createTime || ''),
            searchUrl: p.searchUrl ? String(p.searchUrl) : undefined,
            callToAction: p.callToAction || undefined,
            event: p.event || undefined,
            offer: p.offer || undefined,
            mediaUrl: Array.isArray(p.media) && p.media[0]?.googleUrl ? String(p.media[0].googleUrl) : undefined,
          }));
          return sanitizeJsonResponse({ ok: true, result: { posts } }, 200, corsHeaders);
        }

        if (action === 'create_post' && serviceId === 'google-business-profile') {
          const accountName = String(payload.accountName || '').trim();
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName) || !/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Business Profile account and location.' }, 400, corsHeaders);
          }
          const summaryText = String(payload.summary || '').trim().slice(0, 1500);
          if (!summaryText) {
            return sanitizeJsonResponse({ ok: false, error: 'Write your post text before publishing.' }, 400, corsHeaders);
          }
          const topicType = ['STANDARD', 'OFFER', 'EVENT'].includes(String(payload.topicType))
            ? String(payload.topicType)
            : 'STANDARD';

          const postBody: Record<string, any> = {
            languageCode: 'en',
            topicType,
            summary: summaryText,
          };

          if (payload.ctaType && payload.ctaType !== 'NONE') {
            const validCtas = new Set(['BOOK', 'ORDER', 'SHOP', 'LEARN_MORE', 'SIGN_UP', 'CALL']);
            const ctaType = String(payload.ctaType);
            if (validCtas.has(ctaType)) {
              if (ctaType === 'CALL') {
                postBody.callToAction = { actionType: 'CALL' };
              } else {
                const ctaUrl = normalizeGbpHttpUrl(String(payload.ctaUrl || ''));
                if (!ctaUrl) {
                  return sanitizeJsonResponse({ ok: false, error: 'Enter a valid button URL (for example: https://briivu.com).' }, 400, corsHeaders);
                }
                postBody.callToAction = { actionType: ctaType, url: ctaUrl };
              }
            }
          }

          const rawPostMediaUrl = payload.mediaUrl && String(payload.mediaUrl).trim() ? String(payload.mediaUrl).trim() : '';
          const rawPostDataUrl = typeof payload.imageDataUrl === 'string' ? payload.imageDataUrl.trim() : '';
          if (rawPostDataUrl || rawPostMediaUrl) {
            if (rawPostDataUrl) {
              const up = await uploadGbpPhotoViaStartUpload({
                accessToken,
                authHeaders,
                accountName,
                locationName,
                category: 'ADDITIONAL',
                imageDataUrl: rawPostDataUrl,
                rawSourceUrl: rawPostMediaUrl,
                selfOrigin: url.origin,
              });
              if (!up.ok) {
                return sanitizeJsonResponse({ ok: false, error: up.error }, 400, corsHeaders);
              }
              const resolvedUrl = up.mediaItem?.googleUrl || up.fallbackSourceUrl;
              if (resolvedUrl) {
                postBody.media = [{ mediaFormat: 'PHOTO', sourceUrl: resolvedUrl }];
              }
            } else {
              const mUrl = normalizeGbpHttpUrl(rawPostMediaUrl);
              if (!mUrl) {
                return sanitizeJsonResponse({ ok: false, error: 'Post photo URL must be a valid public https:// or http:// link.' }, 400, corsHeaders);
              }
              if (/\.webp(?:[?#]|$)/i.test(mUrl)) {
                return sanitizeJsonResponse(
                  { ok: false, error: 'Google Business Profile does not support WebP images. Please upload a JPG or PNG photo.' },
                  400,
                  corsHeaders
                );
              }
              postBody.media = [{ mediaFormat: 'PHOTO', sourceUrl: mUrl }];
            }
          }

          if (topicType === 'EVENT' || topicType === 'OFFER') {
            const evTitle = String(payload.eventTitle || '').trim().slice(0, 58);
            if (!evTitle) {
              return sanitizeJsonResponse(
                { ok: false, error: topicType === 'OFFER' ? 'Enter an offer title before publishing.' : 'Enter an event title before publishing.' },
                400,
                corsHeaders
              );
            }
            const parseDateObj = (dateStr?: string) => {
              const parts = String(dateStr || '').split('-').map((n) => Number(n));
              if (parts.length === 3 && parts[0] > 2000 && parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= 31) {
                return { year: Math.floor(parts[0]), month: Math.floor(parts[1]), day: Math.floor(parts[2]) };
              }
              const d = new Date();
              return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
            };
            const startDate = parseDateObj(payload.startDate);
            const endDate = parseDateObj(payload.endDate || payload.startDate);
            const startKey = startDate.year * 10000 + startDate.month * 100 + startDate.day;
            const endKey = endDate.year * 10000 + endDate.month * 100 + endDate.day;
            if (endKey < startKey) {
              return sanitizeJsonResponse({ ok: false, error: 'End date must be on or after the start date.' }, 400, corsHeaders);
            }
            postBody.event = {
              title: evTitle,
              schedule:
                topicType === 'OFFER'
                  ? { startDate, endDate }
                  : {
                      startDate,
                      startTime: { hours: 8, minutes: 0, seconds: 0, nanos: 0 },
                      endDate,
                      endTime: { hours: 20, minutes: 0, seconds: 0, nanos: 0 },
                    },
            };
          }

          if (topicType === 'OFFER') {
            const redeemUrl = payload.redeemUrl ? normalizeGbpHttpUrl(String(payload.redeemUrl)) : null;
            const offerObj: Record<string, any> = {
              ...(payload.couponCode ? { couponCode: String(payload.couponCode).trim().slice(0, 50) } : {}),
              ...(redeemUrl ? { redeemOnlineUrl: redeemUrl } : {}),
              ...(payload.terms ? { termsConditions: String(payload.terms).trim().slice(0, 500) } : {}),
            };
            if (Object.keys(offerObj).length > 0) {
              postBody.offer = offerObj;
            }
          }

          const createPostRes = await fetch(
            `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/localPosts`,
            {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify(postBody),
            }
          );
          const createdPost: any = await createPostRes.json().catch(() => ({}));
          if (!createPostRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(createdPost, `Could not publish post to Google (HTTP ${createPostRes.status}).`, createPostRes.status) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                post: {
                  name: String(createdPost.name || ''),
                  topicType: String(createdPost.topicType || topicType),
                  summary: String(createdPost.summary || summaryText),
                  state: String(createdPost.state || 'LIVE'),
                  createTime: String(createdPost.createTime || nowIso),
                  searchUrl: createdPost.searchUrl || undefined,
                  callToAction: createdPost.callToAction || undefined,
                  event: createdPost.event || undefined,
                  offer: createdPost.offer || undefined,
                  mediaUrl: Array.isArray(createdPost.media) && createdPost.media[0]?.googleUrl ? String(createdPost.media[0].googleUrl) : undefined,
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'list_products' && serviceId === 'google-business-profile') {
          const regionCode =
            String(payload.regionCode || 'UG')
              .trim()
              .toUpperCase()
              .replace(/[^A-Z]/g, '')
              .slice(0, 2) || 'UG';
          const feedLabel = normalizeMerchantFeedLabel(payload.feedLabel || regionCode, regionCode);
          const contentLanguage = normalizeMerchantContentLanguage(payload.contentLanguage, 'en');
          const requestedMerchantId =
            typeof payload.merchantId === 'string' && payload.merchantId.trim()
              ? payload.merchantId.replace(/[^0-9]/g, '')
              : cfg.merchantId;

          const merchantCtx: MerchantAuthContext = {
            db,
            row,
            env,
            userEmail,
            accessToken,
            authHeaders: { ...authHeaders },
            sec,
          };

          const envInfo = await resolveMerchantProductEnvironment(
            merchantCtx,
            requestedMerchantId,
            regionCode,
            contentLanguage,
            feedLabel
          );
          if (!envInfo.ok || !envInfo.merchantId) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: envInfo.error || 'Could not load Google Products.',
                needsMerchantReauth: Boolean(envInfo.needsMerchantReauth),
                needsMerchantApiEnable: Boolean(envInfo.needsMerchantApiEnable),
                needsMerchantId: Boolean(envInfo.needsMerchantId),
                noMerchantAccount: Boolean(envInfo.noMerchantAccount),
                merchantAccounts: envInfo.merchantAccounts || [],
              },
              envInfo.needsMerchantReauth ? 403 : 400,
              corsHeaders
            );
          }

          if (envInfo.merchantId !== cfg.merchantId) {
            await persistSummary(safeJsonParse<Record<string, any>>(row?.analytics_json, {}), {
              merchantId: envInfo.merchantId,
            });
          }

          const prodCall = await merchantFetchWithRecovery(
            merchantCtx,
            envInfo.merchantId,
            'Could not load Google Products.',
            (headers) =>
              fetch(
                `https://merchantapi.googleapis.com/products/v1/accounts/${envInfo.merchantId}/products?pageSize=100`,
                { headers }
              )
          );
          if (!prodCall.ok) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: prodCall.error || 'Could not load Google Products.',
                needsMerchantReauth: Boolean(prodCall.needsMerchantReauth),
                needsMerchantApiEnable: Boolean(prodCall.needsMerchantApiEnable),
                needsMerchantId: Boolean(prodCall.needsMerchantId),
              },
              prodCall.needsMerchantReauth ? 403 : 400,
              corsHeaders
            );
          }

          const hpRes = await fetch(
            `https://merchantapi.googleapis.com/accounts/v1/accounts/${envInfo.merchantId}/homepage`,
            { headers: merchantCtx.authHeaders }
          ).catch(() => null);

          const hpData: any = hpRes && hpRes.ok ? await hpRes.json().catch(() => ({})) : {};
          const rawProducts: any[] = Array.isArray(prodCall.data?.products) ? prodCall.data.products : [];
          const products = rawProducts.map((p) =>
            parseMerchantProductStatus(p, {
              dataSource: envInfo.dataSourceName,
              feedLabel,
              contentLanguage,
            })
          );

          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                merchantId: envInfo.merchantId,
                merchantAccounts: envInfo.merchantAccounts || [],
                gbpLinked: Boolean(envInfo.gbpLinked),
                dataSourceName: envInfo.dataSourceName,
                homepageUri: hpData?.uri ? String(hpData.uri) : cfg.merchantStoreUrl || undefined,
                homepageClaimed: Boolean(hpData?.claimed),
                siteVerificationToken: cfg.siteVerificationToken || undefined,
                siteVerificationFile: cfg.siteVerificationFile || undefined,
                merchantStoreUrl: cfg.merchantStoreUrl || undefined,
                products,
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'link_merchant_gbp' && serviceId === 'google-business-profile') {
          const requestedMerchantId = String(payload.merchantId || cfg.merchantId || '').replace(/[^0-9]/g, '');
          const gbpEmail = String(payload.gbpEmail || row?.account_handle || '').trim();
          if (!requestedMerchantId) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter your Google Merchant Center ID first.' }, 400, corsHeaders);
          }
          if (!gbpEmail || !gbpEmail.includes('@')) {
            return sanitizeJsonResponse({ ok: false, error: 'A valid Google Business Profile email is required to link.' }, 400, corsHeaders);
          }
          await persistSummary(safeJsonParse<Record<string, any>>(row?.analytics_json, {}), {
            merchantId: requestedMerchantId,
          });
          const merchantCtx: MerchantAuthContext = {
            db,
            row,
            env,
            userEmail,
            accessToken,
            authHeaders: { ...authHeaders },
            sec,
          };
          const linkCall = await merchantFetchWithRecovery(
            merchantCtx,
            requestedMerchantId,
            'Could not link Business Profile to Merchant Center.',
            (headers) =>
              fetch(
                `https://merchantapi.googleapis.com/accounts/v1/accounts/${requestedMerchantId}/gbpAccounts:linkGbpAccount`,
                {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ gbpEmail }),
                }
              )
          );
          if (!linkCall.ok) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: linkCall.error || 'Could not link Business Profile to Merchant Center.',
                needsMerchantReauth: Boolean(linkCall.needsMerchantReauth),
                needsMerchantApiEnable: Boolean(linkCall.needsMerchantApiEnable),
              },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            { ok: true, result: { merchantId: requestedMerchantId, gbpLinked: true } },
            200,
            corsHeaders
          );
        }

        if (action === 'delete_product' && serviceId === 'google-business-profile') {
          const merchantId = String(payload.merchantId || cfg.merchantId || '').replace(/[^0-9]/g, '');
          const offerId = String(payload.offerId || '').trim();
          const dataSource = String(payload.dataSource || '').trim();
          const contentLanguage = normalizeMerchantContentLanguage(payload.contentLanguage, 'en');
          const feedLabel = normalizeMerchantFeedLabel(payload.feedLabel || payload.regionCode, 'UG');
          if (!merchantId || !offerId || !dataSource) {
            return sanitizeJsonResponse({ ok: false, error: 'Missing product identifier or data source.' }, 400, corsHeaders);
          }
          const inputId = encodeURIComponent(`${contentLanguage}~${feedLabel}~${offerId}`);
          const merchantCtx: MerchantAuthContext = {
            db,
            row,
            env,
            userEmail,
            accessToken,
            authHeaders: { ...authHeaders },
            sec,
          };
          const delCall = await merchantFetchWithRecovery(
            merchantCtx,
            merchantId,
            'Could not delete product from Google Products.',
            (headers) =>
              fetch(
                `https://merchantapi.googleapis.com/products/v1/accounts/${merchantId}/productInputs/${inputId}?dataSource=${encodeURIComponent(dataSource)}`,
                {
                  method: 'DELETE',
                  headers,
                }
              )
          );
          if (!delCall.ok) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: delCall.error || 'Could not delete product from Google Products.',
                needsMerchantReauth: Boolean(delCall.needsMerchantReauth),
                needsMerchantApiEnable: Boolean(delCall.needsMerchantApiEnable),
              },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { deletedOfferId: offerId } }, 200, corsHeaders);
        }

        if (action === 'publish_product' && serviceId === 'google-business-profile') {
          const accountName = String(payload.accountName || '').trim();
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName) || !/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Business Profile account and location.' }, 400, corsHeaders);
          }

          const productName = String(payload.productName || '').trim().slice(0, 150);
          if (!productName) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a Product name.' }, 400, corsHeaders);
          }
          const category = String(payload.category || '').trim().slice(0, 80);
          if (!category) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a product category.' }, 400, corsHeaders);
          }
          const regionCode =
            String(payload.regionCode || 'UG')
              .trim()
              .toUpperCase()
              .replace(/[^A-Z]/g, '')
              .slice(0, 2) || 'UG';
          const feedLabel = normalizeMerchantFeedLabel(payload.feedLabel || regionCode, regionCode);
          const contentLanguage = normalizeMerchantContentLanguage(payload.contentLanguage, 'en');
          const requestedMerchantId =
            typeof payload.merchantId === 'string' && payload.merchantId.trim()
              ? payload.merchantId.replace(/[^0-9]/g, '')
              : cfg.merchantId;

          const merchantCtx: MerchantAuthContext = {
            db,
            row,
            env,
            userEmail,
            accessToken,
            authHeaders: { ...authHeaders },
            sec,
          };

          const envInfo = await resolveMerchantProductEnvironment(
            merchantCtx,
            requestedMerchantId,
            regionCode,
            contentLanguage,
            feedLabel
          );
          if (!envInfo.ok || !envInfo.merchantId || !envInfo.dataSourceName) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: envInfo.error || 'Could not connect to Google Merchant Center.',
                needsMerchantReauth: Boolean(envInfo.needsMerchantReauth),
                needsMerchantApiEnable: Boolean(envInfo.needsMerchantApiEnable),
                needsMerchantId: Boolean(envInfo.needsMerchantId),
                noMerchantAccount: Boolean(envInfo.noMerchantAccount),
                merchantAccounts: envInfo.merchantAccounts || [],
              },
              envInfo.needsMerchantReauth ? 403 : 400,
              corsHeaders
            );
          }

          if (envInfo.merchantId !== cfg.merchantId) {
            await persistSummary(safeJsonParse<Record<string, any>>(row?.analytics_json, {}), {
              merchantId: envInfo.merchantId,
            });
          }

          const rawPrice = String(payload.price || '').trim();
          const currency = String(payload.currency || 'UGX').trim().toUpperCase().slice(0, 3) || 'UGX';
          const numericPrice = rawPrice ? Number(rawPrice.replace(/[^0-9.]/g, '')) : NaN;
          const description = String(payload.description || '').trim().slice(0, 5000);

          const rawLandingUrl = String(payload.landingUrl || '').trim().slice(0, 1500);
          const cleanLandingUrl = normalizeGbpHttpUrl(rawLandingUrl) || 'https://briivu.com';

          const rawSourceUrl = String(payload.sourceUrl || '').trim();
          const imageDataUrl = typeof payload.imageDataUrl === 'string' ? payload.imageDataUrl.trim() : '';
          let productImageUrl = '';

          const cleanPublicUrl = rawSourceUrl ? normalizeGbpHttpUrl(rawSourceUrl) : null;
          const isUsableExternalUrl =
            Boolean(cleanPublicUrl) &&
            !/\.webp(?:[?#]|$)/i.test(cleanPublicUrl || '') &&
            !/googleusercontent\.com/i.test(cleanPublicUrl || '');

          if (isUsableExternalUrl && cleanPublicUrl) {
            productImageUrl = cleanPublicUrl;
          } else if (imageDataUrl) {
            const m = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
            if (!m) {
              return sanitizeJsonResponse(
                { ok: false, error: 'Google Products only accepts JPG or PNG images. Please choose a JPG or PNG photo.' },
                400,
                corsHeaders
              );
            }
            const uploadMime: 'image/jpeg' | 'image/png' = /png/i.test(m[1]) ? 'image/png' : 'image/jpeg';
            const ext = uploadMime === 'image/png' ? 'png' : 'jpg';
            const cleanB64 = m[2].replace(/\s+/g, '');
            let imageBytes: Uint8Array;
            try {
              const bin = atob(cleanB64);
              if (bin.length < 1024 || bin.length > 5 * 1024 * 1024) {
                return sanitizeJsonResponse(
                  { ok: false, error: 'Photo file must be between 10 KB and 5 MB for Google Products.' },
                  400,
                  corsHeaders
                );
              }
              imageBytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) imageBytes[i] = bin.charCodeAt(i);
            } catch {
              return sanitizeJsonResponse(
                { ok: false, error: 'Could not read the selected image data.' },
                400,
                corsHeaders
              );
            }

            const activeBucket =
              bucket ||
              (env as any)?.BUCKET ||
              (env as any)?.brivu_bucket ||
              (env as any)?.MY_BUCKET ||
              (env as any)?.R2 ||
              (env as any)?.r2 ||
              (env as any)?.brivu_r2 ||
              (env as any)?.BRIVU_BUCKET ||
              null;
            const fileKey = `users/${encodeURIComponent(userEmail)}/photos/${Date.now()}_gbp_product_${generateSecureToken(4)}.${ext}`;
            let hosted = false;
            if (activeBucket && typeof activeBucket.put === 'function') {
              try {
                await activeBucket.put(fileKey, imageBytes, {
                  httpMetadata: { contentType: uploadMime },
                });
                hosted = true;
              } catch {
                hosted = false;
              }
            }
            if (!hosted && db) {
              try {
                await db
                  .prepare(
                    `INSERT OR REPLACE INTO files (id, user_email, filename, mime_type, size, r2_key, file_type, data_base64, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
                  )
                  .bind(
                    fileKey,
                    userEmail,
                    `gbp_product.${ext}`,
                    uploadMime,
                    imageBytes.byteLength,
                    fileKey,
                    'gbp_product',
                    cleanB64,
                    nowIso
                  )
                  .run();
                hosted = true;
              } catch {
                hosted = false;
              }
            }
            if (hosted) {
              const appUrlOrigin =
                env.APP_URL && /^https:\/\//i.test(String(env.APP_URL))
                  ? String(env.APP_URL).replace(/\/+$/, '')
                  : '';
              const publicOrigin =
                url.protocol === 'https:' && !/^localhost|^127\.0\.0\.1/i.test(url.hostname)
                  ? url.origin
                  : appUrlOrigin || url.origin;
              productImageUrl = `${publicOrigin}/api/files/${encodeURIComponent(fileKey)}`;
            }
          }

          if (!productImageUrl) {
            return sanitizeJsonResponse(
              { ok: false, error: 'Select or upload a JPG/PNG Product photo before publishing to Google Products.' },
              400,
              corsHeaders
            );
          }

          const rawOfferId = String(payload.offerId || '').trim();
          const slug = productName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 28) || 'item';
          const offerId =
            rawOfferId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 50) ||
            `briivu-${slug}-${generateSecureToken(3)}`;

          const productInputBody: Record<string, any> = {
            offerId,
            contentLanguage,
            feedLabel,
            productAttributes: {
              title: productName,
              description:
                description || `${productName} (${category}) — available from our store.`,
              link: cleanLandingUrl,
              imageLink: productImageUrl,
              availability: 'IN_STOCK',
              condition: 'NEW',
              productTypes: [category],
              ...(Number.isFinite(numericPrice) && numericPrice > 0
                ? {
                    price: {
                      amountMicros: String(Math.round(numericPrice * 1_000_000)),
                      currencyCode: currency,
                    },
                  }
                : {}),
            },
          };

          const insertCall = await merchantFetchWithRecovery(
            merchantCtx,
            envInfo.merchantId,
            'Could not publish product to Google Products.',
            (headers) =>
              fetch(
                `https://merchantapi.googleapis.com/products/v1/accounts/${envInfo.merchantId}/productInputs:insert?dataSource=${encodeURIComponent(envInfo.dataSourceName!)}`,
                {
                  method: 'POST',
                  headers,
                  body: JSON.stringify(productInputBody),
                }
              )
          );
          if (!insertCall.ok) {
            return sanitizeJsonResponse(
              {
                ok: false,
                error: insertCall.error || 'Could not publish product to Google Products.',
                needsMerchantReauth: Boolean(insertCall.needsMerchantReauth),
                needsMerchantApiEnable: Boolean(insertCall.needsMerchantApiEnable),
                needsMerchantId: Boolean(insertCall.needsMerchantId),
              },
              insertCall.needsMerchantReauth ? 403 : 400,
              corsHeaders
            );
          }
          const insertData: any = insertCall.data || {};

          // Best-effort local store inventory push if location has a storeCode
          const cleanStoreCode = String(payload.storeCode || '').trim();
          const encodedProductId = encodeURIComponent(`${contentLanguage}~${feedLabel}~${offerId}`);
          if (cleanStoreCode) {
            await fetch(
              `https://merchantapi.googleapis.com/inventories/v1/accounts/${envInfo.merchantId}/products/${encodedProductId}/localInventories:insert`,
              {
                method: 'POST',
                headers: merchantCtx.authHeaders,
                body: JSON.stringify({
                  localInventory: {
                    storeCode: cleanStoreCode,
                    availability: 'IN_STOCK',
                    ...(Number.isFinite(numericPrice) && numericPrice > 0
                      ? {
                          price: {
                            amountMicros: String(Math.round(numericPrice * 1_000_000)),
                            currencyCode: currency,
                          },
                        }
                      : {}),
                  },
                }),
              }
            ).catch(() => {});
          }

          // Fetch processed product status immediately (best-effort; Google usually finishes in a few minutes -> PENDING right away)
          let liveProductData: any = null;
          const statusRes = await fetch(
            `https://merchantapi.googleapis.com/products/v1/accounts/${envInfo.merchantId}/products/${encodedProductId}`,
            { headers: merchantCtx.authHeaders }
          ).catch(() => null);
          if (statusRes && statusRes.ok) {
            liveProductData = await statusRes.json().catch(() => null);
          }

          const normalizedProduct = parseMerchantProductStatus(liveProductData || {}, {
            name: String(
              insertData?.product || `accounts/${envInfo.merchantId}/products/${contentLanguage}~${feedLabel}~${offerId}`
            ),
            offerId,
            title: productName,
            category,
            description,
            price: Number.isFinite(numericPrice) && numericPrice > 0 ? String(numericPrice) : undefined,
            currency,
            imageUrl: productImageUrl,
            landingUrl: cleanLandingUrl,
            dataSource: envInfo.dataSourceName,
            contentLanguage,
            feedLabel,
            lastUpdateDate: nowIso,
          });

          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                merchantId: envInfo.merchantId,
                gbpLinked: Boolean(envInfo.gbpLinked),
                product: normalizedProduct,
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'delete_post' && serviceId === 'google-business-profile') {
          const postName = String(payload.postName || '').trim();
          if (!/^accounts\/[A-Za-z0-9_-]+\/locations\/[A-Za-z0-9_-]+\/localPosts\/[A-Za-z0-9_-]+$/.test(postName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid post reference.' }, 400, corsHeaders);
          }
          const delRes = await fetch(`https://mybusiness.googleapis.com/v4/${postName}`, {
            method: 'DELETE',
            headers: authHeaders,
          });
          if (!delRes.ok) {
            const delData: any = await delRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(delData, `Could not delete post (HTTP ${delRes.status}).`, delRes.status) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { deletedPostName: postName } }, 200, corsHeaders);
        }

        if (action === 'update_post' && serviceId === 'google-business-profile') {
          const postName = String(payload.postName || '').trim();
          if (!/^accounts\/[A-Za-z0-9_-]+\/locations\/[A-Za-z0-9_-]+\/localPosts\/[A-Za-z0-9_-]+$/.test(postName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid post reference.' }, 400, corsHeaders);
          }
          const summaryText = String(payload.summary || '').trim().slice(0, 1500);
          if (!summaryText) {
            return sanitizeJsonResponse({ ok: false, error: 'Write your post text before saving.' }, 400, corsHeaders);
          }

          const topicType = ['STANDARD', 'OFFER', 'EVENT'].includes(String(payload.topicType))
            ? String(payload.topicType)
            : 'STANDARD';

          const updateFields: string[] = ['summary'];
          const patchBody: Record<string, any> = {
            summary: summaryText,
          };

          let cleanCtaUrl: string | null = null;
          let requestedCtaType = '';
          if (typeof payload.ctaType === 'string') {
            requestedCtaType = String(payload.ctaType).trim();
            if (requestedCtaType === 'NONE') {
              updateFields.push('callToAction');
            } else if (requestedCtaType === 'CALL') {
              patchBody.callToAction = { actionType: 'CALL' };
              updateFields.push('callToAction');
            } else if (['BOOK', 'ORDER', 'SHOP', 'LEARN_MORE', 'SIGN_UP'].includes(requestedCtaType)) {
              cleanCtaUrl = normalizeGbpHttpUrl(String(payload.ctaUrl || ''));
              if (!cleanCtaUrl) {
                return sanitizeJsonResponse({ ok: false, error: 'Enter a valid button URL (for example: https://briivu.com).' }, 400, corsHeaders);
              }
              patchBody.callToAction = { actionType: requestedCtaType, url: cleanCtaUrl };
              updateFields.push('callToAction');
            }
          }

          const rawMediaUrl = typeof payload.mediaUrl === 'string' ? payload.mediaUrl.trim() : '';
          const rawImageDataUrl = typeof payload.imageDataUrl === 'string' ? payload.imageDataUrl.trim() : '';
          if (payload.removeMedia === true) {
            patchBody.media = [];
            updateFields.push('media');
          } else if (rawImageDataUrl) {
            const m = rawImageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
            if (!m) {
              return sanitizeJsonResponse(
                { ok: false, error: 'Google Business Profile only accepts JPG or PNG images. Please choose a JPG or PNG photo.' },
                400,
                corsHeaders
              );
            }
            const uploadMime: 'image/jpeg' | 'image/png' = /png/i.test(m[1]) ? 'image/png' : 'image/jpeg';
            const ext = uploadMime === 'image/png' ? 'png' : 'jpg';
            const cleanB64 = m[2].replace(/\s+/g, '');
            let imageBytes: Uint8Array;
            try {
              const bin = atob(cleanB64);
              if (bin.length < 1024 || bin.length > 5 * 1024 * 1024) {
                return sanitizeJsonResponse(
                  { ok: false, error: 'Photo file must be between 10 KB and 5 MB for Google Business Profile.' },
                  400,
                  corsHeaders
                );
              }
              imageBytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) imageBytes[i] = bin.charCodeAt(i);
            } catch {
              return sanitizeJsonResponse({ ok: false, error: 'Could not read the selected image data.' }, 400, corsHeaders);
            }
            const activeBucket =
              bucket ||
              (env as any)?.BUCKET ||
              (env as any)?.brivu_bucket ||
              (env as any)?.MY_BUCKET ||
              (env as any)?.R2 ||
              (env as any)?.r2 ||
              (env as any)?.brivu_r2 ||
              (env as any)?.BRIVU_BUCKET ||
              null;
            const fileKey = `users/${encodeURIComponent(userEmail)}/photos/${Date.now()}_gbp_edit_${generateSecureToken(4)}.${ext}`;
            let hosted = false;
            if (activeBucket && typeof activeBucket.put === 'function') {
              try {
                await activeBucket.put(fileKey, imageBytes, { httpMetadata: { contentType: uploadMime } });
                hosted = true;
              } catch {
                hosted = false;
              }
            }
            if (!hosted && db) {
              try {
                await db
                  .prepare(
                    `INSERT OR REPLACE INTO files (id, user_email, filename, mime_type, size, r2_key, file_type, data_base64, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
                  )
                  .bind(fileKey, userEmail, `gbp_edit.${ext}`, uploadMime, imageBytes.byteLength, fileKey, 'gbp_edit', cleanB64, nowIso)
                  .run();
                hosted = true;
              } catch {
                hosted = false;
              }
            }
            if (!hosted) {
              return sanitizeJsonResponse(
                { ok: false, error: 'Could not store updated photo for Google Business Profile. Try pasting a public JPG/PNG URL.' },
                400,
                corsHeaders
              );
            }
            const appUrlOrigin =
              env.APP_URL && /^https:\/\//i.test(String(env.APP_URL))
                ? String(env.APP_URL).replace(/\/+$/, '')
                : '';
            const publicOrigin =
              url.protocol === 'https:' && !/^localhost|^127\.0\.0\.1/i.test(url.hostname)
                ? url.origin
                : appUrlOrigin || url.origin;
            patchBody.media = [{ mediaFormat: 'PHOTO', sourceUrl: `${publicOrigin}/api/files/${encodeURIComponent(fileKey)}` }];
            updateFields.push('media');
          } else if (rawMediaUrl && !/googleusercontent\.com/i.test(rawMediaUrl)) {
            const mUrl = normalizeGbpHttpUrl(rawMediaUrl);
            if (!mUrl) {
              return sanitizeJsonResponse({ ok: false, error: 'Post photo URL must be a valid public https:// or http:// link.' }, 400, corsHeaders);
            }
            if (/\.webp(?:[?#]|$)/i.test(mUrl)) {
              return sanitizeJsonResponse(
                { ok: false, error: 'Google Business Profile does not support WebP images. Please upload a JPG or PNG photo.' },
                400,
                corsHeaders
              );
            }
            patchBody.media = [{ mediaFormat: 'PHOTO', sourceUrl: mUrl }];
            updateFields.push('media');
          }

          if ((topicType === 'EVENT' || topicType === 'OFFER') && typeof payload.eventTitle === 'string' && payload.eventTitle.trim()) {
            const evTitle = String(payload.eventTitle || '').trim().slice(0, 58);
            const parseDateObj = (dateStr?: string) => {
              const parts = String(dateStr || '').split('-').map((n) => Number(n));
              if (parts.length === 3 && parts[0] > 2000 && parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= 31) {
                return { year: Math.floor(parts[0]), month: Math.floor(parts[1]), day: Math.floor(parts[2]) };
              }
              const d = new Date();
              return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
            };
            const startDate = parseDateObj(payload.startDate);
            const endDate = parseDateObj(payload.endDate || payload.startDate);
            const startKey = startDate.year * 10000 + startDate.month * 100 + startDate.day;
            const endKey = endDate.year * 10000 + endDate.month * 100 + endDate.day;
            if (endKey < startKey) {
              return sanitizeJsonResponse({ ok: false, error: 'End date must be on or after the start date.' }, 400, corsHeaders);
            }
            patchBody.event = {
              title: evTitle,
              schedule:
                topicType === 'OFFER'
                  ? { startDate, endDate }
                  : {
                      startDate,
                      startTime: { hours: 8, minutes: 0, seconds: 0, nanos: 0 },
                      endDate,
                      endTime: { hours: 20, minutes: 0, seconds: 0, nanos: 0 },
                    },
            };
            updateFields.push('event');
          }

          if (topicType === 'OFFER' && (payload.couponCode !== undefined || payload.redeemUrl !== undefined || payload.terms !== undefined)) {
            const redeemUrl = payload.redeemUrl ? normalizeGbpHttpUrl(String(payload.redeemUrl)) : null;
            patchBody.offer = {
              ...(payload.couponCode ? { couponCode: String(payload.couponCode).trim().slice(0, 50) } : {}),
              ...(redeemUrl ? { redeemOnlineUrl: redeemUrl } : {}),
              ...(payload.terms ? { termsConditions: String(payload.terms).trim().slice(0, 500) } : {}),
            };
            updateFields.push('offer');
          }

          const runPatchPost = async (bodyObj: Record<string, any>) => {
            const res = await fetch(
              `https://mybusiness.googleapis.com/v4/${postName}?updateMask=${encodeURIComponent(updateFields.join(','))}`,
              {
                method: 'PATCH',
                headers: authHeaders,
                body: JSON.stringify(bodyObj),
              }
            );
            const data: any = await res.json().catch(() => ({}));
            return { res, data };
          };

          let { res: patchRes, data: patchedPost } = await runPatchPost(patchBody);
          if (!patchRes.ok && requestedCtaType === 'SHOP' && cleanCtaUrl) {
            const retry = await runPatchPost({
              ...patchBody,
              callToAction: { actionType: 'LEARN_MORE', url: cleanCtaUrl },
            });
            patchRes = retry.res;
            patchedPost = retry.data;
          }

          if (!patchRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(patchedPost, `Could not update post (HTTP ${patchRes.status}).`, patchRes.status) },
              400,
              corsHeaders
            );
          }

          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                post: {
                  name: String(patchedPost.name || postName),
                  topicType: String(patchedPost.topicType || topicType),
                  summary: String(patchedPost.summary || summaryText),
                  state: String(patchedPost.state || 'LIVE'),
                  createTime: String(patchedPost.createTime || nowIso),
                  searchUrl: patchedPost.searchUrl || undefined,
                  callToAction: patchedPost.callToAction || undefined,
                  event: patchedPost.event || undefined,
                  offer: patchedPost.offer || undefined,
                  mediaUrl:
                    Array.isArray(patchedPost.media) && patchedPost.media[0]?.googleUrl
                      ? String(patchedPost.media[0].googleUrl)
                      : undefined,
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'media' && serviceId === 'google-business-profile') {
          const accountName = String(payload.accountName || '').trim();
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName) || !/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Business Profile account and location.' }, 400, corsHeaders);
          }
          const mediaRes = await fetch(
            `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media?pageSize=100`,
            { headers: authHeaders }
          );
          const mediaData: any = await mediaRes.json().catch(() => ({}));
          if (!mediaRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(mediaData, `Could not load profile photos (HTTP ${mediaRes.status}).`, mediaRes.status) },
              400,
              corsHeaders
            );
          }
          const mediaItems = (mediaData?.mediaItems || []).map((m: any) => ({
            name: String(m.name || ''),
            mediaFormat: String(m.mediaFormat || 'PHOTO'),
            category: String(m.locationAssociation?.category || 'ADDITIONAL'),
            googleUrl: String(m.googleUrl || m.thumbnailUrl || ''),
            createTime: String(m.createTime || ''),
          }));
          return sanitizeJsonResponse({ ok: true, result: { mediaItems } }, 200, corsHeaders);
        }

        if (action === 'add_media' && serviceId === 'google-business-profile') {
          const accountName = String(payload.accountName || '').trim();
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          const rawSourceUrl = String(payload.sourceUrl || '').trim();
          const imageDataUrl = typeof payload.imageDataUrl === 'string' ? payload.imageDataUrl.trim() : '';
          const allowedCategories = new Set(['COVER', 'LOGO', 'EXTERIOR', 'INTERIOR', 'PRODUCT', 'ADDITIONAL', 'AT_WORK', 'TEAMS']);
          const category = allowedCategories.has(String(payload.category)) ? String(payload.category) : 'ADDITIONAL';
          if (!/^accounts\/[A-Za-z0-9_-]+$/.test(accountName) || !/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Business Profile account and location.' }, 400, corsHeaders);
          }

          // Resolve raw JPG/PNG bytes when provided directly or hosted on our own origin /api/files/
          let uploadBytes: Uint8Array | null = null;
          let uploadMime: 'image/jpeg' | 'image/png' = 'image/jpeg';

          if (imageDataUrl) {
            const m = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
            if (!m) {
              return sanitizeJsonResponse(
                { ok: false, error: 'Google Business Profile only accepts JPG or PNG images. Please choose a JPG or PNG photo.' },
                400,
                corsHeaders
              );
            }
            uploadMime = /png/i.test(m[1]) ? 'image/png' : 'image/jpeg';
            try {
              const bin = atob(m[2].replace(/\s+/g, ''));
              if (bin.length < 1024 || bin.length > 5 * 1024 * 1024) {
                return sanitizeJsonResponse(
                  { ok: false, error: 'Photo file must be between 10 KB and 5 MB for Google Business Profile.' },
                  400,
                  corsHeaders
                );
              }
              const arr = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
              uploadBytes = arr;
            } catch {
              return sanitizeJsonResponse({ ok: false, error: 'Could not read the selected image data.' }, 400, corsHeaders);
            }
          }

          const cleanSourceUrl = rawSourceUrl ? normalizeGbpHttpUrl(rawSourceUrl) : null;
          if (!uploadBytes && !cleanSourceUrl) {
            return sanitizeJsonResponse(
              { ok: false, error: 'Upload a JPG/PNG photo from your device or enter a valid public image URL.' },
              400,
              corsHeaders
            );
          }

          if (!uploadBytes && cleanSourceUrl && /\.webp(?:[?#]|$)/i.test(cleanSourceUrl)) {
            return sanitizeJsonResponse(
              { ok: false, error: 'Google Business Profile does not support WebP images. Please upload a JPG or PNG photo.' },
              400,
              corsHeaders
            );
          }

          // If sourceUrl points to our own /api/files/ storage, try reading its bytes to upload directly via startUpload
          if (!uploadBytes && cleanSourceUrl) {
            try {
              const parsedSrc = new URL(cleanSourceUrl);
              if (parsedSrc.origin === url.origin && parsedSrc.pathname.startsWith('/api/files/')) {
                const fileRes = await fetch(cleanSourceUrl);
                if (fileRes.ok) {
                  const ct = String(fileRes.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
                  if (ct === 'image/webp') {
                    return sanitizeJsonResponse(
                      { ok: false, error: 'Google Business Profile does not support WebP images. Please re-upload your photo as JPG or PNG.' },
                      400,
                      corsHeaders
                    );
                  }
                  if (ct === 'image/jpeg' || ct === 'image/jpg' || ct === 'image/png') {
                    const buf = await fileRes.arrayBuffer();
                    if (buf.byteLength >= 1024 && buf.byteLength <= 5 * 1024 * 1024) {
                      uploadBytes = new Uint8Array(buf);
                      uploadMime = ct === 'image/png' ? 'image/png' : 'image/jpeg';
                    }
                  }
                }
              }
            } catch {
              // Fall back to sourceUrl below
            }
          }

          let addRes: Response | null = null;
          let addData: any = {};

          // Preferred official flow: media:startUpload -> upload raw bytes -> media.create with dataRef
          if (uploadBytes) {
            const startRes = await fetch(
              `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media:startUpload`,
              {
                method: 'POST',
                headers: authHeaders,
                body: '{}',
              }
            );
            const startData: any = await startRes.json().catch(() => ({}));
            if (startRes.ok && startData?.resourceName) {
              const resourceName = String(startData.resourceName);
              const bytesRes = await fetch(
                `https://mybusiness.googleapis.com/upload/v1/media/${resourceName}?upload_type=media`,
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': uploadMime,
                  },
                  body: uploadBytes,
                }
              );
              if (bytesRes.ok) {
                addRes = await fetch(
                  `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media`,
                  {
                    method: 'POST',
                    headers: authHeaders,
                    body: JSON.stringify({
                      mediaFormat: 'PHOTO',
                      locationAssociation: { category },
                      dataRef: { resourceName },
                    }),
                  }
                );
                addData = await addRes.json().catch(() => ({}));
                if (
                  !addRes.ok &&
                  category !== 'ADDITIONAL' &&
                  category !== 'LOGO' &&
                  category !== 'COVER' &&
                  isGbpPhotoTagRejected(addData)
                ) {
                  addRes = await fetch(
                    `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media`,
                    {
                      method: 'POST',
                      headers: authHeaders,
                      body: JSON.stringify({
                        mediaFormat: 'PHOTO',
                        locationAssociation: { category: 'ADDITIONAL' },
                        dataRef: { resourceName },
                      }),
                    }
                  );
                  addData = await addRes.json().catch(() => ({}));
                }
              } else if (!cleanSourceUrl) {
                const errText = await bytesRes.text().catch(() => '');
                return sanitizeJsonResponse(
                  { ok: false, error: `Could not upload image bytes to Google (HTTP ${bytesRes.status}): ${errText.slice(0, 180) || 'Upload rejected.'}` },
                  400,
                  corsHeaders
                );
              }
            } else if (!cleanSourceUrl) {
              return sanitizeJsonResponse(
                { ok: false, error: formatGbpActionError(startData, `Could not start Google photo upload (HTTP ${startRes.status}).`, startRes.status) },
                400,
                corsHeaders
              );
            }
          }

          // Fallback (or manual external URL): create media via public JPG/PNG sourceUrl
          if (!addRes && cleanSourceUrl) {
            addRes = await fetch(
              `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media`,
              {
                method: 'POST',
                headers: authHeaders,
                body: JSON.stringify({
                  mediaFormat: 'PHOTO',
                  locationAssociation: { category },
                  sourceUrl: cleanSourceUrl,
                }),
              }
            );
            addData = await addRes.json().catch(() => ({}));
            if (
              !addRes.ok &&
              category !== 'ADDITIONAL' &&
              category !== 'LOGO' &&
              category !== 'COVER' &&
              isGbpPhotoTagRejected(addData)
            ) {
              addRes = await fetch(
                `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media`,
                {
                  method: 'POST',
                  headers: authHeaders,
                  body: JSON.stringify({
                    mediaFormat: 'PHOTO',
                    locationAssociation: { category: 'ADDITIONAL' },
                    sourceUrl: cleanSourceUrl,
                  }),
                }
              );
              addData = await addRes.json().catch(() => ({}));
            }
          }

          if (!addRes || !addRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(addData, `Could not add photo to profile (HTTP ${addRes?.status || 400}).`, addRes?.status || 400) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                mediaItem: {
                  name: String(addData.name || ''),
                  mediaFormat: String(addData.mediaFormat || 'PHOTO'),
                  category: String(addData.locationAssociation?.category || category),
                  googleUrl: String(addData.googleUrl || cleanSourceUrl || ''),
                  createTime: String(addData.createTime || nowIso),
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'delete_media' && serviceId === 'google-business-profile') {
          const mediaName = String(payload.mediaName || '').trim();
          if (!/^accounts\/[A-Za-z0-9_-]+\/locations\/[A-Za-z0-9_-]+\/media\/[A-Za-z0-9_-]+$/.test(mediaName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid photo reference.' }, 400, corsHeaders);
          }
          const delRes = await fetch(`https://mybusiness.googleapis.com/v4/${mediaName}`, {
            method: 'DELETE',
            headers: authHeaders,
          });
          if (!delRes.ok) {
            const delData: any = await delRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(delData, `Could not remove photo (HTTP ${delRes.status}).`, delRes.status) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { deletedMediaName: mediaName } }, 200, corsHeaders);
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
              { ok: false, error: formatGbpActionError(revData, `Could not load customer reviews (HTTP ${revRes.status}).`, revRes.status) },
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
              { ok: false, error: formatGbpActionError(replyData, `Could not send review reply (HTTP ${replyRes.status}).`, replyRes.status) },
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

        if (action === 'delete_review_reply' && serviceId === 'google-business-profile') {
          const reviewName = String(payload.reviewName || '').trim();
          if (!/^accounts\/[A-Za-z0-9_-]+\/locations\/[A-Za-z0-9_-]+\/reviews\/[A-Za-z0-9_-]+$/.test(reviewName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid review reference.' }, 400, corsHeaders);
          }
          const delReplyRes = await fetch(`https://mybusiness.googleapis.com/v4/${reviewName}/reply`, {
            method: 'DELETE',
            headers: authHeaders,
          });
          if (!delReplyRes.ok) {
            const errData: any = await delReplyRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(errData, `Could not remove review reply (HTTP ${delReplyRes.status}).`, delReplyRes.status) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { reviewName } }, 200, corsHeaders);
        }

        if (action === 'performance' && serviceId === 'google-business-profile') {
          const rawLocName = String(payload.locationName || '').trim();
          const locationName = rawLocName.replace(/^accounts\/[A-Za-z0-9_-]+\//, '');
          if (!/^locations\/[A-Za-z0-9_-]+$/.test(locationName)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Business Profile location.' }, 400, corsHeaders);
          }
          const end = new Date();
          const start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
          const metrics = [
            'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH',
            'BUSINESS_IMPRESSIONS_MOBILE_SEARCH',
            'BUSINESS_IMPRESSIONS_DESKTOP_MAPS',
            'BUSINESS_IMPRESSIONS_MOBILE_MAPS',
            'WEBSITE_CLICKS',
            'CALL_CLICKS',
            'BUSINESS_DIRECTION_REQUESTS',
          ];
          const qs = new URLSearchParams();
          for (const m of metrics) qs.append('dailyMetrics', m);
          qs.set('dailyRange.start_date.year', String(start.getUTCFullYear()));
          qs.set('dailyRange.start_date.month', String(start.getUTCMonth() + 1));
          qs.set('dailyRange.start_date.day', String(start.getUTCDate()));
          qs.set('dailyRange.end_date.year', String(end.getUTCFullYear()));
          qs.set('dailyRange.end_date.month', String(end.getUTCMonth() + 1));
          qs.set('dailyRange.end_date.day', String(end.getUTCDate()));

          const perfRes = await fetch(
            `https://businessprofileperformance.googleapis.com/v1/${locationName}:fetchMultiDailyMetricsTimeSeries?${qs.toString()}`,
            { headers: authHeaders }
          );
          const perfData: any = await perfRes.json().catch(() => ({}));
          if (!perfRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: formatGbpActionError(perfData, `Could not load profile insights (HTTP ${perfRes.status}).`, perfRes.status) },
              400,
              corsHeaders
            );
          }
          const totalsByMetric: Record<string, number> = {};
          for (const group of perfData?.multiDailyMetricTimeSeries || []) {
            for (const series of group?.dailyMetricTimeSeries || []) {
              const metricName = String(series.dailyMetric || '');
              const total = (series.timeSeries?.datedValues || []).reduce(
                (acc: number, dv: any) => acc + Number(dv?.value || 0),
                0
              );
              totalsByMetric[metricName] = (totalsByMetric[metricName] || 0) + total;
            }
          }
          const searchViews =
            (totalsByMetric.BUSINESS_IMPRESSIONS_DESKTOP_SEARCH || 0) +
            (totalsByMetric.BUSINESS_IMPRESSIONS_MOBILE_SEARCH || 0);
          const mapsViews =
            (totalsByMetric.BUSINESS_IMPRESSIONS_DESKTOP_MAPS || 0) +
            (totalsByMetric.BUSINESS_IMPRESSIONS_MOBILE_MAPS || 0);
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                insights: {
                  totalViews: searchViews + mapsViews,
                  searchViews,
                  mapsViews,
                  websiteClicks: totalsByMetric.WEBSITE_CLICKS || 0,
                  callClicks: totalsByMetric.CALL_CLICKS || 0,
                  directionRequests: totalsByMetric.BUSINESS_DIRECTION_REQUESTS || 0,
                },
              },
            },
            200,
            corsHeaders
          );
        }

        let discovered = await discoverGoogleBusinessLocations(accessToken);
        if ((!discovered.ok && discovered.statusCode === 401) || (discovered.ok && discovered.statusCode === 401)) {
          const refreshedSec = row ? await refreshGoogleAccessTokenIfNeeded(db, row, env, true) : {};
          const freshToken = String(refreshedSec.accessToken || '').trim();
          if (freshToken && freshToken !== accessToken) {
            discovered = await discoverGoogleBusinessLocations(freshToken);
          }
        }
        if (!discovered.ok) {
          return sanitizeJsonResponse(
            { ok: false, error: discovered.error || 'Google Business Profile lookup failed.' },
            400,
            corsHeaders
          );
        }
        const summary = {
          accountsCount: discovered.accounts.length,
          accounts: discovered.accounts,
          locations: discovered.locations,
          locationError: discovered.locationError || undefined,
        };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE CLASSROOM ---
      if (serviceId === 'google-classroom') {
        const checkScopeErr = (statusCode: number, errObj?: any): string | undefined => {
          const msg = String(errObj?.error?.message || '').toLowerCase();
          if (statusCode === 403 && (msg.includes('insufficient') || msg.includes('scope') || msg.includes('permission'))) {
            return 'Reconnect Google Classroom once to grant full create, stream, classwork, people & grading permissions.';
          }
          return undefined;
        };

        if (action === 'create_course') {
          const name = String(payload.name || '').trim().slice(0, 120);
          if (!name) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a class name.' }, 400, corsHeaders);
          }
          const courseBody: Record<string, any> = {
            name,
            ownerId: 'me',
            courseState: 'ACTIVE',
          };
          if (payload.section) courseBody.section = String(payload.section).trim().slice(0, 80);
          if (payload.descriptionHeading) courseBody.descriptionHeading = String(payload.descriptionHeading).trim().slice(0, 120);
          if (payload.description) courseBody.description = String(payload.description).trim().slice(0, 1000);
          if (payload.room) courseBody.room = String(payload.room).trim().slice(0, 60);

          let createRes = await fetch('https://classroom.googleapis.com/v1/courses', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify(courseBody),
          });
          let createData: any = await createRes.json().catch(() => ({}));
          if (!createRes.ok && courseBody.courseState === 'ACTIVE') {
            // Some Google Workspace domains require creating as PROVISIONED first
            courseBody.courseState = 'PROVISIONED';
            createRes = await fetch('https://classroom.googleapis.com/v1/courses', {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify(courseBody),
            });
            createData = await createRes.json().catch(() => ({}));
          }
          if (!createRes.ok || !createData?.id) {
            const scopeHint = checkScopeErr(createRes.status, createData);
            return sanitizeJsonResponse(
              { ok: false, error: scopeHint || parseApiError(createData, `Could not create class (HTTP ${createRes.status}).`) },
              400,
              corsHeaders
            );
          }
          const createdCourse = {
            id: String(createData.id),
            name: String(createData.name || name),
            section: createData.section || '',
            room: createData.room || '',
            descriptionHeading: createData.descriptionHeading || '',
            description: createData.description || '',
            courseState: String(createData.courseState || ''),
            enrollmentCode: createData.enrollmentCode || '',
            alternateLink: createData.alternateLink || '',
            updateTime: createData.updateTime || nowIso,
          };
          const prevSummary = safeJsonParse<Record<string, any>>(row?.analytics_json, {});
          const prevCourses = Array.isArray(prevSummary?.courses) ? prevSummary.courses : [];
          const nextCourses = [createdCourse, ...prevCourses.filter((c: any) => c.id !== createdCourse.id)];
          await persistSummary({ ...prevSummary, courses: nextCourses });
          return sanitizeJsonResponse({ ok: true, result: { course: createdCourse, courses: nextCourses } }, 200, corsHeaders);
        }

        if (action === 'update_course') {
          const courseId = String(payload.courseId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid class first.' }, 400, corsHeaders);
          }
          const updateMasks: string[] = [];
          const patchBody: Record<string, any> = {};
          if (typeof payload.name === 'string' && payload.name.trim()) {
            patchBody.name = payload.name.trim().slice(0, 120);
            updateMasks.push('name');
          }
          if (typeof payload.section === 'string') {
            patchBody.section = payload.section.trim().slice(0, 80);
            updateMasks.push('section');
          }
          if (typeof payload.room === 'string') {
            patchBody.room = payload.room.trim().slice(0, 60);
            updateMasks.push('room');
          }
          if (typeof payload.description === 'string') {
            patchBody.description = payload.description.trim().slice(0, 1000);
            updateMasks.push('description');
          }
          if (payload.courseState && ['ACTIVE', 'ARCHIVED', 'PROVISIONED'].includes(String(payload.courseState))) {
            patchBody.courseState = String(payload.courseState);
            updateMasks.push('courseState');
          }
          if (updateMasks.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'No course changes provided.' }, 400, corsHeaders);
          }
          const patchRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}?updateMask=${encodeURIComponent(updateMasks.join(','))}`,
            { method: 'PATCH', headers: authHeaders, body: JSON.stringify(patchBody) }
          );
          const patchData: any = await patchRes.json().catch(() => ({}));
          if (!patchRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(patchData, `Could not update class (HTTP ${patchRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { course: patchData } }, 200, corsHeaders);
        }

        if (action === 'accept_invitation') {
          const invitationId = String(payload.invitationId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(invitationId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid invitation ID.' }, 400, corsHeaders);
          }
          const accRes = await fetch(
            `https://classroom.googleapis.com/v1/invitations/${encodeURIComponent(invitationId)}:accept`,
            { method: 'POST', headers: authHeaders }
          );
          if (!accRes.ok) {
            const errData: any = await accRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(errData, `Could not accept invitation (HTTP ${accRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { acceptedId: invitationId } }, 200, corsHeaders);
        }

        const buildClassroomMaterials = (pl: Record<string, any>): any[] => {
          const out: any[] = [];
          if (Array.isArray(pl.attachments)) {
            for (const att of pl.attachments.slice(0, 10)) {
              if (att?.type === 'drive' && att?.fileId && /^[A-Za-z0-9_-]{5,120}$/.test(String(att.fileId).trim())) {
                out.push({
                  driveFile: {
                    driveFile: { id: String(att.fileId).trim() },
                    shareMode: 'VIEW',
                  },
                });
              } else if (att?.url && /^https?:\/\/[^\s]+$/i.test(String(att.url).trim())) {
                out.push({
                  link: {
                    url: String(att.url).trim(),
                    ...(att.title ? { title: String(att.title).trim().slice(0, 100) } : {}),
                  },
                });
              }
            }
          }
          if (pl.linkUrl && /^https?:\/\/[^\s]+$/i.test(String(pl.linkUrl).trim())) {
            out.push({
              link: {
                url: String(pl.linkUrl).trim(),
                ...(pl.linkTitle ? { title: String(pl.linkTitle).trim().slice(0, 100) } : {}),
              },
            });
          }
          return out.slice(0, 10);
        };

        const ensureClassroomCommentsTable = async () => {
          if (!db) return;
          await db
            .prepare(
              `CREATE TABLE IF NOT EXISTS classroom_comments (
                id TEXT PRIMARY KEY,
                owner_email TEXT NOT NULL,
                course_id TEXT NOT NULL,
                item_type TEXT NOT NULL,
                item_id TEXT NOT NULL,
                parent_comment_id TEXT,
                author_name TEXT NOT NULL,
                author_role TEXT NOT NULL,
                author_email TEXT,
                author_photo TEXT,
                body TEXT NOT NULL,
                created_at TEXT NOT NULL
              )`
            )
            .run()
            .catch(() => {});
        };

        if (action === 'upload_media') {
          const filename = String(payload.filename || `classroom_image_${Date.now()}.jpg`)
            .replace(/[^a-zA-Z0-9._-]+/g, '_')
            .slice(0, 120);
          const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
          const mimeType = allowedMimes.has(String(payload.mimeType || '').toLowerCase())
            ? String(payload.mimeType).toLowerCase()
            : 'image/jpeg';
          const rawB64 = String(payload.dataBase64 || '')
            .replace(/^data:[^;]+;base64,/i, '')
            .replace(/\s+/g, '');
          if (!rawB64) {
            return sanitizeJsonResponse({ ok: false, error: 'Select an image file to upload.' }, 400, corsHeaders);
          }
          let bytes: Uint8Array;
          try {
            const bin = atob(rawB64);
            if (bin.length > 5 * 1024 * 1024) {
              return sanitizeJsonResponse({ ok: false, error: 'Image must be smaller than 5 MB.' }, 400, corsHeaders);
            }
            bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          } catch {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid image data.' }, 400, corsHeaders);
          }

          const boundary = `briivu_cls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
          const metadataPart = JSON.stringify({ name: filename, mimeType });
          const headerBytes = new TextEncoder().encode(
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`
          );
          const footerBytes = new TextEncoder().encode(`\r\n--${boundary}--`);
          const multipartBody = new Uint8Array(headerBytes.length + bytes.length + footerBytes.length);
          multipartBody.set(headerBytes, 0);
          multipartBody.set(bytes, headerBytes.length);
          multipartBody.set(footerBytes, headerBytes.length + bytes.length);

          const upRes = await fetch(
            'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,thumbnailLink',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': `multipart/related; boundary=${boundary}`,
              },
              body: multipartBody,
            }
          );
          const upData: any = await upRes.json().catch(() => ({}));
          if (!upRes.ok || !upData?.id) {
            const msg = String(upData?.error?.message || '').toLowerCase();
            if (upRes.status === 403 && (msg.includes('insufficient') || msg.includes('scope') || msg.includes('permission'))) {
              return sanitizeJsonResponse(
                {
                  ok: true,
                  result: {
                    uploaded: false,
                    needsReauth: true,
                    message: 'Reconnect Google Classroom once to allow native Google Drive uploads.',
                  },
                },
                200,
                corsHeaders
              );
            }
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(upData, `Could not upload image (HTTP ${upRes.status}).`) },
              400,
              corsHeaders
            );
          }

          const fileId = String(upData.id);
          await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ role: 'reader', type: 'anyone' }),
          }).catch(() => {});

          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                uploaded: true,
                driveFileId: fileId,
                title: String(upData.name || filename),
                alternateLink: String(upData.webViewLink || `https://drive.google.com/file/d/${fileId}/view`),
                thumbnailUrl: upData.thumbnailLink ? String(upData.thumbnailLink) : undefined,
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'fetch_media') {
          const rawFileId = String(payload.fileId || '').trim();
          const rawThumbUrl = String(payload.thumbnailUrl || '').trim();
          const ALLOWED_MEDIA_HOSTS = new Set([
            'lh3.googleusercontent.com',
            'lh4.googleusercontent.com',
            'lh5.googleusercontent.com',
            'lh6.googleusercontent.com',
            'drive.google.com',
            'docs.google.com',
            'briivu.com',
          ]);

          const candidateUrls: string[] = [];
          if (rawThumbUrl) {
            try {
              const parsed = new URL(rawThumbUrl);
              if (
                parsed.protocol === 'https:' &&
                !parsed.username &&
                !parsed.password &&
                ALLOWED_MEDIA_HOSTS.has(parsed.hostname.toLowerCase())
              ) {
                if (parsed.hostname.toLowerCase().endsWith('.googleusercontent.com')) {
                  const hiRes = rawThumbUrl.replace(/=[sw]\d+(?:-h\d+)?(?:-[a-zA-Z0-9_-]+)*$/i, '=w1600');
                  if (hiRes !== rawThumbUrl) candidateUrls.push(hiRes);
                }
                candidateUrls.push(parsed.toString());
              }
            } catch {
              // Ignore malformed URL
            }
          }
          if (/^[A-Za-z0-9_-]{8,120}$/.test(rawFileId)) {
            candidateUrls.push(`https://drive.google.com/thumbnail?id=${encodeURIComponent(rawFileId)}&sz=w1600`);
            candidateUrls.push(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(rawFileId)}?alt=media`);
          }
          if (candidateUrls.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Unsupported or missing media reference.' }, 400, corsHeaders);
          }

          for (const targetUrl of candidateUrls) {
            try {
              const imgRes = await fetch(targetUrl, {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              if (!imgRes.ok) continue;
              const contentType = String(imgRes.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
              if (!contentType.startsWith('image/')) continue;
              const arrBuf = await imgRes.arrayBuffer();
              if (arrBuf.byteLength === 0 || arrBuf.byteLength > 4.5 * 1024 * 1024) continue;
              const b64 = encodeBase64Standard(new Uint8Array(arrBuf));
              return sanitizeJsonResponse(
                { ok: true, result: { dataUrl: `data:${contentType};base64,${b64}` } },
                200,
                corsHeaders
              );
            } catch {
              // Try next candidate
            }
          }
          return sanitizeJsonResponse({ ok: false, error: 'Could not load Classroom image.' }, 404, corsHeaders);
        }

        if (action === 'add_comment') {
          const courseId = String(payload.courseId || '').trim();
          const itemType = ['announcement', 'coursework', 'submission'].includes(String(payload.itemType))
            ? String(payload.itemType)
            : 'announcement';
          const itemId = String(payload.itemId || '').trim();
          const parentCommentId = payload.parentCommentId ? String(payload.parentCommentId).trim().slice(0, 120) : null;
          const authorName = String(payload.authorName || row?.display_name || 'Teacher').trim().slice(0, 80);
          const authorRole = String(payload.authorRole || 'TEACHER').trim().slice(0, 30);
          const authorEmail = String(payload.authorEmail || userEmail || '').trim().slice(0, 120);
          const authorPhoto = payload.authorPhoto && /^https?:\/\//i.test(String(payload.authorPhoto)) ? String(payload.authorPhoto).trim() : null;
          const commentBody = String(payload.body || '').trim().slice(0, 2000);
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !/^[A-Za-z0-9_-]+$/.test(itemId) || !commentBody) {
            return sanitizeJsonResponse({ ok: false, error: 'Write a comment before posting.' }, 400, corsHeaders);
          }
          await ensureClassroomCommentsTable();
          const commentId = `cc_${Date.now().toString(36)}_${generateSecureToken(6)}`;
          await db
            .prepare(
              `INSERT INTO classroom_comments
                (id, owner_email, course_id, item_type, item_id, parent_comment_id, author_name, author_role, author_email, author_photo, body, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              commentId,
              userEmail,
              courseId,
              itemType,
              itemId,
              parentCommentId,
              authorName,
              authorRole,
              authorEmail,
              authorPhoto,
              commentBody,
              nowIso
            )
            .run();
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                comment: {
                  id: commentId,
                  courseId,
                  itemType,
                  itemId,
                  parentCommentId: parentCommentId || undefined,
                  authorName,
                  authorRole,
                  authorEmail,
                  authorPhoto: authorPhoto || undefined,
                  body: commentBody,
                  createdAt: nowIso,
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'delete_comment') {
          const courseId = String(payload.courseId || '').trim();
          const commentId = String(payload.commentId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !/^[A-Za-z0-9_-]+$/.test(commentId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid comment reference.' }, 400, corsHeaders);
          }
          await ensureClassroomCommentsTable();
          await db
            .prepare(`DELETE FROM classroom_comments WHERE (id = ? OR parent_comment_id = ?) AND owner_email = ? AND course_id = ?`)
            .bind(commentId, commentId, userEmail, courseId)
            .run();
          return sanitizeJsonResponse({ ok: true, result: { deletedCommentId: commentId } }, 200, corsHeaders);
        }

        if (action === 'create_announcement') {
          const courseId = String(payload.courseId || '').trim();
          const text = String(payload.text || '').trim().slice(0, 3000);
          const mats = buildClassroomMaterials(payload);
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || (!text && mats.length === 0)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a class and write an announcement or attach an image.' }, 400, corsHeaders);
          }
          const annBody: Record<string, any> = {
            text: text || 'Shared an attachment',
            state: payload.state === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
          };
          if (mats.length > 0) annBody.materials = mats;
          const createRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements`,
            { method: 'POST', headers: authHeaders, body: JSON.stringify(annBody) }
          );
          const createData: any = await createRes.json().catch(() => ({}));
          if (!createRes.ok) {
            const scopeHint = checkScopeErr(createRes.status, createData);
            return sanitizeJsonResponse(
              { ok: false, error: scopeHint || parseApiError(createData, `Could not post announcement (HTTP ${createRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                announcement: {
                  id: String(createData.id || ''),
                  text: String(createData.text || text),
                  state: String(createData.state || 'PUBLISHED'),
                  creatorUserId: createData.creatorUserId ? String(createData.creatorUserId) : undefined,
                  creationTime: createData.creationTime ? String(createData.creationTime) : nowIso,
                  updateTime: String(createData.updateTime || nowIso),
                  alternateLink: createData.alternateLink ? String(createData.alternateLink) : undefined,
                  materials: Array.isArray(createData.materials) ? createData.materials : [],
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'delete_announcement') {
          const courseId = String(payload.courseId || '').trim();
          const announcementId = String(payload.announcementId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !/^[A-Za-z0-9_-]+$/.test(announcementId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid announcement reference.' }, 400, corsHeaders);
          }
          const delRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements/${encodeURIComponent(announcementId)}`,
            { method: 'DELETE', headers: authHeaders }
          );
          if (!delRes.ok) {
            const errData: any = await delRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(errData, `Could not delete announcement (HTTP ${delRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { deletedId: announcementId } }, 200, corsHeaders);
        }

        if (action === 'create_topic') {
          const courseId = String(payload.courseId || '').trim();
          const name = String(payload.name || '').trim().slice(0, 100);
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !name) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a topic name.' }, 400, corsHeaders);
          }
          const topRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/topics`,
            { method: 'POST', headers: authHeaders, body: JSON.stringify({ name }) }
          );
          const topData: any = await topRes.json().catch(() => ({}));
          if (!topRes.ok) {
            const scopeHint = checkScopeErr(topRes.status, topData);
            return sanitizeJsonResponse(
              { ok: false, error: scopeHint || parseApiError(topData, `Could not create topic (HTTP ${topRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            { ok: true, result: { topic: { topicId: String(topData.topicId || ''), name: String(topData.name || name) } } },
            200,
            corsHeaders
          );
        }

        if (action === 'create_coursework') {
          const courseId = String(payload.courseId || '').trim();
          const title = String(payload.title || '').trim().slice(0, 150);
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !title) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a title for this classwork item.' }, 400, corsHeaders);
          }
          const allowedTypes = new Set(['ASSIGNMENT', 'SHORT_ANSWER_QUESTION', 'MULTIPLE_CHOICE_QUESTION']);
          const workType = allowedTypes.has(String(payload.workType)) ? String(payload.workType) : 'ASSIGNMENT';
          const cwBody: Record<string, any> = {
            title,
            workType,
            state: payload.state === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
          };
          if (payload.description) cwBody.description = String(payload.description).trim().slice(0, 3000);
          if (payload.topicId) cwBody.topicId = String(payload.topicId).trim();
          if (payload.maxPoints !== undefined && payload.maxPoints !== '') {
            const pts = Number(payload.maxPoints);
            if (Number.isFinite(pts) && pts >= 0) cwBody.maxPoints = pts;
          }
          if (payload.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.dueDate))) {
            const [y, m, d] = String(payload.dueDate).split('-').map((n) => Number(n));
            cwBody.dueDate = { year: y, month: m, day: d };
            cwBody.dueTime = { hours: 23, minutes: 59 };
          }
          if (workType === 'MULTIPLE_CHOICE_QUESTION' && Array.isArray(payload.choices)) {
            const cleanChoices = payload.choices.map((c: any) => String(c || '').trim()).filter(Boolean).slice(0, 10);
            if (cleanChoices.length >= 2) {
              cwBody.multipleChoiceQuestion = { choices: cleanChoices };
            }
          }
          const cwMats = buildClassroomMaterials(payload);
          if (cwMats.length > 0) cwBody.materials = cwMats;

          const cwRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork`,
            { method: 'POST', headers: authHeaders, body: JSON.stringify(cwBody) }
          );
          const cwData: any = await cwRes.json().catch(() => ({}));
          if (!cwRes.ok) {
            const scopeHint = checkScopeErr(cwRes.status, cwData);
            return sanitizeJsonResponse(
              { ok: false, error: scopeHint || parseApiError(cwData, `Could not create classwork (HTTP ${cwRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                courseWork: {
                  id: String(cwData.id || ''),
                  title: String(cwData.title || title),
                  description: cwData.description ? String(cwData.description) : undefined,
                  workType: String(cwData.workType || workType),
                  state: String(cwData.state || 'PUBLISHED'),
                  maxPoints: cwData.maxPoints ?? undefined,
                  topicId: cwData.topicId ? String(cwData.topicId) : undefined,
                  dueDate: cwData.dueDate || undefined,
                  alternateLink: cwData.alternateLink ? String(cwData.alternateLink) : undefined,
                  materials: Array.isArray(cwData.materials) ? cwData.materials : [],
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'delete_coursework') {
          const courseId = String(payload.courseId || '').trim();
          const workId = String(payload.workId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !/^[A-Za-z0-9_-]+$/.test(workId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid classwork reference.' }, 400, corsHeaders);
          }
          const delRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(workId)}`,
            { method: 'DELETE', headers: authHeaders }
          );
          if (!delRes.ok) {
            const errData: any = await delRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(errData, `Could not delete classwork (HTTP ${delRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { deletedWorkId: workId } }, 200, corsHeaders);
        }

        if (action === 'create_material') {
          const courseId = String(payload.courseId || '').trim();
          const title = String(payload.title || '').trim().slice(0, 150);
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !title) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a title for this study material.' }, 400, corsHeaders);
          }
          const matBody: Record<string, any> = {
            title,
            state: 'PUBLISHED',
          };
          if (payload.description) matBody.description = String(payload.description).trim().slice(0, 3000);
          if (payload.topicId) matBody.topicId = String(payload.topicId).trim();
          const matMats = buildClassroomMaterials(payload);
          if (matMats.length > 0) matBody.materials = matMats;
          const matRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWorkMaterials`,
            { method: 'POST', headers: authHeaders, body: JSON.stringify(matBody) }
          );
          const matData: any = await matRes.json().catch(() => ({}));
          if (!matRes.ok) {
            const scopeHint = checkScopeErr(matRes.status, matData);
            return sanitizeJsonResponse(
              { ok: false, error: scopeHint || parseApiError(matData, `Could not publish study material (HTTP ${matRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                material: {
                  id: String(matData.id || ''),
                  title: String(matData.title || title),
                  description: matData.description ? String(matData.description) : undefined,
                  topicId: matData.topicId ? String(matData.topicId) : undefined,
                  alternateLink: matData.alternateLink ? String(matData.alternateLink) : undefined,
                  materials: Array.isArray(matData.materials) ? matData.materials : [],
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'delete_material') {
          const courseId = String(payload.courseId || '').trim();
          const materialId = String(payload.materialId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !/^[A-Za-z0-9_-]+$/.test(materialId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid material reference.' }, 400, corsHeaders);
          }
          const delRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWorkMaterials/${encodeURIComponent(materialId)}`,
            { method: 'DELETE', headers: authHeaders }
          );
          if (!delRes.ok) {
            const errData: any = await delRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(errData, `Could not delete material (HTTP ${delRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { deletedMaterialId: materialId } }, 200, corsHeaders);
        }

        if (action === 'invite_person') {
          const courseId = String(payload.courseId || '').trim();
          const email = String(payload.email || '').trim().toLowerCase();
          const role = payload.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a valid Google email address.' }, 400, corsHeaders);
          }
          const invRes = await fetch('https://classroom.googleapis.com/v1/invitations', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ userId: email, courseId, role }),
          });
          const invData: any = await invRes.json().catch(() => ({}));
          if (!invRes.ok) {
            const scopeHint = checkScopeErr(invRes.status, invData);
            return sanitizeJsonResponse(
              { ok: false, error: scopeHint || parseApiError(invData, `Could not send invitation (HTTP ${invRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                invitation: {
                  id: String(invData.id || ''),
                  userId: String(invData.userId || email),
                  courseId: String(invData.courseId || courseId),
                  role: String(invData.role || role),
                },
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'remove_person') {
          const courseId = String(payload.courseId || '').trim();
          const userId = String(payload.userId || '').trim();
          const role = payload.role === 'TEACHER' ? 'teachers' : 'students';
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !userId) {
            return sanitizeJsonResponse({ ok: false, error: 'Missing person or class reference.' }, 400, corsHeaders);
          }
          const delRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/${role}/${encodeURIComponent(userId)}`,
            { method: 'DELETE', headers: authHeaders }
          );
          if (!delRes.ok) {
            const errData: any = await delRes.json().catch(() => ({}));
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(errData, `Could not remove person from class (HTTP ${delRes.status}).`) },
              400,
              corsHeaders
            );
          }
          return sanitizeJsonResponse({ ok: true, result: { removedUserId: userId, role } }, 200, corsHeaders);
        }

        if (action === 'submissions') {
          const courseId = String(payload.courseId || '').trim();
          const courseWorkId = String(payload.courseWorkId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId) || !/^[A-Za-z0-9_-]+$/.test(courseWorkId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid assignment to load submissions.' }, 400, corsHeaders);
          }
          const subRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions?pageSize=100`,
            { headers: authHeaders }
          );
          const subData: any = await subRes.json().catch(() => ({}));
          if (!subRes.ok) {
            return sanitizeJsonResponse(
              { ok: false, error: parseApiError(subData, `Could not load student submissions (HTTP ${subRes.status}).`) },
              400,
              corsHeaders
            );
          }
          const submissions = (subData?.studentSubmissions || []).map((s: any) => ({
            id: String(s.id || ''),
            userId: String(s.userId || ''),
            state: String(s.state || 'NEW'),
            late: Boolean(s.late),
            draftGrade: s.draftGrade !== undefined ? Number(s.draftGrade) : undefined,
            assignedGrade: s.assignedGrade !== undefined ? Number(s.assignedGrade) : undefined,
            alternateLink: s.alternateLink ? String(s.alternateLink) : undefined,
            shortAnswer: s.shortAnswerSubmission?.answer ? String(s.shortAnswerSubmission.answer) : undefined,
            choiceAnswer: s.multipleChoiceSubmission?.answer ? String(s.multipleChoiceSubmission.answer) : undefined,
            attachments: Array.isArray(s.assignmentSubmission?.attachments) ? s.assignmentSubmission.attachments : [],
          }));
          return sanitizeJsonResponse({ ok: true, result: { courseWorkId, submissions } }, 200, corsHeaders);
        }

        if (action === 'grade_submission') {
          const courseId = String(payload.courseId || '').trim();
          const courseWorkId = String(payload.courseWorkId || '').trim();
          const submissionId = String(payload.submissionId || '').trim();
          if (
            !/^[A-Za-z0-9_-]+$/.test(courseId) ||
            !/^[A-Za-z0-9_-]+$/.test(courseWorkId) ||
            !/^[A-Za-z0-9_-]+$/.test(submissionId)
          ) {
            return sanitizeJsonResponse({ ok: false, error: 'Invalid submission reference.' }, 400, corsHeaders);
          }
          const gradeNum = Number(payload.grade);
          if (!Number.isFinite(gradeNum) || gradeNum < 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Enter a valid numeric grade (0 or higher).' }, 400, corsHeaders);
          }
          const returnToStudent = Boolean(payload.returnToStudent);
          const patchRes = await fetch(
            `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions/${encodeURIComponent(submissionId)}?updateMask=draftGrade,assignedGrade`,
            {
              method: 'PATCH',
              headers: authHeaders,
              body: JSON.stringify({
                draftGrade: gradeNum,
                assignedGrade: gradeNum,
              }),
            }
          );
          const patchData: any = await patchRes.json().catch(() => ({}));
          if (!patchRes.ok) {
            const scopeHint = checkScopeErr(patchRes.status, patchData);
            return sanitizeJsonResponse(
              { ok: false, error: scopeHint || parseApiError(patchData, `Could not save grade (HTTP ${patchRes.status}).`) },
              400,
              corsHeaders
            );
          }
          let finalState = String(patchData.state || 'CREATED');
          if (returnToStudent) {
            const retRes = await fetch(
              `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork/${encodeURIComponent(courseWorkId)}/studentSubmissions/${encodeURIComponent(submissionId)}:return`,
              { method: 'POST', headers: authHeaders, body: '{}' }
            );
            if (retRes.ok) finalState = 'RETURNED';
          }
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                submissionId,
                draftGrade: gradeNum,
                assignedGrade: gradeNum,
                state: finalState,
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'course_details') {
          const courseId = String(payload.courseId || '').trim();
          if (!/^[A-Za-z0-9_-]+$/.test(courseId)) {
            return sanitizeJsonResponse({ ok: false, error: 'Select a valid Google Classroom course.' }, 400, corsHeaders);
          }
          const [studentsRes, teachersRes, workRes, matRes, topicsRes, annRes, invRes] = await Promise.all([
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/students?pageSize=100`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/teachers?pageSize=50`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=50`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWorkMaterials?pageSize=50`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/topics?pageSize=50`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements?pageSize=30`, {
              headers: authHeaders,
            }),
            fetch(`https://classroom.googleapis.com/v1/invitations?courseId=${encodeURIComponent(courseId)}&pageSize=30`, {
              headers: authHeaders,
            }),
          ]);
          const [studentsData, teachersData, workData, matData, topicsData, annData, invData]: any[] = await Promise.all([
            studentsRes.json().catch(() => ({})),
            teachersRes.json().catch(() => ({})),
            workRes.json().catch(() => ({})),
            matRes.json().catch(() => ({})),
            topicsRes.json().catch(() => ({})),
            annRes.json().catch(() => ({})),
            invRes.json().catch(() => ({})),
          ]);
          const scopeWarning =
            studentsRes.status === 403 || workRes.status === 403 || annRes.status === 403
              ? 'Reconnect Google Classroom once to grant full Stream, Classwork, People & Grading permissions.'
              : undefined;
          const students = studentsRes.ok
            ? (studentsData?.students || []).map((s: any) => ({
                userId: String(s.userId || ''),
                fullName: String(s.profile?.name?.fullName || 'Student'),
                emailAddress: String(s.profile?.emailAddress || ''),
                photoUrl: s.profile?.photoUrl ? String(s.profile.photoUrl) : undefined,
              }))
            : [];
          const teachers = teachersRes.ok
            ? (teachersData?.teachers || []).map((t: any) => ({
                userId: String(t.userId || ''),
                fullName: String(t.profile?.name?.fullName || 'Teacher'),
                emailAddress: String(t.profile?.emailAddress || ''),
                photoUrl: t.profile?.photoUrl ? String(t.profile.photoUrl) : undefined,
              }))
            : [];
          const courseWork = workRes.ok
            ? (workData?.courseWork || []).map((w: any) => ({
                id: String(w.id || ''),
                title: String(w.title || ''),
                description: w.description ? String(w.description) : undefined,
                workType: String(w.workType || 'ASSIGNMENT'),
                state: String(w.state || ''),
                maxPoints: w.maxPoints ?? undefined,
                topicId: w.topicId ? String(w.topicId) : undefined,
                dueDate: w.dueDate || undefined,
                alternateLink: w.alternateLink ? String(w.alternateLink) : undefined,
                materials: Array.isArray(w.materials) ? w.materials : [],
              }))
            : [];
          const materials = matRes.ok
            ? (matData?.courseWorkMaterial || []).map((m: any) => ({
                id: String(m.id || ''),
                title: String(m.title || ''),
                description: m.description ? String(m.description) : undefined,
                state: String(m.state || ''),
                topicId: m.topicId ? String(m.topicId) : undefined,
                alternateLink: m.alternateLink ? String(m.alternateLink) : undefined,
                materials: Array.isArray(m.materials) ? m.materials : [],
              }))
            : [];
          const topics = topicsRes.ok
            ? (topicsData?.topic || []).map((t: any) => ({
                topicId: String(t.topicId || ''),
                name: String(t.name || ''),
              }))
            : [];
          const announcements = annRes.ok
            ? (annData?.announcements || []).map((a: any) => ({
                id: String(a.id || ''),
                text: String(a.text || ''),
                state: String(a.state || 'PUBLISHED'),
                creatorUserId: a.creatorUserId ? String(a.creatorUserId) : undefined,
                creationTime: a.creationTime ? String(a.creationTime) : undefined,
                updateTime: String(a.updateTime || ''),
                alternateLink: a.alternateLink ? String(a.alternateLink) : undefined,
                materials: Array.isArray(a.materials) ? a.materials : [],
              }))
            : [];
          const invitations = invRes.ok
            ? (invData?.invitations || []).map((inv: any) => ({
                id: String(inv.id || ''),
                userId: String(inv.userId || ''),
                role: String(inv.role || 'STUDENT'),
              }))
            : [];
          await ensureClassroomCommentsTable();
          const commentsRes: any = db
            ? await db
                .prepare(
                  `SELECT id, course_id, item_type, item_id, parent_comment_id, author_name, author_role, author_email, author_photo, body, created_at
                   FROM classroom_comments
                   WHERE owner_email = ? AND course_id = ?
                   ORDER BY created_at ASC
                   LIMIT 300`
                )
                .bind(userEmail, courseId)
                .all()
                .catch(() => ({ results: [] }))
            : { results: [] };
          const comments = (Array.isArray(commentsRes?.results) ? commentsRes.results : []).map((cm: any) => ({
            id: String(cm.id || ''),
            courseId: String(cm.course_id || courseId),
            itemType: String(cm.item_type || 'announcement'),
            itemId: String(cm.item_id || ''),
            parentCommentId: cm.parent_comment_id ? String(cm.parent_comment_id) : undefined,
            authorName: String(cm.author_name || 'Member'),
            authorRole: String(cm.author_role || 'TEACHER'),
            authorEmail: cm.author_email ? String(cm.author_email) : undefined,
            authorPhoto: cm.author_photo ? String(cm.author_photo) : undefined,
            body: String(cm.body || ''),
            createdAt: String(cm.created_at || ''),
          }));
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                courseId,
                students,
                teachers,
                courseWork,
                materials,
                topics,
                announcements,
                invitations,
                comments,
                scopeWarning,
              },
            },
            200,
            corsHeaders
          );
        }

        const [res, myInvRes] = await Promise.all([
          fetch('https://classroom.googleapis.com/v1/courses?pageSize=40', { headers: authHeaders }),
          fetch('https://classroom.googleapis.com/v1/invitations?userId=me&pageSize=20', { headers: authHeaders }),
        ]);
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return sanitizeJsonResponse({ ok: false, error: parseApiError(data, `Classroom lookup failed (HTTP ${res.status}).`) }, 400, corsHeaders);
        }
        const myInvData: any = myInvRes.ok ? await myInvRes.json().catch(() => ({})) : {};
        const pendingInvitations = (myInvData?.invitations || []).map((inv: any) => ({
          id: String(inv.id || ''),
          courseId: String(inv.courseId || ''),
          role: String(inv.role || 'STUDENT'),
        }));
        const courses = (data?.courses || []).map((c: any) => ({
          id: String(c.id || ''),
          name: String(c.name || ''),
          section: c.section || '',
          room: c.room || '',
          descriptionHeading: c.descriptionHeading || '',
          description: c.description || '',
          courseState: String(c.courseState || ''),
          enrollmentCode: c.enrollmentCode || '',
          alternateLink: c.alternateLink || '',
          updateTime: c.updateTime || '',
        }));
        const summary = { courses, pendingInvitations };
        await persistSummary(summary);
        return sanitizeJsonResponse({ ok: true, result: summary }, 200, corsHeaders);
      }

      // --- GOOGLE SHEETS (Non-sensitive drive.file scope + Google Picker for existing files) ---
      if (serviceId === 'google-sheets') {
        const cleanTabName = (raw: unknown, fallback = 'Briivu Export') =>
          String(raw || fallback)
            .replace(/[\[\]*?/\\:']/g, ' ')
            .trim()
            .slice(0, 60) || fallback;

        const extractSpreadsheetId = (raw: unknown): string => {
          const s = String(raw || '').trim();
          if (!s) return '';
          const urlMatch = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/i);
          if (urlMatch?.[1]) return urlMatch[1];
          const driveIdMatch = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/i);
          if (driveIdMatch?.[1]) return driveIdMatch[1];
          return s.replace(/\s+/g, '');
        };

        const needsPickerAccessResponse = (status: number, data: any, fallback: string) => {
          const isAccessErr = status === 403 || status === 404;
          if (isAccessErr) {
            return sanitizeJsonResponse(
              {
                ok: false,
                needsPickerGrant: true,
                error:
                  'Briivu only accesses spreadsheets created here or selected via Google Picker. Click "Choose from Google Drive" to grant access to this spreadsheet.',
              },
              status === 404 ? 404 : 403,
              corsHeaders
            );
          }
          return sanitizeJsonResponse(
            { ok: false, error: parseApiError(data, fallback) },
            400,
            corsHeaders
          );
        };

        if (action === 'picker_token') {
          if (!accessToken) {
            return sanitizeJsonResponse(
              {
                ok: false,
                needsSheetsReauth: true,
                error: 'Connect Google Sheets first to choose a spreadsheet from Google Drive.',
              },
              401,
              corsHeaders
            );
          }
          const grantedScopes = Array.isArray(sec.grantedScopes) ? sec.grantedScopes : [];
          if (
            grantedScopes.length > 0 &&
            !grantedScopes.includes('https://www.googleapis.com/auth/drive.file')
          ) {
            return sanitizeJsonResponse(
              {
                ok: false,
                needsSheetsReauth: true,
                error: 'Please reconnect Google Sheets to grant Google Drive file selection access (drive.file).',
              },
              403,
              corsHeaders
            );
          }
          const clientId = getGoogleClientId(env);
          const appId = /^\d+-/.test(clientId) ? clientId.split('-')[0] : undefined;
          const developerKey = String(env.GOOGLE_PICKER_API_KEY || '').trim() || undefined;
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                accessToken,
                appId,
                developerKey,
              },
            },
            200,
            corsHeaders
          );
        }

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
          const sheetId = extractSpreadsheetId(payload.spreadsheetId || cfg.spreadsheetId || '');
          const tabName = cleanTabName(payload.sheetName, 'Briivu Export');
          const mode = payload.mode === 'append' ? 'append' : 'replace';
          const rows = Array.isArray(payload.rows) ? payload.rows.slice(0, 1500) : [];
          if (!sheetId) {
            return sanitizeJsonResponse({ ok: false, error: 'Create a new Google Sheet or choose an existing spreadsheet from Google Drive first.' }, 400, corsHeaders);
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
            return needsPickerAccessResponse(metaRes.status, metaData, `Could not access Google Sheet (HTTP ${metaRes.status}).`);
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
              return needsPickerAccessResponse(appRes.status, appData, `Could not append rows (HTTP ${appRes.status}).`);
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
              return needsPickerAccessResponse(putRes.status, putData, `Could not write rows (HTTP ${putRes.status}).`);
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

        const sheetId = extractSpreadsheetId(payload.spreadsheetId || cfg.spreadsheetId || '');
        if (!sheetId) {
          return sanitizeJsonResponse({ ok: false, error: 'Create a new Google Sheet or choose an existing spreadsheet from Google Drive.' }, 400, corsHeaders);
        }
        const res = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
          { headers: authHeaders }
        );
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          return needsPickerAccessResponse(res.status, data, `Could not read Google Sheet (HTTP ${res.status}).`);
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
        const preFoldAttachments = (atts: any[]) =>
          atts
            .filter((a) => a && a.filename && a.contentBase64)
            .map((a) => ({
              filename: String(a.filename),
              mimeType: String(a.mimeType || (a.contentId ? 'image/jpeg' : 'application/octet-stream')),
              contentId: a.contentId ? String(a.contentId) : undefined,
              contentBase64: foldBase64(
                String(a.contentBase64).replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '')
              ),
              preFolded: true,
            }));

        const scheduleBackgroundTask = async (work: Promise<unknown>) => {
          if (ctx?.waitUntil) {
            ctx.waitUntil(work.catch((err) => console.warn('Background Gmail D1 write note:', err)));
          } else {
            await work.catch((err) => console.warn('Gmail D1 write note:', err));
          }
        };

        let latestAccessToken = accessToken;
        let refreshInFlight: Promise<string> | null = null;
        const getRefreshedAccessToken = async (): Promise<string> => {
          if (!row) return latestAccessToken;
          if (!refreshInFlight) {
            refreshInFlight = refreshGoogleAccessTokenIfNeeded(db, row, env, true)
              .then((refreshed) => {
                const tok = String(refreshed?.accessToken || '').trim();
                if (tok) latestAccessToken = tok;
                return latestAccessToken;
              })
              .finally(() => {
                refreshInFlight = null;
              });
          }
          return refreshInFlight;
        };

        const sendRawMimeWithAuth = async (rawEncoded: string, timeoutMs: number): Promise<{ res: Response; data: any }> => {
          const doSend = (token: string) =>
            fetchWithTimeout(
              'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${token}`,
                  Accept: 'application/json',
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ raw: rawEncoded }),
              },
              timeoutMs
            );

          const initialToken = latestAccessToken;
          let res = await doSend(initialToken);
          if (res.status === 401 && row) {
            const freshToken = await getRefreshedAccessToken();
            if (freshToken && freshToken !== initialToken) {
              res = await doSend(freshToken);
            }
          }
          const data: any = await res.json().catch(() => ({}));
          return { res, data };
        };

        if (action === 'list_unsubscribes') {
          const queryUnsubs = () =>
            db
              .prepare(
                `SELECT subscriber_email, newsletter_id, newsletter_name, unsubscribed_at
                 FROM newsletter_unsubscribes
                 WHERE owner_email = ? AND status = 'unsubscribed'
                 ORDER BY unsubscribed_at DESC`
              )
              .bind(userEmail.toLowerCase())
              .all();
          let res: any;
          try {
            res = await queryUnsubs();
          } catch {
            await ensureNewsletterUnsubTableOnce(db);
            res = await queryUnsubs();
          }
          const rows = Array.isArray(res?.results) ? res.results : [];
          return sanitizeJsonResponse(
            {
              ok: true,
              result: {
                unsubscribes: rows.map((r: any) => ({
                  email: String(r.subscriber_email || '').trim().toLowerCase(),
                  newsletterId: r.newsletter_id ? String(r.newsletter_id) : undefined,
                  newsletterName: r.newsletter_name ? String(r.newsletter_name) : undefined,
                  unsubscribedAt: String(r.unsubscribed_at || ''),
                })),
              },
            },
            200,
            corsHeaders
          );
        }

        if (action === 'send_bulk') {
          const rawRecipients: Array<any> = Array.isArray(payload.recipients) ? payload.recipients : [];
          const seen = new Set<string>();
          const recipients: Array<{ email: string; name?: string }> = [];
          for (const r of rawRecipients) {
            const email = String(typeof r === 'string' ? r : r?.email || '').trim().toLowerCase();
            if (!emailRegex.test(email) || seen.has(email)) continue;
            seen.add(email);
            const rawName =
              typeof r === 'object' ? String(r?.firstName || r?.name || r?.fullName || '').trim() : '';
            recipients.push({ email, name: rawName || undefined });
          }
          if (recipients.length === 0) {
            return sanitizeJsonResponse({ ok: false, error: 'Add at least one valid recipient email address.' }, 400, corsHeaders);
          }
          const batch = recipients.slice(0, 50);
          const preparedAttachments = preFoldAttachments(rawAttachments);
          const subjectTpl = String(payload.subject || 'Update from Briivu').trim();
          const textTpl = String(
            payload.body || 'Sent from Briivu using your connected Gmail account.'
          ).trim();
          const htmlTpl = payload.htmlBody ? String(payload.htmlBody) : undefined;
          const replyTo = payload.replyTo ? String(payload.replyTo).trim() : undefined;
          const supportsUnsubscribe = ['newsletter', 'bulk', 'product'].includes(
            String(payload.campaignType || '').trim().toLowerCase()
          );
          const newsletterId = payload.newsletterId ? String(payload.newsletterId).slice(0, 120) : null;
          const newsletterName = payload.newsletterName ? String(payload.newsletterName).slice(0, 160) : null;
          const ownerEmailLower = userEmail.toLowerCase();
          const unsubOrigin =
            normalizeGoogleWorkerOrigin(env.APP_URL) ||
            normalizeGoogleWorkerOrigin(url.origin) ||
            DEFAULT_WORKER_ORIGIN;

          const existingTokenByEmail = new Map<string, { token: string; status: string }>();
          if (supportsUnsubscribe && db) {
            try {
              const batchEmails = batch.map((r) => r.email);
              const placeholders = batchEmails.map(() => '?').join(', ');
              const runLookup = async () => {
                const sql = `SELECT token, subscriber_email, status
                             FROM newsletter_unsubscribes
                             WHERE owner_email = ? AND subscriber_email IN (${placeholders})`;
                try {
                  return await db.prepare(sql).bind(ownerEmailLower, ...batchEmails).all();
                } catch (err: any) {
                  if (String(err?.message || '').toLowerCase().includes('no such table')) {
                    await ensureNewsletterUnsubTableOnce(db);
                    return await db.prepare(sql).bind(ownerEmailLower, ...batchEmails).all();
                  }
                  throw err;
                }
              };
              const unsubRowsRes: any = await Promise.race([
                runLookup(),
                new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
              ]);
              for (const rowItem of Array.isArray(unsubRowsRes?.results) ? unsubRowsRes.results : []) {
                const e = String(rowItem.subscriber_email || '').trim().toLowerCase();
                if (e) {
                  existingTokenByEmail.set(e, {
                    token: String(rowItem.token || ''),
                    status: String(rowItem.status || 'active'),
                  });
                }
              }
            } catch (unsubErr) {
              console.warn('Unsubscribe lookup skipped:', unsubErr);
            }
          }

          const sentEmails: string[] = [];
          const skippedUnsubscribed: string[] = [];
          const failed: Array<{ email: string; error: string }> = [];
          const pendingUnsubWrites: Array<{
            kind: 'insert' | 'update';
            token: string;
            email: string;
          }> = [];
          const honorifics = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'prof', 'rev', 'hon', 'sir', 'madam']);
          const extractFirstNameServer = (raw?: string): string => {
            const cleaned = String(raw || '').replace(/^["'\s,]+|["'\s,]+$/g, '').trim();
            if (!cleaned || cleaned.includes('@')) return '';
            const parts = cleaned.split(/\s+/).filter(Boolean);
            if (parts.length === 0) return '';
            let chosen = parts[0];
            if (honorifics.has(chosen.replace(/\.+$/, '').toLowerCase()) && parts.length > 1) {
              chosen = parts[1];
            }
            chosen = chosen.replace(/^[^a-zA-Z0-9\u00C0-\u024F]+|[^a-zA-Z0-9\u00C0-\u024F'-]+$/g, '');
            if (!chosen) return '';
            if (chosen === chosen.toLowerCase() || chosen === chosen.toUpperCase()) {
              return chosen.charAt(0).toUpperCase() + chosen.slice(1).toLowerCase();
            }
            return chosen;
          };
          const applyTokens = (tpl: string, name?: string, unsubUrl?: string) => {
            const firstName = extractFirstNameServer(name) || 'there';
            let out = tpl.replace(/\{name\}/gi, firstName);
            if (unsubUrl) {
              out = out.replace(/\{\{UNSUBSCRIBE_URL\}\}/g, unsubUrl);
            }
            return out;
          };

          const SEND_CONCURRENCY = 6;
          for (let i = 0; i < batch.length; i += SEND_CONCURRENCY) {
            const wave = batch.slice(i, i + SEND_CONCURRENCY);
            await Promise.all(
              wave.map(async (rec) => {
                try {
                  let recUnsubUrl: string | undefined;
                  let newTokenToInsert: string | null = null;
                  let existingTokenToUpdate: string | null = null;
                  if (supportsUnsubscribe) {
                    const existing = existingTokenByEmail.get(rec.email);
                    if (existing?.status === 'unsubscribed') {
                      skippedUnsubscribed.push(rec.email);
                      return;
                    }
                    let tok = existing?.token || '';
                    if (!tok) {
                      tok = generateSecureToken(24);
                      newTokenToInsert = tok;
                      existingTokenByEmail.set(rec.email, { token: tok, status: 'active' });
                    } else if (newsletterId || newsletterName) {
                      existingTokenToUpdate = tok;
                    }
                    recUnsubUrl = `${unsubOrigin}/api/integrations/newsletter/unsubscribe?token=${encodeURIComponent(tok)}`;
                  }

                  const mime = buildMimeMessage({
                    to: rec.email,
                    subject: applyTokens(subjectTpl, rec.name),
                    textBody: applyTokens(textTpl, rec.name, recUnsubUrl),
                    htmlBody: htmlTpl ? applyTokens(htmlTpl, rec.name, recUnsubUrl) : undefined,
                    replyTo,
                    listUnsubscribeUrl: recUnsubUrl,
                    attachments: preparedAttachments,
                  });
                  const { res, data } = await sendRawMimeWithAuth(encodeBase64UrlStr(mime), 15000);
                  if (!res.ok) {
                    failed.push({
                      email: rec.email,
                      error: parseApiError(data, `HTTP ${res.status}`),
                    });
                  } else {
                    sentEmails.push(rec.email);
                    if (db && newTokenToInsert) {
                      pendingUnsubWrites.push({ kind: 'insert', token: newTokenToInsert, email: rec.email });
                    } else if (db && existingTokenToUpdate && newsletterId) {
                      pendingUnsubWrites.push({ kind: 'update', token: existingTokenToUpdate, email: rec.email });
                    }
                  }
                } catch (err: any) {
                  const isTimeout = err?.name === 'AbortError';
                  failed.push({
                    email: rec.email,
                    error: isTimeout
                      ? 'Gmail request timed out. Please retry.'
                      : String(err?.message || 'Network error'),
                  });
                }
              })
            );
          }

          const summary = {
            sentCount: sentEmails.length,
            failedCount: failed.length,
            sentEmails,
            failed,
            skippedUnsubscribed,
            lastSentTo: sentEmails[sentEmails.length - 1] || '',
            sentAt: nowIso,
          };

          if ((pendingUnsubWrites.length > 0 || sentEmails.length > 0) && db) {
            const flushPostSendWrites = async () => {
              if (pendingUnsubWrites.length > 0) {
                const buildStmts = () =>
                  pendingUnsubWrites.map((item) =>
                    item.kind === 'insert'
                      ? db
                          .prepare(
                            `INSERT OR IGNORE INTO newsletter_unsubscribes
                             (token, owner_email, subscriber_email, newsletter_id, newsletter_name, status, created_at)
                             VALUES (?, ?, ?, ?, ?, 'active', ?)`
                          )
                          .bind(item.token, ownerEmailLower, item.email, newsletterId, newsletterName, nowIso)
                      : db
                          .prepare(
                            `UPDATE newsletter_unsubscribes
                             SET newsletter_id = COALESCE(?, newsletter_id),
                                 newsletter_name = COALESCE(?, newsletter_name)
                             WHERE token = ?`
                          )
                          .bind(newsletterId, newsletterName, item.token)
                  );
                const runBatch = async () => {
                  const stmts = buildStmts();
                  if (typeof db.batch === 'function') {
                    await db.batch(stmts);
                  } else {
                    await Promise.all(stmts.map((s: any) => s.run()));
                  }
                };
                try {
                  await runBatch();
                } catch (writeErr: any) {
                  if (String(writeErr?.message || '').toLowerCase().includes('no such table')) {
                    await ensureNewsletterUnsubTableOnce(db);
                    await runBatch().catch(() => {});
                  } else {
                    console.warn('Unsubscribe token persist note:', writeErr);
                  }
                }
              }
              if (sentEmails.length > 0) {
                await persistSummary({
                  lastSentTo: summary.lastSentTo,
                  lastBulkCount: sentEmails.length,
                  sentAt: nowIso,
                });
              }
            };
            await scheduleBackgroundTask(flushPostSendWrites());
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
            sentEmails.length > 0 || skippedUnsubscribed.length > 0 ? 200 : 400,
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
          let res: Response;
          let data: any;
          try {
            const sent = await sendRawMimeWithAuth(encodeBase64UrlStr(rawMime), 20000);
            res = sent.res;
            data = sent.data;
          } catch (err: any) {
            const isTimeout = err?.name === 'AbortError';
            return sanitizeJsonResponse(
              {
                ok: false,
                error: isTimeout
                  ? 'Gmail took too long to respond. Wait a moment and check Sent mail before retrying.'
                  : String(err?.message || 'Could not reach Gmail to send this message.'),
              },
              isTimeout ? 504 : 502,
              corsHeaders
            );
          }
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
          await scheduleBackgroundTask(persistSummary(summary));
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
      const isTimeout = err?.name === 'AbortError';
      return sanitizeJsonResponse(
        {
          ok: false,
          error: isTimeout
            ? 'Google API request timed out. Please try again.'
            : String(err?.message || 'Google API request failed.'),
        },
        isTimeout ? 504 : 502,
        corsHeaders
      );
    }
  }

  return sanitizeJsonResponse({ ok: false, error: 'Google integration endpoint not found.' }, 404, corsHeaders);
}
