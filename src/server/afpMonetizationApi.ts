import type {
  AfpAccountEventRecord,
  AfpAdminDashboard,
  AfpCreatorDashboard,
  AfpEarningsReportRow,
  AfpOnboardingStatus,
  AfpPlatformStatus,
  AfpPublicAdConfig,
  AfpPublisherAccount,
  AfpSiteRecord,
  AfpSiteReviewState,
  AfpSiteSetupKit,
  AfpSiteType,
} from '../types';

export interface AfpEnv {
  APP_URL?: string;
  ADMIN_SECRET?: string;
  AFP_APPROVED?: string;
  AFP_PLATFORM_ID?: string;
  AFP_HOST_PUBLISHER_ID?: string;
  AFP_SERVICE_ACCOUNT_JSON?: string;
  AFP_CREATOR_SHARE_PERCENT?: string;
  AFP_PLATFORM_SHARE_PERCENT?: string;
}

export interface AfpRouteContext {
  request: Request;
  url: URL;
  env: AfpEnv;
  db: any;
  corsHeaders: Record<string, string>;
  resolveAuthenticatedSession: (request: Request, db: any, ctx?: any) => Promise<any>;
  isAdminLifetimeEmail: (email?: string | null) => boolean;
  verifyAdminSecretRequest: (request: Request, env: any) => { ok: boolean; status: number; error?: string };
  ctx?: any;
}

const AFP_BASE = 'https://adsenseplatform.googleapis.com/v1';
const ADSENSE_V2_BASE = 'https://adsense.googleapis.com/v2';
const AFP_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/adsenseplatform',
  'https://www.googleapis.com/auth/adsense.readonly',
].join(' ');
const GOOGLE_ADS_TXT_CERT_ID = 'f08c47fec0942fa0';

let afpTokenCache: { token: string; expiresAt: number } | null = null;
let afpTablesReady = false;

function jsonRes(body: unknown, status: number, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  // Neutralize spreadsheet formula injection characters
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function encodeBase64UrlBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeBase64UrlJson(obj: unknown): string {
  return encodeBase64UrlBytes(new TextEncoder().encode(JSON.stringify(obj)));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function normalizePlatformParent(raw?: string): string {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (v.startsWith('platforms/')) return v;
  return `platforms/${v}`;
}

function normalizeHostPublisherId(raw?: string): string {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (/^ca-host-pub-\d{10,20}$/.test(v)) return v;
  if (/^host-pub-\d{10,20}$/.test(v)) return `ca-${v}`;
  if (/^pub-\d{10,20}$/.test(v)) return `ca-host-${v}`;
  return '';
}

function normalizeCreatorPublisherId(raw?: string): string {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (/^ca-pub-\d{10,20}$/.test(v)) return v;
  if (/^pub-\d{10,20}$/.test(v)) return `ca-${v}`;
  if (/^\d{10,20}$/.test(v)) return `ca-pub-${v}`;
  return '';
}

function extractBarePubId(caPubOrPub?: string): string {
  const m = String(caPubOrPub || '').match(/pub-\d{10,20}/);
  return m ? m[0] : '';
}

function maskPublisherHint(id?: string): string | undefined {
  if (!id) return undefined;
  if (id.length <= 14) return id;
  return `${id.slice(0, 14)}...${id.slice(-4)}`;
}

function parseSharePercentages(env: AfpEnv): { creator: number; platform: number } {
  const rawCreator = Number(env.AFP_CREATOR_SHARE_PERCENT);
  const rawPlatform = Number(env.AFP_PLATFORM_SHARE_PERCENT);
  const creator =
    Number.isFinite(rawCreator) && rawCreator > 0 && rawCreator < 100 ? rawCreator : 70;
  const platform =
    Number.isFinite(rawPlatform) && rawPlatform > 0 && rawPlatform < 100
      ? rawPlatform
      : Number((100 - creator).toFixed(2));
  if (Math.abs(creator + platform - 100) > 0.01) {
    return { creator: 70, platform: 30 };
  }
  return { creator, platform };
}

function parseServiceAccount(raw?: string): { clientEmail: string; privateKey: string } | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    const clientEmail = String(parsed?.client_email || '').trim();
    const privateKey = String(parsed?.private_key || '').trim();
    if (!clientEmail || !privateKey || !privateKey.includes('PRIVATE KEY')) return null;
    return { clientEmail, privateKey };
  } catch {
    return null;
  }
}

export function normalizeSiteDomain(raw?: string): string {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (/^(javascript|data|vbscript|file):/i.test(s)) return '';
  s = s.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].trim();
  s = s.replace(/:\d+$/, '');
  if (!s || s.length > 253) return '';
  if (
    s === 'localhost' ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s)
  ) {
    return '';
  }
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(s)) {
    return '';
  }
  return s;
}

export function getAfpPlatformStatus(env: AfpEnv, originUrl?: string): AfpPlatformStatus {
  const shares = parseSharePercentages(env);
  const platformParent = normalizePlatformParent(env.AFP_PLATFORM_ID);
  const hostPubId = normalizeHostPublisherId(env.AFP_HOST_PUBLISHER_ID);
  const sa = parseServiceAccount(env.AFP_SERVICE_ACCOUNT_JSON);
  const approvedFlag = String(env.AFP_APPROVED || '').trim().toLowerCase() === 'true';

  const hasPlatformId = Boolean(platformParent);
  const hasHostPublisherId = Boolean(hostPubId);
  const hasServiceAccount = Boolean(sa);
  const configured = hasPlatformId && hasHostPublisherId && hasServiceAccount;
  const liveAdsEnabled = approvedFlag && configured;

  const baseOrigin = String(env.APP_URL || originUrl || 'https://brivu.shapesmm7.workers.dev')
    .trim()
    .replace(/\/+$/, '');
  const adsTxtUrl = `${baseOrigin}/ads.txt`;

  let statusCode: AfpPlatformStatus['statusCode'] = 'pending_google_approval';
  let statusLabel = 'Disabled — Pending Google AFP Approval';
  if (approvedFlag && !configured) {
    statusCode = 'missing_configuration';
    statusLabel = 'Paused — AFP Credentials Incomplete';
  } else if (liveAdsEnabled) {
    statusCode = 'active';
    statusLabel = 'Active — AFP Transparent Enabled';
  }

  return {
    approved: approvedFlag,
    configured,
    liveAdsEnabled,
    statusCode,
    statusLabel,
    creatorSharePercent: shares.creator,
    platformSharePercent: shares.platform,
    hasPlatformId,
    hasHostPublisherId,
    hasServiceAccount,
    hostPublisherIdHint: maskPublisherHint(hostPubId),
    adsTxtUrl,
    checklist: [
      {
        key: 'google_approval',
        label: 'Google AFP Transparent Approval',
        ready: approvedFlag,
        detail: approvedFlag
          ? 'Approved flag enabled (AFP_APPROVED=true).'
          : 'Waiting for Google AdSense for Platforms agreement & approval. Keep AFP_APPROVED disabled until approved.',
      },
      {
        key: 'platform_id',
        label: 'AFP Platform Resource ID (AFP_PLATFORM_ID)',
        ready: hasPlatformId,
        detail: hasPlatformId
          ? 'Configured on server.'
          : 'Add your official Google AFP platform ID (e.g. platforms/YOUR_ID) as a Cloudflare Runtime Secret.',
      },
      {
        key: 'host_pub_id',
        label: 'AFP Host Publisher ID (AFP_HOST_PUBLISHER_ID)',
        ready: hasHostPublisherId,
        detail: hasHostPublisherId
          ? `Configured (${maskPublisherHint(hostPubId)}).`
          : 'Add your ca-host-pub-... ID issued by Google AFP. Standard ca-pub-... IDs are rejected.',
      },
      {
        key: 'service_account',
        label: 'AFP Service Account Credentials (AFP_SERVICE_ACCOUNT_JSON)',
        ready: hasServiceAccount,
        detail: hasServiceAccount
          ? 'Valid service account configured server-side.'
          : 'Add a Google Cloud service account JSON authorized for AdSense Platforms API & AdSense API v2.',
      },
      {
        key: 'ads_txt',
        label: 'Platform ads.txt Endpoint',
        ready: true,
        detail: `Dynamic IAB ads.txt endpoint is live at ${adsTxtUrl} and publishes seller lines only after approval.`,
      },
    ],
    disclosure:
      `Brivu uses Google AdSense for Platforms (AFP Transparent). Revenue sharing (${shares.creator}% creator / ${shares.platform}% Brivu) is calculated and settled directly by Google under Google's AFP agreement once Brivu and each creator account/site are approved. Standard AdSense accounts are never used as a substitute.`,
  };
}

async function getAfpAccessToken(env: AfpEnv): Promise<string | null> {
  const sa = parseServiceAccount(env.AFP_SERVICE_ACCOUNT_JSON);
  if (!sa) return null;

  if (afpTokenCache && Date.now() < afpTokenCache.expiresAt - 5 * 60 * 1000) {
    return afpTokenCache.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = encodeBase64UrlJson({ alg: 'RS256', typ: 'JWT' });
  const claimB64 = encodeBase64UrlJson({
    iss: sa.clientEmail,
    scope: AFP_OAUTH_SCOPES,
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const signingInput = `${headerB64}.${claimB64}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${encodeBase64UrlBytes(new Uint8Array(sig))}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(assertion)}`,
  });
  if (!res.ok) return null;
  const data: any = await res.json().catch(() => null);
  const token = String(data?.access_token || '').trim();
  if (!token) return null;
  const expiresIn = Math.max(300, Number(data?.expires_in || 3600));
  afpTokenCache = { token, expiresAt: Date.now() + expiresIn * 1000 };
  return token;
}

async function afpGoogleFetch(
  env: AfpEnv,
  url: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const token = await getAfpAccessToken(env);
  if (!token) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: 'AFP service account token could not be obtained. Verify AFP_SERVICE_ACCOUNT_JSON.',
    };
  }
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.headers || {}),
    },
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      data?.error?.message ||
      data?.error_description ||
      `Google AFP API returned HTTP ${res.status}.`;
    return { ok: false, status: res.status, data, error: msg };
  }
  return { ok: true, status: res.status, data };
}

async function ensureAfpD1Tables(db: any): Promise<void> {
  if (!db || afpTablesReady) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS afp_publisher_accounts (
      id TEXT PRIMARY KEY,
      user_email TEXT NOT NULL UNIQUE,
      google_account_name TEXT,
      publisher_id TEXT,
      display_name TEXT NOT NULL,
      country_code TEXT NOT NULL,
      time_zone TEXT NOT NULL,
      onboarding_status TEXT NOT NULL DEFAULT 'pending_platform_approval',
      policy_accepted_at TEXT,
      ads_enabled INTEGER NOT NULL DEFAULT 0,
      payments_status TEXT NOT NULL DEFAULT 'Pending Google AFP Approval',
      compliance_notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS afp_sites (
      id TEXT PRIMARY KEY,
      user_email TEXT NOT NULL,
      publisher_account_id TEXT NOT NULL,
      google_site_name TEXT,
      site_type TEXT NOT NULL DEFAULT 'external_website',
      domain TEXT NOT NULL,
      public_page_id TEXT,
      page_title TEXT,
      review_state TEXT NOT NULL DEFAULT 'PENDING_PLATFORM_APPROVAL',
      ads_txt_verified INTEGER NOT NULL DEFAULT 0,
      ads_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `ALTER TABLE afp_sites ADD COLUMN site_type TEXT NOT NULL DEFAULT 'external_website'`,
    `ALTER TABLE afp_sites ADD COLUMN page_title TEXT`,
    `CREATE TABLE IF NOT EXISTS afp_account_events (
      id TEXT PRIMARY KEY,
      publisher_account_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload_json TEXT,
      google_event_name TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS afp_earnings_snapshots (
      id TEXT PRIMARY KEY,
      user_email TEXT NOT NULL,
      publisher_id TEXT,
      report_date TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      gross_earnings REAL NOT NULL DEFAULT 0,
      creator_share_earnings REAL NOT NULL DEFAULT 0,
      platform_commission_earnings REAL NOT NULL DEFAULT 0,
      impressions INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      page_views INTEGER NOT NULL DEFAULT 0,
      page_views_rpm REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'google_adsense_v2',
      synced_at TEXT NOT NULL,
      UNIQUE(user_email, report_date, currency)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_afp_sites_user ON afp_sites(user_email)`,
    `CREATE INDEX IF NOT EXISTS idx_afp_earnings_user_date ON afp_earnings_snapshots(user_email, report_date)`,
    `CREATE INDEX IF NOT EXISTS idx_afp_events_user ON afp_account_events(user_email, created_at)`,
  ];
  for (const sql of stmts) {
    await db.prepare(sql).run().catch(() => {});
  }
  afpTablesReady = true;
}

function mapAccountRow(row: any): AfpPublisherAccount {
  return {
    id: String(row.id),
    userEmail: String(row.user_email),
    googleAccountName: row.google_account_name || undefined,
    publisherId: row.publisher_id || undefined,
    displayName: String(row.display_name || ''),
    countryCode: String(row.country_code || ''),
    timeZone: String(row.time_zone || 'UTC'),
    onboardingStatus: (row.onboarding_status || 'pending_platform_approval') as AfpOnboardingStatus,
    policyAcceptedAt: row.policy_accepted_at || undefined,
    adsEnabled: Boolean(Number(row.ads_enabled || 0)),
    paymentsStatus: String(row.payments_status || 'Pending Google AFP Approval'),
    complianceNotes: row.compliance_notes || undefined,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapSiteRow(row: any): AfpSiteRecord {
  const siteType: AfpSiteType =
    row.site_type === 'brivu_page' || (row.public_page_id && !row.site_type)
      ? 'brivu_page'
      : 'external_website';
  return {
    id: String(row.id),
    userEmail: String(row.user_email),
    publisherAccountId: String(row.publisher_account_id),
    googleSiteName: row.google_site_name || undefined,
    siteType,
    domain: String(row.domain),
    publicPageId: row.public_page_id || undefined,
    pageTitle: row.page_title || undefined,
    reviewState: (row.review_state || 'PENDING_PLATFORM_APPROVAL') as AfpSiteReviewState,
    adsTxtVerified: Boolean(Number(row.ads_txt_verified || 0)),
    adsEnabled: Boolean(Number(row.ads_enabled || 0)),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function normalizeSiteType(raw?: unknown, publicPageId?: string): AfpSiteType {
  if (raw === 'brivu_page' || raw === 'external_website') return raw;
  return publicPageId ? 'brivu_page' : 'external_website';
}

function getBrivuHostDomain(env: AfpEnv): string {
  const fromEnv = normalizeSiteDomain(env.APP_URL);
  return fromEnv || 'brivu.shapesmm7.workers.dev';
}

async function upsertAfpSite(
  db: any,
  input: {
    userEmail: string;
    publisherAccountId: string;
    googleSiteName: string | null;
    siteType: AfpSiteType;
    domain: string;
    publicPageId: string;
    pageTitle: string;
    reviewState: AfpSiteReviewState;
    now: string;
  }
): Promise<string> {
  const existing =
    input.siteType === 'brivu_page' && input.publicPageId
      ? await db
          .prepare(
            `SELECT id FROM afp_sites WHERE user_email = ? AND public_page_id = ? LIMIT 1`
          )
          .bind(input.userEmail, input.publicPageId)
          .first()
          .catch(() => null)
      : await db
          .prepare(
            `SELECT id FROM afp_sites WHERE user_email = ? AND domain = ? AND (public_page_id IS NULL OR public_page_id = '') LIMIT 1`
          )
          .bind(input.userEmail, input.domain)
          .first()
          .catch(() => null);

  if (existing?.id) {
    await db
      .prepare(
        `UPDATE afp_sites
         SET site_type = ?,
             domain = ?,
             public_page_id = COALESCE(NULLIF(?, ''), public_page_id),
             page_title = COALESCE(NULLIF(?, ''), page_title),
             google_site_name = COALESCE(?, google_site_name),
             updated_at = ?
         WHERE id = ? AND user_email = ?`
      )
      .bind(
        input.siteType,
        input.domain,
        input.publicPageId,
        input.pageTitle,
        input.googleSiteName,
        input.now,
        String(existing.id),
        input.userEmail
      )
      .run();
    return String(existing.id);
  }

  const id = `afps_${crypto.randomUUID()}`;
  await db
    .prepare(
      `INSERT INTO afp_sites
        (id, user_email, publisher_account_id, google_site_name, site_type, domain, public_page_id, page_title, review_state, ads_txt_verified, ads_enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
    )
    .bind(
      id,
      input.userEmail,
      input.publisherAccountId,
      input.googleSiteName,
      input.siteType,
      input.domain,
      input.publicPageId || null,
      input.pageTitle || null,
      input.reviewState,
      input.now,
      input.now
    )
    .run();
  return id;
}

function mapEventRow(row: any): AfpAccountEventRecord {
  let details: Record<string, any> | undefined;
  if (row.payload_json) {
    try {
      details = JSON.parse(String(row.payload_json));
    } catch {
      details = undefined;
    }
  }
  return {
    id: String(row.id),
    publisherAccountId: String(row.publisher_account_id),
    userEmail: String(row.user_email),
    eventType: String(row.event_type),
    googleEventName: row.google_event_name || undefined,
    details,
    createdAt: String(row.created_at || ''),
  };
}

function mapEarningsRow(row: any): AfpEarningsReportRow {
  return {
    reportDate: String(row.report_date),
    currency: String(row.currency || 'USD'),
    grossEarnings: Number(row.gross_earnings || 0),
    creatorShareEarnings: Number(row.creator_share_earnings || 0),
    platformCommissionEarnings: Number(row.platform_commission_earnings || 0),
    impressions: Number(row.impressions || 0),
    clicks: Number(row.clicks || 0),
    pageViews: Number(row.page_views || 0),
    pageViewsRpm: Number(row.page_views_rpm || 0),
    source: String(row.source || 'google_adsense_v2'),
    userEmail: row.user_email ? String(row.user_email) : undefined,
    publisherId: row.publisher_id ? String(row.publisher_id) : undefined,
  };
}

function mapGoogleAccountState(state?: string): AfpOnboardingStatus {
  const s = String(state || '').toUpperCase();
  if (s === 'READY' || s === 'APPROVED') return 'approved';
  if (s === 'NEEDS_ATTENTION' || s === 'DISAPPROVED') return 'needs_attention';
  if (s === 'CLOSED') return 'closed';
  if (s === 'SUSPENDED') return 'suspended';
  if (s === 'UNCHECKED' || s === 'PENDING' || s === 'GETTING_READY') return 'pending_review';
  return 'pending_review';
}

function mapGoogleSiteState(state?: string): AfpSiteReviewState {
  const s = String(state || '').toUpperCase();
  if (s === 'READY') return 'READY';
  if (s === 'GETTING_READY') return 'GETTING_READY';
  if (s === 'NEEDS_ATTENTION') return 'NEEDS_ATTENTION';
  if (s === 'REQUIRES_REVIEW') return 'REQUIRES_REVIEW';
  return 'REQUIRES_REVIEW';
}

function rangeToStartDate(rangeRaw?: string | null): { range: '30d' | '90d' | '12m'; startDate: string; endDate: string } {
  const range: '30d' | '90d' | '12m' =
    rangeRaw === '90d' ? '90d' : rangeRaw === '12m' ? '12m' : '30d';
  const days = range === '90d' ? 90 : range === '12m' ? 365 : 30;
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { range, startDate: fmt(start), endDate: fmt(end) };
}

async function logAfpEvent(
  db: any,
  publisherAccountId: string,
  userEmail: string,
  eventType: string,
  details?: Record<string, any>,
  googleEventName?: string
): Promise<void> {
  if (!db) return;
  const id = `afpe_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO afp_account_events (id, publisher_account_id, user_email, event_type, payload_json, google_event_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      publisherAccountId,
      userEmail,
      eventType,
      details ? JSON.stringify(details) : null,
      googleEventName || null,
      now
    )
    .run()
    .catch(() => {});
}

async function syncSingleAccountFromGoogle(
  env: AfpEnv,
  db: any,
  account: AfpPublisherAccount
): Promise<{ ok: boolean; error?: string; syncedRows: number }> {
  const status = getAfpPlatformStatus(env);
  if (!status.liveAdsEnabled) {
    return { ok: false, error: 'Google AFP Transparent is pending approval and configuration.', syncedRows: 0 };
  }
  const now = new Date().toISOString();

  // 1. Refresh AFP sub-account status if googleAccountName exists
  let latestPubId = account.publisherId || '';
  if (account.googleAccountName) {
    const accRes = await afpGoogleFetch(env, `${AFP_BASE}/${account.googleAccountName}`);
    if (accRes.ok && accRes.data) {
      const nextPub = normalizeCreatorPublisherId(accRes.data.name?.split('/').pop() || accRes.data.publisherId);
      if (nextPub) latestPubId = nextPub;
      const nextState = mapGoogleAccountState(accRes.data.state);
      const nextPayStatus =
        nextState === 'approved'
          ? 'Google Direct Payouts Active (subject to Google payment threshold)'
          : nextState === 'closed'
          ? 'Account Closed'
          : 'Pending Google Verification';
      await db
        .prepare(
          `UPDATE afp_publisher_accounts
           SET publisher_id = COALESCE(NULLIF(?, ''), publisher_id),
               onboarding_status = ?,
               payments_status = ?,
               updated_at = ?
           WHERE id = ? AND user_email = ?`
        )
        .bind(latestPubId, nextState, nextPayStatus, now, account.id, account.userEmail)
        .run();

      // 2. Refresh sites list
      const sitesRes = await afpGoogleFetch(env, `${AFP_BASE}/${account.googleAccountName}/sites`);
      if (sitesRes.ok && Array.isArray(sitesRes.data?.sites)) {
        for (const s of sitesRes.data.sites) {
          const dom = normalizeSiteDomain(s.domain);
          if (!dom) continue;
          const nextReview = mapGoogleSiteState(s.state);
          await db
            .prepare(
              `UPDATE afp_sites
               SET google_site_name = ?, review_state = ?, ads_txt_verified = ?, updated_at = ?
               WHERE user_email = ? AND domain = ?`
            )
            .bind(
              s.name || null,
              nextReview,
              nextReview === 'READY' ? 1 : 0,
              now,
              account.userEmail,
              dom
            )
            .run();
        }
      }
    }
  }

  // 3. Pull real earnings report from AdSense Management API v2 if we have a publisher ID
  const barePub = extractBarePubId(latestPubId);
  if (!barePub) {
    return { ok: true, syncedRows: 0 };
  }

  const { startDate, endDate } = rangeToStartDate('90d');
  const [sy, sm, sd] = startDate.split('-');
  const [ey, em, ed] = endDate.split('-');
  const qs = new URLSearchParams({
    dateRange: 'CUSTOM',
    'startDate.year': sy,
    'startDate.month': String(Number(sm)),
    'startDate.day': String(Number(sd)),
    'endDate.year': ey,
    'endDate.month': String(Number(em)),
    'endDate.day': String(Number(ed)),
    dimensions: 'DATE',
  });
  qs.append('metrics', 'ESTIMATED_EARNINGS');
  qs.append('metrics', 'IMPRESSIONS');
  qs.append('metrics', 'CLICKS');
  qs.append('metrics', 'PAGE_VIEWS');
  qs.append('metrics', 'PAGE_VIEWS_RPM');

  const repRes = await afpGoogleFetch(
    env,
    `${ADSENSE_V2_BASE}/accounts/${encodeURIComponent(barePub)}/reports:generate?${qs.toString()}`
  );
  if (!repRes.ok) {
    return { ok: false, error: repRes.error || 'Could not load AdSense v2 earnings report.', syncedRows: 0 };
  }

  const shares = parseSharePercentages(env);
  const currency = String(repRes.data?.headers?.[1]?.currencyCode || 'USD').toUpperCase();
  const rows: any[] = Array.isArray(repRes.data?.rows) ? repRes.data.rows : [];
  let syncedRows = 0;

  for (const r of rows) {
    const cells: any[] = Array.isArray(r?.cells) ? r.cells : [];
    const dateVal = String(cells[0]?.value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) continue;
    const gross = Number(cells[1]?.value || 0);
    const impressions = Math.round(Number(cells[2]?.value || 0));
    const clicks = Math.round(Number(cells[3]?.value || 0));
    const pageViews = Math.round(Number(cells[4]?.value || 0));
    const rpm = Number(cells[5]?.value || 0);
    const creatorShare = Number(((gross * shares.creator) / 100).toFixed(4));
    const platformShare = Number((gross - creatorShare).toFixed(4));

    await db
      .prepare(
        `INSERT INTO afp_earnings_snapshots
          (id, user_email, publisher_id, report_date, currency, gross_earnings, creator_share_earnings, platform_commission_earnings, impressions, clicks, page_views, page_views_rpm, source, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'google_adsense_v2', ?)
         ON CONFLICT(user_email, report_date, currency) DO UPDATE SET
           publisher_id = excluded.publisher_id,
           gross_earnings = excluded.gross_earnings,
           creator_share_earnings = excluded.creator_share_earnings,
           platform_commission_earnings = excluded.platform_commission_earnings,
           impressions = excluded.impressions,
           clicks = excluded.clicks,
           page_views = excluded.page_views,
           page_views_rpm = excluded.page_views_rpm,
           synced_at = excluded.synced_at`
      )
      .bind(
        `afpr_${account.id}_${dateVal}_${currency}`,
        account.userEmail,
        latestPubId,
        dateVal,
        currency,
        gross,
        creatorShare,
        platformShare,
        impressions,
        clicks,
        pageViews,
        rpm,
        now
      )
      .run();
    syncedRows++;
  }

  return { ok: true, syncedRows };
}

async function loadCreatorEarnings(
  db: any,
  userEmail: string,
  rangeRaw: string | null,
  platform: AfpPlatformStatus,
  account: AfpPublisherAccount | null
): Promise<AfpCreatorDashboard['earnings']> {
  const { range, startDate, endDate } = rangeToStartDate(rangeRaw);
  const res = db
    ? await db
        .prepare(
          `SELECT * FROM afp_earnings_snapshots
           WHERE user_email = ? AND report_date >= ? AND report_date <= ?
           ORDER BY report_date DESC LIMIT 366`
        )
        .bind(userEmail, startDate, endDate)
        .all()
        .catch(() => ({ results: [] }))
    : { results: [] };
  const rows: AfpEarningsReportRow[] = (res?.results || []).map(mapEarningsRow);
  const currency = rows[0]?.currency || 'USD';
  let gross = 0;
  let creator = 0;
  let platformShare = 0;
  let impressions = 0;
  let clicks = 0;
  let pageViews = 0;
  for (const r of rows) {
    gross += r.grossEarnings;
    creator += r.creatorShareEarnings;
    platformShare += r.platformCommissionEarnings;
    impressions += r.impressions;
    clicks += r.clicks;
    pageViews += r.pageViews;
  }
  const averageRpm = pageViews > 0 ? Number(((gross / pageViews) * 1000).toFixed(2)) : 0;
  const lastSyncedRow = res?.results?.[0];

  return {
    summary: {
      currency,
      range,
      grossEarnings: Number(gross.toFixed(4)),
      creatorShareEarnings: Number(creator.toFixed(4)),
      platformCommissionEarnings: Number(platformShare.toFixed(4)),
      impressions,
      clicks,
      pageViews,
      averageRpm,
      paymentStatus: account?.paymentsStatus || (platform.liveAdsEnabled ? 'Not Registered' : 'Pending Google AFP Approval'),
      paymentModelNote:
        `Under Google AFP Transparent, Google allocates ${platform.creatorSharePercent}% to the creator's AdSense balance and ${platform.platformSharePercent}% to Brivu's platform account automatically. Actual payouts are governed by Google's verified payment thresholds, tax info, and policies.`,
      lastSyncedAt: lastSyncedRow?.synced_at ? String(lastSyncedRow.synced_at) : undefined,
    },
    rows,
  };
}

/**
 * Dynamic Google-compliant /ads.txt endpoint.
 * Publishes official IAB Tech Lab lines ONLY when AFP is approved & configured.
 */
export async function handleAfpAdsTxt(
  _request: Request,
  env: AfpEnv,
  db: any
): Promise<Response> {
  const status = getAfpPlatformStatus(env);
  if (!status.liveAdsEnabled) {
    const body = [
      '# Brivu Google AdSense for Platforms (AFP Transparent)',
      '# Status: Monetization disabled pending Google AFP approval.',
      '# Authorized seller lines will be published here automatically once Google approves Brivu.',
      '',
    ].join('\n');
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  const lines = new Set<string>();
  const hostBare = extractBarePubId(normalizeHostPublisherId(env.AFP_HOST_PUBLISHER_ID));
  if (hostBare) {
    lines.add(`google.com, ${hostBare}, DIRECT, ${GOOGLE_ADS_TXT_CERT_ID}`);
  }
  if (db) {
    await ensureAfpD1Tables(db);
    const res = await db
      .prepare(
        `SELECT publisher_id FROM afp_publisher_accounts
         WHERE onboarding_status = 'approved' AND ads_enabled = 1 AND publisher_id IS NOT NULL`
      )
      .all()
      .catch(() => ({ results: [] }));
    for (const row of res?.results || []) {
      const bare = extractBarePubId(row.publisher_id);
      if (bare) {
        lines.add(`google.com, ${bare}, DIRECT, ${GOOGLE_ADS_TXT_CERT_ID}`);
      }
    }
  }

  return new Response(`${Array.from(lines).join('\n')}\n`, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}

export async function handleAfpRoutes(ctx: AfpRouteContext): Promise<Response | null> {
  const { request, url, env, db, corsHeaders } = ctx;
  if (!url.pathname.startsWith('/api/afp/')) return null;

  await ensureAfpD1Tables(db);
  const platform = getAfpPlatformStatus(env, url.origin);

  // 1. PUBLIC AD CONFIG (strictly gated off until Google AFP + creator + site are approved)
  if (url.pathname === '/api/afp/public-config' && request.method === 'GET') {
    const disabled = (reason: string): Response =>
      jsonRes({ enabled: false, reason } satisfies AfpPublicAdConfig, 200, corsHeaders);

    if (!platform.liveAdsEnabled) {
      return disabled(platform.statusCode);
    }
    const hostPubId = normalizeHostPublisherId(env.AFP_HOST_PUBLISHER_ID);
    if (!hostPubId) {
      return disabled('missing_host_publisher_id');
    }
    const ownerEmail = String(url.searchParams.get('email') || '').toLowerCase().trim();
    const pageId = String(url.searchParams.get('pageId') || '').trim();
    if (!ownerEmail || !db) {
      return disabled('owner_not_specified');
    }

    const accountRow = await db
      .prepare(
        `SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`
      )
      .bind(ownerEmail)
      .first()
      .catch(() => null);

    if (!accountRow) return disabled('creator_not_enrolled');
    const account = mapAccountRow(accountRow);
    if (account.onboardingStatus !== 'approved' || !account.adsEnabled) {
      return disabled('creator_not_approved_or_disabled');
    }
    const clientPubId = normalizeCreatorPublisherId(account.publisherId);
    if (!clientPubId) return disabled('creator_publisher_id_missing');

    let siteRow: any = null;
    if (pageId) {
      siteRow = await db
        .prepare(
          `SELECT * FROM afp_sites WHERE user_email = ? AND public_page_id = ? LIMIT 1`
        )
        .bind(ownerEmail, pageId)
        .first()
        .catch(() => null);
    }
    if (!siteRow) {
      siteRow = await db
        .prepare(
          `SELECT * FROM afp_sites WHERE user_email = ? AND review_state = 'READY' AND ads_enabled = 1 ORDER BY updated_at DESC LIMIT 1`
        )
        .bind(ownerEmail)
        .first()
        .catch(() => null);
    }
    if (!siteRow || siteRow.review_state !== 'READY' || !Number(siteRow.ads_enabled || 0)) {
      return disabled('site_not_ready_or_disabled');
    }

    return jsonRes(
      {
        enabled: true,
        adClient: clientPubId,
        adHost: hostPubId,
        publisherId: clientPubId,
        domain: String(siteRow.domain),
        creatorSharePercent: platform.creatorSharePercent,
        platformSharePercent: platform.platformSharePercent,
      } satisfies AfpPublicAdConfig,
      200,
      corsHeaders
    );
  }

  // 2. ADMIN-ONLY ROUTES (gated by ADMIN_SECRET or verified admin email session)
  if (url.pathname.startsWith('/api/afp/admin/')) {
    const secretCheck = ctx.verifyAdminSecretRequest(request, env);
    let isAdminAuthorized = secretCheck.ok;
    if (!isAdminAuthorized) {
      const session = await ctx.resolveAuthenticatedSession(request, db, ctx.ctx);
      if (session && ctx.isAdminLifetimeEmail(session.userEmail)) {
        isAdminAuthorized = true;
      }
    }
    if (!isAdminAuthorized) {
      return jsonRes({ ok: false, error: 'Forbidden: Brivu admin access required.' }, 403, corsHeaders);
    }

    if (url.pathname === '/api/afp/admin/overview' && request.method === 'GET') {
      const accRows = db
        ? await db.prepare(`SELECT * FROM afp_publisher_accounts ORDER BY updated_at DESC`).all().catch(() => ({ results: [] }))
        : { results: [] };
      const siteRows = db
        ? await db.prepare(`SELECT * FROM afp_sites ORDER BY updated_at DESC`).all().catch(() => ({ results: [] }))
        : { results: [] };
      const repRows = db
        ? await db
            .prepare(`SELECT * FROM afp_earnings_snapshots ORDER BY report_date DESC LIMIT 200`)
            .all()
            .catch(() => ({ results: [] }))
        : { results: [] };

      const accounts: AfpPublisherAccount[] = (accRows?.results || []).map(mapAccountRow);
      const sites: AfpSiteRecord[] = (siteRows?.results || []).map(mapSiteRow);
      const recentReports: AfpEarningsReportRow[] = (repRows?.results || []).map(mapEarningsRow);

      let gross = 0;
      let creatorTotal = 0;
      let platformTotal = 0;
      let impressions = 0;
      let clicks = 0;
      let pageViews = 0;
      for (const r of recentReports) {
        gross += r.grossEarnings;
        creatorTotal += r.creatorShareEarnings;
        platformTotal += r.platformCommissionEarnings;
        impressions += r.impressions;
        clicks += r.clicks;
        pageViews += r.pageViews;
      }

      const payload: AfpAdminDashboard = {
        ok: true,
        platform,
        totals: {
          currency: recentReports[0]?.currency || 'USD',
          totalCreators: accounts.length,
          pendingApprovalCount: accounts.filter(
            (a) => a.onboardingStatus === 'pending_platform_approval' || a.onboardingStatus === 'pending_review'
          ).length,
          approvedAccountsCount: accounts.filter((a) => a.onboardingStatus === 'approved').length,
          suspendedOrClosedCount: accounts.filter(
            (a) => a.onboardingStatus === 'suspended' || a.onboardingStatus === 'closed'
          ).length,
          totalSites: sites.length,
          readySitesCount: sites.filter((s) => s.reviewState === 'READY').length,
          sitesNeedingReviewCount: sites.filter(
            (s) => s.reviewState === 'REQUIRES_REVIEW' || s.reviewState === 'NEEDS_ATTENTION'
          ).length,
          grossEarnings: Number(gross.toFixed(4)),
          creatorShareTotal: Number(creatorTotal.toFixed(4)),
          platformCommissionTotal: Number(platformTotal.toFixed(4)),
          impressions,
          clicks,
          pageViews,
        },
        accounts,
        sites,
        recentReports,
        complianceNotes: [
          'Live ad serving stays completely disabled until AFP_APPROVED=true and official Google AFP Transparent credentials are set.',
          'Google settles the 70% creator share and 30% Brivu commission directly under the AFP Transparent agreement.',
          'Regular AdSense publisher IDs are strictly rejected to prevent policy violations.',
          `Dynamic seller verification is served at ${platform.adsTxtUrl}.`,
        ],
      };
      return jsonRes(payload, 200, corsHeaders);
    }

    if (url.pathname === '/api/afp/admin/sync' && request.method === 'POST') {
      if (!platform.liveAdsEnabled) {
        return jsonRes(
          { ok: false, error: 'Google AFP Transparent is not yet approved/configured.' },
          400,
          corsHeaders
        );
      }
      const accRows = await db
        .prepare(`SELECT * FROM afp_publisher_accounts WHERE onboarding_status != 'closed'`)
        .all()
        .catch(() => ({ results: [] }));
      let syncedAccounts = 0;
      let syncedRows = 0;
      const errors: string[] = [];
      for (const row of accRows?.results || []) {
        const acc = mapAccountRow(row);
        const res = await syncSingleAccountFromGoogle(env, db, acc);
        if (res.ok) {
          syncedAccounts++;
          syncedRows += res.syncedRows;
        } else if (res.error) {
          errors.push(`${acc.userEmail}: ${res.error}`);
        }
      }
      return jsonRes({ ok: true, syncedAccounts, syncedRows, errors }, 200, corsHeaders);
    }

    if (url.pathname === '/api/afp/admin/export' && request.method === 'GET') {
      const repRows = await db
        .prepare(`SELECT * FROM afp_earnings_snapshots ORDER BY report_date DESC, user_email ASC LIMIT 2000`)
        .all()
        .catch(() => ({ results: [] }));
      const header = [
        'Report Date',
        'Creator Email',
        'Publisher ID',
        'Currency',
        'Gross Earnings',
        `Creator Share (${platform.creatorSharePercent}%)`,
        `Brivu Commission (${platform.platformSharePercent}%)`,
        'Impressions',
        'Clicks',
        'Page Views',
        'RPM',
        'Source',
      ];
      const csvLines = [header.map(csvCell).join(',')];
      for (const r of (repRows?.results || []).map(mapEarningsRow)) {
        csvLines.push(
          [
            r.reportDate,
            r.userEmail || '',
            r.publisherId || '',
            r.currency,
            r.grossEarnings.toFixed(4),
            r.creatorShareEarnings.toFixed(4),
            r.platformCommissionEarnings.toFixed(4),
            r.impressions,
            r.clicks,
            r.pageViews,
            r.pageViewsRpm.toFixed(2),
            r.source,
          ]
            .map(csvCell)
            .join(',')
        );
      }
      return new Response(csvLines.join('\n'), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="brivu-afp-admin-revenue-ledger.csv"',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (url.pathname === '/api/afp/admin/accounts/compliance' && request.method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const accountId = String(body?.accountId || '').trim();
      const complianceNotes = String(body?.complianceNotes || '').trim().slice(0, 600);
      const action = String(body?.action || '').trim();
      if (!accountId) {
        return jsonRes({ ok: false, error: 'accountId is required.' }, 400, corsHeaders);
      }
      const existing = await db
        .prepare(`SELECT * FROM afp_publisher_accounts WHERE id = ? LIMIT 1`)
        .bind(accountId)
        .first()
        .catch(() => null);
      if (!existing) {
        return jsonRes({ ok: false, error: 'Account not found.' }, 404, corsHeaders);
      }
      const now = new Date().toISOString();
      let nextStatus = String(existing.onboarding_status);
      let nextAdsEnabled = Number(existing.ads_enabled || 0);
      if (action === 'suspend') {
        nextStatus = 'suspended';
        nextAdsEnabled = 0;
      } else if (action === 'restore' && existing.onboarding_status === 'suspended') {
        nextStatus = existing.publisher_id ? 'pending_review' : 'pending_platform_approval';
      }
      await db
        .prepare(
          `UPDATE afp_publisher_accounts
           SET onboarding_status = ?, ads_enabled = ?, compliance_notes = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(nextStatus, nextAdsEnabled, complianceNotes || existing.compliance_notes || null, now, accountId)
        .run();
      await logAfpEvent(db, accountId, String(existing.user_email), `admin_${action || 'note'}`, {
        complianceNotes,
      });
      return jsonRes({ ok: true }, 200, corsHeaders);
    }

    return jsonRes({ ok: false, error: 'Unknown admin AFP endpoint.' }, 404, corsHeaders);
  }

  // 3. AUTHENTICATED CREATOR ROUTES
  const session = await ctx.resolveAuthenticatedSession(request, db, ctx.ctx);
  if (!session) {
    return jsonRes({ ok: false, error: 'Please sign in to Brivu to manage monetization.' }, 401, corsHeaders);
  }
  const ownerEmail = String(session.businessOwnerEmail || session.userEmail || '').toLowerCase().trim();
  const isAdmin = ctx.isAdminLifetimeEmail(session.userEmail);

  if (url.pathname === '/api/afp/status' && request.method === 'GET') {
    const accountRow = db
      ? await db
          .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
          .bind(ownerEmail)
          .first()
          .catch(() => null)
      : null;
    const account = accountRow ? mapAccountRow(accountRow) : null;
    const siteRows = db
      ? await db
          .prepare(`SELECT * FROM afp_sites WHERE user_email = ? ORDER BY created_at DESC`)
          .bind(ownerEmail)
          .all()
          .catch(() => ({ results: [] }))
      : { results: [] };
    const eventRows = db
      ? await db
          .prepare(
            `SELECT * FROM afp_account_events WHERE user_email = ? ORDER BY created_at DESC LIMIT 25`
          )
          .bind(ownerEmail)
          .all()
          .catch(() => ({ results: [] }))
      : { results: [] };
    const earnings = await loadCreatorEarnings(
      db,
      ownerEmail,
      url.searchParams.get('range'),
      platform,
      account
    );
    const payload: AfpCreatorDashboard = {
      ok: true,
      platform,
      isAdmin,
      account,
      sites: (siteRows?.results || []).map(mapSiteRow),
      events: (eventRows?.results || []).map(mapEventRow),
      earnings,
    };
    return jsonRes(payload, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/register' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const displayName = String(body?.displayName || '').trim().slice(0, 120);
    const countryCode = String(body?.countryCode || '').trim().toUpperCase().slice(0, 2);
    const timeZone = String(body?.timeZone || 'UTC').trim().slice(0, 64);
    const publicPageId = String(body?.publicPageId || '').trim().slice(0, 120);
    const pageTitle = String(body?.pageTitle || '').trim().slice(0, 120);
    const siteType = normalizeSiteType(body?.siteType, publicPageId);
    const domain =
      siteType === 'brivu_page'
        ? normalizeSiteDomain(body?.domain) || getBrivuHostDomain(env)
        : normalizeSiteDomain(body?.domain);
    const policyAccepted = Boolean(body?.policyAccepted);

    if (!displayName || displayName.length < 2) {
      return jsonRes({ ok: false, error: 'Enter your publisher or business display name.' }, 400, corsHeaders);
    }
    if (!/^[A-Z]{2}$/.test(countryCode)) {
      return jsonRes({ ok: false, error: 'Provide a valid 2-letter ISO country code (e.g. UG, US, KE).' }, 400, corsHeaders);
    }
    if (!domain) {
      return jsonRes({ ok: false, error: 'Enter a valid public website domain (e.g. yourdomain.com).' }, 400, corsHeaders);
    }
    if (!policyAccepted) {
      return jsonRes(
        { ok: false, error: 'You must accept Google AdSense program policies and the 70/30 revenue-share terms.' },
        400,
        corsHeaders
      );
    }

    const now = new Date().toISOString();
    const existingRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    const accountId = existingRow?.id ? String(existingRow.id) : `afpa_${crypto.randomUUID()}`;

    let googleAccountName: string | null = existingRow?.google_account_name || null;
    let publisherId: string | null = existingRow?.publisher_id || null;
    let onboardingStatus: AfpOnboardingStatus = 'pending_platform_approval';
    let paymentsStatus = 'Pending Google AFP Approval';
    let googleNotice =
      'Application saved. Live AFP sub-account creation and ads remain disabled until Google approves Brivu.';

    // Only call Google AFP API when Brivu is officially approved & configured
    if (platform.liveAdsEnabled && !googleAccountName) {
      const parent = normalizePlatformParent(env.AFP_PLATFORM_ID);
      const createRes = await afpGoogleFetch(env, `${AFP_BASE}/${parent}/accounts`, {
        method: 'POST',
        body: JSON.stringify({
          reportingTimeZone: { id: timeZone },
          regionCode: countryCode,
          displayName,
        }),
      });
      if (!createRes.ok) {
        return jsonRes(
          { ok: false, error: createRes.error || 'Google AFP could not create the sub-account.' },
          502,
          corsHeaders
        );
      }
      googleAccountName = String(createRes.data?.name || '').trim() || null;
      publisherId = normalizeCreatorPublisherId(googleAccountName?.split('/').pop()) || null;
      onboardingStatus = mapGoogleAccountState(createRes.data?.state);
      paymentsStatus =
        onboardingStatus === 'approved'
          ? 'Google Direct Payouts Active'
          : 'Pending Google Sub-Account Review';
      googleNotice = 'Google AFP sub-account created successfully.';

      // Record AFP onboarding event if googleAccountName returned
      if (googleAccountName) {
        await afpGoogleFetch(env, `${AFP_BASE}/${googleAccountName}/events`, {
          method: 'POST',
          body: JSON.stringify({
            type: 'LOG_IN_VIA_PLATFORM',
            eventInfo: {
              email: ownerEmail,
              billingAddress: { regionCode: countryCode },
            },
          }),
        }).catch(() => {});
      }
    } else if (platform.liveAdsEnabled && googleAccountName) {
      onboardingStatus = mapGoogleAccountState(existingRow?.onboarding_status);
      paymentsStatus = String(existingRow?.payments_status || 'Pending Google Review');
    }

    await db
      .prepare(
        `INSERT INTO afp_publisher_accounts
          (id, user_email, google_account_name, publisher_id, display_name, country_code, time_zone, onboarding_status, policy_accepted_at, ads_enabled, payments_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
         ON CONFLICT(user_email) DO UPDATE SET
           google_account_name = COALESCE(excluded.google_account_name, afp_publisher_accounts.google_account_name),
           publisher_id = COALESCE(excluded.publisher_id, afp_publisher_accounts.publisher_id),
           display_name = excluded.display_name,
           country_code = excluded.country_code,
           time_zone = excluded.time_zone,
           onboarding_status = CASE
             WHEN afp_publisher_accounts.onboarding_status = 'approved' THEN 'approved'
             ELSE excluded.onboarding_status
           END,
           policy_accepted_at = excluded.policy_accepted_at,
           payments_status = excluded.payments_status,
           updated_at = excluded.updated_at`
      )
      .bind(
        accountId,
        ownerEmail,
        googleAccountName,
        publisherId,
        displayName,
        countryCode,
        timeZone,
        onboardingStatus,
        now,
        paymentsStatus,
        existingRow?.created_at || now,
        now
      )
      .run();

    // Register initial eligible site
    let googleSiteName: string | null = null;
    let siteState: AfpSiteReviewState = platform.liveAdsEnabled
      ? 'REQUIRES_REVIEW'
      : 'PENDING_PLATFORM_APPROVAL';
    if (platform.liveAdsEnabled && googleAccountName) {
      const sRes = await afpGoogleFetch(env, `${AFP_BASE}/${googleAccountName}/sites`, {
        method: 'POST',
        body: JSON.stringify({ domain }),
      });
      if (sRes.ok && sRes.data) {
        googleSiteName = sRes.data.name || null;
        siteState = mapGoogleSiteState(sRes.data.state);
      }
    }

    await upsertAfpSite(db, {
      userEmail: ownerEmail,
      publisherAccountId: accountId,
      googleSiteName,
      siteType,
      domain,
      publicPageId,
      pageTitle,
      reviewState: siteState,
      now,
    });

    await logAfpEvent(db, accountId, ownerEmail, 'onboarding_submitted', {
      siteType,
      domain,
      publicPageId: publicPageId || undefined,
      countryCode,
      timeZone,
      platformApproved: platform.liveAdsEnabled,
    });

    return jsonRes({ ok: true, message: googleNotice, platformApproved: platform.liveAdsEnabled }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/sites' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const publicPageId = String(body?.publicPageId || '').trim().slice(0, 120);
    const pageTitle = String(body?.pageTitle || '').trim().slice(0, 120);
    const siteType = normalizeSiteType(body?.siteType, publicPageId);
    const domain =
      siteType === 'brivu_page'
        ? normalizeSiteDomain(body?.domain) || getBrivuHostDomain(env)
        : normalizeSiteDomain(body?.domain);

    if (siteType === 'brivu_page' && !publicPageId) {
      return jsonRes({ ok: false, error: 'Select a Brivu live page to monetize.' }, 400, corsHeaders);
    }
    if (!domain) {
      return jsonRes({ ok: false, error: 'Enter a valid external website domain (e.g. yoursite.com).' }, 400, corsHeaders);
    }
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    if (!accountRow) {
      return jsonRes({ ok: false, error: 'Complete monetization registration first.' }, 400, corsHeaders);
    }
    const now = new Date().toISOString();
    let googleSiteName: string | null = null;
    let reviewState: AfpSiteReviewState = platform.liveAdsEnabled
      ? 'REQUIRES_REVIEW'
      : 'PENDING_PLATFORM_APPROVAL';

    if (platform.liveAdsEnabled && accountRow.google_account_name) {
      const sRes = await afpGoogleFetch(env, `${AFP_BASE}/${accountRow.google_account_name}/sites`, {
        method: 'POST',
        body: JSON.stringify({ domain }),
      });
      if (!sRes.ok) {
        return jsonRes({ ok: false, error: sRes.error || 'Could not register site with Google AFP.' }, 502, corsHeaders);
      }
      googleSiteName = sRes.data?.name || null;
      reviewState = mapGoogleSiteState(sRes.data?.state);
    }

    const siteId = await upsertAfpSite(db, {
      userEmail: ownerEmail,
      publisherAccountId: String(accountRow.id),
      googleSiteName,
      siteType,
      domain,
      publicPageId,
      pageTitle,
      reviewState,
      now,
    });

    await logAfpEvent(db, String(accountRow.id), ownerEmail, 'site_registered', {
      siteId,
      siteType,
      domain,
      publicPageId: publicPageId || undefined,
    });
    return jsonRes({ ok: true, siteId }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/sites/setup-kit' && request.method === 'GET') {
    const siteId = String(url.searchParams.get('siteId') || '').trim();
    if (!siteId) {
      return jsonRes({ ok: false, error: 'siteId is required.' }, 400, corsHeaders);
    }
    const siteRow = await db
      .prepare(`SELECT * FROM afp_sites WHERE id = ? AND user_email = ? LIMIT 1`)
      .bind(siteId, ownerEmail)
      .first()
      .catch(() => null);
    if (!siteRow) {
      return jsonRes({ ok: false, error: 'Site not found.' }, 404, corsHeaders);
    }
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);

    const site = mapSiteRow(siteRow);
    const account = accountRow ? mapAccountRow(accountRow) : null;
    const hostPubId = normalizeHostPublisherId(env.AFP_HOST_PUBLISHER_ID);
    const clientPubId = normalizeCreatorPublisherId(account?.publisherId);
    const hostBare = extractBarePubId(hostPubId);
    const clientBare = extractBarePubId(clientPubId);
    const readyToDeploy = Boolean(
      platform.liveAdsEnabled &&
        account?.onboardingStatus === 'approved' &&
        site.reviewState === 'READY' &&
        hostPubId &&
        clientPubId
    );

    const adSnippet =
      readyToDeploy && clientPubId && hostPubId
        ? [
            `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientPubId}&host=${hostPubId}" crossorigin="anonymous"></script>`,
            `<ins class="adsbygoogle"`,
            `     style="display:block"`,
            `     data-ad-client="${clientPubId}"`,
            `     data-ad-host="${hostPubId}"`,
            `     data-ad-format="auto"`,
            `     data-full-width-responsive="true"></ins>`,
            `<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>`,
          ].join('\n')
        : '';

    const adsTxtLines =
      readyToDeploy && hostBare && clientBare
        ? [
            `google.com, ${hostBare}, DIRECT, ${GOOGLE_ADS_TXT_CERT_ID}`,
            `google.com, ${clientBare}, DIRECT, ${GOOGLE_ADS_TXT_CERT_ID}`,
          ]
        : [];

    const instructions =
      site.siteType === 'brivu_page'
        ? [
            'This Brivu live public page automatically embeds the official AFP Transparent ad unit once Google approves Brivu, your publisher account, and this page.',
            `Brivu also hosts the authorized seller lines automatically at ${platform.adsTxtUrl}.`,
            `Google automatically allocates ${platform.creatorSharePercent}% to your publisher account and ${platform.platformSharePercent}% to Brivu.`,
          ]
        : [
            `1. Add both authorized seller lines below to https://${site.domain}/ads.txt on your external website.`,
            `2. Click "Verify ads.txt" below so Brivu confirms both lines are live over HTTPS.`,
            `3. Paste the official AFP Transparent ad snippet into your external site's HTML where ads should appear.`,
            `4. Submit your site for Google review. Once Google marks it READY, Google splits revenue automatically (${platform.creatorSharePercent}% to you / ${platform.platformSharePercent}% to Brivu).`,
          ];

    const payload: AfpSiteSetupKit = {
      ok: true,
      siteId: site.id,
      siteType: site.siteType,
      domain: site.domain,
      pageTitle: site.pageTitle,
      readyToDeploy,
      reason: readyToDeploy
        ? undefined
        : !platform.liveAdsEnabled
        ? 'Waiting for Google AdSense for Platforms (AFP Transparent) approval for Brivu.'
        : account?.onboardingStatus !== 'approved'
        ? 'Waiting for your AFP publisher sub-account to be approved by Google.'
        : 'Waiting for Google to mark this site READY after review.',
      adClient: readyToDeploy ? clientPubId : undefined,
      adHost: readyToDeploy ? hostPubId : undefined,
      adSnippet,
      adsTxtLines,
      adsTxtTargetUrl:
        site.siteType === 'brivu_page' ? platform.adsTxtUrl : `https://${site.domain}/ads.txt`,
      creatorSharePercent: platform.creatorSharePercent,
      platformSharePercent: platform.platformSharePercent,
      instructions,
    };
    return jsonRes(payload, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/sites/verify-ads-txt' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const siteId = String(body?.siteId || '').trim();
    const siteRow = await db
      .prepare(`SELECT * FROM afp_sites WHERE id = ? AND user_email = ? LIMIT 1`)
      .bind(siteId, ownerEmail)
      .first()
      .catch(() => null);
    if (!siteRow) {
      return jsonRes({ ok: false, error: 'Site not found.' }, 404, corsHeaders);
    }
    if (!platform.liveAdsEnabled) {
      return jsonRes(
        {
          ok: false,
          error: 'ads.txt verification activates automatically once Google approves Brivu and issues your AFP publisher IDs.',
        },
        400,
        corsHeaders
      );
    }
    const safeDomain = normalizeSiteDomain(siteRow.domain);
    if (!safeDomain) {
      return jsonRes({ ok: false, error: 'Invalid site domain.' }, 400, corsHeaders);
    }
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    const hostBare = extractBarePubId(normalizeHostPublisherId(env.AFP_HOST_PUBLISHER_ID));
    const clientBare = extractBarePubId(normalizeCreatorPublisherId(accountRow?.publisher_id));
    if (!hostBare || !clientBare) {
      return jsonRes(
        { ok: false, error: 'Both Brivu host and creator AFP publisher IDs are required before verifying ads.txt.' },
        400,
        corsHeaders
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let txt = '';
    try {
      const fetchRes = await fetch(`https://${safeDomain}/ads.txt`, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'BrivuAfpAdsTxtVerifier/1.0' },
      });
      if (!fetchRes.ok) {
        return jsonRes(
          { ok: false, verified: false, error: `https://${safeDomain}/ads.txt returned HTTP ${fetchRes.status}.` },
          200,
          corsHeaders
        );
      }
      const raw = await fetchRes.text();
      txt = raw.slice(0, 65536).toLowerCase();
    } catch {
      return jsonRes(
        { ok: false, verified: false, error: `Could not reach https://${safeDomain}/ads.txt over HTTPS.` },
        200,
        corsHeaders
      );
    } finally {
      clearTimeout(timer);
    }

    const hasHost =
      txt.includes(hostBare.toLowerCase()) && txt.includes(GOOGLE_ADS_TXT_CERT_ID.toLowerCase());
    const hasCreator =
      txt.includes(clientBare.toLowerCase()) && txt.includes(GOOGLE_ADS_TXT_CERT_ID.toLowerCase());
    const verified = hasHost && hasCreator;
    const now = new Date().toISOString();

    await db
      .prepare(`UPDATE afp_sites SET ads_txt_verified = ?, updated_at = ? WHERE id = ? AND user_email = ?`)
      .bind(verified ? 1 : 0, now, siteId, ownerEmail)
      .run();
    await logAfpEvent(db, String(siteRow.publisher_account_id), ownerEmail, 'ads_txt_checked', {
      domain: safeDomain,
      verified,
      hasHost,
      hasCreator,
    });

    return jsonRes(
      {
        ok: true,
        verified,
        hasHost,
        hasCreator,
        message: verified
          ? `Verified! Both Brivu host and creator lines were found at https://${safeDomain}/ads.txt.`
          : `Missing required line(s) at https://${safeDomain}/ads.txt (Host line: ${hasHost ? 'found' : 'missing'}, Creator line: ${hasCreator ? 'found' : 'missing'}).`,
      },
      200,
      corsHeaders
    );
  }

  if (url.pathname === '/api/afp/sites/request-review' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const siteId = String(body?.siteId || '').trim();
    const siteRow = await db
      .prepare(`SELECT * FROM afp_sites WHERE id = ? AND user_email = ? LIMIT 1`)
      .bind(siteId, ownerEmail)
      .first()
      .catch(() => null);
    if (!siteRow) {
      return jsonRes({ ok: false, error: 'Site not found.' }, 404, corsHeaders);
    }
    if (!platform.liveAdsEnabled) {
      return jsonRes(
        {
          ok: false,
          error: 'Site reviews cannot be submitted to Google until Google approves Brivu for AFP Transparent.',
        },
        400,
        corsHeaders
      );
    }
    if (!siteRow.google_site_name) {
      return jsonRes(
        { ok: false, error: 'Site is not yet linked to a Google AFP sub-account. Run Sync first.' },
        400,
        corsHeaders
      );
    }
    const revRes = await afpGoogleFetch(env, `${AFP_BASE}/${siteRow.google_site_name}:requestReview`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (!revRes.ok) {
      return jsonRes({ ok: false, error: revRes.error || 'Google AFP review request failed.' }, 502, corsHeaders);
    }
    const now = new Date().toISOString();
    await db
      .prepare(`UPDATE afp_sites SET review_state = 'GETTING_READY', updated_at = ? WHERE id = ? AND user_email = ?`)
      .bind(now, siteId, ownerEmail)
      .run();
    await logAfpEvent(db, String(siteRow.publisher_account_id), ownerEmail, 'site_review_requested', {
      domain: siteRow.domain,
    });
    return jsonRes({ ok: true }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/sites/toggle' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const siteId = String(body?.siteId || '').trim();
    const enabled = Boolean(body?.enabled);
    const siteRow = await db
      .prepare(`SELECT * FROM afp_sites WHERE id = ? AND user_email = ? LIMIT 1`)
      .bind(siteId, ownerEmail)
      .first()
      .catch(() => null);
    if (!siteRow) {
      return jsonRes({ ok: false, error: 'Site not found.' }, 404, corsHeaders);
    }
    if (enabled && (!platform.liveAdsEnabled || siteRow.review_state !== 'READY')) {
      return jsonRes(
        { ok: false, error: 'Ads can only be enabled once Google approves Brivu and marks this site READY.' },
        400,
        corsHeaders
      );
    }
    const now = new Date().toISOString();
    await db
      .prepare(`UPDATE afp_sites SET ads_enabled = ?, updated_at = ? WHERE id = ? AND user_email = ?`)
      .bind(enabled ? 1 : 0, now, siteId, ownerEmail)
      .run();
    await logAfpEvent(db, String(siteRow.publisher_account_id), ownerEmail, enabled ? 'site_ads_enabled' : 'site_ads_disabled', {
      domain: siteRow.domain,
    });
    return jsonRes({ ok: true }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/account/toggle-ads' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const enabled = Boolean(body?.enabled);
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    if (!accountRow) {
      return jsonRes({ ok: false, error: 'Publisher account not found.' }, 404, corsHeaders);
    }
    if (enabled && (!platform.liveAdsEnabled || accountRow.onboarding_status !== 'approved')) {
      return jsonRes(
        { ok: false, error: 'Monetization remains disabled until Google approves both Brivu and your publisher account.' },
        400,
        corsHeaders
      );
    }
    const now = new Date().toISOString();
    await db
      .prepare(`UPDATE afp_publisher_accounts SET ads_enabled = ?, updated_at = ? WHERE id = ? AND user_email = ?`)
      .bind(enabled ? 1 : 0, now, String(accountRow.id), ownerEmail)
      .run();
    await logAfpEvent(db, String(accountRow.id), ownerEmail, enabled ? 'account_ads_enabled' : 'account_ads_paused');
    return jsonRes({ ok: true }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/account/close' && request.method === 'POST') {
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    if (!accountRow) {
      return jsonRes({ ok: false, error: 'Publisher account not found.' }, 404, corsHeaders);
    }
    if (platform.liveAdsEnabled && accountRow.google_account_name) {
      const closeRes = await afpGoogleFetch(env, `${AFP_BASE}/${accountRow.google_account_name}:close`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (!closeRes.ok) {
        return jsonRes(
          { ok: false, error: closeRes.error || 'Google AFP could not close the sub-account.' },
          502,
          corsHeaders
        );
      }
    }
    const now = new Date().toISOString();
    await db
      .prepare(
        `UPDATE afp_publisher_accounts
         SET onboarding_status = 'closed', ads_enabled = 0, payments_status = 'Account Closed', updated_at = ?
         WHERE id = ? AND user_email = ?`
      )
      .bind(now, String(accountRow.id), ownerEmail)
      .run();
    await db
      .prepare(`UPDATE afp_sites SET ads_enabled = 0, review_state = 'DISABLED', updated_at = ? WHERE user_email = ?`)
      .bind(now, ownerEmail)
      .run();
    await logAfpEvent(db, String(accountRow.id), ownerEmail, 'account_closed');
    return jsonRes({ ok: true }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/sync' && request.method === 'POST') {
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    if (!accountRow) {
      return jsonRes({ ok: false, error: 'No AFP publisher registration found.' }, 404, corsHeaders);
    }
    const res = await syncSingleAccountFromGoogle(env, db, mapAccountRow(accountRow));
    if (!res.ok) {
      return jsonRes({ ok: false, error: res.error || 'Sync failed.' }, 400, corsHeaders);
    }
    return jsonRes({ ok: true, syncedRows: res.syncedRows }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/reports' && request.method === 'GET') {
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    const earnings = await loadCreatorEarnings(
      db,
      ownerEmail,
      url.searchParams.get('range'),
      platform,
      accountRow ? mapAccountRow(accountRow) : null
    );
    return jsonRes({ ok: true, platform, earnings }, 200, corsHeaders);
  }

  if (url.pathname === '/api/afp/reports/export' && request.method === 'GET') {
    const accountRow = await db
      .prepare(`SELECT * FROM afp_publisher_accounts WHERE user_email = ? LIMIT 1`)
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    const earnings = await loadCreatorEarnings(
      db,
      ownerEmail,
      url.searchParams.get('range'),
      platform,
      accountRow ? mapAccountRow(accountRow) : null
    );
    const header = [
      'Date',
      'Currency',
      'Gross Revenue',
      `Your Share (${platform.creatorSharePercent}%)`,
      `Brivu Commission (${platform.platformSharePercent}%)`,
      'Impressions',
      'Clicks',
      'Page Views',
      'Page RPM',
      'Source',
    ];
    const csvLines = [header.map(csvCell).join(',')];
    for (const r of earnings.rows) {
      csvLines.push(
        [
          r.reportDate,
          r.currency,
          r.grossEarnings.toFixed(4),
          r.creatorShareEarnings.toFixed(4),
          r.platformCommissionEarnings.toFixed(4),
          r.impressions,
          r.clicks,
          r.pageViews,
          r.pageViewsRpm.toFixed(2),
          r.source,
        ]
          .map(csvCell)
          .join(',')
      );
    }
    return new Response(csvLines.join('\n'), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="brivu-afp-earnings-${earnings.summary.range}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return jsonRes({ ok: false, error: 'Unknown AFP endpoint.' }, 404, corsHeaders);
}
