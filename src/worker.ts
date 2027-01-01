import {
  buildAdminAllowedPages,
  buildAdminOrderPermissions,
  buildAdminQrPermissions,
  cleanupMonthlyOrderNotifications,
  ensureHospitalityD1Tables,
  handleHospitalityApiRequest,
  loadBusinessConfig,
  loadFacilitiesFromD1,
  loadFacilityUsagesFromD1,
  parseAdminMemberRow,
  parseWorkerRow,
  resolveActorContext,
  resolveAdminAssignmentForOwner,
  resolveBranchAssignmentForOwner,
  sanitizeBranchDoc,
  upsertOrderToD1,
} from './server/hospitalityApi';
import { getCategoryPathNames } from './utils/categoryTree';
import {
  ensureIntegrationsD1Tables,
  handleIntegrationsRoutes,
  runScheduledSocialPostsSweep,
} from './server/integrationsApi';
import {
  ATPROTO_CLIENT_METADATA_PATH,
  ATPROTO_JWKS_PATH,
  handleAtprotoPublicMetadataRoutes,
} from './server/atprotoOAuth';
import {
  handleAfpAdsTxt,
  handleAfpRoutes,
} from './server/afpMonetizationApi';
import {
  ensurePesapalD1Tables,
  handlePesapalRoutes,
} from './server/pesapalSubscriptionApi';
import {
  BRIIVU_ROOT_DOMAIN,
  buildSubdomainCandidatesFromName,
  buildSubdomainOrigin,
  extractBusinessSubdomainFromHostname,
  isMeaningfulBusinessNameForSubdomain,
  sanitizeSubdomainSlug,
  validateSubdomainCandidate,
} from './utils/subdomain';

export interface Env {
  ASSETS: {
    fetch: (request: Request | string) => Promise<Response>;
  };
  DB?: any;
  brivu_db?: any;
  d1?: any;
  D1?: any;
  brivu_d1?: any;
  DATABASE?: any;
  BUCKET?: any;
  brivu_bucket?: any;
  MY_BUCKET?: any;
  r2?: any;
  R2?: any;
  brivu_r2?: any;
  BRIVU_BUCKET?: any;
  APP_URL?: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_MAPS_API_KEY?: string;
  GOOGLE_ADS_DEVELOPER_TOKEN?: string;
  AFP_APPROVED?: string;
  AFP_PLATFORM_ID?: string;
  AFP_HOST_PUBLISHER_ID?: string;
  AFP_SERVICE_ACCOUNT_JSON?: string;
  AFP_CREATOR_SHARE_PERCENT?: string;
  AFP_PLATFORM_SHARE_PERCENT?: string;
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  META_VERIFY_TOKEN?: string;
  META_REDIRECT_URI?: string;
  META_INSTAGRAM_CONFIG_ID?: string;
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
  ADMIN_SECRET?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  FCM_SERVICE_ACCOUNT_JSON?: string;
  BREVO_API_KEY?: string;
  BREVO_WELCOME_LIST_ID?: string;
  BREVO_WELCOME_TEMPLATE_ID?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  PESAPAL_CONSUMER_KEY?: string;
  PESAPAL_CONSUMER_SECRET?: string;
  PESAPAL_IPN_ID?: string;
  PESAPAL_ENV?: string;
  PESAPAL_API_BASE?: string;
}

interface CachedFcmToken {
  accessToken: string;
  projectId: string;
  expiresAt: number;
}

let fcmOAuthCache: CachedFcmToken | null = null;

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

async function getFcmAccessToken(env: Env): Promise<{ accessToken: string; projectId: string } | null> {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON || env.FCM_SERVICE_ACCOUNT_JSON;
  if (!raw || !raw.trim()) return null;

  if (fcmOAuthCache && Date.now() < fcmOAuthCache.expiresAt - 5 * 60 * 1000) {
    return { accessToken: fcmOAuthCache.accessToken, projectId: fcmOAuthCache.projectId };
  }

  let sa: any;
  try {
    sa = JSON.parse(raw);
  } catch {
    return null;
  }
  const clientEmail = String(sa?.client_email || '').trim();
  const privateKeyPem = String(sa?.private_key || '').trim();
  const projectId = String(sa?.project_id || '').trim();
  if (!clientEmail || !privateKeyPem || !projectId) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = encodeBase64UrlJson({ alg: 'RS256', typ: 'JWT' });
  const claimB64 = encodeBase64UrlJson({
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const signingInput = `${headerB64}.${claimB64}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${encodeBase64UrlBytes(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(assertion)}`,
  });
  if (!tokenRes.ok) return null;

  const tokenData: any = await tokenRes.json().catch(() => null);
  const accessToken = String(tokenData?.access_token || '').trim();
  const expiresIn = Math.max(300, Number(tokenData?.expires_in || 3600));
  if (!accessToken) return null;

  fcmOAuthCache = {
    accessToken,
    projectId,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  return { accessToken, projectId };
}

async function sendFcmPushForRecipients(
  env: Env,
  params: {
    db: any;
    ownerEmail: string;
    recipientIds: string[];
    title: string;
    body: string;
    order: any;
    statusLabel: string;
    tag: string;
  }
): Promise<void> {
  if (!params.db || !params.recipientIds || params.recipientIds.length === 0) return;
  const auth = await getFcmAccessToken(env).catch(() => null);
  if (!auth) return;

  const placeholders = params.recipientIds.map(() => '?').join(', ');
  const tokenRows: any = await params.db
    .prepare(
      `SELECT id, token, platform
       FROM push_device_tokens
       WHERE LOWER(user_email) = ?
         AND enabled = 1
         AND actor_id IN (${placeholders})`
    )
    .bind(params.ownerEmail.toLowerCase().trim(), ...params.recipientIds)
    .all()
    .catch(() => ({ results: [] }));

  const rows: any[] = tokenRows?.results || [];
  if (rows.length === 0) return;

  const uniqueTokens = new Map<string, { id: string; token: string; platform: string }>();
  for (const r of rows) {
    const t = String(r?.token || '').trim();
    if (!t || t.startsWith('local_notification_only_')) continue;
    if (!uniqueTokens.has(t)) {
      uniqueTokens.set(t, { id: String(r.id), token: t, platform: String(r.platform || 'web') });
    }
  }

  for (const item of uniqueTokens.values()) {
    try {
      const fcmRes = await fetch(`https://fcm.googleapis.com/v1/projects/${auth.projectId}/messages:send`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: item.token,
            notification: {
              title: params.title,
              body: params.body,
            },
            data: {
              type: 'qr_order',
              orderId: String(params.order?.id || ''),
              orderNumber: String(params.order?.orderNumber || ''),
              status: String(params.statusLabel || ''),
              tag: params.tag,
              title: params.title,
              body: params.body,
              actionUrl: '/orders',
            },
            android: {
              priority: 'high',
              collapse_key: params.tag,
              notification: {
                tag: params.tag,
                channel_id: 'brivu_notifications_channel',
                sound: 'default',
              },
            },
            webpush: {
              headers: {
                Urgency: 'high',
                Topic: params.tag,
              },
              notification: {
                title: params.title,
                body: params.body,
                tag: params.tag,
                renotify: true,
                icon: '/icon-192.png',
                badge: '/icon-192.png',
              },
              fcm_options: {
                link: '/orders',
              },
            },
          },
        }),
      });

      if (!fcmRes.ok && (fcmRes.status === 404 || fcmRes.status === 400)) {
        const errText = await fcmRes.text().catch(() => '');
        if (/UNREGISTERED|INVALID_ARGUMENT/i.test(errText)) {
          await params.db
            .prepare('UPDATE push_device_tokens SET enabled = 0, updated_at = ? WHERE id = ?')
            .bind(new Date().toISOString(), item.id)
            .run()
            .catch(() => {});
        }
      }
    } catch {
      // Non-blocking per-device push error
    }
  }
}

let cachedBrevoListIds: { listIds: number[]; fetchedAt: number } | null = null;

function dispatchBackgroundTask(ctx: { waitUntil?: (p: Promise<any>) => void } | undefined, promise: Promise<any>): void {
  const safe = promise.catch((err) => {
    console.warn('Background task note:', err);
  });
  if (ctx?.waitUntil) {
    ctx.waitUntil(safe);
  }
}

async function resolveBrevoWelcomeListIds(env: Env, apiKey: string): Promise<number[]> {
  if (env.BREVO_WELCOME_LIST_ID && env.BREVO_WELCOME_LIST_ID.trim()) {
    const parsed = env.BREVO_WELCOME_LIST_ID
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (parsed.length > 0) return parsed;
  }

  if (cachedBrevoListIds && Date.now() - cachedBrevoListIds.fetchedAt < 60 * 60 * 1000) {
    return cachedBrevoListIds.listIds;
  }

  try {
    const res = await fetch('https://api.brevo.com/v3/contacts/lists?limit=10&offset=0&sort=desc', {
      method: 'GET',
      headers: {
        'api-key': apiKey,
        Accept: 'application/json',
      },
    });
    if (res.ok) {
      const data: any = await res.json().catch(() => null);
      const lists: any[] = Array.isArray(data?.lists) ? data.lists : [];
      if (lists.length > 0) {
        const preferred =
          lists.find((l) => /welcome|brivu|users|signup|general/i.test(String(l?.name || ''))) ||
          lists[0];
        const idNum = Number(preferred?.id);
        if (Number.isFinite(idNum) && idNum > 0) {
          cachedBrevoListIds = { listIds: [idNum], fetchedAt: Date.now() };
          return [idNum];
        }
      }
    }
  } catch {
    // Non-blocking list lookup
  }
  return [];
}

async function sendBrevoWelcomeOnFirstSignup(
  env: Env,
  db: any,
  params: {
    email: string;
    name?: string;
    firstName?: string;
    lastName?: string;
    provider: 'google' | 'email';
  }
): Promise<boolean> {
  const apiKey = String(env.BREVO_API_KEY || '').trim();
  const cleanEmail = normalizeValidEmail(params.email);
  if (!apiKey || !cleanEmail) return false;

  try {
    if (db) {
      await ensureD1Tables(db);
      const row: any = await db
        .prepare('SELECT welcome_email_sent_at FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
        .bind(cleanEmail, cleanEmail)
        .first()
        .catch(() => null);
      if (row?.welcome_email_sent_at) {
        return false;
      }
    }

    const fullName = String(params.name || '').trim() || cleanEmail.split('@')[0] || 'Briivu User';
    const parts = fullName.split(/\s+/);
    const firstName = String(params.firstName || parts[0] || '').trim();
    const lastName = String(params.lastName || parts.slice(1).join(' ') || '').trim();
    const nowIso = new Date().toISOString();

    const listIds = await resolveBrevoWelcomeListIds(env, apiKey);
    const contactPayload: Record<string, any> = {
      email: cleanEmail,
      updateEnabled: true,
      attributes: {
        FIRSTNAME: firstName,
        LASTNAME: lastName,
        FNAME: firstName,
        LNAME: lastName,
        NAME: fullName,
        SIGNUP_PROVIDER: params.provider,
        SIGNED_UP_AT: nowIso,
        BRIVU_PLAN: 'trial',
      },
    };
    if (listIds.length > 0) {
      contactPayload.listIds = listIds;
    }

    // 1. Add/update Brevo contact (triggers list-based & contact-created Welcome Automations)
    const contactRes = await fetch('https://api.brevo.com/v3/contacts', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(contactPayload),
    });

    // 2. Track Brevo custom event (triggers event-based Welcome Automations)
    await fetch('https://api.brevo.com/v3/events', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        event_name: 'user_signed_up',
        event_date: nowIso,
        identifiers: { email_id: cleanEmail },
        contact_properties: {
          FIRSTNAME: firstName,
          LASTNAME: lastName,
          NAME: fullName,
        },
        event_properties: {
          provider: params.provider,
          app: 'Briivu',
        },
      }),
    }).catch(() => {});

    // 3. Optional explicit Brevo transactional welcome template if configured
    const templateIdNum = Number(env.BREVO_WELCOME_TEMPLATE_ID || 0);
    if (Number.isFinite(templateIdNum) && templateIdNum > 0) {
      await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          to: [{ email: cleanEmail, name: fullName }],
          templateId: templateIdNum,
          params: {
            FIRSTNAME: firstName,
            NAME: fullName,
            EMAIL: cleanEmail,
          },
        }),
      }).catch(() => {});
    }

    if (contactRes.ok || contactRes.status === 201 || contactRes.status === 204) {
      if (db) {
        await db
          .prepare('UPDATE users SET welcome_email_sent_at = ? WHERE LOWER(email) = ? OR id = ?')
          .bind(nowIso, cleanEmail, cleanEmail)
          .run()
          .catch(() => {});
      }
      return true;
    }
    return false;
  } catch (err) {
    console.warn('Brevo welcome automation note:', err);
    return false;
  }
}

type ApprovedBrevoAlertType =
  | 'low_stock_alert'
  | 'expiry_warning'
  | 'subscription_renewal_reminder'
  | 'password_reset_security';

async function sendBrevoOperationalAlert(
  env: Env,
  db: any,
  params: {
    type: ApprovedBrevoAlertType;
    recipientEmail: string;
    recipientName?: string;
    dedupeKey?: string;
    subject: string;
    htmlContent: string;
    eventProperties?: Record<string, any>;
  }
): Promise<{ sent: boolean; deduplicated?: boolean }> {
  const apiKey = String(env.BREVO_API_KEY || '').trim();
  const cleanEmail = normalizeValidEmail(params.recipientEmail);
  if (!apiKey || !cleanEmail) return { sent: false };

  const eventNameMap: Record<ApprovedBrevoAlertType, string> = {
    low_stock_alert: 'brivu_low_stock_alert',
    expiry_warning: 'brivu_expiry_warning',
    subscription_renewal_reminder: 'brivu_subscription_renewal_reminder',
    password_reset_security: 'brivu_password_security',
  };

  try {
    if (db && params.dedupeKey) {
      await ensureD1Tables(db);
      const existing: any = await db
        .prepare('SELECT id FROM brevo_notification_log WHERE dedupe_key = ? LIMIT 1')
        .bind(params.dedupeKey)
        .first()
        .catch(() => null);
      if (existing) {
        return { sent: false, deduplicated: true };
      }
    }

    const nowIso = new Date().toISOString();
    const senderEmail = String(env.BREVO_SENDER_EMAIL || '').trim() || 'noreply@briivu.com';
    const senderName = String(env.BREVO_SENDER_NAME || '').trim() || 'Briivu';
    const displayName = String(params.recipientName || '').trim() || cleanEmail.split('@')[0] || 'Briivu User';

    // Fire Brevo automation event
    await fetch('https://api.brevo.com/v3/events', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        event_name: eventNameMap[params.type],
        event_date: nowIso,
        identifiers: { email_id: cleanEmail },
        contact_properties: { NAME: displayName },
        event_properties: params.eventProperties || {},
      }),
    }).catch(() => {});

    // Send transactional email directly via Brevo SMTP API
    const smtpRes = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: cleanEmail, name: displayName }],
        subject: params.subject,
        htmlContent: params.htmlContent,
      }),
    });

    if (smtpRes.ok && db && params.dedupeKey) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO brevo_notification_log (id, user_email, notification_type, dedupe_key, sent_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(`bnl_${generateSecureToken(8)}`, cleanEmail, params.type, params.dedupeKey, nowIso)
        .run()
        .catch(() => {});
    }

    return { sent: smtpRes.ok };
  } catch (err) {
    console.warn('Brevo operational alert note:', err);
    return { sent: false };
  }
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Brivu-Session, X-Sync-Key, X-User-Email, X-User-Id, X-Brivu-Branch-Id, X-Requested-With, Origin, Accept',
  'Access-Control-Max-Age': '86400',
};

// Digital Asset Links for Google Play Deep Links & Credential Sharing domain verification
const ASSET_LINKS_DATA = [
  {
    relation: [
      'delegate_permission/common.handle_all_urls',
      'delegate_permission/common.get_login_creds',
    ],
    target: {
      namespace: 'android_app',
      package_name: 'com.brivu.myapp',
      sha256_cert_fingerprints: [
        '79:9D:31:8F:BE:76:28:28:7E:49:0C:2F:1A:C8:A4:D3:C5:E9:63:C3:14:4A:D2:ED:4C:CA:D5:C0:6D:26:16:31',
        '3B:4E:4B:A1:71:DC:23:9E:DC:C7:8D:5D:16:9E:98:B3:65:74:14:0E:13:F1:6B:F2:BE:0F:D9:CC:89:C7:F1:07',
        'F1:49:EC:19:44:7A:A8:17:84:1D:F9:D8:F3:2D:DB:16:F2:E5:D3:89:14:33:E2:54:15:87:E8:99:A8:80:3F:DE',
      ],
    },
  },
];

// Flexible detector for any attached R2 storage bucket
export function getR2Bucket(env: any): any {
  if (env.BUCKET && typeof env.BUCKET.put === 'function') return env.BUCKET;
  if (env.brivu_bucket && typeof env.brivu_bucket.put === 'function') return env.brivu_bucket;
  if (env.MY_BUCKET && typeof env.MY_BUCKET.put === 'function') return env.MY_BUCKET;
  if (env.r2 && typeof env.r2.put === 'function') return env.r2;
  if (env.R2 && typeof env.R2.put === 'function') return env.R2;
  if (env.brivu_r2 && typeof env.brivu_r2.put === 'function') return env.brivu_r2;
  if (env.BRIVU_BUCKET && typeof env.BRIVU_BUCKET.put === 'function') return env.BRIVU_BUCKET;
  if (env.STORAGE && typeof env.STORAGE.put === 'function') return env.STORAGE;
  if (env.FILES && typeof env.FILES.put === 'function') return env.FILES;
  for (const [key, val] of Object.entries(env)) {
    if (key !== 'ASSETS' && val && typeof val === 'object' && typeof (val as any).put === 'function' && typeof (val as any).get === 'function') {
      return val;
    }
  }
  return null;
}

// Flexible detector for any attached D1 relational database
export function getD1Database(env: any): any {
  if (env.DB && typeof env.DB.prepare === 'function') return env.DB;
  if (env.brivu_db && typeof env.brivu_db.prepare === 'function') return env.brivu_db;
  if (env.d1 && typeof env.d1.prepare === 'function') return env.d1;
  if (env.D1 && typeof env.D1.prepare === 'function') return env.D1;
  if (env.brivu_d1 && typeof env.brivu_d1.prepare === 'function') return env.brivu_d1;
  if (env.BRIVU_DB && typeof env.BRIVU_DB.prepare === 'function') return env.BRIVU_DB;
  if (env.DATABASE && typeof env.DATABASE.prepare === 'function') return env.DATABASE;
  if (env.db && typeof env.db.prepare === 'function') return env.db;
  for (const [key, val] of Object.entries(env)) {
    if (val && typeof val === 'object' && typeof (val as any).prepare === 'function' && typeof (val as any).batch === 'function') {
      return val;
    }
  }
  return null;
}

// Brivu Session Management Policy:
// - 7-day inactivity timeout (sliding window updated on active usage)
// - 90-day absolute max lifetime per session from creation
// - 5-minute D1 write throttle for active session heartbeats
// - 15 active devices max per account (oldest inactive evicted only above cap)
const BRIVU_SESSION_INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000;
const BRIVU_SESSION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const BRIVU_SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;
const MAX_ACTIVE_SESSIONS_PER_USER = 15;
const SESSION_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;
let lastSessionCleanupAt = 0;

export const ADMIN_LIFETIME_EMAILS = new Set([
  'shapesmm7@gmail.com',
  'tabsmrman@gmail.com',
]);

export function isAdminLifetimeEmail(email?: string | null): boolean {
  const clean = String(email || '').toLowerCase().trim();
  return Boolean(clean && ADMIN_LIFETIME_EMAILS.has(clean));
}

interface CachedGoogleJwks {
  keys: JsonWebKey[];
  expiresAt: number;
}

let googleJwksCache: CachedGoogleJwks | null = null;

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padded = base64Url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((base64Url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPartJson(part: string): any {
  const bytes = base64UrlToUint8Array(part);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

async function fetchGoogleJwks(forceRefresh = false): Promise<JsonWebKey[]> {
  if (!forceRefresh && googleJwksCache && Date.now() < googleJwksCache.expiresAt && googleJwksCache.keys.length > 0) {
    return googleJwksCache.keys;
  }

  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
    cf: { cacheTtl: 1800, cacheEverything: true },
  } as RequestInit);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public certificates (HTTP ${res.status})`);
  }

  const cacheControl = res.headers.get('Cache-Control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Math.max(60, Math.min(3600, parseInt(maxAgeMatch[1], 10))) * 1000 : 1800 * 1000;

  const data: any = await res.json();
  const keys = Array.isArray(data?.keys) ? (data.keys as JsonWebKey[]) : [];
  if (keys.length === 0) {
    throw new Error('Google public certificate set is empty');
  }

  googleJwksCache = {
    keys,
    expiresAt: Date.now() + maxAgeMs,
  };
  return keys;
}

interface VerifiedGoogleClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  givenName: string;
  familyName: string;
  picture: string;
  exp: number;
}

async function verifyGoogleIdToken(idToken: string, expectedAudience: string): Promise<VerifiedGoogleClaims> {
  const cleanToken = (idToken || '').trim();
  const parts = cleanToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Google ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: any;
  let payload: any;
  try {
    header = decodeJwtPartJson(headerB64);
    payload = decodeJwtPartJson(payloadB64);
  } catch {
    throw new Error('Invalid Google ID token encoding.');
  }

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported or missing Google ID token signing algorithm/key ID.');
  }

  let keys = await fetchGoogleJwks(false);
  let matchingJwk: any = keys.find((k: any) => k.kid === header.kid);
  if (!matchingJwk) {
    // Handle Google key rotation by forcing a single JWK refresh
    keys = await fetchGoogleJwks(true);
    matchingJwk = keys.find((k: any) => k.kid === header.kid);
  }
  if (!matchingJwk) {
    throw new Error('Matching Google signing certificate not found.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    matchingJwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToUint8Array(signatureB64);
  const isSignatureValid = await crypto.subtle.verify(
    { name: 'RSASSA-PKCS1-v1_5' },
    cryptoKey,
    signatureBytes,
    signingInput
  );

  if (!isSignatureValid) {
    throw new Error('Google ID token cryptographic signature verification failed.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const iss = String(payload?.iss || '');
  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
    throw new Error('Invalid Google ID token issuer.');
  }

  const aud = String(payload?.aud || '');
  if (!expectedAudience || aud !== expectedAudience) {
    throw new Error('Google ID token audience mismatch. Ensure GOOGLE_WEB_CLIENT_ID matches the Web Client ID in Google Cloud project Brivu.');
  }

  const exp = Number(payload?.exp || 0);
  if (!exp || exp + 60 < nowSec) {
    throw new Error('Google ID token has expired. Please sign in again.');
  }

  const nbf = Number(payload?.nbf || 0);
  if (nbf && nbf - 60 > nowSec) {
    throw new Error('Google ID token is not valid yet.');
  }

  const sub = String(payload?.sub || '').trim();
  const email = String(payload?.email || '').toLowerCase().trim();
  const emailVerified = payload?.email_verified === true || payload?.email_verified === 'true';

  if (!sub || !email || !email.includes('@')) {
    throw new Error('Google ID token is missing required user subject or email claims.');
  }
  if (!emailVerified) {
    throw new Error('Your Google account email is not verified.');
  }

  const givenName = String(payload?.given_name || '').trim();
  const familyName = String(payload?.family_name || '').trim();
  const name = String(payload?.name || `${givenName} ${familyName}`.trim() || email.split('@')[0] || 'Google User').trim();
  const picture = String(payload?.picture || '').trim();

  return {
    sub,
    email,
    emailVerified: true,
    name,
    givenName,
    familyName,
    picture,
    exp,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function generateSecureToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

function isValidBrivuSessionTokenFormat(token: string): boolean {
  const clean = (token || '').trim();
  if (!clean || clean.length < 32 || clean.length > 128) return false;
  if (clean.includes('@') || /\s/.test(clean)) return false;
  return /^[A-Za-z0-9_-]{32,128}$/.test(clean);
}

function extractBrivuSessionToken(request: Request): string {
  const direct = (request.headers.get('X-Brivu-Session') || '').trim();
  if (direct && isValidBrivuSessionTokenFormat(direct)) {
    return direct;
  }
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    // Static email values stored in legacy apiKey field are not cryptographic session tokens
    if (token && isValidBrivuSessionTokenFormat(token)) {
      return token;
    }
  }
  return '';
}

function hasAnySessionCredentialHeader(request: Request): boolean {
  const direct = (request.headers.get('X-Brivu-Session') || '').trim();
  if (direct) return true;
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const candidate = authHeader.slice(7).trim();
    if (candidate && !candidate.includes('@')) {
      return true;
    }
  }
  return false;
}

function parseDeviceLabel(userAgentHeader?: string | null): string {
  const ua = String(userAgentHeader || '').trim();
  if (!ua) return 'Briivu Device';
  if (/Brii?vu|Capacitor|wv\)/i.test(ua) && /Android/i.test(ua)) return 'Briivu Android App';
  let os = 'Device';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = '';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  const label = browser ? `${browser} on ${os}` : os;
  return label.slice(0, 64);
}

const PBKDF2_ITERATIONS = 100000;

function normalizeValidEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.toLowerCase().trim();
  if (!clean || clean.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return null;
  return clean;
}

function validatePasswordStrength(
  raw: unknown
): { ok: true; password: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.length === 0) {
    return { ok: false, error: 'Password is required.' };
  }
  if (raw.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (raw.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  return { ok: true, password: raw };
}

function hexToBytes(hex: string): Uint8Array {
  const clean = (hex || '').trim();
  const len = Math.floor(clean.length / 2);
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return bytes;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const normA = (a || '').toLowerCase();
  const normB = (b || '').toLowerCase();
  const len = Math.max(normA.length, normB.length);
  let diff = normA.length ^ normB.length;
  for (let i = 0; i < len; i++) {
    const codeA = i < normA.length ? normA.charCodeAt(i) : 0;
    const codeB = i < normB.length ? normB.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

async function hashPasswordPBKDF2(
  password: string,
  existingSaltHex?: string
): Promise<{ hashHex: string; saltHex: string }> {
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = existingSaltHex || bytesToHex(saltBytes);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    hashHex: bytesToHex(new Uint8Array(derivedBits)),
    saltHex,
  };
}

async function verifyPasswordPBKDF2(
  password: string,
  storedHashHex: string,
  storedSaltHex: string
): Promise<boolean> {
  if (!storedHashHex || !storedSaltHex) return false;
  try {
    const { hashHex } = await hashPasswordPBKDF2(password, storedSaltHex);
    return constantTimeEqualHex(hashHex, storedHashHex);
  } catch {
    return false;
  }
}

async function cleanupExpiredBrivuSessions(db: any, nowMs = Date.now()): Promise<number> {
  if (!db) return 0;
  try {
    await ensureD1Tables(db);
    const maxCreatedCutoff = nowMs - BRIVU_SESSION_MAX_AGE_MS;
    const res: any = await db
      .prepare(
        `DELETE FROM brivu_sessions
         WHERE revoked_at IS NOT NULL
            OR expires_at <= ?
            OR (created_at > 0 AND created_at <= ?)`
      )
      .bind(nowMs, maxCreatedCutoff)
      .run()
      .catch(() => null);
    return Number(res?.meta?.changes || 0);
  } catch {
    return 0;
  }
}

function maybeCleanupExpiredSessions(db: any, ctx?: any, nowMs = Date.now()): void {
  if (!db || nowMs - lastSessionCleanupAt < SESSION_CLEANUP_INTERVAL_MS) return;
  lastSessionCleanupAt = nowMs;
  const task = cleanupExpiredBrivuSessions(db, nowMs).catch(() => 0);
  if (ctx?.waitUntil) {
    ctx.waitUntil(task);
  }
}

async function issueBrivuSession(
  db: any,
  ctx: any,
  user: { id: string; email: string },
  googleSub?: string | null,
  request?: Request,
  sessionContext?: {
    workerId?: string | null;
    businessOwnerEmail?: string | null;
    branchId?: string | null;
    isWorkerSession?: boolean;
    isAssignedAdmin?: boolean;
    adminMemberId?: string | null;
  }
): Promise<{ rawSessionToken: string; expiresAt: number; sessionId: string }> {
  const rawSessionToken = generateSecureToken(32);
  const nowMs = Date.now();
  const expiresAt = nowMs + BRIVU_SESSION_INACTIVITY_MS;
  const sessionId = `bsess_${generateSecureToken(12)}`;
  const deviceLabel = parseDeviceLabel(request?.headers?.get('User-Agent'));
  const normalizedEmail = String(user.email || '').toLowerCase().trim();
  const isWorkerSessionFlag = sessionContext?.isWorkerSession ? 1 : 0;
  const isAssignedAdminFlag = sessionContext?.isAssignedAdmin ? 1 : 0;
  const cleanBizOwner = sessionContext?.businessOwnerEmail
    ? String(sessionContext.businessOwnerEmail).toLowerCase().trim()
    : null;

  if (db) {
    try {
      await ensureD1Tables(db);
      const tokenHash = await sha256Hex(rawSessionToken);
      await db.prepare(`
        INSERT INTO brivu_sessions (
          id, token_hash, user_id, user_email, google_sub,
          worker_id, business_owner_email, branch_id, is_worker_session, is_assigned_admin, admin_member_id,
          device_label, created_at, expires_at, last_seen_at, revoked_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).bind(
        sessionId,
        tokenHash,
        user.id,
        normalizedEmail,
        googleSub || null,
        sessionContext?.workerId || null,
        cleanBizOwner,
        sessionContext?.branchId || null,
        isWorkerSessionFlag,
        isAssignedAdminFlag,
        sessionContext?.adminMemberId || null,
        deviceLabel,
        nowMs,
        expiresAt,
        nowMs
      ).run();

      // Background cleanup: purge expired rows + enforce multi-device active cap (newest 15 kept)
      const maintenanceTask = (async () => {
        await cleanupExpiredBrivuSessions(db, nowMs);
        if (normalizedEmail) {
          await db
            .prepare(
              `DELETE FROM brivu_sessions
               WHERE LOWER(user_email) = ?
                 AND id NOT IN (
                   SELECT id FROM brivu_sessions
                   WHERE LOWER(user_email) = ?
                     AND revoked_at IS NULL
                     AND expires_at > ?
                   ORDER BY last_seen_at DESC, created_at DESC
                   LIMIT ?
                 )`
            )
            .bind(normalizedEmail, normalizedEmail, nowMs, MAX_ACTIVE_SESSIONS_PER_USER)
            .run()
            .catch(() => {});
        }
      })().catch(() => {});

      if (ctx?.waitUntil) {
        ctx.waitUntil(maintenanceTask);
      } else {
        await maintenanceTask;
      }
    } catch (sessErr) {
      console.warn('D1 brivu_sessions insert note:', sessErr);
    }
  }

  return { rawSessionToken, expiresAt, sessionId };
}

const DAY_MS = 24 * 60 * 60 * 1000;

function pickEarliestValidPastIso(nowIso: string, ...candidates: Array<unknown>): string {
  const nowMs = Date.parse(nowIso) || Date.now();
  let bestMs = nowMs;
  let bestIso = nowIso;
  for (const cand of candidates) {
    if (typeof cand !== 'string' || !cand.trim()) continue;
    const ms = Date.parse(cand);
    // Reject invalid dates or future-dated timestamps (anti-tamper guard)
    if (!isNaN(ms) && ms > 1577836800000 && ms <= nowMs + 60_000 && ms < bestMs) {
      bestMs = ms;
      bestIso = new Date(ms).toISOString();
    }
  }
  return bestIso;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const encA = new TextEncoder().encode(a || '');
  const encB = new TextEncoder().encode(b || '');
  const len = Math.max(encA.length, encB.length);
  let diff = encA.length ^ encB.length;
  for (let i = 0; i < len; i++) {
    const ba = i < encA.length ? encA[i] : 0;
    const bb = i < encB.length ? encB[i] : 0;
    diff |= ba ^ bb;
  }
  return diff === 0;
}

function verifyAdminSecretRequest(request: Request, env: Env): { ok: boolean; status: number; error?: string } {
  const configuredSecret = String(env?.ADMIN_SECRET || '').trim();
  if (!configuredSecret) {
    return { ok: false, status: 503, error: 'ADMIN_SECRET is not configured on the server.' };
  }
  const authHeader = request.headers.get('Authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = (request.headers.get('X-Admin-Secret') || '').trim();
  const candidate = headerToken || bearerToken;
  if (!candidate || !timingSafeStringEqual(candidate, configuredSecret)) {
    return { ok: false, status: 403, error: 'Forbidden: valid admin credentials required.' };
  }
  return { ok: true, status: 200 };
}

interface AuthenticatedSessionResult {
  sessionId: string;
  userId: string;
  userEmail: string;
  googleSub?: string | null;
  deviceLabel?: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  isWorkerSession?: boolean;
  workerId?: string;
  businessOwnerEmail?: string;
  branchId?: string;
  isAssignedAdmin?: boolean;
  adminMemberId?: string;
}

async function resolveAuthenticatedSession(
  request: Request,
  db: any,
  ctx?: any,
  options?: { forceTouch?: boolean }
): Promise<AuthenticatedSessionResult | null> {
  if (!db) return null;
  const rawToken = extractBrivuSessionToken(request);
  if (!rawToken) return null;
  try {
    const tokenHash = await sha256Hex(rawToken);
    const sessionQuery = () =>
      db
        .prepare(
          `SELECT id, user_id, user_email, google_sub, device_label, created_at, expires_at, last_seen_at, revoked_at,
                  worker_id, business_owner_email, branch_id, is_worker_session, is_assigned_admin, admin_member_id
           FROM brivu_sessions WHERE token_hash = ? LIMIT 1`
        )
        .bind(tokenHash)
        .first();
    let sessionRow: any = null;
    try {
      sessionRow = await sessionQuery();
    } catch {
      await ensureD1Tables(db);
      sessionRow = await sessionQuery().catch(() => null);
    }
    if (!sessionRow) return null;

    const nowMs = Date.now();
    const createdAt = Number(sessionRow.created_at) || nowMs;
    const currentExpiresAt = Number(sessionRow.expires_at) || 0;
    const lastSeenAt = Number(sessionRow.last_seen_at) || createdAt;
    const maxExpiresAt = createdAt + BRIVU_SESSION_MAX_AGE_MS;

    if (sessionRow.revoked_at || currentExpiresAt <= nowMs || nowMs >= maxExpiresAt) {
      const removeExpired = db.prepare('DELETE FROM brivu_sessions WHERE id = ?').bind(sessionRow.id).run().catch(() => {});
      if (ctx?.waitUntil) {
        ctx.waitUntil(removeExpired);
      } else {
        await removeExpired;
      }
      return null;
    }

    const userEmail = String(sessionRow.user_email || sessionRow.user_id || '').toLowerCase().trim();
    if (!userEmail || !userEmail.includes('@')) return null;

    const businessOwnerEmail = sessionRow.business_owner_email
      ? String(sessionRow.business_owner_email).toLowerCase().trim()
      : undefined;
    const isWorkerSession = Number(sessionRow.is_worker_session) === 1 || Boolean(sessionRow.worker_id);
    const isAssignedAdmin =
      Number(sessionRow.is_assigned_admin) === 1 ||
      Boolean(sessionRow.admin_member_id) ||
      Boolean(businessOwnerEmail && businessOwnerEmail.includes('@') && businessOwnerEmail !== userEmail && !isWorkerSession);

    if (isWorkerSession && sessionRow.worker_id && businessOwnerEmail) {
      const wRow: any = await db
        .prepare('SELECT is_active FROM staff_directory WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
        .bind(String(sessionRow.worker_id), businessOwnerEmail)
        .first()
        .catch(() => null);
      if (!wRow || (wRow.is_active !== null && wRow.is_active !== undefined && Number(wRow.is_active) === 0)) {
        return null;
      }
    }

    const nextExpiresAt = Math.min(nowMs + BRIVU_SESSION_INACTIVITY_MS, maxExpiresAt);
    const shouldTouch =
      Boolean(options?.forceTouch) ||
      nowMs - lastSeenAt >= BRIVU_SESSION_TOUCH_INTERVAL_MS ||
      Math.abs(currentExpiresAt - nextExpiresAt) > 10 * 60 * 1000;

    if (shouldTouch) {
      const touchPromise = db
        .prepare('UPDATE brivu_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ? AND revoked_at IS NULL')
        .bind(nowMs, nextExpiresAt, sessionRow.id)
        .run()
        .catch(() => {});
      if (ctx?.waitUntil && !options?.forceTouch) {
        ctx.waitUntil(touchPromise);
      } else {
        await touchPromise;
      }
    }

    maybeCleanupExpiredSessions(db, ctx, nowMs);

    return {
      sessionId: String(sessionRow.id),
      userId: String(sessionRow.user_id || userEmail),
      userEmail,
      googleSub: sessionRow.google_sub || null,
      deviceLabel: sessionRow.device_label ? String(sessionRow.device_label) : undefined,
      createdAt,
      lastSeenAt: shouldTouch ? nowMs : lastSeenAt,
      expiresAt: shouldTouch ? nextExpiresAt : currentExpiresAt,
      isWorkerSession,
      workerId: sessionRow.worker_id ? String(sessionRow.worker_id) : undefined,
      businessOwnerEmail,
      branchId: sessionRow.branch_id ? String(sessionRow.branch_id) : undefined,
      isAssignedAdmin,
      adminMemberId: sessionRow.admin_member_id ? String(sessionRow.admin_member_id) : undefined,
    };
  } catch {
    return null;
  }
}

async function verifySessionIfHeaderPresent(
  request: Request,
  db: any,
  ctx?: any,
  claimedEmail?: string
): Promise<{
  ok: boolean;
  session: AuthenticatedSessionResult | null;
  response?: Response;
}> {
  if (!hasAnySessionCredentialHeader(request)) {
    return { ok: true, session: null };
  }
  const rawToken = extractBrivuSessionToken(request);
  if (!rawToken) {
    return {
      ok: false,
      session: null,
      response: new Response(
        JSON.stringify({
          ok: false,
          authenticated: false,
          expired: true,
          error: 'Invalid Briivu session credential. Please sign in again.',
        }),
        { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      ),
    };
  }
  const session = await resolveAuthenticatedSession(request, db, ctx);
  if (!session) {
    return {
      ok: false,
      session: null,
      response: new Response(
        JSON.stringify({
          ok: false,
          authenticated: false,
          expired: true,
          error: 'Your Briivu session has expired. Please sign in again.',
        }),
        { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      ),
    };
  }
  if (session.isAssignedAdmin && session.businessOwnerEmail && db) {
    const rawAdminMemberId = String(session.adminMemberId || '').trim();
    if (rawAdminMemberId.startsWith('branch:')) {
      const branchRes = await resolveBranchAssignmentForOwner(
        db,
        session.businessOwnerEmail,
        session.userEmail,
        rawAdminMemberId.slice('branch:'.length) || session.branchId
      );
      if (!branchRes.found || branchRes.deactivated || !branchRes.branch) {
        return {
          ok: false,
          session,
          response: new Response(
            JSON.stringify({
              ok: false,
              authenticated: false,
              error: 'Your branch access has been deactivated or removed by the business owner.',
            }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          ),
        };
      }
    } else {
      const adminRes = await resolveAdminAssignmentForOwner(
        db,
        session.businessOwnerEmail,
        session.userEmail,
        session.workerId
      );
      if (!adminRes.found || adminRes.deactivated || !adminRes.permissions) {
        return {
          ok: false,
          session,
          response: new Response(
            JSON.stringify({
              ok: false,
              authenticated: false,
              error: 'Your admin access has been deactivated or removed by the business owner.',
            }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          ),
        };
      }
    }
  }
  const normalizedClaim = (claimedEmail || '').toLowerCase().trim();
  const allowedWorkspaceOwner = Boolean(
    (session.isWorkerSession || session.isAssignedAdmin) &&
      session.businessOwnerEmail &&
      normalizedClaim === session.businessOwnerEmail
  );
  if (normalizedClaim && normalizedClaim.includes('@') && normalizedClaim !== session.userEmail && !allowedWorkspaceOwner) {
    return {
      ok: false,
      session,
      response: new Response(
        JSON.stringify({
          ok: false,
          error: 'Forbidden: account email mismatch with active session.',
        }),
        { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      ),
    };
  }
  return { ok: true, session };
}

function resolveStorageOwnerEmail(
  session: AuthenticatedSessionResult | null,
  fallbackEmail?: string
): string {
  if ((session?.isWorkerSession || session?.isAssignedAdmin) && session?.businessOwnerEmail) {
    return session.businessOwnerEmail.toLowerCase().trim();
  }
  if (session?.userEmail) {
    return session.userEmail.toLowerCase().trim();
  }
  return String(fallbackEmail || '').toLowerCase().trim();
}

async function buildOwnerSubscriptionPayload(
  db: any,
  ownerEmail: string
): Promise<{ ownerSubscription: any; ownerTrialInfo: UserTrialState | null } | null> {
  const cleanOwner = String(ownerEmail || '').toLowerCase().trim();
  if (!cleanOwner || !cleanOwner.includes('@')) return null;
  const trialState = await getUserTrialState(db, cleanOwner);
  if (!trialState) return null;
  const ownerSubscription = {
    tier: trialState.subscriptionTier === 'free' ? 'free' : trialState.subscriptionTier,
    status: trialState.subscriptionStatus || (trialState.isSubscribed ? 'active' : 'none'),
    isSubscribed: Boolean(trialState.isSubscribed),
    expiresAt: trialState.subscriptionExpiresAt || undefined,
    trialStartedAt: trialState.trialStartedAt || undefined,
    isFreeTrial: Boolean(trialState.isFreeTrial),
    isGracePeriod: Boolean(trialState.isGracePeriod),
    isExpired: Boolean(trialState.isExpired),
    isGracePeriodExpired: Boolean(trialState.isGracePeriodExpired),
    remainingTrialDays: trialState.remainingTrialDays,
    remainingGraceDays: trialState.remainingGraceDays,
    ownerEmail: cleanOwner,
  };
  return { ownerSubscription, ownerTrialInfo: trialState };
}

export type WorkerPlanTier = 'free' | 'basic' | 'growth' | 'enterprise';

export function normalizeWorkerSubscriptionTier(rawTier?: unknown): 'basic' | 'growth' | 'enterprise' {
  const clean = String(rawTier || '').toLowerCase().trim();
  if (clean === 'enterprise' || clean.includes('enterprise')) return 'enterprise';
  if (clean === 'growth' || clean.includes('growth')) return 'growth';
  return 'basic';
}

export interface UserTrialState {
  userEmail: string;
  hasUserRow: boolean;
  isSubscribed: boolean;
  subscriptionStatus: string;
  subscriptionTier: WorkerPlanTier;
  subscriptionExpiresAt: string | null;
  trialStartedAt: string | null;
  createdAt: string | null;
  gracePurgedAt: string | null;
  daysSinceTrialStart: number;
  daysSinceAccountCreated: number;
  remainingTrialDays: number;
  remainingGraceDays: number;
  isFreeTrial: boolean;
  isGracePeriod: boolean;
  isExpired: boolean;
  isGracePeriodExpired: boolean;
  trialPhase:
    | 'subscribed'
    | 'free_trial'
    | 'grace_period'
    | 'grace_expired'
    | 'grace_expired_purged'
    | 'legacy_over_7_days'
    | 'legacy_over_14_days';
}

export function computeUserTrialState(
  row: any,
  nowMs = Date.now(),
  options?: { treatLegacyCreatedAtAsTrialStart?: boolean }
): UserTrialState {
  const cleanEmail = String(row?.email || row?.id || '').toLowerCase().trim();
  const trialStartedAt = row?.trial_started_at ? String(row.trial_started_at).trim() : null;
  const createdAt = row?.created_at ? String(row.created_at).trim() : null;
  const createdMs = createdAt ? Date.parse(createdAt) : NaN;
  const daysSinceAccountCreated = !isNaN(createdMs)
    ? Math.floor(Math.max(0, nowMs - createdMs) / DAY_MS)
    : 0;

  if (isAdminLifetimeEmail(cleanEmail)) {
    const adminRowExpRaw = row?.subscription_expires_at ? String(row.subscription_expires_at).trim() : '';
    const adminRowExpMs = adminRowExpRaw ? Date.parse(adminRowExpRaw) : NaN;
    const hasRealTimedExpiry =
      Number.isFinite(adminRowExpMs) &&
      adminRowExpMs > nowMs &&
      adminRowExpMs < Date.UTC(2050, 0, 1);

    return {
      userEmail: cleanEmail,
      hasUserRow: Boolean(row),
      isSubscribed: true,
      subscriptionStatus: 'active',
      subscriptionTier: hasRealTimedExpiry
        ? normalizeWorkerSubscriptionTier(row?.subscription_tier)
        : 'enterprise',
      subscriptionExpiresAt: hasRealTimedExpiry ? adminRowExpRaw : '2099-12-31T23:59:59.000Z',
      trialStartedAt,
      createdAt,
      gracePurgedAt: null,
      daysSinceTrialStart: 0,
      daysSinceAccountCreated,
      remainingTrialDays: 0,
      remainingGraceDays: 0,
      isFreeTrial: false,
      isGracePeriod: false,
      isExpired: false,
      isGracePeriodExpired: false,
      trialPhase: 'subscribed',
    };
  }

  const rawStatus = String(row?.subscription_status || 'none').toLowerCase().trim();
  const expiresAtRaw = row?.subscription_expires_at ? String(row.subscription_expires_at).trim() : null;
  const expiresMs = expiresAtRaw ? Date.parse(expiresAtRaw) : NaN;
  const SUBSCRIPTION_RENEWAL_BUFFER_MS = 14 * DAY_MS;

  // Protect active & auto-renewing Google Play subscribers even if they haven't reopened the app on renewal day
  const isWithinActiveOrRenewalBuffer =
    rawStatus === 'active' &&
    (!expiresAtRaw || (!isNaN(expiresMs) && expiresMs + SUBSCRIPTION_RENEWAL_BUFFER_MS > nowMs));
  const isSubscribed = isWithinActiveOrRenewalBuffer;

  const effectiveStatus = isSubscribed
    ? 'active'
    : rawStatus === 'active' && expiresAtRaw && !isNaN(expiresMs) && expiresMs + SUBSCRIPTION_RENEWAL_BUFFER_MS <= nowMs
    ? 'expired'
    : rawStatus || 'none';

  const gracePurgedAt = row?.grace_purged_at ? String(row.grace_purged_at).trim() : null;

  const effectiveStartIso =
    trialStartedAt || (options?.treatLegacyCreatedAtAsTrialStart ? createdAt : null);
  const startMs = effectiveStartIso ? Date.parse(effectiveStartIso) : NaN;
  const daysSinceTrialStart = !isNaN(startMs)
    ? Math.floor(Math.max(0, nowMs - startMs) / DAY_MS)
    : daysSinceAccountCreated;

  const hadPreviousSubscription = effectiveStatus === 'expired';
  const daysSinceSubExpiry =
    hadPreviousSubscription && !isNaN(expiresMs)
      ? Math.floor(Math.max(0, nowMs - expiresMs) / DAY_MS)
      : daysSinceTrialStart;

  const isFreeTrial = !isSubscribed && !hadPreviousSubscription && daysSinceTrialStart <= 7;
  const isGracePeriod = !isSubscribed && (
    hadPreviousSubscription
      ? daysSinceSubExpiry <= 7
      : daysSinceTrialStart > 7 && daysSinceTrialStart <= 14
  );
  const isExpired = !isSubscribed && (
    hadPreviousSubscription
      ? true
      : Boolean(effectiveStartIso) && daysSinceTrialStart > 7
  );
  const isGracePeriodExpired = !isSubscribed && (
    hadPreviousSubscription
      ? daysSinceSubExpiry > 7
      : Boolean(effectiveStartIso) && daysSinceTrialStart > 14
  );

  const remainingTrialDays = isSubscribed || hadPreviousSubscription ? 0 : Math.max(0, 7 - daysSinceTrialStart);
  const remainingGraceDays = isSubscribed
    ? 0
    : hadPreviousSubscription
    ? Math.max(0, 7 - daysSinceSubExpiry)
    : Math.max(0, 14 - daysSinceTrialStart);

  let trialPhase: UserTrialState['trialPhase'] = 'free_trial';
  if (isSubscribed) {
    trialPhase = 'subscribed';
  } else if (gracePurgedAt) {
    trialPhase = 'grace_expired_purged';
  } else if (isGracePeriodExpired) {
    trialPhase = 'grace_expired';
  } else if (isGracePeriod) {
    trialPhase = 'grace_period';
  } else if (!trialStartedAt && daysSinceAccountCreated > 14) {
    trialPhase = 'legacy_over_14_days';
  } else if (!trialStartedAt && daysSinceAccountCreated > 7) {
    trialPhase = 'legacy_over_7_days';
  }

  const subscriptionTier: WorkerPlanTier = isSubscribed
    ? normalizeWorkerSubscriptionTier(row?.subscription_tier)
    : 'free';

  return {
    userEmail: cleanEmail,
    hasUserRow: Boolean(row),
    isSubscribed,
    subscriptionStatus: effectiveStatus,
    subscriptionTier,
    subscriptionExpiresAt: expiresAtRaw,
    trialStartedAt,
    createdAt,
    gracePurgedAt,
    daysSinceTrialStart,
    daysSinceAccountCreated,
    remainingTrialDays,
    remainingGraceDays,
    isFreeTrial,
    isGracePeriod,
    isExpired,
    isGracePeriodExpired,
    trialPhase,
  };
}

async function getUserTrialState(
  db: any,
  userEmail: string,
  options?: { treatLegacyCreatedAtAsTrialStart?: boolean }
): Promise<UserTrialState | null> {
  const cleanEmail = (userEmail || '').toLowerCase().trim();
  if (!cleanEmail || !cleanEmail.includes('@')) return null;
  if (isAdminLifetimeEmail(cleanEmail)) {
    return computeUserTrialState({ email: cleanEmail }, Date.now(), options);
  }
  if (!db) return null;
  try {
    await ensureD1Tables(db);
    const row: any = await db
      .prepare('SELECT id, email, created_at, trial_started_at, subscription_status, subscription_tier, subscription_expires_at, grace_purged_at FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
      .bind(cleanEmail, cleanEmail)
      .first()
      .catch(() => null);
    if (!row) return null;
    return computeUserTrialState(row, Date.now(), options);
  } catch {
    return null;
  }
}

async function ensureUserTrialStart(
  db: any,
  userEmail: string,
  candidateInstallDate?: unknown
): Promise<void> {
  const cleanEmail = (userEmail || '').toLowerCase().trim();
  if (!db || !cleanEmail || !cleanEmail.includes('@')) return;
  try {
    await ensureD1Tables(db);
    const nowIso = new Date().toISOString();
    const row: any = await db
      .prepare('SELECT id, created_at, trial_started_at FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
      .bind(cleanEmail, cleanEmail)
      .first()
      .catch(() => null);
    if (!row) return;
    const earliest = pickEarliestValidPastIso(nowIso, row.trial_started_at, row.created_at, candidateInstallDate);
    if (!row.trial_started_at || earliest !== row.trial_started_at) {
      await db
        .prepare('UPDATE users SET trial_started_at = ? WHERE id = ?')
        .bind(earliest, row.id)
        .run()
        .catch(() => {});
    }
  } catch {}
}

function mapDbRowToBrivuUser(row: any, nowIso?: string) {
  const cleanEmail = String(row?.email || '').toLowerCase().trim();
  const rawProvider = String(row?.provider || '').trim().toLowerCase();
  const provider: 'google' | 'email' = rawProvider === 'email' ? 'email' : 'google';
  const trialInfo = computeUserTrialState(row);
  return {
    id: row?.id || cleanEmail,
    googleSub: row?.google_sub || undefined,
    email: cleanEmail,
    firstName: row?.first_name || '',
    lastName: row?.last_name || '',
    name: row?.name || (cleanEmail ? cleanEmail.split('@')[0] : 'Briivu User'),
    profilePictureUrl: row?.profile_picture_url || '',
    emailVerified: Boolean(row?.google_sub) || provider === 'google',
    hasPassword: Boolean(row?.password_hash),
    hasGoogleLinked: Boolean(row?.google_sub),
    provider,
    trialStartedAt: trialInfo.trialStartedAt || undefined,
    subscriptionStatus: trialInfo.subscriptionStatus,
    subscriptionTier: trialInfo.subscriptionTier,
    subscriptionExpiresAt: trialInfo.subscriptionExpiresAt || undefined,
    gracePurgedAt: trialInfo.gracePurgedAt || undefined,
    daysSinceInstall: trialInfo.daysSinceTrialStart,
    daysSinceAccountCreated: trialInfo.daysSinceAccountCreated,
    trialPhase: trialInfo.trialPhase,
    trialInfo,
    createdAt: row?.created_at || nowIso,
    updatedAt: row?.updated_at || nowIso,
    lastLogin: row?.last_login || nowIso,
    syncedToCloudflare: true,
    cloudflareStoredAt: nowIso || row?.updated_at,
  };
}

/**
 * Safely creates or retrieves a Brivu user after Google ID token verification.
 * Migrates pre-existing WorkOS/legacy/email records matched strictly by verified email
 * by attaching google_sub without creating duplicate accounts or losing data.
 */
async function upsertVerifiedGoogleUser(db: any, claims: VerifiedGoogleClaims) {
  const nowIso = new Date().toISOString();
  const cleanEmail = claims.email.toLowerCase().trim();

  if (!db) {
    return {
      id: cleanEmail,
      googleSub: claims.sub,
      email: cleanEmail,
      firstName: claims.givenName,
      lastName: claims.familyName,
      name: claims.name,
      profilePictureUrl: claims.picture,
      emailVerified: true,
      provider: 'google' as const,
      trialStartedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLogin: nowIso,
      syncedToCloudflare: true,
      cloudflareStoredAt: nowIso,
    };
  }

  await ensureD1Tables(db);

  // 1. Primary lookup: immutable Google subject ID
  let existingRow: any = await db
    .prepare('SELECT * FROM users WHERE google_sub = ? LIMIT 1')
    .bind(claims.sub)
    .first()
    .catch(() => null);

  // 2. Migration lookup: verified email match for existing accounts created prior to native Google Sign-In
  if (!existingRow) {
    existingRow = await db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
      .bind(cleanEmail, cleanEmail)
      .first()
      .catch(() => null);
  }

  if (existingRow) {
    const resolvedTrialStart = pickEarliestValidPastIso(nowIso, existingRow.trial_started_at, existingRow.created_at);
    await db.prepare(`
      UPDATE users
      SET google_sub = ?,
          email = COALESCE(NULLIF(?, ''), email),
          name = COALESCE(NULLIF(?, ''), name),
          first_name = COALESCE(NULLIF(?, ''), first_name),
          last_name = COALESCE(NULLIF(?, ''), last_name),
          profile_picture_url = COALESCE(NULLIF(?, ''), profile_picture_url),
          provider = 'google',
          trial_started_at = COALESCE(trial_started_at, ?),
          subscription_status = COALESCE(subscription_status, 'none'),
          updated_at = ?,
          last_login = ?
      WHERE id = ?
    `).bind(
      claims.sub,
      cleanEmail,
      claims.name,
      claims.givenName,
      claims.familyName,
      claims.picture,
      resolvedTrialStart,
      nowIso,
      nowIso,
      existingRow.id
    ).run();

    return mapDbRowToBrivuUser(
      {
        ...existingRow,
        google_sub: claims.sub,
        email: cleanEmail || existingRow.email,
        name: claims.name || existingRow.name,
        first_name: claims.givenName || existingRow.first_name,
        last_name: claims.familyName || existingRow.last_name,
        profile_picture_url: claims.picture || existingRow.profile_picture_url,
        provider: 'google',
        trial_started_at: existingRow.trial_started_at || resolvedTrialStart,
        subscription_status: existingRow.subscription_status || 'none',
        updated_at: nowIso,
        last_login: nowIso,
      },
      nowIso
    );
  }

  // 3. Brand new Brivu user (canonical email as id to stay consistent across backups/qr_pages/files)
  await db.prepare(`
    INSERT INTO users (id, email, google_sub, name, first_name, last_name, profile_picture_url, provider, trial_started_at, subscription_status, created_at, updated_at, last_login)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'google', ?, 'none', ?, ?, ?)
  `).bind(
    cleanEmail,
    cleanEmail,
    claims.sub,
    claims.name,
    claims.givenName,
    claims.familyName,
    claims.picture,
    nowIso,
    nowIso,
    nowIso,
    nowIso
  ).run();

  return mapDbRowToBrivuUser(
    {
      id: cleanEmail,
      email: cleanEmail,
      google_sub: claims.sub,
      name: claims.name,
      first_name: claims.givenName,
      last_name: claims.familyName,
      profile_picture_url: claims.picture,
      provider: 'google',
      trial_started_at: nowIso,
      subscription_status: 'none',
      created_at: nowIso,
      updated_at: nowIso,
      last_login: nowIso,
    },
    nowIso
  );
}

export function hasRealQrPageContent(page: any): boolean {
  if (!page || typeof page !== 'object') return false;
  if (Array.isArray(page.eventsQrItems) && page.eventsQrItems.length > 0) return true;
  if (Array.isArray(page.roomsQrItems) && page.roomsQrItems.length > 0) return true;
  if (Array.isArray(page.websitesQrItems) && page.websitesQrItems.length > 0) return true;
  if (Array.isArray(page.socialsQrItems) && page.socialsQrItems.length > 0) return true;
  if (Array.isArray(page.menuItems) && page.menuItems.length > 0) return true;
  if (Array.isArray(page.stockItems) && page.stockItems.length > 0) return true;
  if (
    Array.isArray(page.photos) &&
    page.photos.some((p: any) => (typeof p === 'string' ? p.trim() !== '' : Boolean(p && p.url)))
  ) {
    return true;
  }
  if (
    Array.isArray(page.menuImages) &&
    page.menuImages.some((p: any) => (typeof p === 'string' ? p.trim() !== '' : Boolean(p && p.url)))
  ) {
    return true;
  }
  if (Array.isArray(page.customSocialLinks) && page.customSocialLinks.length > 0) return true;
  if (Array.isArray(page.customPages) && page.customPages.length > 0) return true;
  if (Array.isArray(page.staffMembers) && page.staffMembers.length > 0) return true;
  if (Array.isArray(page.socialLinks) && page.socialLinks.length > 0) return true;
  if (
    page.socialLinks &&
    typeof page.socialLinks === 'object' &&
    !Array.isArray(page.socialLinks) &&
    Object.values(page.socialLinks).some((v: any) => typeof v === 'string' && v.trim() !== '')
  ) {
    return true;
  }
  if (page.logo || page.coverImage) return true;
  if (
    (typeof page.phone === 'string' && page.phone.trim() !== '') ||
    (typeof page.whatsapp === 'string' && page.whatsapp.trim() !== '') ||
    (typeof page.address === 'string' && page.address.trim() !== '') ||
    (typeof page.googleMapsUrl === 'string' && page.googleMapsUrl.trim() !== '') ||
    (typeof page.openingHours === 'string' && page.openingHours.trim() !== '') ||
    (typeof page.wifiName === 'string' && page.wifiName.trim() !== '') ||
    (typeof page.wifiPassword === 'string' && page.wifiPassword.trim() !== '') ||
    (typeof page.announcement === 'string' && page.announcement.trim() !== '') ||
    (typeof page.description === 'string' && page.description.trim() !== '')
  ) {
    return true;
  }
  const tagline = typeof page.tagline === 'string' ? page.tagline.trim() : '';
  if (tagline !== '' && tagline !== 'Welcome to our official business page') {
    return true;
  }
  const title = typeof page.title === 'string' ? page.title.trim() : '';
  const defaultTitles = new Set([
    '',
    'Briivu Business',
    'Brivu Business',
    'My Business',
    'Our Events',
    'Our Sites',
    'Social Media Hub',
    'Official Social Links',
    'our social media platforms',
  ]);
  if (title && !defaultTitles.has(title) && !title.endsWith("'s Business")) {
    return true;
  }
  return false;
}

export function hasRealUserContent(data: any): boolean {
  if (!data || typeof data !== 'object') return false;
  const backup = data.backupData || data;
  if (Array.isArray(backup.receipts) && backup.receipts.length > 0) return true;
  if (Array.isArray(backup.inventoryProducts) && backup.inventoryProducts.length > 0) return true;
  if (Array.isArray(backup.inventorySales) && backup.inventorySales.length > 0) return true;
  if (Array.isArray(backup.inventoryExpenses) && backup.inventoryExpenses.length > 0) return true;
  if (Array.isArray(backup.inventoryDebts) && backup.inventoryDebts.length > 0) return true;
  if (Array.isArray(backup.suppliers) && backup.suppliers.length > 0) return true;
  if (Array.isArray(backup.supplierPayments) && backup.supplierPayments.length > 0) return true;
  if (Array.isArray(backup.stockPurchases) && backup.stockPurchases.length > 0) return true;
  if (Array.isArray(backup.businessStores) && backup.businessStores.length > 0) return true;
  if (Array.isArray(backup.stockTransfers) && backup.stockTransfers.length > 0) return true;
  if (Array.isArray(backup.returnedItems) && backup.returnedItems.length > 0) return true;
  if (Array.isArray(backup.cashRegisterSessions) && backup.cashRegisterSessions.length > 0) return true;
  if (Array.isArray(backup.posDrafts) && backup.posDrafts.length > 0) return true;
  if (Array.isArray(backup.salesLeads) && backup.salesLeads.length > 0) return true;
  if (Array.isArray(backup.moneyTransactions) && backup.moneyTransactions.length > 0) return true;
  if (Array.isArray(backup.financialYears) && backup.financialYears.length > 0) return true;
  if (Array.isArray(backup.shoppingFolders) && backup.shoppingFolders.length > 0) return true;
  if (Array.isArray(backup.customerPayments) && backup.customerPayments.length > 0) return true;
  if (Array.isArray(backup.priceOverrides) && backup.priceOverrides.length > 0) return true;
  if (Array.isArray(backup.adminMembers) && backup.adminMembers.length > 0) return true;
  const defaultAdminRoleIds = new Set([
    'role-super-admin',
    'role-manager',
    'role-supervisor',
    'role-cashier-admin',
  ]);
  if (
    Array.isArray(backup.adminRoles) &&
    backup.adminRoles.some((r: any) => r && r.id && !defaultAdminRoleIds.has(String(r.id)))
  ) {
    return true;
  }
  if (Array.isArray(backup.customers) && backup.customers.length > 0) return true;
  if (Array.isArray(backup.guestVisits) && backup.guestVisits.length > 0) return true;
  if (Array.isArray(backup.guestRoomAssignments) && backup.guestRoomAssignments.length > 0) return true;
  if (Array.isArray(backup.guestAmenities) && backup.guestAmenities.length > 0) return true;
  if (Array.isArray(backup.guestRequests) && backup.guestRequests.length > 0) return true;
  if (Array.isArray(backup.orders) && backup.orders.length > 0) return true;
  if (Array.isArray(backup.menuItems) && backup.menuItems.length > 0) return true;
  if (Array.isArray(backup.businessRooms) && backup.businessRooms.length > 0) return true;
  if (Array.isArray(backup.hotelFacilities) && backup.hotelFacilities.length > 0) return true;
  if (Array.isArray(backup.facilityUsages) && backup.facilityUsages.length > 0) return true;
  if (Array.isArray(backup.branches) && backup.branches.length > 0) return true;
  if (Array.isArray(backup.departments) && backup.departments.length > 0) return true;
  if (
    Array.isArray(backup.menuCategories) &&
    backup.menuCategories.some((c: any) => c && !['mcat-meals', 'mcat-alcohol', 'mcat-soft-drinks', 'mcat-snacks', 'mcat-wines-liquors', 'mcat-cocktails'].includes(String(c.id || '')))
  ) {
    return true;
  }
  if (Array.isArray(backup.agents) && backup.agents.length > 0) return true;
  if (Array.isArray(backup.workers) && backup.workers.length > 0) return true;
  if (Array.isArray(backup.shoppingListItems) && backup.shoppingListItems.length > 0) return true;
  if (Array.isArray(backup.eventsQrItems) && backup.eventsQrItems.length > 0) return true;
  if (Array.isArray(backup.roomsQrItems) && backup.roomsQrItems.length > 0) return true;
  if (Array.isArray(backup.websitesQrItems) && backup.websitesQrItems.length > 0) return true;
  if (Array.isArray(backup.socialsQrItems) && backup.socialsQrItems.length > 0) return true;
  if (Array.isArray(backup.deletedEventIds) && backup.deletedEventIds.length > 0) return true;
  if (Array.isArray(backup.deletedWebsiteIds) && backup.deletedWebsiteIds.length > 0) return true;
  if (Array.isArray(backup.deletedRoomIds) && backup.deletedRoomIds.length > 0) return true;
  if (Array.isArray(backup.deletedOrderIds) && backup.deletedOrderIds.length > 0) return true;
  if (Array.isArray(backup.deletedProductIds) && backup.deletedProductIds.length > 0) return true;
  if (Array.isArray(backup.deletedReceiptIds) && backup.deletedReceiptIds.length > 0) return true;
  if (Array.isArray(backup.deletedMenuItemIds) && backup.deletedMenuItemIds.length > 0) return true;
  if (Array.isArray(backup.deletedMenuCategoryIds) && backup.deletedMenuCategoryIds.length > 0) return true;
  if (Array.isArray(backup.deletedFacilityIds) && backup.deletedFacilityIds.length > 0) return true;
  if (Array.isArray(backup.deletedFacilityUsageIds) && backup.deletedFacilityUsageIds.length > 0) return true;
  if (Array.isArray(backup.deletedAdminMemberIds) && backup.deletedAdminMemberIds.length > 0) return true;
  if (Array.isArray(backup.deletedAdminRoleIds) && backup.deletedAdminRoleIds.length > 0) return true;
  if (Array.isArray(backup.sectorRecords) && backup.sectorRecords.length > 0) return true;
  if (Array.isArray(backup.deletedSectorRecordIds) && backup.deletedSectorRecordIds.length > 0) return true;
  if (Array.isArray(backup.schoolTerms) && backup.schoolTerms.length > 0) return true;
  if (Array.isArray(backup.schoolTermArchives) && backup.schoolTermArchives.length > 0) return true;
  if (Array.isArray(backup.photos) && backup.photos.length > 0) return true;
  if (Array.isArray(backup.qrHostedPages) && backup.qrHostedPages.some(hasRealQrPageContent)) return true;

  const prof = backup.profile;
  if (prof && typeof prof === 'object') {
    if (prof.phone || prof.whatsapp || prof.address || prof.logo || prof.signature || prof.taxNumber || prof.bankName || prof.website || prof.description) return true;
    if (prof.name && prof.name !== 'Briivu Business' && prof.name !== 'Brivu Business' && prof.name !== 'QuickReceipt' && prof.name !== 'My Business' && prof.name !== 'briivu' && prof.name !== 'brivu' && prof.name.trim() !== '') return true;
  }
  return false;
}

interface ResolvedAdminWorkspaceMatch {
  businessEmail: string;
  businessName?: string;
  member: any;
  role?: any;
  permissions: { view: boolean; add: boolean; edit: boolean; delete: boolean };
}

async function hasOwnRealBusinessContent(db: any, email: string): Promise<boolean> {
  const clean = String(email || '').toLowerCase().trim();
  if (!db || !clean || !clean.includes('@')) return false;
  try {
    const bRow: any = await db
      .prepare('SELECT backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
      .bind(`user_${clean}`, clean)
      .first()
      .catch(() => null);
    if (bRow?.backup_data) {
      try {
        if (hasRealUserContent(JSON.parse(bRow.backup_data))) return true;
      } catch {}
    }
    const [rRow, pRow, qRow, sRow]: any[] = await Promise.all([
      db.prepare('SELECT id FROM receipts WHERE LOWER(user_email) = ? LIMIT 1').bind(clean).first().catch(() => null),
      db.prepare('SELECT id FROM products WHERE LOWER(shop_id) = ? LIMIT 1').bind(clean).first().catch(() => null),
      db.prepare('SELECT id FROM qr_pages WHERE LOWER(user_email) = ? LIMIT 1').bind(clean).first().catch(() => null),
      db.prepare('SELECT id FROM staff_directory WHERE LOWER(user_email) = ? LIMIT 1').bind(clean).first().catch(() => null),
    ]);
    return Boolean(rRow?.id || pRow?.id || qRow?.id || sRow?.id);
  } catch {
    return false;
  }
}

async function resolveAdminWorkspacesByEmail(db: any, email: string): Promise<ResolvedAdminWorkspaceMatch[]> {
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (!db || !cleanEmail || !cleanEmail.includes('@')) return [];
  const candidateOwners = new Set<string>();
  try {
    const directRows: any = await db
      .prepare(
        `SELECT DISTINCT LOWER(user_email) AS owner_email
         FROM admin_members
         WHERE LOWER(email) = ? AND LOWER(user_email) != ?
         ORDER BY updated_at DESC`
      )
      .bind(cleanEmail, cleanEmail)
      .all()
      .catch(() => ({ results: [] }));
    for (const r of directRows?.results || []) {
      const oe = String(r?.owner_email || '').toLowerCase().trim();
      if (oe && oe.includes('@') && oe !== cleanEmail) candidateOwners.add(oe);
    }

    const backupRows: any = await db
      .prepare(
        `SELECT LOWER(user_email) AS owner_email
         FROM backups
         WHERE LOWER(user_email) != ? AND LOWER(backup_data) LIKE ?
         ORDER BY updated_at DESC
         LIMIT 15`
      )
      .bind(cleanEmail, `%${cleanEmail}%`)
      .all()
      .catch(() => ({ results: [] }));
    for (const r of backupRows?.results || []) {
      const oe = String(r?.owner_email || '').toLowerCase().trim();
      if (oe && oe.includes('@') && oe !== cleanEmail) candidateOwners.add(oe);
    }
  } catch {}

  const matches: ResolvedAdminWorkspaceMatch[] = [];
  for (const ownerEmail of candidateOwners) {
    const res = await resolveAdminAssignmentForOwner(db, ownerEmail, cleanEmail);
    if (!res.found || res.deactivated || !res.member || !res.permissions) continue;
    const bizRow: any = await db
      .prepare('SELECT name FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    matches.push({
      businessEmail: ownerEmail,
      businessName: bizRow?.name ? String(bizRow.name) : undefined,
      member: res.member,
      role: res.role,
      permissions: res.permissions,
    });
  }
  return matches;
}

const BRANCH_FULL_CRUD_PERMS = { view: true, add: true, edit: true, delete: true };

async function resolveBranchWorkspacesByEmail(
  db: any,
  email: string
): Promise<Array<{ businessEmail: string; businessName?: string; branch: any }>> {
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (!db || !cleanEmail || !cleanEmail.includes('@')) return [];
  const candidateOwners = new Set<string>();
  try {
    const directRows: any = await db
      .prepare(
        `SELECT DISTINCT LOWER(user_email) AS owner_email
         FROM branches
         WHERE (LOWER(email) = ? OR LOWER(branch_json) LIKE ?) AND LOWER(user_email) != ?
         ORDER BY updated_at DESC`
      )
      .bind(cleanEmail, `%${cleanEmail}%`, cleanEmail)
      .all()
      .catch(() => ({ results: [] }));
    for (const r of directRows?.results || []) {
      const oe = String(r?.owner_email || '').toLowerCase().trim();
      if (oe && oe.includes('@') && oe !== cleanEmail) candidateOwners.add(oe);
    }

    const backupRows: any = await db
      .prepare(
        `SELECT LOWER(user_email) AS owner_email
         FROM backups
         WHERE LOWER(user_email) != ? AND LOWER(backup_data) LIKE ?
         ORDER BY updated_at DESC
         LIMIT 15`
      )
      .bind(cleanEmail, `%${cleanEmail}%`)
      .all()
      .catch(() => ({ results: [] }));
    for (const r of backupRows?.results || []) {
      const oe = String(r?.owner_email || '').toLowerCase().trim();
      if (oe && oe.includes('@') && oe !== cleanEmail) candidateOwners.add(oe);
    }
  } catch {}

  const matches: Array<{ businessEmail: string; businessName?: string; branch: any }> = [];
  for (const ownerEmail of candidateOwners) {
    const res = await resolveBranchAssignmentForOwner(db, ownerEmail, cleanEmail);
    if (!res.found || res.deactivated || !res.branch) continue;
    const bizRow: any = await db
      .prepare('SELECT name FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
      .bind(ownerEmail)
      .first()
      .catch(() => null);
    matches.push({
      businessEmail: ownerEmail,
      businessName: bizRow?.name ? String(bizRow.name) : undefined,
      branch: res.branch,
    });
  }
  return matches;
}

async function buildAssignedAdminSessionAndUser(
  db: any,
  cleanEmail: string,
  baseUser: any,
  preferredBusinessEmail?: string | null
): Promise<{
  user: any;
  sessionContext?: {
    isAssignedAdmin?: boolean;
    businessOwnerEmail?: string | null;
    adminMemberId?: string | null;
    branchId?: string | null;
  };
  ownerSubscription?: any;
  ownerTrialInfo?: any;
}> {
  const workspaces = await resolveAdminWorkspacesByEmail(db, cleanEmail);
  const availableAdminWorkspaces = workspaces.map((w) => ({
    businessEmail: w.businessEmail,
    businessName: w.businessName,
    adminName: w.member?.name,
    adminRoleName: w.role?.name || w.member?.adminRoleName,
    permissions: w.permissions,
  }));

  const preferred = preferredBusinessEmail ? String(preferredBusinessEmail).toLowerCase().trim() : '';
  let chosen: ResolvedAdminWorkspaceMatch | undefined;
  if (preferred) {
    chosen = workspaces.find((w) => w.businessEmail === preferred);
  } else if (workspaces.length > 0) {
    const ownsBusiness = await hasOwnRealBusinessContent(db, cleanEmail);
    if (!ownsBusiness) {
      chosen = workspaces[0];
    }
  }

  if (!chosen) {
    // Check if this email is assigned to a specific branch (strict branch-locked login)
    const branchMatches = await resolveBranchWorkspacesByEmail(db, cleanEmail);
    const chosenBranch = preferred
      ? branchMatches.find((bm) => bm.businessEmail === preferred)
      : branchMatches.length > 0 && !(await hasOwnRealBusinessContent(db, cleanEmail))
      ? branchMatches[0]
      : undefined;

    if (chosenBranch) {
      const ownerSub = await buildOwnerSubscriptionPayload(db, chosenBranch.businessEmail).catch(() => null);
      const branchId = String(chosenBranch.branch.id);
      const branchName = String(chosenBranch.branch.name || 'Branch');
      const enrichedBranchUser = {
        ...baseUser,
        name: baseUser.name && baseUser.name !== baseUser.email ? baseUser.name : branchName,
        isAssignedAdmin: true,
        isBranchAccount: true,
        businessOwnerEmail: chosenBranch.businessEmail,
        adminPermissions: BRANCH_FULL_CRUD_PERMS,
        workerPermissions: buildAdminOrderPermissions(BRANCH_FULL_CRUD_PERMS),
        allowedPages: buildAdminAllowedPages(BRANCH_FULL_CRUD_PERMS),
        qrPermissions: buildAdminQrPermissions(BRANCH_FULL_CRUD_PERMS),
        branchId,
        branchName,
        availableAdminWorkspaces: [],
        subscriptionStatus: ownerSub?.ownerSubscription?.status || baseUser.subscriptionStatus,
        subscriptionTier: ownerSub?.ownerSubscription?.tier || baseUser.subscriptionTier,
        subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt || baseUser.subscriptionExpiresAt,
        trialInfo: ownerSub?.ownerTrialInfo || baseUser.trialInfo,
      };
      return {
        user: enrichedBranchUser,
        sessionContext: {
          isAssignedAdmin: true,
          businessOwnerEmail: chosenBranch.businessEmail,
          adminMemberId: `branch:${branchId}`,
          branchId,
        },
        ownerSubscription: ownerSub?.ownerSubscription || null,
        ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
      };
    }

    return { user: { ...baseUser, isAssignedAdmin: false, isBranchAccount: false, availableAdminWorkspaces } };
  }

  const ownerSub = await buildOwnerSubscriptionPayload(db, chosen.businessEmail).catch(() => null);
  const perms = chosen.permissions;
  const enrichedUser = {
    ...baseUser,
    isAssignedAdmin: true,
    businessOwnerEmail: chosen.businessEmail,
    adminMember: chosen.member,
    adminRole: chosen.role,
    adminPermissions: perms,
    workerPermissions: buildAdminOrderPermissions(perms),
    allowedPages: buildAdminAllowedPages(perms),
    qrPermissions: buildAdminQrPermissions(perms),
    branchId: chosen.member?.branchId || 'all',
    branchName: chosen.member?.branchName,
    availableAdminWorkspaces,
    subscriptionStatus: ownerSub?.ownerSubscription?.status || baseUser.subscriptionStatus,
    subscriptionTier: ownerSub?.ownerSubscription?.tier || baseUser.subscriptionTier,
    subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt || baseUser.subscriptionExpiresAt,
    trialInfo: ownerSub?.ownerTrialInfo || baseUser.trialInfo,
  };

  return {
    user: enrichedUser,
    sessionContext: {
      isAssignedAdmin: true,
      businessOwnerEmail: chosen.businessEmail,
      adminMemberId: chosen.member?.id || null,
      branchId: chosen.member?.branchId || null,
    },
    ownerSubscription: ownerSub?.ownerSubscription || null,
    ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
  };
}

// 60s Query Cache & D1 metrics logger
const queryCache = new Map<string, { data: any; expiry: number }>();

export function getCachedQuery(key: string): any | null {
  const cached = queryCache.get(key);
  if (cached && cached.expiry > Date.now()) {
    return cached.data;
  }
  queryCache.delete(key);
  return null;
}

export function setCachedQuery(key: string, data: any, ttlSeconds = 60): void {
  queryCache.set(key, { data, expiry: Date.now() + ttlSeconds * 1000 });
}

export function invalidateCachePattern(pattern: string): void {
  for (const k of queryCache.keys()) {
    if (k.includes(pattern)) {
      queryCache.delete(k);
    }
  }
}

export async function executeMeasuredQuery(stmt: any, queryName = 'D1_QUERY'): Promise<any> {
  const start = Date.now();
  let res: any;
  try {
    res = await stmt.all();
  } catch (err) {
    try {
      res = await stmt.run();
    } catch (err2) {
      res = { results: [], meta: { rows_read: 0, rows_written: 0, duration: Date.now() - start } };
    }
  }
  const duration = Date.now() - start;
  const meta = res?.meta || {};
  const rowsRead = meta.rows_read ?? meta.rowsRead ?? 0;
  const rowsWritten = meta.rows_written ?? meta.rowsWritten ?? 0;
  console.info(`[D1 METRICS] query=${queryName} rows_read=${rowsRead} rows_written=${rowsWritten} duration_ms=${duration}`);
  return res;
}

// Per-isolate schema cache so D1 DDL runs at most ONCE per cold start
let d1SchemaReady = false;
let d1SchemaPromise: Promise<void> | null = null;

function decodeBase64ToUint8Array(base64Input: string): Uint8Array {
  const cleanBase64 = base64Input.includes(',') ? base64Input.split(',')[1] : base64Input;
  if (!cleanBase64) return new Uint8Array(0);
  if (typeof (Uint8Array as any).fromBase64 === 'function') {
    try {
      return (Uint8Array as any).fromBase64(cleanBase64);
    } catch (_) {}
  }
  const binary = atob(cleanBase64);
  const len = binary.length;
  const buffer = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    buffer[i] = binary.charCodeAt(i);
  }
  return buffer;
}

async function executeD1Batch(db: any, statements: any[], chunkSize = 40): Promise<void> {
  if (!db || !statements || statements.length === 0) return;
  if (typeof db.batch === 'function') {
    for (let i = 0; i < statements.length; i += chunkSize) {
      await db.batch(statements.slice(i, i + chunkSize));
    }
    return;
  }
  for (const stmt of statements) {
    await stmt.run();
  }
}

export function isQrGalleryPhotoFile(keyOrId: string, filename?: string, mimeType?: string): boolean {
  const k = String(keyOrId || '').toLowerCase();
  const f = String(filename || k.split('/').pop() || '').toLowerCase();
  const m = String(mimeType || '').toLowerCase();
  if (!k) return false;
  if (m && !m.startsWith('image/')) {
    if (!/\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(f)) return false;
  }
  if (f.endsWith('.pdf') || f.endsWith('.json') || f.endsWith('.csv') || f.endsWith('.txt')) return false;
  const inPhotosFolder = k.includes('/photos/');
  const isQrNamed =
    f.includes('qr_photo') ||
    f.includes('qr_business') ||
    /^(\d+_)?qr_\d+\.(jpg|jpeg|png|webp)$/i.test(f) ||
    /^(\d+_)?qr_photo/i.test(f);
  if (!inPhotosFolder && !isQrNamed) return false;
  if (
    f.includes('logo') ||
    f.includes('signature') ||
    f.includes('product_') ||
    f.includes('customer_') ||
    f.includes('agent_') ||
    f.includes('staff_') ||
    f.includes('event_photo') ||
    f.includes('qr_item') ||
    f.includes('qr_cover')
  ) {
    return false;
  }
  return true;
}

export function recoverQrPhotosFromFileRecords(filesList: any[], origin: string): {
  photos: any[];
  coverImage?: string;
  logo?: string;
} {
  if (!Array.isArray(filesList) || filesList.length === 0) {
    return { photos: [] };
  }
  const photos: any[] = [];
  const seenUrls = new Set<string>();
  let coverImage: string | undefined;
  let logo: string | undefined;

  const sorted = [...filesList].sort((a, b) => {
    const ta = new Date(a?.uploadedAt || a?.created_at || 0).getTime() || 0;
    const tb = new Date(b?.uploadedAt || b?.created_at || 0).getTime() || 0;
    return tb - ta;
  });

  for (const f of sorted) {
    const key = String(f?.key || f?.id || '');
    const fname = String(f?.filename || key.split('/').pop() || '').toLowerCase();
    const mime = String(f?.mimeType || f?.mime_type || '');
    const url = f?.url || (key ? `${origin}/api/files/${encodeURIComponent(key)}` : '');
    if (!url) continue;

    if (!logo && (fname === 'logo.webp' || fname.includes('qr_logo') || (key.includes('/logo.webp')))) {
      logo = url;
      continue;
    }
    if (!coverImage && fname.includes('qr_cover')) {
      coverImage = url;
      continue;
    }
    if (isQrGalleryPhotoFile(key, fname, mime) && !seenUrls.has(url)) {
      seenUrls.add(url);
      photos.push({
        id: `photo-r2-${photos.length}-${key.slice(-12).replace(/[^a-zA-Z0-9]/g, '')}`,
        url,
        title: 'Business Photo',
        description: '',
      });
      if (photos.length >= 10) break;
    }
  }

  return { photos, coverImage, logo };
}

// Automatically create D1 tables and indexes ONCE per Worker isolate cold start
export async function ensureD1Tables(db: any): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return;
  if (d1SchemaReady) return;
  if (d1SchemaPromise) return d1SchemaPromise;

  d1SchemaPromise = (async () => {
    try {
      const ddlStatements = [
        db.prepare(`
          CREATE TABLE IF NOT EXISTS backups (
            id TEXT PRIMARY KEY,
            user_email TEXT,
            backup_data TEXT,
            updated_at TEXT
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_backups_user_email ON backups(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS files (
            id TEXT PRIMARY KEY,
            user_email TEXT,
            filename TEXT,
            mime_type TEXT,
            size INTEGER,
            r2_key TEXT,
            file_type TEXT,
            data_base64 TEXT,
            created_at TEXT
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_files_user_email ON files(user_email)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_files_file_type ON files(file_type)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS receipts (
            id TEXT PRIMARY KEY,
            user_email TEXT,
            receipt_number TEXT,
            total REAL,
            data_json TEXT,
            items_json TEXT,
            customer_json TEXT,
            created_at TEXT
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_receipts_user_email ON receipts(user_email)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_receipts_number ON receipts(receipt_number)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            google_sub TEXT,
            password_hash TEXT,
            password_salt TEXT,
            name TEXT,
            first_name TEXT,
            last_name TEXT,
            profile_picture_url TEXT,
            provider TEXT DEFAULT 'google',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            last_login TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS brivu_sessions (
            id TEXT PRIMARY KEY,
            token_hash TEXT UNIQUE NOT NULL,
            user_id TEXT NOT NULL,
            user_email TEXT NOT NULL,
            google_sub TEXT,
            device_label TEXT,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            last_seen_at INTEGER NOT NULL,
            revoked_at INTEGER
          )
        `),
        db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_brivu_sessions_token_hash ON brivu_sessions(token_hash)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_brivu_sessions_user_email ON brivu_sessions(user_email)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_brivu_sessions_expires_at ON brivu_sessions(expires_at)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_brivu_sessions_last_seen ON brivu_sessions(last_seen_at)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS business_profile (
            user_email TEXT PRIMARY KEY,
            name TEXT,
            description TEXT,
            phone TEXT,
            email TEXT,
            address TEXT,
            currency TEXT,
            subdomain TEXT,
            updated_at TEXT
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS business_domains (
            subdomain TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            is_primary INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_business_domains_email ON business_domains(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS qr_pages (
            id TEXT PRIMARY KEY,
            user_email TEXT,
            page_json TEXT,
            content_hash TEXT,
            updated_at TEXT
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_qr_pages_user_email ON qr_pages(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS shopping_lists (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            title TEXT NOT NULL,
            items_json TEXT NOT NULL,
            total_estimated REAL DEFAULT 0,
            status TEXT DEFAULT 'active',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_shopping_lists_user ON shopping_lists(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS staff_directory (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT,
            phone TEXT,
            email TEXT,
            hourly_rate REAL,
            notes TEXT,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_staff_user ON staff_directory(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS client_directory (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            name TEXT NOT NULL,
            phone TEXT,
            email TEXT,
            address TEXT,
            notes TEXT,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_client_user ON client_directory(user_email)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY,
            shop_id TEXT NOT NULL,
            name TEXT NOT NULL,
            barcode TEXT,
            category TEXT,
            selling_price REAL,
            cost_price REAL,
            stock_quantity INTEGER,
            image TEXT,
            updated_at TEXT
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_products_shop_id ON products(shop_id)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_products_shop_updated ON products(shop_id, updated_at)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS invoices (
            id TEXT PRIMARY KEY,
            shop_id TEXT NOT NULL,
            invoice_number TEXT,
            customer_name TEXT,
            total REAL,
            tax REAL,
            status TEXT,
            updated_at TEXT,
            created_at TEXT
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_invoices_shop_id ON invoices(shop_id)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_invoices_shop_updated ON invoices(shop_id, updated_at)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS invoice_items (
            id TEXT PRIMARY KEY,
            invoice_id TEXT NOT NULL,
            product_id TEXT,
            quantity INTEGER,
            unit_price REAL,
            total REAL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON invoice_items(invoice_id)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS menus (
            id TEXT PRIMARY KEY,
            hotel_id TEXT NOT NULL,
            title TEXT,
            menu_data TEXT,
            updated_at TEXT
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            order_number TEXT NOT NULL,
            venue_type TEXT NOT NULL,
            order_type TEXT NOT NULL,
            status TEXT NOT NULL,
            customer_id TEXT,
            customer_name TEXT,
            customer_phone TEXT,
            table_number TEXT,
            room_number TEXT,
            delivery_address TEXT,
            staff_id TEXT,
            staff_name TEXT,
            subtotal REAL DEFAULT 0,
            discount_amount REAL DEFAULT 0,
            additional_charges REAL DEFAULT 0,
            delivery_fee REAL DEFAULT 0,
            total_amount REAL DEFAULT 0,
            amount_paid REAL DEFAULT 0,
            balance_due REAL DEFAULT 0,
            payment_method TEXT,
            payment_status TEXT DEFAULT 'unpaid',
            stock_deducted INTEGER DEFAULT 0,
            sales_recorded INTEGER DEFAULT 0,
            receipt_id TEXT,
            cancellation_reason TEXT,
            notes TEXT,
            order_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_user_email ON orders(user_email)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_user_status ON orders(user_email, status)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number)`),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS order_items (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            user_email TEXT NOT NULL,
            product_id TEXT,
            menu_item_id TEXT,
            item_name TEXT NOT NULL,
            quantity REAL NOT NULL,
            unit_id TEXT,
            unit_name TEXT,
            conversion_to_base REAL DEFAULT 1,
            unit_price REAL NOT NULL,
            cost_per_base REAL DEFAULT 0,
            variant TEXT,
            special_instructions TEXT,
            subtotal REAL NOT NULL,
            is_custom INTEGER DEFAULT 0,
            stock_deducted INTEGER DEFAULT 0,
            base_units_deducted REAL DEFAULT 0
          )
        `),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_order_items_user ON order_items(user_email)`),
      ];

      await executeD1Batch(db, ddlStatements, 35);
      // Safe parallel schema migrations for existing live D1 tables
      const additiveStatements = [
        `ALTER TABLE users ADD COLUMN google_sub TEXT`,
        `ALTER TABLE users ADD COLUMN password_hash TEXT`,
        `ALTER TABLE users ADD COLUMN password_salt TEXT`,
        `ALTER TABLE users ADD COLUMN trial_started_at TEXT`,
        `ALTER TABLE users ADD COLUMN subscription_status TEXT`,
        `ALTER TABLE users ADD COLUMN subscription_tier TEXT`,
        `ALTER TABLE users ADD COLUMN subscription_expires_at TEXT`,
        `ALTER TABLE users ADD COLUMN grace_purged_at TEXT`,
        `ALTER TABLE users ADD COLUMN welcome_email_sent_at TEXT`,
        `CREATE TABLE IF NOT EXISTS brevo_notification_log (
          id TEXT PRIMARY KEY,
          user_email TEXT NOT NULL,
          notification_type TEXT NOT NULL,
          dedupe_key TEXT UNIQUE NOT NULL,
          sent_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS password_reset_codes (
          email TEXT PRIMARY KEY,
          code_hash TEXT NOT NULL,
          expires_at INTEGER NOT NULL,
          created_at TEXT NOT NULL
        )`,
        `CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub)`,
        `ALTER TABLE brivu_sessions ADD COLUMN device_label TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN worker_id TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN business_owner_email TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN branch_id TEXT`,
        `ALTER TABLE brivu_sessions ADD COLUMN is_worker_session INTEGER DEFAULT 0`,
        `ALTER TABLE brivu_sessions ADD COLUMN is_assigned_admin INTEGER DEFAULT 0`,
        `ALTER TABLE brivu_sessions ADD COLUMN admin_member_id TEXT`,
        `CREATE INDEX IF NOT EXISTS idx_brivu_sessions_expires_at ON brivu_sessions(expires_at)`,
        `CREATE INDEX IF NOT EXISTS idx_brivu_sessions_last_seen ON brivu_sessions(last_seen_at)`,
        `CREATE TABLE IF NOT EXISTS educational_assets (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          alt_names TEXT NOT NULL DEFAULT '[]',
          subject TEXT NOT NULL,
          topic TEXT NOT NULL,
          subtopic TEXT NOT NULL DEFAULT '',
          educational_levels TEXT NOT NULL DEFAULT '[]',
          classes TEXT NOT NULL DEFAULT '[]',
          institution_types TEXT NOT NULL DEFAULT '[]',
          keywords TEXT NOT NULL DEFAULT '[]',
          diagram_type TEXT NOT NULL DEFAULT 'diagram',
          supports_labels INTEGER NOT NULL DEFAULT 0,
          caption TEXT NOT NULL DEFAULT '',
          r2_key_unlabelled TEXT,
          r2_key_labelled TEXT,
          r2_key_letter TEXT,
          mime_type TEXT NOT NULL DEFAULT 'image/svg+xml',
          source_type TEXT NOT NULL DEFAULT 'r2_upload',
          created_by TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 1
        )`,
        `CREATE INDEX IF NOT EXISTS idx_edu_assets_active_subject ON educational_assets(is_active, subject)`,
        `CREATE INDEX IF NOT EXISTS idx_edu_assets_topic ON educational_assets(topic)`,
        `CREATE INDEX IF NOT EXISTS idx_edu_assets_updated_at ON educational_assets(updated_at)`,
        `CREATE TABLE IF NOT EXISTS educational_asset_requests (
          id TEXT PRIMARY KEY,
          requested_name TEXT NOT NULL,
          subject TEXT NOT NULL DEFAULT '',
          class_name TEXT NOT NULL DEFAULT '',
          institution_type TEXT NOT NULL DEFAULT '',
          topic TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'open',
          requested_by_email TEXT,
          requested_by_name TEXT,
          fulfilled_asset_id TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE INDEX IF NOT EXISTS idx_edu_asset_req_status ON educational_asset_requests(status, created_at)`,
        `ALTER TABLE business_profile ADD COLUMN subdomain TEXT`,
        `CREATE TABLE IF NOT EXISTS business_domains (
          subdomain TEXT PRIMARY KEY,
          user_email TEXT NOT NULL,
          is_primary INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE INDEX IF NOT EXISTS idx_business_domains_email ON business_domains(user_email)`,
        `CREATE INDEX IF NOT EXISTS idx_edu_asset_req_subject ON educational_asset_requests(subject)`,
      ];
      await Promise.allSettled(
        additiveStatements.map((sql) => db.prepare(sql).run().catch(() => {}))
      );
      await db
        .prepare(`CREATE INDEX IF NOT EXISTS idx_brevo_log_user ON brevo_notification_log(user_email)`)
        .run()
        .catch(() => {});
      await Promise.all([
        ensureHospitalityD1Tables(db, executeD1Batch),
        ensureIntegrationsD1Tables(db, executeD1Batch),
        ensurePesapalD1Tables(db, executeD1Batch),
      ]);
      d1SchemaReady = true;
    } catch (_) {
      // Fallback safely on next call if batch failed transiently
      d1SchemaPromise = null;
    }
  })();

  return d1SchemaPromise;
}

export function extractR2KeyFromFileUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('/api/files/')) {
    const tail = trimmed.split('/api/files/')[1]?.split('?')[0]?.split('#')[0] || '';
    try {
      return decodeURIComponent(tail);
    } catch {
      return tail;
    }
  }
  return '';
}

function expandR2KeyVariants(rawKey: string): string[] {
  const k = String(rawKey || '').trim();
  if (!k) return [];
  const variants = new Set<string>([k]);
  try {
    variants.add(decodeURIComponent(k));
  } catch {}
  for (const item of Array.from(variants)) {
    if (item.includes('%40')) variants.add(item.replace(/%40/gi, '@'));
    if (item.includes('@')) variants.add(item.replace(/@/g, '%40'));
  }
  return Array.from(variants).filter(Boolean);
}

function isNonBusinessQrPageObj(p: any): boolean {
  if (!p || typeof p !== 'object') return false;
  const pid = String(p.id || '').toLowerCase();
  const ptype = String(p.pageType || '').toLowerCase();
  return (
    ptype === 'websites_hub' ||
    ptype === 'socials_hub' ||
    ptype === 'events_hub' ||
    ptype === 'event' ||
    ptype === 'rooms_hub' ||
    ptype === 'room' ||
    pid.startsWith('event-') ||
    pid.startsWith('events-hub') ||
    pid.startsWith('room-') ||
    pid.startsWith('rooms-hub') ||
    pid.startsWith('websites-hub') ||
    pid.startsWith('socials-hub')
  );
}

async function stripDeletedFileFromBusinessQrRows(
  db: any,
  userEmail: string,
  rawKeys: string[]
): Promise<void> {
  if (!db || !userEmail) return;
  const cleanEmail = userEmail.toLowerCase().trim();
  if (!cleanEmail || !cleanEmail.includes('@')) return;

  const deletedSet = new Set<string>();
  for (const rk of rawKeys) {
    for (const v of expandR2KeyVariants(rk)) {
      deletedSet.add(v);
    }
  }
  if (deletedSet.size === 0) return;

  const matchesDeleted = (val: unknown): boolean => {
    if (typeof val !== 'string' || !val.trim()) return false;
    const key = extractR2KeyFromFileUrl(val) || (!val.startsWith('http') && !val.startsWith('data:') ? val.trim() : '');
    if (!key) return false;
    return expandR2KeyVariants(key).some((v) => deletedSet.has(v));
  };

  const now = new Date().toISOString();

  // 1. Prune from Business QR rows in D1 qr_pages
  try {
    const qrRows: any = await db
      .prepare('SELECT id, page_json FROM qr_pages WHERE LOWER(user_email) = ? OR id = ? OR id LIKE ?')
      .bind(cleanEmail, `user_${cleanEmail}_business`, `user_${cleanEmail}_biz_%`)
      .all();

    for (const row of qrRows?.results || []) {
      if (!row?.id || !row?.page_json) continue;
      let parsed: any = null;
      try {
        parsed = JSON.parse(row.page_json);
      } catch {}
      if (!parsed || isNonBusinessQrPageObj(parsed)) continue;

      let changed = false;
      if (Array.isArray(parsed.photos)) {
        const nextPhotos = parsed.photos.filter((p: any) => !matchesDeleted(typeof p === 'string' ? p : p?.url));
        if (nextPhotos.length !== parsed.photos.length) {
          parsed.photos = nextPhotos;
          changed = true;
        }
      }
      if (Array.isArray(parsed.menuImages)) {
        const nextMenuImages = parsed.menuImages.filter((p: any) => !matchesDeleted(typeof p === 'string' ? p : p?.url));
        if (nextMenuImages.length !== parsed.menuImages.length) {
          parsed.menuImages = nextMenuImages;
          changed = true;
        }
      }
      if (matchesDeleted(parsed.coverImage)) {
        delete parsed.coverImage;
        changed = true;
      }
      if (matchesDeleted(parsed.logo)) {
        delete parsed.logo;
        changed = true;
      }
      if (Array.isArray(parsed.menuItems)) {
        let menuChanged = false;
        const nextMenu = parsed.menuItems.map((it: any) => {
          if (it && matchesDeleted(it.photoUrl)) {
            menuChanged = true;
            const { photoUrl, ...rest } = it;
            return rest;
          }
          return it;
        });
        if (menuChanged) {
          parsed.menuItems = nextMenu;
          changed = true;
        }
      }

      if (changed) {
        parsed.updatedAt = now;
        const nextJson = JSON.stringify(parsed);
        const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nextJson));
        const hashHex = Array.from(new Uint8Array(hashBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .slice(0, 32);
        await db
          .prepare('UPDATE qr_pages SET page_json = ?, content_hash = ?, updated_at = ? WHERE id = ?')
          .bind(nextJson, hashHex, now, row.id)
          .run();
        invalidateCachePattern('qrCache:');
      }
    }
  } catch (err) {
    console.warn('stripDeletedFileFromBusinessQrRows qr_pages note:', err);
  }

  // 2. Prune from Business qrHostedPages inside D1 backups
  try {
    const backupRow: any = await db
      .prepare('SELECT id, backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
      .bind(`user_${cleanEmail}`, cleanEmail)
      .first();
    if (backupRow?.id && backupRow?.backup_data) {
      const bData = JSON.parse(backupRow.backup_data);
      if (Array.isArray(bData?.qrHostedPages)) {
        let backupChanged = false;
        bData.qrHostedPages = bData.qrHostedPages.map((page: any) => {
          if (!page || isNonBusinessQrPageObj(page)) return page;
          let pageChanged = false;
          const nextPage = { ...page };
          if (Array.isArray(nextPage.photos)) {
            const nextPhotos = nextPage.photos.filter((p: any) => !matchesDeleted(typeof p === 'string' ? p : p?.url));
            if (nextPhotos.length !== nextPage.photos.length) {
              nextPage.photos = nextPhotos;
              pageChanged = true;
            }
          }
          if (Array.isArray(nextPage.menuImages)) {
            const nextMenuImages = nextPage.menuImages.filter((p: any) => !matchesDeleted(typeof p === 'string' ? p : p?.url));
            if (nextMenuImages.length !== nextPage.menuImages.length) {
              nextPage.menuImages = nextMenuImages;
              pageChanged = true;
            }
          }
          if (matchesDeleted(nextPage.coverImage)) {
            delete nextPage.coverImage;
            pageChanged = true;
          }
          if (matchesDeleted(nextPage.logo)) {
            delete nextPage.logo;
            pageChanged = true;
          }
          if (Array.isArray(nextPage.menuItems)) {
            const nextMenu = nextPage.menuItems.map((it: any) => {
              if (it && matchesDeleted(it.photoUrl)) {
                pageChanged = true;
                const { photoUrl, ...rest } = it;
                return rest;
              }
              return it;
            });
            nextPage.menuItems = nextMenu;
          }
          if (pageChanged) {
            nextPage.updatedAt = now;
            backupChanged = true;
          }
          return nextPage;
        });

        if (backupChanged) {
          await db
            .prepare('UPDATE backups SET backup_data = ?, updated_at = ? WHERE id = ?')
            .bind(JSON.stringify(bData), now, backupRow.id)
            .run();
        }
      }
    }
  } catch (err) {
    console.warn('stripDeletedFileFromBusinessQrRows backups note:', err);
  }
}

export function isQrProtectedAssetKey(rawKey: string): boolean {
  const k = String(rawKey || '').toLowerCase();
  if (!k) return false;
  if (k.startsWith('social-media/') || k.includes('/social-media/')) return false;
  if (k.includes('/menu/') || k.includes('/events/') || k.startsWith('menu-public/')) return true;
  const fname = k.split('/').pop() || '';
  // Never purge shared profile logo/signature or stock/customer/staff photos
  if (fname === 'logo.webp' || fname === 'signature.webp') return false;
  if (fname.includes('product_') || fname.includes('customer_') || fname.includes('agent_') || fname.includes('staff_')) {
    return false;
  }
  if (fname.includes('qr_cover') || fname.includes('qr_item') || fname.includes('qr_logo') || fname.includes('event_photo')) {
    return true;
  }
  return isQrGalleryPhotoFile(k, fname);
}

function collectQrAssetKeysAndPageIds(
  obj: any,
  r2Keys: Set<string>,
  pageIds: Set<string>,
  includeSharedLogo = false
): void {
  if (!obj || typeof obj !== 'object') return;
  if (typeof obj.id === 'string' && obj.id.trim()) {
    pageIds.add(obj.id.trim());
  }

  const addIfQrUrl = (val: unknown, forceQr = false) => {
    const key = extractR2KeyFromFileUrl(val);
    if (!key) return;
    const fname = (key.split('/').pop() || '').toLowerCase();
    if (!includeSharedLogo && (fname === 'logo.webp' || fname === 'signature.webp')) return;
    if (forceQr || isQrProtectedAssetKey(key)) {
      r2Keys.add(key);
    }
  };

  addIfQrUrl(obj.coverImage, true);
  if (obj.logo) addIfQrUrl(obj.logo, false);

  if (Array.isArray(obj.photos)) {
    for (const p of obj.photos) {
      addIfQrUrl(typeof p === 'string' ? p : p?.url, true);
    }
  }
  if (Array.isArray(obj.menuImages)) {
    for (const m of obj.menuImages) {
      addIfQrUrl(typeof m === 'string' ? m : m?.url, true);
      if (m && Array.isArray(m.pageUrls)) {
        for (const pu of m.pageUrls) addIfQrUrl(pu, true);
      }
    }
  }
  if (Array.isArray(obj.menuItems)) {
    for (const item of obj.menuItems) {
      if (item && !String(item.id || '').startsWith('prod-')) {
        addIfQrUrl(item.photoUrl || item.image, true);
      }
    }
  }
  if (Array.isArray(obj.eventsQrItems)) {
    for (const evt of obj.eventsQrItems) {
      if (evt?.id) pageIds.add(String(evt.id).trim());
      if (Array.isArray(evt?.photos)) {
        for (const u of evt.photos) addIfQrUrl(u, true);
      }
    }
  }
  if (Array.isArray(obj.roomsQrItems)) {
    for (const rm of obj.roomsQrItems) {
      if (rm?.id) pageIds.add(String(rm.id).trim());
      if (Array.isArray(rm?.photos)) {
        for (const u of rm.photos) addIfQrUrl(u, true);
      }
    }
  }
}

async function deleteR2KeysSafely(bucket: any, db: any, rawKeys: Iterable<string>): Promise<number> {
  const expanded = new Set<string>();
  for (const rawKey of rawKeys) {
    const k = String(rawKey || '').trim();
    if (!k) continue;
    expanded.add(k);
    try {
      const dec = decodeURIComponent(k);
      if (dec) expanded.add(dec);
    } catch {}
    const alt = k.includes('%40') ? k.replace(/%40/gi, '@') : k.replace(/@/g, '%40');
    if (alt) expanded.add(alt);
  }
  let deletedCount = 0;
  for (const k of expanded) {
    if (bucket && typeof bucket.delete === 'function') {
      try {
        await bucket.delete(k);
        deletedCount++;
      } catch {}
    }
    if (db) {
      try {
        await db.prepare('DELETE FROM files WHERE id = ? OR r2_key = ?').bind(k, k).run();
      } catch {}
    }
  }
  return deletedCount;
}

function stripQrDataFromBackupObject(backup: any, purgedKeySet?: Set<string>): any {
  if (!backup || typeof backup !== 'object') return backup;
  const next = { ...backup };
  next.qrHostedPages = [];
  next.websitesQrItems = [];
  next.socialsQrItems = [];
  next.eventsQrItems = [];
  next.roomsQrItems = [];
  next.photos = [];
  if (Array.isArray(next.files)) {
    next.files = next.files.filter((f: any) => {
      const k = String(f?.key || f?.id || '');
      if (!k) return false;
      if (purgedKeySet && purgedKeySet.has(k)) return false;
      return !isQrProtectedAssetKey(k);
    });
  }
  return next;
}

export async function purgeUserQrAndCloudData(
  db: any,
  bucket: any,
  rawEmail: string,
  options?: { treatLegacyCreatedAtAsTrialStart?: boolean }
): Promise<{
  ok: boolean;
  skippedReason?: string;
  userEmail: string;
  deletedQrPages: number;
  deletedR2Keys: number;
  updatedBackup: boolean;
  purgedAt: string;
}> {
  const cleanEmail = (rawEmail || '').toLowerCase().trim();
  const purgedAt = new Date().toISOString();
  if (isAdminLifetimeEmail(cleanEmail)) {
    return {
      ok: false,
      skippedReason: 'user_is_subscribed',
      userEmail: cleanEmail,
      deletedQrPages: 0,
      deletedR2Keys: 0,
      updatedBackup: false,
      purgedAt,
    };
  }
  if (!db || !cleanEmail || !cleanEmail.includes('@')) {
    return {
      ok: false,
      skippedReason: !db ? 'no_database' : 'invalid_email',
      userEmail: cleanEmail,
      deletedQrPages: 0,
      deletedR2Keys: 0,
      updatedBackup: false,
      purgedAt,
    };
  }

  // Mandatory fail-safe subscription & grace verification directly against D1 BEFORE touching any user data
  try {
    await ensureD1Tables(db);
    const userRow: any = await db
      .prepare('SELECT id, email, created_at, trial_started_at, subscription_status, subscription_expires_at, grace_purged_at FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
      .bind(cleanEmail, cleanEmail)
      .first()
      .catch(() => null);

    if (!userRow) {
      return {
        ok: false,
        skippedReason: 'user_not_found',
        userEmail: cleanEmail,
        deletedQrPages: 0,
        deletedR2Keys: 0,
        updatedBackup: false,
        purgedAt,
      };
    }

    const verifiedState = computeUserTrialState(userRow, Date.now(), {
      treatLegacyCreatedAtAsTrialStart: Boolean(options?.treatLegacyCreatedAtAsTrialStart),
    });

    if (verifiedState.isSubscribed || !verifiedState.isGracePeriodExpired) {
      return {
        ok: false,
        skippedReason: verifiedState.isSubscribed ? 'user_is_subscribed' : 'grace_period_not_expired',
        userEmail: cleanEmail,
        deletedQrPages: 0,
        deletedR2Keys: 0,
        updatedBackup: false,
        purgedAt,
      };
    }
  } catch {
    return {
      ok: false,
      skippedReason: 'verification_failed',
      userEmail: cleanEmail,
      deletedQrPages: 0,
      deletedR2Keys: 0,
      updatedBackup: false,
      purgedAt,
    };
  }

  const r2KeysToDelete = new Set<string>();
  const pageIds = new Set<string>();
  let deletedQrPages = 0;
  let updatedBackup = false;

  if (db) {
    try {
      await ensureD1Tables(db);
      // 1. Inspect existing qr_pages rows owned by user
      const qrRowsRes: any = await db
        .prepare('SELECT id, page_json FROM qr_pages WHERE LOWER(user_email) = ? OR id LIKE ? OR id LIKE ?')
        .bind(cleanEmail, `user_${cleanEmail}_%`, `user_${encodeURIComponent(cleanEmail)}_%`)
        .all()
        .catch(() => null);
      for (const row of qrRowsRes?.results || []) {
        if (row?.id) pageIds.add(String(row.id));
        if (row?.page_json) {
          try {
            const parsed = JSON.parse(row.page_json);
            collectQrAssetKeysAndPageIds(parsed, r2KeysToDelete, pageIds, false);
          } catch {}
        }
      }

      // 2. Inspect backups row & strip QR fields cleanly while keeping receipts/inventory/staff intact
      const backupRowsRes: any = await db
        .prepare('SELECT id, backup_data FROM backups WHERE id = ? OR LOWER(user_email) = ?')
        .bind(`user_${cleanEmail}`, cleanEmail)
        .all()
        .catch(() => null);
      for (const bRow of backupRowsRes?.results || []) {
        if (!bRow?.backup_data) continue;
        try {
          const parsedBackup = JSON.parse(bRow.backup_data);
          if (Array.isArray(parsedBackup.qrHostedPages)) {
            for (const p of parsedBackup.qrHostedPages) {
              collectQrAssetKeysAndPageIds(p, r2KeysToDelete, pageIds, false);
            }
          }
          collectQrAssetKeysAndPageIds(parsedBackup, r2KeysToDelete, pageIds, false);
          const cleanedBackup = stripQrDataFromBackupObject(parsedBackup, r2KeysToDelete);
          await db
            .prepare('UPDATE backups SET backup_data = ?, updated_at = ? WHERE id = ?')
            .bind(JSON.stringify(cleanedBackup), purgedAt, bRow.id)
            .run()
            .catch(() => {});
          updatedBackup = true;
        } catch {}
      }

      // 3. Inspect D1 files table for QR assets owned by this user
      const encEmail = encodeURIComponent(cleanEmail);
      const fileRowsRes: any = await db
        .prepare('SELECT id, r2_key, file_type FROM files WHERE LOWER(user_email) = ? OR id LIKE ? OR id LIKE ?')
        .bind(cleanEmail, `users/${encEmail}/%`, `users/${cleanEmail}/%`)
        .all()
        .catch(() => null);
      for (const fRow of fileRowsRes?.results || []) {
        const keyCand = String(fRow?.r2_key || fRow?.id || '');
        if (fRow?.file_type === 'menu_image' || isQrProtectedAssetKey(keyCand)) {
          if (keyCand) r2KeysToDelete.add(keyCand);
        }
      }
    } catch (err) {
      console.warn('purgeUserQrAndCloudData D1 scan note:', err);
    }
  }

  // 4. Scan R2 prefixes for any QR menu/event/photo objects & R2 backup JSON
  if (bucket && typeof bucket.list === 'function') {
    const encEmail = encodeURIComponent(cleanEmail);
    const qrPrefixes = [
      `users/${encEmail}/menu/`,
      `users/${cleanEmail}/menu/`,
      `users/${encEmail}/events/`,
      `users/${cleanEmail}/events/`,
    ];
    for (const pid of pageIds) {
      if (pid && !pid.includes('..') && !pid.startsWith('user_')) {
        qrPrefixes.push(`menu-public/${pid}/`);
      }
    }
    for (const pfx of qrPrefixes) {
      try {
        let cursor: string | undefined = undefined;
        let rounds = 0;
        do {
          rounds++;
          const listed: any = await bucket.list({ prefix: pfx, limit: 500, cursor });
          for (const obj of listed?.objects || []) {
            if (obj?.key) r2KeysToDelete.add(String(obj.key));
          }
          cursor = listed?.truncated ? listed.cursor : undefined;
        } while (cursor && rounds < 10);
      } catch {}
    }

    for (const photosPrefix of [`users/${encEmail}/photos/`, `users/${cleanEmail}/photos/`]) {
      try {
        let cursor: string | undefined = undefined;
        let rounds = 0;
        do {
          rounds++;
          const listed: any = await bucket.list({ prefix: photosPrefix, limit: 500, cursor });
          for (const obj of listed?.objects || []) {
            if (obj?.key && isQrProtectedAssetKey(String(obj.key))) {
              r2KeysToDelete.add(String(obj.key));
            }
          }
          cursor = listed?.truncated ? listed.cursor : undefined;
        } while (cursor && rounds < 10);
      } catch {}
    }

    // Also strip QR data from legacy R2 latest_backup.json / backup.json if they exist
    for (const r2BackupKey of [`users/${encEmail}/latest_backup.json`, `users/${encEmail}/backup.json`]) {
      try {
        const obj = await bucket.get(r2BackupKey);
        if (obj) {
          const parsedR2 = JSON.parse(await obj.text());
          collectQrAssetKeysAndPageIds(parsedR2, r2KeysToDelete, pageIds, false);
          if (Array.isArray(parsedR2?.qrHostedPages)) {
            for (const p of parsedR2.qrHostedPages) {
              collectQrAssetKeysAndPageIds(p, r2KeysToDelete, pageIds, false);
            }
          }
          const cleanedR2 = stripQrDataFromBackupObject(parsedR2, r2KeysToDelete);
          await bucket.put(r2BackupKey, JSON.stringify(cleanedR2), {
            httpMetadata: { contentType: 'application/json' },
          });
          updatedBackup = true;
        }
      } catch {}
    }
  }

  // 5. Execute R2 + D1 file deletions and delete qr_pages rows
  const deletedR2Keys = await deleteR2KeysSafely(bucket, db, r2KeysToDelete);

  if (db) {
    try {
      const delRes: any = await db
        .prepare('DELETE FROM qr_pages WHERE LOWER(user_email) = ? OR id LIKE ? OR id LIKE ?')
        .bind(cleanEmail, `user_${cleanEmail}_%`, `user_${encodeURIComponent(cleanEmail)}_%`)
        .run();
      deletedQrPages = Number(delRes?.meta?.changes || 0);
      await db
        .prepare('UPDATE users SET grace_purged_at = ?, updated_at = ? WHERE LOWER(email) = ? OR id = ?')
        .bind(purgedAt, purgedAt, cleanEmail, cleanEmail)
        .run()
        .catch(() => {});
    } catch {}
  }

  invalidateCachePattern('qrCache:');
  return {
    ok: true,
    userEmail: cleanEmail,
    deletedQrPages,
    deletedR2Keys,
    updatedBackup,
    purgedAt,
  };
}

function buildExpiredQrPage(
  pageId: string,
  userEmail: string,
  category: 'business' | 'events' | 'rooms' | 'socials' | 'websites' | 'customer_orders' | 'stock_catalog'
): any {
  return {
    id: pageId || 'expired',
    title: 'QR Hosting Expired',
    tagline: 'Free trial and grace period ended',
    description: '',
    pageType:
      category === 'stock_catalog'
        ? 'stock_catalog'
        : category === 'rooms'
        ? 'rooms_hub'
        : category === 'events'
        ? 'events_hub'
        : category === 'socials'
        ? 'socials_hub'
        : category === 'websites'
        ? 'websites_hub'
        : category === 'customer_orders'
        ? 'customer_orders'
        : 'menu',
    email: userEmail,
    userEmail,
    currency: 'UGX',
    menuCategories: ['All'],
    menuItems: [],
    stockItems: category === 'stock_catalog' ? [] : undefined,
    photos: [],
    menuImages: [],
    websitesQrItems: [],
    socialsQrItems: [],
    eventsQrItems: [],
    roomsQrItems: [],
    qrExpired: true,
    graceExpired: true,
    isEmptyFallback: true,
    updatedAt: new Date().toISOString(),
  };
}

async function resolveOwnerEmailFromAssetKey(db: any, candidateKeys: string[]): Promise<string> {
  for (const ck of candidateKeys) {
    const m = ck.match(/^users\/([^/]+)\//i);
    if (m?.[1]) {
      let decoded = m[1];
      try { decoded = decodeURIComponent(decoded); } catch {}
      decoded = decoded.toLowerCase().trim();
      if (decoded.includes('@')) return decoded;
    }
  }
  if (!db) return '';
  try {
    await ensureD1Tables(db);
    for (const ck of candidateKeys) {
      const fRow: any = await db
        .prepare('SELECT user_email FROM files WHERE id = ? OR r2_key = ? LIMIT 1')
        .bind(ck, ck)
        .first()
        .catch(() => null);
      if (fRow?.user_email && String(fRow.user_email).includes('@')) {
        return String(fRow.user_email).toLowerCase().trim();
      }
      if (ck.startsWith('menu-public/')) {
        const pageIdPart = ck.split('/')[1] || '';
        if (pageIdPart) {
          const qrRow: any = await db
            .prepare('SELECT user_email FROM qr_pages WHERE id = ? OR id LIKE ? LIMIT 1')
            .bind(pageIdPart, `%_${pageIdPart}`)
            .first()
            .catch(() => null);
          if (qrRow?.user_email && String(qrRow.user_email).includes('@')) {
            return String(qrRow.user_email).toLowerCase().trim();
          }
        }
      }
    }
  } catch {}
  return '';
}

async function runScheduledGracePurgeSweep(
  env: Env,
  options?: { treatLegacyCreatedAtAsTrialStart?: boolean; limit?: number }
): Promise<{ checked: number; purgedCount: number; purgedUsers: Array<{ email: string; deletedQrPages: number; deletedR2Keys: number }> }> {
  const db = getD1Database(env);
  const bucket = getR2Bucket(env);
  if (!db) return { checked: 0, purgedCount: 0, purgedUsers: [] };
  await ensureD1Tables(db);

  const maxRows = Math.min(Math.max(Number(options?.limit) || 100, 1), 500);
  const rowsRes: any = await db
    .prepare(
      `SELECT id, email, created_at, trial_started_at, subscription_status, subscription_expires_at, grace_purged_at
       FROM users
       WHERE grace_purged_at IS NULL
       ORDER BY created_at ASC
       LIMIT ?`
    )
    .bind(maxRows)
    .all()
    .catch(() => ({ results: [] }));

  const rows: any[] = rowsRes?.results || [];
  const purgedUsers: Array<{ email: string; deletedQrPages: number; deletedR2Keys: number }> = [];

  for (const row of rows) {
    const state = computeUserTrialState(row, Date.now(), {
      treatLegacyCreatedAtAsTrialStart: Boolean(options?.treatLegacyCreatedAtAsTrialStart),
    });
    if (state.isGracePeriodExpired && state.userEmail) {
      const res = await purgeUserQrAndCloudData(db, bucket, state.userEmail, {
        treatLegacyCreatedAtAsTrialStart: Boolean(options?.treatLegacyCreatedAtAsTrialStart),
      });
      if (res.ok) {
        purgedUsers.push({
          email: res.userEmail,
          deletedQrPages: res.deletedQrPages,
          deletedR2Keys: res.deletedR2Keys,
        });
      }
    } else if (state.userEmail && !state.isExpired) {
      const daysUntilRenewal =
        state.isSubscribed && state.subscriptionExpiresAt
          ? Math.ceil((new Date(state.subscriptionExpiresAt).getTime() - Date.now()) / 86400000)
          : state.remainingTrialDays;
      if (daysUntilRenewal <= 3 && daysUntilRenewal >= 0) {
        const stage = daysUntilRenewal <= 1 ? '1d' : '3d';
        const cycleKey = String(row.subscription_expires_at || row.trial_started_at || 'trial').slice(0, 10);
        await sendBrevoOperationalAlert(env, db, {
          type: 'subscription_renewal_reminder',
          recipientEmail: state.userEmail,
          dedupeKey: `renewal:${state.userEmail}:${cycleKey}:${stage}`,
          subject: `Briivu Plan Renewal Reminder (${daysUntilRenewal <= 1 ? 'Expires Tomorrow' : `${daysUntilRenewal} Days Left`})`,
          htmlContent: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0E6A33;margin-top:0;">Briivu Subscription Renewal Reminder</h2>
          <p>Hello,</p>
          <p>Your Briivu ${state.isSubscribed ? 'subscription' : 'trial'} plan has <strong>${daysUntilRenewal} day(s)</strong> remaining.</p>
          <p>Renew your plan inside the Briivu app to keep uninterrupted access to cloud backup, QR hosting, and multi-device sync.</p>
          <p style="color:#64748b;font-size:12px;">Briivu Business Management</p>
        </div>`,
          eventProperties: {
            daysRemaining: daysUntilRenewal,
            subscribed: state.isSubscribed,
            stage,
          },
        }).catch(() => {});
      }
    }
  }

  return {
    checked: rows.length,
    purgedCount: purgedUsers.length,
    purgedUsers,
  };
}

// Base 200 MB cap + tier-aware storage & feature quota resolver
export const MAX_USER_STORAGE_BYTES = 200 * 1024 * 1024; // 200 MB
const MB_BYTES = 1024 * 1024;
const GB_BYTES = 1024 * MB_BYTES;

export interface WorkerPlanEntitlements {
  tier: WorkerPlanTier;
  isUnlimited: boolean;
  limitBytes: number;
  limitMB: number;
  limitLabel: string;
  canUseWebsite: boolean;
  canUseEvents: boolean;
  canUseHotelOrders: boolean;
  canUseCustomerOrders: boolean;
  maxMenuImages: number;
  maxWebsitePhotos: number;
  maxWebsiteItems: number;
}

export function getWorkerEntitlementsForTier(
  tier: WorkerPlanTier,
  isUnlimited = false
): WorkerPlanEntitlements {
  if (isUnlimited) {
    return {
      tier: 'enterprise',
      isUnlimited: true,
      limitBytes: 0,
      limitMB: 0,
      limitLabel: 'Unlimited',
      canUseWebsite: true,
      canUseEvents: true,
      canUseHotelOrders: true,
      canUseCustomerOrders: true,
      maxMenuImages: 50,
      maxWebsitePhotos: 30,
      maxWebsiteItems: 50,
    };
  }
  if (tier === 'enterprise') {
    return {
      tier: 'enterprise',
      isUnlimited: false,
      limitBytes: 30 * GB_BYTES,
      limitMB: 30 * 1024,
      limitLabel: '30 GB',
      canUseWebsite: true,
      canUseEvents: true,
      canUseHotelOrders: true,
      canUseCustomerOrders: true,
      maxMenuImages: 50,
      maxWebsitePhotos: 30,
      maxWebsiteItems: 50,
    };
  }
  if (tier === 'growth') {
    return {
      tier: 'growth',
      isUnlimited: false,
      limitBytes: 1 * GB_BYTES,
      limitMB: 1024,
      limitLabel: '1 GB',
      canUseWebsite: false,
      canUseEvents: true,
      canUseHotelOrders: false,
      canUseCustomerOrders: false,
      maxMenuImages: 15,
      maxWebsitePhotos: 0,
      maxWebsiteItems: 0,
    };
  }
  return {
    tier: tier === 'basic' ? 'basic' : 'free',
    isUnlimited: false,
    limitBytes: 200 * MB_BYTES,
    limitMB: 200,
    limitLabel: '200 MB',
    canUseWebsite: false,
    canUseEvents: false,
    canUseHotelOrders: false,
    canUseCustomerOrders: false,
    maxMenuImages: 5,
    maxWebsitePhotos: 0,
    maxWebsiteItems: 0,
  };
}

export async function resolveUserWorkerEntitlements(
  db: any,
  userEmail: string
): Promise<WorkerPlanEntitlements> {
  const cleanEmail = (userEmail || '').toLowerCase().trim();
  if (isAdminLifetimeEmail(cleanEmail)) {
    return getWorkerEntitlementsForTier('enterprise', true);
  }
  const trialState = await getUserTrialState(db, cleanEmail);
  return getWorkerEntitlementsForTier(trialState?.subscriptionTier || 'free', false);
}

function capMenuImagesForWorker(menuImages: any[], maxPhotos: number): any[] {
  if (!Array.isArray(menuImages) || menuImages.length === 0) return [];
  const result: any[] = [];
  let usedPhotos = 0;
  for (const img of menuImages) {
    if (!img || !img.url) continue;
    const count =
      Array.isArray(img.pageUrls) && img.pageUrls.length > 0
        ? img.pageUrls.length
        : typeof img.pageCount === 'number' && img.pageCount > 1
        ? img.pageCount
        : 1;
    if (usedPhotos + count > maxPhotos && result.length > 0) continue;
    result.push(img);
    usedPhotos += count;
    if (usedPhotos >= maxPhotos) break;
  }
  return result;
}

/**
 * Calculates total cloud storage bytes consumed by a user using a fast D1 aggregate first, falling back to R2 listing.
 */
export async function getUserStorageUsageBytes(userEmail: string, env: Env): Promise<number> {
  const cleanEmail = (userEmail || '').toLowerCase().trim();
  if (!cleanEmail) return 0;
  const bucket = getR2Bucket(env);
  const db = getD1Database(env);

  // 1. Fast path: single D1 SUM aggregate when files table has user rows
  if (db) {
    try {
      await ensureD1Tables(db);
      const agg: any = await db.prepare(`
        SELECT COALESCE(SUM(size), 0) as total_bytes, COUNT(*) as cnt
        FROM files
        WHERE (user_email = ? OR id LIKE ? OR id LIKE ?)
          AND id NOT LIKE '%/documents/%'
          AND id NOT LIKE '%/receipts/%'
          AND id NOT LIKE '%/invoices/%'
          AND id NOT LIKE '%/quotations/%'
          AND id NOT LIKE '%/reports/%'
          AND id NOT LIKE '%/qr_codes/%'
          AND id NOT LIKE '%/qr_stands/%'
          AND LOWER(filename) NOT LIKE '%.pdf'
      `).bind(cleanEmail, `users/${encodeURIComponent(cleanEmail)}/%`, `users/${cleanEmail}/%`).first();
      if (agg && Number(agg.cnt) > 0) {
        return Number(agg.total_bytes) || 0;
      }
    } catch (d1Err) {
      console.warn('D1 user storage calculate note:', d1Err);
    }
  }

  // 2. Fallback: R2 bucket listing if D1 had no rows
  let totalBytes = 0;
  const seenKeys = new Set<string>();
  if (bucket && typeof bucket.list === 'function') {
    try {
      const pfx = `users/${encodeURIComponent(cleanEmail)}/`;
      let cursor: string | undefined = undefined;
      let hasMore = true;
      let iterations = 0;
      while (hasMore && iterations < 5) {
        iterations++;
        const listed: any = await bucket.list({ prefix: pfx, limit: 1000, cursor });
        if (listed && Array.isArray(listed.objects)) {
          for (const obj of listed.objects) {
            const lk = String(obj.key || '').toLowerCase();
            if (
              lk.includes('/documents/') ||
              lk.includes('/receipts/') ||
              lk.includes('/invoices/') ||
              lk.includes('/quotations/') ||
              lk.includes('/reports/') ||
              lk.includes('/qr_codes/') ||
              lk.includes('/qr_stands/') ||
              lk.endsWith('.pdf')
            ) {
              continue;
            }
            if (!seenKeys.has(obj.key)) {
              seenKeys.add(obj.key);
              totalBytes += (Number(obj.size) || 0);
            }
          }
        }
        if (listed?.truncated && listed?.cursor) {
          cursor = listed.cursor;
        } else {
          hasMore = false;
        }
      }
    } catch (r2Err) {
      console.warn('R2 user storage calculate note:', r2Err);
    }
  }

  return totalBytes;
}

/**
 * Sanitizes a QR Hosted Page before sending it to public clients.
 * Whitelists ONLY public business/menu/event/social details.
 * Strips all private banking, TIN/tax numbers, mobile money numbers, cost prices, internal notes.
 */
function sanitizeSafeStockImageUrl(raw: any): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim();
  if (!s) return undefined;
  if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s)) return s;
  if (s.startsWith('/')) return `https://briivu.com${s}`;
  return undefined;
}

function normalizePublicOfferPercent(raw: any): number | undefined {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(99, Math.round(n * 100) / 100);
}

function sanitizePublicHospitalityServices(rawItems: any): any[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .filter(
      (f: any) =>
        f &&
        typeof f.name === 'string' &&
        f.name.trim().length > 0 &&
        f.isAvailable !== false
    )
    .slice(0, 60)
    .map((f: any, idx: number) => {
      const photosList: string[] = [];
      if (Array.isArray(f.photos)) {
        for (const rawUrl of f.photos) {
          const safe = sanitizeSafeStockImageUrl(rawUrl);
          if (safe && !photosList.includes(safe)) photosList.push(safe);
        }
      }
      const primarySafe = sanitizeSafeStockImageUrl(f.photoUrl);
      if (primarySafe && !photosList.includes(primarySafe)) photosList.unshift(primarySafe);
      const allowedMethods = new Set(['per_person', 'per_hour', 'per_session']);
      const method = allowedMethods.has(String(f.pricingMethod || ''))
        ? String(f.pricingMethod)
        : 'per_session';
      const priceNum = Number(f.price);
      const cleanFees = Array.isArray(f.additionalFees)
        ? f.additionalFees
            .filter((fee: any) => fee && typeof fee.name === 'string' && fee.name.trim().length > 0)
            .slice(0, 20)
            .map((fee: any, feeIdx: number) => ({
              id: String(fee.id || `fee-${idx}-${feeIdx}`),
              name: String(fee.name).trim().slice(0, 80),
              price: Number.isFinite(Number(fee.price)) ? Math.max(0, Number(fee.price)) : 0,
            }))
        : undefined;
      return {
        id: String(f.id || `srv-${idx}`),
        name: String(f.name).trim().slice(0, 120),
        presetKey: f.presetKey ? String(f.presetKey).slice(0, 60) : undefined,
        pricingMethod: method,
        price: Number.isFinite(priceNum) ? Math.max(0, priceNum) : 0,
        additionalFees: cleanFees && cleanFees.length > 0 ? cleanFees : undefined,
        description: f.description ? String(f.description).trim().slice(0, 600) : undefined,
        photos: photosList.length > 0 ? photosList : undefined,
        photoUrl: photosList[0] || primarySafe || undefined,
        isAvailable: true,
      };
    });
}

export function sanitizePublicStockItems(rawItems: any): any[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .filter(
      (item: any) =>
        item &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0 &&
        !item.deleted &&
        !item.archived &&
        item.isActive !== false &&
        item.showOnLivePage !== false
    )
    .map((item: any) => {
      const offerPercent = normalizePublicOfferPercent(item.offerPercent);
      const rawVariants = Array.isArray(item.variants) ? item.variants : [];
      const cleanVariants = rawVariants
        .filter((v: any) => v && typeof v.name === 'string' && v.name.trim().length > 0)
        .map((v: any, idx: number) => ({
          id: String(v.id || `${item.id || 'item'}-var-${idx}`),
          name: String(v.name).trim(),
          itemId: v.itemId ? String(v.itemId) : undefined,
          color: v.color ? String(v.color) : undefined,
          description: v.description ? String(v.description).slice(0, 300) : undefined,
          quantity: Number.isFinite(Number(v.quantity ?? v.stockQuantity ?? 0)) ? Math.max(0, Number(v.quantity ?? v.stockQuantity ?? 0)) : 0,
          unit: v.unit || v.baseUnit || item.unit || item.baseUnit || undefined,
          sellingPrice: Number.isFinite(Number(v.sellingPrice ?? v.price ?? item.sellingPrice ?? 0)) ? Math.max(0, Number(v.sellingPrice ?? v.price ?? item.sellingPrice ?? 0)) : 0,
          offerPercent: normalizePublicOfferPercent(v.offerPercent ?? offerPercent),
          image: sanitizeSafeStockImageUrl(v.image || v.photoUrl),
          allowNegativeStock: Boolean(v.allowNegativeStock || item.allowNegativeStock),
        }));
      const variantTotal = cleanVariants.length > 0
        ? cleanVariants.reduce((sum: number, v: any) => sum + Math.max(0, Number(v.quantity || 0)), 0)
        : null;
      const baseQtyRaw = Number(item.quantity ?? item.stockQuantity ?? item.stock_quantity ?? 0);
      const baseQty = Number.isFinite(baseQtyRaw) ? baseQtyRaw : 0;
      const totalQty = variantTotal !== null ? Math.max(baseQty, variantTotal) : baseQty;
      const sellingPriceRaw = Number(item.sellingPrice ?? item.selling_price ?? item.price ?? 0);
      return {
        id: String(item.id || `stock-${Math.random().toString(36).slice(2, 8)}`),
        itemId: item.itemId ? String(item.itemId) : (item.barcode ? String(item.barcode) : undefined),
        name: String(item.name).trim(),
        category: String(item.category || 'General').trim() || 'General',
        description: item.description ? String(item.description).slice(0, 600) : undefined,
        image: sanitizeSafeStockImageUrl(item.image || item.photoUrl),
        sizes: Array.isArray(item.sizes) && item.sizes.length > 0 ? item.sizes.map(String) : undefined,
        color: item.color ? String(item.color) : undefined,
        quantity: totalQty,
        unit: item.baseUnit || item.unit || undefined,
        sellingPrice: Number.isFinite(sellingPriceRaw) ? Math.max(0, sellingPriceRaw) : 0,
        offerPercent,
        showOnLivePage: true,
        isSchoolBook: Boolean(item.isSchoolBook),
        allowNegativeStock: Boolean(item.allowNegativeStock),
        variants: cleanVariants.length > 0 ? cleanVariants : undefined,
      };
    });
}

function buildPublicStockProductsFromSources(bData: any, d1Rows: any[], fallbackStockItems?: any[]): any[] {
  const catNameById = new Map<string, string>();
  const rawCats = Array.isArray(bData?.productCategories) ? bData.productCategories : [];
  for (const c of rawCats) {
    if (c?.id && c?.name) catNameById.set(String(c.id), String(c.name).trim());
  }
  const resolveCatPath = (categoryId: string | undefined, fallbackLabel: string): string[] => {
    const byTree = categoryId ? getCategoryPathNames(categoryId, rawCats) : [];
    if (byTree.length > 0) return byTree;
    if (fallbackLabel.includes(' › ')) {
      const split = fallbackLabel.split(' › ').map((s) => s.trim()).filter(Boolean);
      if (split.length > 0) return split;
    }
    return fallbackLabel ? [fallbackLabel] : ['General'];
  };
  const backupProducts = Array.isArray(bData?.inventoryProducts) ? bData.inventoryProducts : [];
  const backupById = new Map<string, any>();
  const backupByName = new Map<string, any>();
  for (const p of backupProducts) {
    if (!p || !p.name) continue;
    if (p.id) backupById.set(String(p.id), p);
    backupByName.set(String(p.name).trim().toLowerCase(), p);
  }
  const savedById = new Map<string, any>();
  const savedByName = new Map<string, any>();
  if (Array.isArray(fallbackStockItems)) {
    for (const s of fallbackStockItems) {
      if (s?.id) savedById.set(String(s.id), s);
      if (s?.name) savedByName.set(String(s.name).trim().toLowerCase(), s);
    }
  }

  const merged: any[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const hiddenIds = new Set<string>();

  for (const row of d1Rows || []) {
    if (!row || !row.name) continue;
    const rid = String(row.id || '');
    const rnameKey = String(row.name).trim().toLowerCase();
    const rich = backupById.get(rid) || backupByName.get(rnameKey) || null;
    const saved = savedById.get(rid) || savedByName.get(rnameKey) || null;
    if (rich && (rich.deleted || rich.archived || rich.isActive === false || rich.showOnLivePage === false)) {
      if (rid) hiddenIds.add(rid);
      if (rich.id) hiddenIds.add(String(rich.id));
      continue;
    }
    if (!rich && saved && saved.showOnLivePage === false) {
      if (rid) hiddenIds.add(rid);
      continue;
    }
    const resolvedCatId = rich?.categoryId ? String(rich.categoryId) : saved?.categoryId ? String(saved.categoryId) : undefined;
    const resolvedCat =
      (row.category && String(row.category).trim()) ||
      (rich?.category && String(rich.category).trim()) ||
      (resolvedCatId ? catNameById.get(resolvedCatId) : '') ||
      (saved?.category && String(saved.category).trim()) ||
      'General';
    const resolvedCatPath =
      Array.isArray(saved?.categoryPath) && saved.categoryPath.length > 0 && !resolvedCatId
        ? saved.categoryPath
        : resolveCatPath(resolvedCatId, resolvedCat);
    const resolvedImg =
      sanitizeSafeStockImageUrl(saved?.image) ||
      sanitizeSafeStockImageUrl(row.image) ||
      sanitizeSafeStockImageUrl(rich?.image);
    const resolvedVariants =
      Array.isArray(rich?.variants) && rich.variants.length > 0
        ? rich.variants.map((v: any) => {
            const sv = Array.isArray(saved?.variants)
              ? saved.variants.find((svItem: any) => String(svItem?.id || '') === String(v?.id || ''))
              : null;
            return {
              ...v,
              image: sanitizeSafeStockImageUrl(sv?.image) || sanitizeSafeStockImageUrl(v?.image),
            };
          })
        : Array.isArray(saved?.variants) && saved.variants.length > 0
        ? saved.variants
        : undefined;
    merged.push({
      id: rid || String(rich?.id || `stock-${rnameKey}`),
      itemId: rich?.itemId || saved?.itemId || row.barcode || undefined,
      name: String(row.name).trim(),
      category: resolvedCat,
      categoryId: resolvedCatId,
      categoryPath: resolvedCatPath,
      description: rich?.description || saved?.description || undefined,
      image: resolvedImg,
      sizes: rich?.sizes || saved?.sizes,
      color: rich?.color || saved?.color,
      quantity: row.stock_quantity !== undefined && row.stock_quantity !== null ? Number(row.stock_quantity) : Number(rich?.quantity ?? rich?.stockQuantity ?? saved?.quantity ?? 0),
      unit: rich?.baseUnit || rich?.unit || saved?.unit || undefined,
      sellingPrice: row.selling_price !== undefined && row.selling_price !== null ? Number(row.selling_price) : Number(rich?.sellingPrice ?? saved?.sellingPrice ?? 0),
      offerPercent: normalizePublicOfferPercent(rich?.offerPercent ?? saved?.offerPercent),
      showOnLivePage: true,
      isSchoolBook: Boolean(saved?.isSchoolBook),
      allowNegativeStock: Boolean(rich?.allowNegativeStock ?? saved?.allowNegativeStock),
      variants: resolvedVariants,
    });
    if (rid) seenIds.add(rid);
    seenNames.add(rnameKey);
  }

  for (const p of backupProducts) {
    if (!p || !p.name || p.deleted || p.archived || p.isActive === false || p.showOnLivePage === false) {
      if (p?.id) hiddenIds.add(String(p.id));
      continue;
    }
    const pid = String(p.id || '');
    const pnameKey = String(p.name).trim().toLowerCase();
    if ((pid && seenIds.has(pid)) || seenNames.has(pnameKey)) continue;
    const saved = savedById.get(pid) || savedByName.get(pnameKey) || null;
    const resolvedCatId = p.categoryId ? String(p.categoryId) : saved?.categoryId ? String(saved.categoryId) : undefined;
    const resolvedCat =
      (p.category && String(p.category).trim()) ||
      (resolvedCatId ? catNameById.get(resolvedCatId) : '') ||
      (saved?.category && String(saved.category).trim()) ||
      'General';
    const resolvedCatPath =
      Array.isArray(saved?.categoryPath) && saved.categoryPath.length > 0 && !resolvedCatId
        ? saved.categoryPath
        : resolveCatPath(resolvedCatId, resolvedCat);
    const resolvedVariants =
      Array.isArray(p.variants) && p.variants.length > 0
        ? p.variants.map((v: any) => {
            const sv = Array.isArray(saved?.variants)
              ? saved.variants.find((svItem: any) => String(svItem?.id || '') === String(v?.id || ''))
              : null;
            return {
              ...v,
              image: sanitizeSafeStockImageUrl(sv?.image) || sanitizeSafeStockImageUrl(v?.image),
            };
          })
        : Array.isArray(saved?.variants) && saved.variants.length > 0
        ? saved.variants
        : undefined;
    merged.push({
      id: pid || `stock-${pnameKey}`,
      itemId: p.itemId || p.barcode || saved?.itemId || undefined,
      name: String(p.name).trim(),
      category: resolvedCat,
      categoryId: resolvedCatId,
      categoryPath: resolvedCatPath,
      description: p.description || saved?.description || undefined,
      image: sanitizeSafeStockImageUrl(saved?.image) || sanitizeSafeStockImageUrl(p.image),
      sizes: p.sizes || saved?.sizes,
      color: p.color || saved?.color,
      quantity: Number(p.quantity ?? p.stockQuantity ?? saved?.quantity ?? 0),
      unit: p.baseUnit || p.unit || saved?.unit || undefined,
      sellingPrice: Number(p.sellingPrice ?? saved?.sellingPrice ?? 0),
      offerPercent: normalizePublicOfferPercent(p.offerPercent ?? saved?.offerPercent),
      showOnLivePage: true,
      isSchoolBook: Boolean(saved?.isSchoolBook),
      allowNegativeStock: Boolean(p.allowNegativeStock ?? saved?.allowNegativeStock),
      variants: resolvedVariants,
    });
    if (pid) seenIds.add(pid);
    seenNames.add(pnameKey);
  }

  // Include School Library books marked "For Sale" from backup sectorRecords
  const rawSectorRecords = Array.isArray(bData?.sectorRecords) ? bData.sectorRecords : [];
  for (const r of rawSectorRecords) {
    if (!r || r.sectionKey !== 'school_lib_books' || !r.title) continue;
    const meta = r.schoolMeta || {};
    if (!meta.forSale || meta.showOnLivePage === false) continue;
    const linkedId = meta.inventoryProductId ? String(meta.inventoryProductId) : '';
    if (linkedId && hiddenIds.has(linkedId)) continue;
    const titleKey = String(r.title).trim().toLowerCase();
    if (linkedId && seenIds.has(linkedId)) {
      const idx = merged.findIndex((m) => String(m.id) === linkedId);
      if (idx >= 0) {
        merged[idx] = {
          ...merged[idx],
          image: merged[idx].image || sanitizeSafeStockImageUrl(meta.photoUrl),
          offerPercent: merged[idx].offerPercent ?? normalizePublicOfferPercent(meta.offerPercent),
          isSchoolBook: true,
          schoolBookId: String(r.id),
          description:
            merged[idx].description ||
            (r.subtitle ? `Author: ${r.subtitle}${r.notes ? `\n${r.notes}` : ''}` : r.notes || undefined),
        };
      }
      continue;
    }
    if (seenIds.has(String(r.id)) || seenNames.has(titleKey)) continue;
    const saved = savedById.get(String(r.id)) || savedByName.get(titleKey) || null;
    merged.push({
      id: String(r.id),
      itemId: r.codeOrRef ? String(r.codeOrRef) : undefined,
      name: String(r.title).trim(),
      category: (r.category && String(r.category).trim()) || 'Books',
      description: r.subtitle
        ? `Author: ${r.subtitle}${r.notes ? `\n${r.notes}` : ''}`
        : r.notes || undefined,
      image: sanitizeSafeStockImageUrl(saved?.image) || sanitizeSafeStockImageUrl(meta.photoUrl),
      quantity: Math.max(0, Number(r.quantity ?? 0)),
      unit: r.unit ? String(r.unit) : 'copy',
      sellingPrice: Math.max(0, Number(meta.sellingPrice ?? saved?.sellingPrice ?? 0)),
      offerPercent: normalizePublicOfferPercent(meta.offerPercent ?? saved?.offerPercent),
      showOnLivePage: true,
      isSchoolBook: true,
      allowNegativeStock: false,
    });
    seenIds.add(String(r.id));
    seenNames.add(titleKey);
  }

  // Also include any saved fallback stock items (e.g. school books synced directly) not yet in merged
  if (Array.isArray(fallbackStockItems)) {
    for (const s of fallbackStockItems) {
      if (!s || !s.name || s.showOnLivePage === false) continue;
      const sid = String(s.id || '');
      const snameKey = String(s.name).trim().toLowerCase();
      if ((sid && seenIds.has(sid)) || seenNames.has(snameKey)) continue;
      if (backupById.get(sid)?.showOnLivePage === false) continue;
      merged.push(s);
      if (sid) seenIds.add(sid);
      seenNames.add(snameKey);
    }
  }

  return sanitizePublicStockItems(merged);
}

export function sanitizePublicQrPage(rawPage: any): any {
  if (!rawPage || typeof rawPage !== 'object') return null;

  const isStockCatalogType =
    rawPage.pageType === 'stock_catalog' ||
    String(rawPage.id || '').toLowerCase().startsWith('stock-');
  // Clean menu items - strip cost prices, internal margins, suppliers, AND never include stock inventory (`prod-...`) items
  const rawItems = isStockCatalogType ? [] : (Array.isArray(rawPage.menuItems) ? rawPage.menuItems : []);
  const filteredRawItems = rawItems.filter((item: any) => item && !String(item?.id || '').startsWith('prod-'));
  const hadStockItemsStripped = filteredRawItems.length !== rawItems.length;
  const cleanMenuItems = filteredRawItems.map((item: any) => ({
    id: item?.id ? String(item.id) : `item_${Math.random().toString(36).slice(2, 8)}`,
    name: String(item?.name || ''),
    category: String(item?.category || 'All'),
    price: Number(item?.price || item?.sellingPrice || 0),
    size: item?.size ? String(item.size) : undefined,
    description: item?.description ? String(item.description).slice(0, 500) : '',
    photoUrl: item?.photoUrl || item?.image || undefined,
    url: item?.url || undefined,
    websiteUrl: item?.websiteUrl || undefined,
    guestOfHonor: item?.guestOfHonor ? String(item.guestOfHonor) : undefined,
    speakers: Array.isArray(item?.speakers) ? item.speakers : undefined,
    ctaText: item?.ctaText || undefined,
    itemType: item?.itemType || undefined,
    phone: item?.phone || undefined,
    phoneAction: item?.phoneAction || undefined,
    tags: Array.isArray(item?.tags) ? item.tags : undefined,
    isSpecial: Boolean(item?.isSpecial),
    isAvailable: item?.isAvailable !== false,
    hasPromo: Boolean(item?.hasPromo),
    promoPrice: item?.promoPrice !== undefined ? Number(item.promoPrice) : undefined,
    promoDescription: item?.promoDescription ? String(item.promoDescription) : undefined,
    promoStartDate: item?.promoStartDate || undefined,
    promoEndDate: item?.promoEndDate || undefined,
  }));

  // Clean photos
  const rawPhotos = Array.isArray(rawPage.photos) ? rawPage.photos : [];
  const cleanPhotos = rawPhotos
    .filter((p: any) => (typeof p === 'string' ? p.trim() !== '' : Boolean(p && p.url)))
    .map((p: any, idx: number) => {
      if (typeof p === 'string') return { id: `photo-${idx}`, url: p, title: 'Photo' };
      return {
        id: p?.id || `photo-${idx}`,
        url: p?.url || '',
        title: p?.title || 'Photo',
        description: p?.description || '',
        category: p?.category || undefined,
        badge: p?.badge || undefined,
        caption: p?.caption || undefined,
      };
    });

  const rawMenuImages = Array.isArray(rawPage.menuImages) ? rawPage.menuImages : [];
  const cleanMenuImages = rawMenuImages
    .filter((p: any) => (typeof p === 'string' ? p.trim() !== '' : Boolean(p && p.url)))
    .map((p: any, idx: number) => {
      if (typeof p === 'string') return { id: `menu-img-${idx}`, url: p, title: `Menu Page ${idx + 1}` };
      return {
        id: p?.id || `menu-img-${idx}`,
        url: p?.url || '',
        title: p?.title || `Menu Page ${idx + 1}`,
        description: p?.description || undefined,
        category: p?.category || undefined,
        badge: p?.badge || undefined,
        caption: p?.caption || undefined,
        version: typeof p?.version === 'number' ? p.version : undefined,
        pageCount: typeof p?.pageCount === 'number' && p.pageCount > 1 ? p.pageCount : undefined,
        pageUrls:
          Array.isArray(p?.pageUrls) && p.pageUrls.length > 0
            ? p.pageUrls.filter((u: any) => typeof u === 'string' && u.trim() !== '')
            : undefined,
      };
    });

  const cleanCustomSocials = Array.isArray(rawPage.customSocialLinks)
    ? rawPage.customSocialLinks
        .filter((s: any) => s && (typeof s === 'string' || s.url || s.name || s.label))
        .map((s: any, idx: number) => {
          if (typeof s === 'string') {
            return { id: `soc-link-${idx}`, name: 'Link', label: 'Link', url: s };
          }
          const resolvedName = String(s.name || s.label || s.platform || 'Link');
          return {
            id: s.id || `soc-link-${idx}`,
            name: resolvedName,
            label: resolvedName,
            url: String(s.url || ''),
          };
        })
    : undefined;

  const rawEvents = Array.isArray(rawPage.eventsQrItems) ? rawPage.eventsQrItems : [];
  const rawRooms = Array.isArray(rawPage.roomsQrItems) ? rawPage.roomsQrItems : [];
  const isEvtType =
    rawPage.pageType === 'event' ||
    rawPage.pageType === 'events_hub' ||
    String(rawPage.id || '').toLowerCase().startsWith('event');
  const isRoomType =
    rawPage.pageType === 'room' ||
    rawPage.pageType === 'rooms_hub' ||
    String(rawPage.id || '').toLowerCase().startsWith('room-') ||
    String(rawPage.id || '').toLowerCase().startsWith('rooms-hub');

  // Enrich menuItems with full event details (photoUrl, guestOfHonor, speakers, websiteUrl, description)
  // when legacy D1 qr_pages rows hold older menuItems alongside newer eventsQrItems.
  const normalizeHttpUrl = (raw?: string): string => {
    const s = String(raw || '').trim();
    if (!s || s === 'https://' || s === 'http://' || /wa\.me\/|whatsapp\.com\//i.test(s)) return '';
    return /^https?:\/\//i.test(s) ? s : `https://${s}`;
  };

  let enrichedMenuItems = cleanMenuItems;
  if (isEvtType && rawEvents.length > 0) {
    if (enrichedMenuItems.length === 0) {
      enrichedMenuItems = rawEvents.map((e: any) => {
        const evtSite = normalizeHttpUrl(e?.websiteUrl || e?.rsvpUrl);
        return {
          id: `rsvp-${e.id}`,
          name: String(e?.title || ''),
          category: 'Our Events',
          price: 0,
          size: undefined,
          description: String(e?.description || '').slice(0, 500),
          photoUrl: Array.isArray(e?.photos) ? e.photos[0] : undefined,
          url: evtSite || e?.rsvpUrl || undefined,
          websiteUrl: evtSite || undefined,
          guestOfHonor: e?.guestOfHonor ? String(e.guestOfHonor) : undefined,
          speakers: Array.isArray(e?.speakers) && e.speakers.length > 0 ? e.speakers : undefined,
          ctaText: e?.ctaText || 'RSVP & Join',
          itemType: undefined,
          phone: undefined,
          phoneAction: undefined,
          tags: ['RSVP', 'Invitation', 'Entry Pass'],
          isSpecial: true,
          isAvailable: true,
          hasPromo: false,
          promoPrice: undefined,
          promoDescription: undefined,
          promoStartDate: undefined,
          promoEndDate: undefined,
        };
      });
    } else {
      enrichedMenuItems = cleanMenuItems.map((item: any, idx: number) => {
        const matched =
          rawEvents.find(
            (e: any) =>
              e &&
              (`rsvp-${e.id}` === item.id ||
                `evt-${e.id}` === item.id ||
                `event-pass-${e.id}` === item.id ||
                `event-${e.id}` === item.id ||
                e.id === item.id ||
                (e.title && item.name && String(e.title).trim().toLowerCase() === String(item.name).trim().toLowerCase()))
          ) || (rawEvents.length === cleanMenuItems.length ? rawEvents[idx] : null);
        if (!matched) return item;
        const evtSite = normalizeHttpUrl(matched.websiteUrl || item.websiteUrl || matched.rsvpUrl || item.url);
        return {
          ...item,
          photoUrl: item.photoUrl || (Array.isArray(matched.photos) ? matched.photos[0] : undefined),
          description: matched.description ? String(matched.description).slice(0, 500) : item.description,
          guestOfHonor: item.guestOfHonor || (matched.guestOfHonor ? String(matched.guestOfHonor) : undefined),
          speakers:
            Array.isArray(item.speakers) && item.speakers.length > 0
              ? item.speakers
              : Array.isArray(matched.speakers) && matched.speakers.length > 0
                ? matched.speakers
                : undefined,
          websiteUrl: item.websiteUrl || evtSite || undefined,
          url: item.url || evtSite || matched.rsvpUrl || undefined,
        };
      });
    }
  }

  const rawAccent = String(rawPage.accentColor || '');
  const cleanAccent =
    rawAccent.includes(';') || rawAccent.includes('}') || rawAccent.includes('{')
      ? (isEvtType ? '#7c3aed' : '#059669')
      : (rawAccent || '#059669');
  const rawBorder = rawPage.qrBoxBorderColor ? String(rawPage.qrBoxBorderColor) : '';
  const cleanBorder = rawBorder.includes('<') ? '#cbd5e1' : (rawBorder || undefined);
  const firstEventPhoto = rawEvents[0] && Array.isArray(rawEvents[0].photos) ? rawEvents[0].photos[0] : undefined;

  return {
    id: String(rawPage.id || 'business'),
    pageType: rawPage.pageType || 'menu',
    title: rawPage.title || rawPage.name || 'Briivu Business',
    businessName: rawPage.businessName ? String(rawPage.businessName).trim().slice(0, 120) : undefined,
    tagline: rawPage.tagline || '',
    description: rawPage.description || '',
    accentColor: cleanAccent,
    theme: rawPage.theme || 'emerald',
    logo: rawPage.logo || undefined,
    coverImage: rawPage.coverImage || (isEvtType ? firstEventPhoto : undefined) || undefined,
    phone: rawPage.phone || '',
    whatsapp: rawPage.whatsapp ? String(rawPage.whatsapp).replace(/[^0-9+]/g, '') : '',
    email: rawPage.email || '',
    userEmail: rawPage.userEmail || rawPage.email || '',
    address: rawPage.address || '',
    googleMapsUrl: rawPage.googleMapsUrl || undefined,
    currency: rawPage.currency || 'UGX',
    language: rawPage.language || undefined,
    openingHours: rawPage.openingHours || '',
    wifiName: rawPage.wifiName || undefined,
    wifiPassword: rawPage.wifiPassword || undefined,
    wifiSecurity: rawPage.wifiSecurity || undefined,
    allowWhatsAppOrdering: rawPage.allowWhatsAppOrdering !== false,
    allowCustomerOrdering: rawPage.allowCustomerOrdering !== false,
    announcement: isEvtType ? '' : (rawPage.announcement || ''),
    customSocialLinks: cleanCustomSocials,
    socialLinks: rawPage.socialLinks || undefined,
    photos: cleanPhotos,
    menuImages: cleanMenuImages,
    menuCategories: (() => {
      const baseCats = Array.isArray(rawPage.menuCategories) && rawPage.menuCategories.length > 0 ? rawPage.menuCategories : ['All'];
      const cleaned = hadStockItemsStripped
        ? baseCats.filter((c: any) => !(c === 'Items' && !enrichedMenuItems.some((m: any) => m.category === 'Items')))
        : baseCats;
      return cleaned.length > 0 ? cleaned : ['All'];
    })(),
    menuItems: isStockCatalogType ? [] : enrichedMenuItems,
    stockItems: sanitizePublicStockItems(rawPage.stockItems),
    websitesQrItems: isStockCatalogType ? [] : (Array.isArray(rawPage.websitesQrItems) ? rawPage.websitesQrItems : []),
    socialsQrItems: isStockCatalogType ? [] : (Array.isArray(rawPage.socialsQrItems) ? rawPage.socialsQrItems : []),
    eventsQrItems: isStockCatalogType ? [] : rawEvents,
    roomsQrItems: isStockCatalogType ? [] : rawRooms,
    businessType: rawPage.businessType ? String(rawPage.businessType).trim().slice(0, 60) : undefined,
    hospitalityServices:
      isStockCatalogType || String(rawPage.businessType || '').trim().toLowerCase() !== 'hotels-restaurant'
        ? []
        : sanitizePublicHospitalityServices(rawPage.hospitalityServices),
    customPages: isStockCatalogType
      ? []
      : (Array.isArray(rawPage.customPages)
          ? rawPage.customPages
              .filter((cp: any) => cp && String(cp.title || '').trim() !== '')
              .slice(0, 30)
              .map((cp: any, idx: number) => {
                const rawTitle = String(cp.title || '').trim().slice(0, 120);
                const rawSlug = String(cp.slug || rawTitle)
                  .toLowerCase()
                  .trim()
                  .replace(/[^a-z0-9\s-]/g, '')
                  .replace(/\s+/g, '-')
                  .replace(/-+/g, '-')
                  .replace(/^-|-$/g, '')
                  .slice(0, 60) || `page-${idx + 1}`;
                const allowedPlacements = new Set([
                  'top_nav',
                  'homepage_top',
                  'homepage_after_products',
                  'homepage_bottom',
                  'footer',
                ]);
                const cleanPlacements = Array.isArray(cp.placements)
                  ? cp.placements.map((pl: any) => String(pl || '')).filter((pl: string) => allowedPlacements.has(pl))
                  : [];
                const rawImg = String(cp.imageUrl || '').trim();
                const safeImg =
                  rawImg &&
                  (rawImg.startsWith('https://') ||
                    rawImg.startsWith('http://') ||
                    rawImg.startsWith('/api/files/') ||
                    rawImg.startsWith('data:image/'))
                    ? rawImg
                    : undefined;
                return {
                  id: String(cp.id || `cpage-${idx}`),
                  slug: rawSlug,
                  title: rawTitle,
                  shortDescription: cp.shortDescription ? String(cp.shortDescription).trim().slice(0, 300) : '',
                  content: cp.content ? String(cp.content).slice(0, 15000) : '',
                  imageUrl: safeImg,
                  placements: cleanPlacements.length > 0 ? cleanPlacements : ['top_nav', 'homepage_bottom'],
                  isPublished: cp.isPublished !== false,
                  sortOrder: typeof cp.sortOrder === 'number' ? cp.sortOrder : idx,
                  createdAt: cp.createdAt || undefined,
                  updatedAt: cp.updatedAt || undefined,
                };
              })
          : []),
    staffMembers: isStockCatalogType
      ? []
      : (Array.isArray(rawPage.staffMembers)
          ? rawPage.staffMembers
              .filter((st: any) => st && String(st.name || '').trim() !== '')
              .slice(0, 60)
              .map((st: any, idx: number) => {
                const rawPhoto = String(st.photoUrl || '').trim();
                const safePhoto =
                  rawPhoto &&
                  (rawPhoto.startsWith('https://') ||
                    rawPhoto.startsWith('http://') ||
                    rawPhoto.startsWith('/api/files/') ||
                    rawPhoto.startsWith('data:image/'))
                    ? rawPhoto
                    : undefined;
                return {
                  id: String(st.id || `staff-${idx}`),
                  name: String(st.name || '').trim().slice(0, 100),
                  role: String(st.role || '').trim().slice(0, 80),
                  photoUrl: safePhoto,
                  bio: st.bio ? String(st.bio).trim().slice(0, 400) : undefined,
                  phone: st.phone ? String(st.phone).replace(/[^0-9+()\-\s]/g, '').trim().slice(0, 32) : undefined,
                  sortOrder: typeof st.sortOrder === 'number' ? st.sortOrder : idx,
                  createdAt: st.createdAt || undefined,
                };
              })
          : []),
    staffSectionTitle: rawPage.staffSectionTitle ? String(rawPage.staffSectionTitle).trim().slice(0, 80) : undefined,
    staffSectionDescription: rawPage.staffSectionDescription ? String(rawPage.staffSectionDescription).trim().slice(0, 240) : undefined,
    staffSectionPlacement: ['after_hero', 'after_products', 'above_about'].includes(String(rawPage.staffSectionPlacement || ''))
      ? String(rawPage.staffSectionPlacement)
      : undefined,
    qrDarkColor: rawPage.qrDarkColor || undefined,
    qrLightColor: rawPage.qrLightColor || undefined,
    qrEyeColor: rawPage.qrEyeColor || undefined,
    qrBoxBgColor: rawPage.qrBoxBgColor || undefined,
    qrBoxBorderColor: cleanBorder,
    createdAt: rawPage.createdAt || undefined,
    updatedAt: rawPage.updatedAt || new Date().toISOString(),
  };
}

function matchEventItemById(events: any[], rawTargetId: string): any | null {
  if (!Array.isArray(events) || events.length === 0 || !rawTargetId) return null;
  const target = rawTargetId.toLowerCase().trim();
  const strippedTarget = target.replace(/^event-/, '').replace(/^qr-/, '');
  return (
    events.find((e: any) => {
      if (!e || !e.id) return false;
      const eId = String(e.id).toLowerCase().trim();
      const strippedE = eId.replace(/^event-/, '').replace(/^qr-/, '');
      return eId === target || strippedE === strippedTarget || `event-${eId}` === target;
    }) || null
  );
}

function buildSingleEventPublicPage(evt: any, userEmail: string, baseInfo?: any): any {
  const cleanPhone = String(evt?.contactPhone || evt?.phone || baseInfo?.phone || baseInfo?.whatsapp || '').replace(/[^0-9+]/g, '');
  let cleanWa = '';
  if (evt?.rsvpUrl && String(evt.rsvpUrl).includes('wa.me/')) {
    const m = String(evt.rsvpUrl).match(/wa\.me\/([0-9]+)/);
    if (m?.[1]) cleanWa = m[1];
  }
  if (!cleanWa) cleanWa = cleanPhone.replace(/[^0-9]/g, '');
  const isWaRsvp = Boolean(evt?.rsvpUrl && /wa\.me\/|whatsapp\.com\//i.test(String(evt.rsvpUrl)));
  const rawSite = String(evt?.websiteUrl || (!isWaRsvp ? evt?.rsvpUrl : '') || '').trim();
  const evtWebsiteUrl = rawSite && rawSite !== 'https://' && rawSite !== 'http://'
    ? (/^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`)
    : '';
  const evtPhotos = Array.isArray(evt?.photos) ? evt.photos : [];
  const photos = evtPhotos.map((u: string, idx: number) => ({
    id: `${evt.id}-photo-${idx}`,
    url: u,
    title: evt.title,
    description: `Location: ${evt.location || ''}`,
    badge: 'Event Photo',
    caption: evt.title,
  }));

  return sanitizePublicQrPage({
    id: evt.id,
    title: evt.title || 'Event Invitation',
    businessName: baseInfo?.businessName || baseInfo?.name || baseInfo?.title || undefined,
    tagline: evt.ctaText || 'Official Event Invitation & RSVP Pass',
    description: evt.description || '',
    pageType: 'event',
    accentColor: evt.darkColor || '#7c3aed',
    theme: 'indigo',
    coverImage: evtPhotos[0] || undefined,
    logo: evtPhotos[0] || baseInfo?.logo || undefined,
    phone: evt.contactPhone || baseInfo?.phone || baseInfo?.whatsapp || '',
    whatsapp: cleanWa,
    email: evt.contactEmail || baseInfo?.email || userEmail,
    userEmail: userEmail || baseInfo?.email || '',
    address: evt.location || baseInfo?.address || '',
    googleMapsUrl: evt.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(evt.location)}` : undefined,
    socialLinks: evtWebsiteUrl ? { website: evtWebsiteUrl } : undefined,
    currency: baseInfo?.currency || 'UGX',
    announcement: '',
    allowWhatsAppOrdering: true,
    photos,
    menuCategories: ['Event Pass & RSVP'],
    menuItems: [
      {
        id: `rsvp-${evt.id}`,
        name: `${evt.title} - Entry & RSVP Pass`,
        category: 'Event Pass & RSVP',
        price: 0,
        description: evt.description || '',
        url: evtWebsiteUrl || evt.rsvpUrl,
        websiteUrl: evtWebsiteUrl || undefined,
        guestOfHonor: evt.guestOfHonor || undefined,
        speakers: Array.isArray(evt.speakers) && evt.speakers.length > 0 ? evt.speakers : undefined,
        ctaText: evt.ctaText || 'RSVP & Join',
        tags: ['RSVP', 'Invitation', 'Entry Pass'],
        isSpecial: true,
        isAvailable: true,
        photoUrl: evtPhotos[0] || undefined,
      },
    ],
    eventsQrItems: [evt],
    qrDarkColor: evt.darkColor || '#7c3aed',
    qrLightColor: evt.lightColor || '#ffffff',
    qrEyeColor: evt.eyeColor || evt.darkColor || '#6d28d9',
    qrBoxBgColor: evt.boxBgColor || '#ffffff',
    qrBoxBorderColor: evt.boxBorderColor || '#cbd5e1',
    createdAt: evt.createdAt || new Date().toISOString(),
  });
}

function matchRoomItemById(rooms: any[], rawTargetId: string): any | null {
  if (!Array.isArray(rooms) || rooms.length === 0 || !rawTargetId) return null;
  const target = rawTargetId.toLowerCase().trim();
  const strippedTarget = target.replace(/^room-/, '').replace(/^qr-/, '');
  return (
    rooms.find((r: any) => {
      if (!r || !r.id) return false;
      const rId = String(r.id).toLowerCase().trim();
      const strippedR = rId.replace(/^room-/, '').replace(/^qr-/, '');
      return rId === target || strippedR === strippedTarget || `room-${rId}` === target;
    }) || null
  );
}

function buildSingleRoomPublicPage(room: any, userEmail: string, baseInfo?: any): any {
  const cleanPhone = String(room?.whatsappPhone || baseInfo?.whatsapp || baseInfo?.phone || '').replace(/[^0-9+]/g, '');
  const cleanWa = cleanPhone.replace(/[^0-9]/g, '');
  const roomPhotos = Array.isArray(room?.photos) ? room.photos : [];
  const currency = baseInfo?.currency || room?.currency || 'UGX';
  const photos = roomPhotos.map((u: string, idx: number) => ({
    id: `${room.id}-photo-${idx}`,
    url: u,
    title: room.name,
    description: `${currency} ${Number(room.pricePerNight || 0).toLocaleString()} / night • ${room.occupancy || ''}`,
    badge: room.isAvailable !== false ? 'Available' : 'Booked',
    caption: room.name,
  }));

  return sanitizePublicQrPage({
    id: room.id,
    title: room.name || 'Room Booking',
    businessName: baseInfo?.businessName || baseInfo?.name || baseInfo?.title || undefined,
    tagline: `${currency} ${Number(room.pricePerNight || 0).toLocaleString()} / night • ${room.occupancy || ''}`,
    description: room.description || '',
    pageType: 'room',
    accentColor: room.darkColor || '#059669',
    theme: 'emerald',
    coverImage: roomPhotos[0] || undefined,
    logo: baseInfo?.logo || roomPhotos[0] || undefined,
    phone: room.whatsappPhone || baseInfo?.phone || baseInfo?.whatsapp || '',
    whatsapp: cleanWa,
    email: baseInfo?.email || userEmail,
    userEmail: userEmail || baseInfo?.email || '',
    address: baseInfo?.address || '',
    currency,
    announcement: '',
    allowWhatsAppOrdering: true,
    photos,
    menuCategories: ['Rooms & Suites'],
    menuItems: [
      {
        id: `room-item-${room.id}`,
        name: room.name,
        category: 'Rooms & Suites',
        price: Number(room.pricePerNight || 0),
        size: room.occupancy,
        description: room.description || '',
        photoUrl: roomPhotos[0] || undefined,
        isAvailable: room.isAvailable !== false,
        tags: Array.isArray(room.amenities) ? room.amenities : [],
        ctaText: room.ctaText || 'Book',
      },
    ],
    roomsQrItems: [room],
    qrDarkColor: room.darkColor || '#059669',
    qrLightColor: room.lightColor || '#ffffff',
    qrEyeColor: room.eyeColor || room.darkColor || '#047857',
    qrBoxBgColor: room.boxBgColor || '#ffffff',
    qrBoxBorderColor: room.boxBorderColor || '#cbd5e1',
    createdAt: room.createdAt || new Date().toISOString(),
  });
}

/**
 * Saves a canonical QR page to D1 with hash-comparison write reduction.
 * Strictly canonical records per user: business, events, rooms, socials, websites (plus optional individual event/room IDs).
 */
export async function saveCanonicalQrPage(
  db: any,
  userEmail: string,
  category: 'business' | 'events' | 'rooms' | 'socials' | 'websites' | 'customer_orders',
  rawPage: any,
  options?: { preserveExistingPhotosIfEmpty?: boolean; preserveExistingIfEmpty?: boolean; explicitId?: string }
): Promise<void> {
  if (!db || !userEmail || !rawPage) return;
  const cleanEmail = userEmail.toLowerCase().trim();
  const canonicalId = options?.explicitId || `user_${cleanEmail}_${category}`;

  try {
    await ensureD1Tables(db);
    const existing: any = await db.prepare('SELECT content_hash, page_json FROM qr_pages WHERE id = ?').bind(canonicalId).first();

    let pageToSave = {
      ...rawPage,
      id: options?.explicitId ? rawPage.id || canonicalId : canonicalId,
      userEmail: cleanEmail,
      email: rawPage.email || cleanEmail,
    };

    const preserveEmpty = Boolean(options?.preserveExistingPhotosIfEmpty || options?.preserveExistingIfEmpty);
    if (preserveEmpty && existing?.page_json) {
      try {
        const existingParsed = JSON.parse(existing.page_json);
        if (Array.isArray(existingParsed?.photos) && existingParsed.photos.length > 0 && (!Array.isArray(pageToSave.photos) || pageToSave.photos.length === 0)) {
          pageToSave.photos = existingParsed.photos;
        }
        if (Array.isArray(existingParsed?.menuImages) && existingParsed.menuImages.length > 0 && (!Array.isArray(pageToSave.menuImages) || pageToSave.menuImages.length === 0)) {
          pageToSave.menuImages = existingParsed.menuImages;
        }
        if (!pageToSave.coverImage && existingParsed?.coverImage) {
          pageToSave.coverImage = existingParsed.coverImage;
        }
        if (!pageToSave.logo && existingParsed?.logo) {
          pageToSave.logo = existingParsed.logo;
        }
        const existingNonStockMenu = Array.isArray(existingParsed?.menuItems)
          ? existingParsed.menuItems.filter((i: any) => i && !String(i.id || '').startsWith('prod-'))
          : [];
        if (existingNonStockMenu.length > 0 && (!Array.isArray(pageToSave.menuItems) || pageToSave.menuItems.length === 0)) {
          pageToSave.menuItems = existingNonStockMenu;
        }
        if (Array.isArray(existingParsed?.customSocialLinks) && existingParsed.customSocialLinks.length > 0 && (!Array.isArray(pageToSave.customSocialLinks) || pageToSave.customSocialLinks.length === 0)) {
          pageToSave.customSocialLinks = existingParsed.customSocialLinks;
        }
        if (!pageToSave.wifiName && existingParsed?.wifiName) {
          pageToSave.wifiName = existingParsed.wifiName;
          pageToSave.wifiPassword = existingParsed.wifiPassword;
          pageToSave.wifiSecurity = existingParsed.wifiSecurity;
        }
        if (!pageToSave.openingHours && existingParsed?.openingHours) {
          pageToSave.openingHours = existingParsed.openingHours;
        }
        if (!pageToSave.phone && existingParsed?.phone) pageToSave.phone = existingParsed.phone;
        if (!pageToSave.whatsapp && existingParsed?.whatsapp) pageToSave.whatsapp = existingParsed.whatsapp;
        if (!pageToSave.address && existingParsed?.address) pageToSave.address = existingParsed.address;
        if (!pageToSave.announcement && existingParsed?.announcement) pageToSave.announcement = existingParsed.announcement;
        if (
          category !== 'websites' &&
          Array.isArray(existingParsed?.websitesQrItems) &&
          existingParsed.websitesQrItems.length > 0 &&
          (!Array.isArray(pageToSave.websitesQrItems) || pageToSave.websitesQrItems.length === 0)
        ) {
          pageToSave.websitesQrItems = existingParsed.websitesQrItems;
        }
        if (Array.isArray(existingParsed?.socialsQrItems) && existingParsed.socialsQrItems.length > 0 && (!Array.isArray(pageToSave.socialsQrItems) || pageToSave.socialsQrItems.length === 0)) {
          pageToSave.socialsQrItems = existingParsed.socialsQrItems;
        }
        if (Array.isArray(existingParsed?.eventsQrItems) && existingParsed.eventsQrItems.length > 0 && (!Array.isArray(pageToSave.eventsQrItems) || pageToSave.eventsQrItems.length === 0)) {
          pageToSave.eventsQrItems = existingParsed.eventsQrItems;
        }
        if (Array.isArray(existingParsed?.roomsQrItems) && existingParsed.roomsQrItems.length > 0 && (!Array.isArray(pageToSave.roomsQrItems) || pageToSave.roomsQrItems.length === 0)) {
          pageToSave.roomsQrItems = existingParsed.roomsQrItems;
        }
      } catch (_) {}
    }

    const sanitized = sanitizePublicQrPage(pageToSave);
    const sanitizedJson = JSON.stringify(sanitized);

    const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sanitizedJson));
    const hashHex = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

    if (existing?.content_hash === hashHex) return; // Skip identical write!

    const now = new Date().toISOString();
    await db.prepare(`
      INSERT INTO qr_pages (id, user_email, page_json, content_hash, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET 
        user_email = excluded.user_email,
        page_json = excluded.page_json,
        content_hash = excluded.content_hash,
        updated_at = excluded.updated_at
    `).bind(canonicalId, cleanEmail, sanitizedJson, hashHex, now).run();
    invalidateCachePattern(`qrCache:`);
  } catch (err) {
    console.warn('saveCanonicalQrPage note:', err);
  }
}

async function runWithMissingTableRetry<T>(db: any, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    const msg = String(err?.message || err || '').toLowerCase();
    if (msg.includes('no such table') || msg.includes('no such column')) {
      await ensureD1Tables(db);
      return await fn();
    }
    throw err;
  }
}

async function resolveD1BusinessProfile(
  db: any,
  userEmail: string
): Promise<{
  name: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  currency: string;
  subdomain: string;
  businessType?: string;
  updatedAt?: string;
} | null> {
  const cleanEmail = String(userEmail || '').toLowerCase().trim();
  if (!db || !cleanEmail) return null;
  try {
    const row: any = await runWithMissingTableRetry(db, () =>
      db
        .prepare(
          `SELECT name, description, phone, email, address, currency, subdomain, business_type, updated_at
           FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1`
        )
        .bind(cleanEmail)
        .first()
    );
    if (!row) return null;
    return {
      name: String(row.name || '').trim(),
      description: String(row.description || '').trim(),
      phone: String(row.phone || '').trim(),
      email: String(row.email || '').trim(),
      address: String(row.address || '').trim(),
      currency: String(row.currency || '').trim(),
      subdomain: sanitizeSubdomainSlug(row.subdomain) || '',
      businessType: row.business_type ? String(row.business_type).trim() : undefined,
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    };
  } catch {
    return null;
  }
}

function isStaleOrAutoBusinessTitle(
  storedTitle: unknown,
  opts: {
    userEmail?: string;
    subdomain?: string | null;
    prevBizName?: string;
    roomsHub?: boolean;
  }
): boolean {
  const raw = String(storedTitle || '').trim();
  if (!raw) return true;
  const lower = raw.toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, '');
  if (
    [
      'briivu business',
      'brivu business',
      'my business',
      'business page',
      'online stock store',
      'customer orders',
      'rooms & prices',
    ].includes(lower)
  ) {
    return true;
  }
  if (lower.endsWith("'s business") || lower.endsWith("'s store")) return true;
  if (opts.prevBizName) {
    const prevLower = opts.prevBizName.trim().toLowerCase();
    if (prevLower && (lower === prevLower || (opts.roomsHub && lower === `${prevLower} — rooms & prices`))) {
      return true;
    }
  }
  const cleanSub = sanitizeSubdomainSlug(opts.subdomain);
  if (cleanSub) {
    const subCompact = cleanSub.replace(/[^a-z0-9]/g, '');
    if (compact === subCompact || lower === cleanSub) return true;
  }
  const cleanEmail = String(opts.userEmail || '').toLowerCase().trim();
  const emailPrefix = cleanEmail.includes('@') ? cleanEmail.split('@')[0].replace(/[^a-z0-9]/g, '') : '';
  if (emailPrefix && compact && (compact === emailPrefix || (emailPrefix.startsWith(compact) && compact.length >= 3))) {
    return true;
  }
  if (opts.roomsHub && lower.endsWith('— rooms & prices')) {
    return true;
  }
  return false;
}

function pickSyncedBusinessTitle(
  storedTitle: unknown,
  currentBizName: unknown,
  opts: {
    fallback: string;
    userEmail?: string;
    subdomain?: string | null;
    prevBizName?: string;
    alwaysPreferBizName?: boolean;
    roomsHub?: boolean;
  }
): string {
  const biz = String(currentBizName || '').trim();
  const stored = String(storedTitle || '').trim();
  if (!biz) return stored || opts.fallback;
  const formattedBiz = opts.roomsHub ? `${biz} — Rooms & Prices` : biz;
  if (opts.alwaysPreferBizName) {
    return formattedBiz;
  }
  if (
    isStaleOrAutoBusinessTitle(stored, {
      userEmail: opts.userEmail,
      subdomain: opts.subdomain,
      prevBizName: opts.prevBizName,
      roomsHub: opts.roomsHub,
    })
  ) {
    return formattedBiz;
  }
  return stored;
}

function pickAuthoritativeBusinessName(
  d1BizProfile: { name?: string; subdomain?: string; updatedAt?: string } | null | undefined,
  backupProfile: { name?: string; updatedAt?: string } | null | undefined,
  userEmail: string,
  backupUpdatedAt?: string | null
): string {
  const d1Name = String(d1BizProfile?.name || '').trim();
  const backupName = String(backupProfile?.name || '').trim();
  if (!d1Name) return backupName;
  if (!backupName) return d1Name;
  if (d1Name.toLowerCase() === backupName.toLowerCase()) return d1Name;

  const d1Stale = isStaleOrAutoBusinessTitle(d1Name, { userEmail, subdomain: d1BizProfile?.subdomain });
  const backupStale = isStaleOrAutoBusinessTitle(backupName, { userEmail, subdomain: d1BizProfile?.subdomain });
  if (d1Stale && !backupStale) return backupName;
  if (backupStale && !d1Stale) return d1Name;

  const d1Ts = d1BizProfile?.updatedAt ? new Date(d1BizProfile.updatedAt).getTime() : 0;
  const bTsRaw = backupUpdatedAt || backupProfile?.updatedAt;
  const bTs = bTsRaw ? new Date(bTsRaw).getTime() : 0;
  if (bTs > d1Ts && d1Ts > 0) return backupName;
  return d1Name;
}

function applyLiveBusinessNameToPage(
  page: any,
  liveBizName: string,
  userEmail: string,
  opts?: { subdomain?: string | null; category?: string }
): any {
  if (!page || typeof page !== 'object') return page;
  const cleanName = String(liveBizName || '').trim();
  if (!cleanName) return page;
  const pt = String(page.pageType || '').toLowerCase();
  const cat = opts?.category || '';
  const isSingle = pt === 'event' || pt === 'room';
  const isRoomsHub = pt === 'rooms_hub' || cat === 'rooms';
  const updated = { ...page, businessName: cleanName };
  if (!isSingle) {
    updated.title = pickSyncedBusinessTitle(page.title, cleanName, {
      fallback:
        cat === 'stock_catalog' || pt === 'stock_catalog'
          ? 'Online Stock Store'
          : cat === 'customer_orders' || pt === 'customer_orders'
          ? 'Customer Orders'
          : isRoomsHub
          ? 'Rooms & Prices'
          : cat === 'events' || pt === 'events_hub'
          ? 'Our Events'
          : cat === 'websites' || pt === 'websites_hub'
          ? 'Links/URLs'
          : cat === 'socials' || pt === 'socials_hub'
          ? 'Socials'
          : 'Briivu Business',
      userEmail,
      subdomain: opts?.subdomain,
      roomsHub: isRoomsHub,
      alwaysPreferBizName: true,
    });
  }
  return updated;
}

async function syncBusinessNameAcrossQrPages(
  db: any,
  userEmail: string,
  nextBizName: unknown,
  opts?: {
    prevBizName?: string;
    subdomain?: string | null;
    description?: string;
    phone?: string;
    whatsapp?: string;
    address?: string;
    currency?: string;
  }
): Promise<void> {
  const cleanEmail = String(userEmail || '').toLowerCase().trim();
  const cleanNext = String(nextBizName || '').trim();
  if (!db || !cleanEmail || !cleanNext) return;
  try {
    const prevName = String(opts?.prevBizName || '').trim();
    const targetIds = [
      `user_${cleanEmail}_business`,
      `user_${cleanEmail}_stock_catalog`,
      `user_${cleanEmail}_customer_orders`,
      `user_${cleanEmail}_rooms`,
      `user_${cleanEmail}_events`,
      `user_${cleanEmail}_websites`,
      `user_${cleanEmail}_socials`,
    ];
    const rowsRes: any = await runWithMissingTableRetry(db, () =>
      db
        .prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?, ?, ?, ?, ?, ?)')
        .bind(...targetIds)
        .all()
    );
    const rows = Array.isArray(rowsRes?.results) ? rowsRes.results : [];
    const nowIso = new Date().toISOString();
    let changedAny = false;
    for (const row of rows) {
      if (!row?.id || !row?.page_json) continue;
      let parsed: any = null;
      try {
        parsed = JSON.parse(row.page_json);
      } catch {
        continue;
      }
      if (!parsed || typeof parsed !== 'object') continue;
      const rowId = String(row.id);
      const isStock = rowId.endsWith('_stock_catalog');
      const isOrders = rowId.endsWith('_customer_orders');
      const isRooms = rowId.endsWith('_rooms');
      const isEvents = rowId.endsWith('_events');
      const isWebsites = rowId.endsWith('_websites');
      const isSocials = rowId.endsWith('_socials');
      const nextTitle = pickSyncedBusinessTitle(parsed.title, cleanNext, {
        fallback: isStock
          ? 'Online Stock Store'
          : isOrders
          ? 'Customer Orders'
          : isRooms
          ? 'Rooms & Prices'
          : isEvents
          ? 'Our Events'
          : isWebsites
          ? 'Links/URLs'
          : isSocials
          ? 'Socials'
          : 'Briivu Business',
        userEmail: cleanEmail,
        subdomain: opts?.subdomain,
        prevBizName: prevName,
        alwaysPreferBizName: true,
        roomsHub: isRooms,
      });
      let updated = false;
      if (parsed.businessName !== cleanNext) {
        parsed.businessName = cleanNext;
        updated = true;
      }
      if (nextTitle && nextTitle !== String(parsed.title || '').trim()) {
        parsed.title = nextTitle;
        updated = true;
      }
      if (isStock) {
        const expectedDesc = `Shop stock items directly from ${cleanNext}. Add items to cart and send your order to WhatsApp.`;
        const curDesc = String(parsed.description || '').trim();
        if (!curDesc || (prevName && curDesc.includes(prevName)) || (curDesc.startsWith('Shop stock items directly from ') && !curDesc.includes(cleanNext))) {
          parsed.description = expectedDesc;
          updated = true;
        }
      } else if (isOrders) {
        const expectedDesc = `Live self-ordering catalog for ${cleanNext}.`;
        const curDesc = String(parsed.description || '').trim();
        if (!curDesc || (prevName && curDesc.includes(prevName)) || (curDesc.startsWith('Live self-ordering catalog for ') && !curDesc.includes(cleanNext))) {
          parsed.description = expectedDesc;
          updated = true;
        }
      }
      if (opts?.phone && !parsed.phone) {
        parsed.phone = opts.phone;
        updated = true;
      }
      if (opts?.whatsapp && !parsed.whatsapp) {
        parsed.whatsapp = String(opts.whatsapp).replace(/[^0-9]/g, '');
        updated = true;
      }
      if (opts?.address && !parsed.address) {
        parsed.address = opts.address;
        updated = true;
      }
      if (opts?.currency && parsed.currency !== opts.currency) {
        parsed.currency = opts.currency;
        updated = true;
      }
      if (!updated) continue;

      const sanitized = sanitizePublicQrPage(parsed);
      const jsonStr = JSON.stringify(sanitized);
      const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(jsonStr));
      const hashHex = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 32);
      await db
        .prepare('UPDATE qr_pages SET page_json = ?, content_hash = ?, updated_at = ? WHERE id = ?')
        .bind(jsonStr, hashHex, nowIso, rowId)
        .run();
      changedAny = true;
    }
    if (changedAny) {
      invalidateCachePattern('qrCache:');
    }
  } catch (err) {
    console.warn('syncBusinessNameAcrossQrPages note:', err);
  }
}

// Resolver for QR Hosted Pages - D1 Single Source of Truth (Fast Path)
export async function resolveHostedQrPage(
  env: Env,
  rawPageId: string,
  rawUserEmail?: string,
  options?: { skipCache?: boolean }
): Promise<any | null> {
  const pageId = (rawPageId || '').trim();
  const normId = pageId.toLowerCase().trim();
  let userEmail = (rawUserEmail || '').toLowerCase().trim();
  const db = getD1Database(env);
  const bucket = getR2Bucket(env);

  const cacheKey = `qrCache:${userEmail || 'anon'}:${normId}`;
  if (!options?.skipCache) {
    const cached = getCachedQuery(cacheKey);
    if (cached) return cached;
  }

  // Identify category (never misclassify explicit business QR IDs whose slug contains category words like "room")
  const isExplicitBiz = normId.startsWith('qr-') || normId.startsWith('business-') || normId === 'default' || normId === 'latest';
  const isCustomerOrders = !isExplicitBiz && (normId.includes('customer-orders') || normId.includes('customer_orders') || normId === 'customerorders');
  const isWebsites = !isExplicitBiz && !isCustomerOrders && (normId.includes('website') || normId.includes('web-hub') || normId === 'websites_hub' || normId === 'websites');
  const isSocials = !isExplicitBiz && !isCustomerOrders && !isWebsites && (normId.includes('social') || normId === 'socials_hub' || normId === 'socials');
  const isEvents = !isExplicitBiz && !isCustomerOrders && !isWebsites && !isSocials && (normId.includes('event') || normId === 'events_hub' || normId === 'events');
  const isSingleEvent = isEvents && !normId.includes('events-hub') && !normId.includes('event-hub') && normId !== 'events' && normId !== 'events_hub';
  const isRooms = !isExplicitBiz && !isCustomerOrders && !isWebsites && !isSocials && !isEvents && (normId.includes('room') || normId === 'rooms_hub' || normId === 'rooms');
  const isSingleRoom = isRooms && !normId.includes('rooms-hub') && !normId.includes('room-hub') && normId !== 'rooms' && normId !== 'rooms_hub';
  const isStock = !isExplicitBiz && !isCustomerOrders && !isWebsites && !isSocials && !isEvents && !isRooms && (normId.startsWith('stock-') || normId === 'stock' || normId === 'stock_catalog' || normId === 'stock-catalog');
  const category: 'business' | 'events' | 'rooms' | 'socials' | 'websites' | 'customer_orders' | 'stock_catalog' = isStock
    ? 'stock_catalog'
    : isCustomerOrders
    ? 'customer_orders'
    : isWebsites
    ? 'websites'
    : isSocials
    ? 'socials'
    : isEvents
    ? 'events'
    : isRooms
    ? 'rooms'
    : 'business';

  // If userEmail not passed in query/headers, resolve owner email from D1 first (before returning cached/direct QR content)
  let directCandidate: any = null;
  if (!userEmail && db && pageId && pageId !== 'default' && pageId !== 'latest') {
    try {
      const row: any = await runWithMissingTableRetry(db, () =>
        db.prepare('SELECT user_email, page_json FROM qr_pages WHERE id = ? LIMIT 1').bind(pageId).first()
      );
      if (row?.page_json) {
        try {
          const parsedDirect = JSON.parse(row.page_json);
          userEmail = (row.user_email || parsedDirect?.userEmail || parsedDirect?.email || '').toLowerCase().trim();
          if (parsedDirect && !isSingleEvent && !isSingleRoom && !isStock && hasRealQrPageContent(parsedDirect)) {
            directCandidate = sanitizePublicQrPage(parsedDirect);
          }
        } catch (_) {
          if (row?.user_email) userEmail = row.user_email.toLowerCase().trim();
        }
      } else if (row?.user_email) {
        userEmail = row.user_email.toLowerCase().trim();
      }
      // Bounded suffix match on indexed id / recent backups only if exact PK didn't yield email
      if (!userEmail) {
        const suffixRow: any = await db
          .prepare('SELECT user_email FROM qr_pages WHERE id LIKE ? LIMIT 1')
          .bind(`%_${pageId}`)
          .first()
          .catch(() => null);
        if (suffixRow?.user_email) {
          userEmail = suffixRow.user_email.toLowerCase().trim();
        }
      }
      if (!userEmail) {
        const bRow: any = await db
          .prepare('SELECT user_email FROM (SELECT user_email, backup_data FROM backups ORDER BY updated_at DESC LIMIT 20) WHERE backup_data LIKE ? LIMIT 1')
          .bind(`%"${pageId}"%`)
          .first()
          .catch(() => null);
        if (bRow?.user_email) {
          userEmail = bRow.user_email.toLowerCase().trim();
        }
      }
    } catch (_) {}
  }

  // Enforce server-side trial/grace expiry BEFORE serving any direct, cached, or backup-reconstructed QR page
  if (db && userEmail) {
    const trialState = await getUserTrialState(db, userEmail);
    if (trialState?.isGracePeriodExpired) {
      await purgeUserQrAndCloudData(db, bucket, userEmail);
      const expiredPage = buildExpiredQrPage(pageId, userEmail, category);
      setCachedQuery(cacheKey, expiredPage, 10);
      return expiredPage;
    }
  }

  if (directCandidate) {
    if (db && userEmail) {
      const d1BizForDirect = await resolveD1BusinessProfile(db, userEmail);
      if (d1BizForDirect?.name) {
        directCandidate = applyLiveBusinessNameToPage(directCandidate, d1BizForDirect.name, userEmail, {
          subdomain: d1BizForDirect.subdomain,
          category,
        });
      }
    }
    setCachedQuery(cacheKey, directCandidate, 10);
    return directCandidate;
  }

  // 1. Primary lookup in D1 qr_pages table (single batched roundtrip per case)
  if (db && userEmail) {
    try {
      // 1a. Standalone single-event lookup (single IN query for both standalone & canonical hub)
      if (isSingleEvent) {
        const singleKey = `user_${userEmail}_event_${pageId}`;
        const hubKey = `user_${userEmail}_events`;
        const rowsRes: any = await runWithMissingTableRetry(db, () =>
          db.prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?, ?)').bind(singleKey, pageId, hubKey).all()
        );
        const rowsList: any[] = rowsRes?.results || [];
        const singleRow = rowsList.find((r) => r.id === singleKey || r.id === pageId);
        const hubRow = rowsList.find((r) => r.id === hubKey);

        let parsedSingle: any = null;
        if (singleRow?.page_json) {
          try {
            parsedSingle = JSON.parse(singleRow.page_json);
          } catch (_) {}
        }

        let parsedHub: any = null;
        if (hubRow?.page_json) {
          try {
            parsedHub = JSON.parse(hubRow.page_json);
          } catch (_) {}
        }

        const matchedHubEvt =
          parsedHub && Array.isArray(parsedHub.eventsQrItems)
            ? matchEventItemById(parsedHub.eventsQrItems, pageId)
            : null;

        if (parsedSingle && hasRealQrPageContent(parsedSingle)) {
          const d1BizForEvt = await resolveD1BusinessProfile(db, userEmail);
          if (matchedHubEvt) {
            const singleEvt = parsedSingle.eventsQrItems?.[0] || {};
            const singleTs = new Date(parsedSingle.updatedAt || singleEvt.createdAt || 0).getTime();
            const hubTs = new Date(parsedHub.updatedAt || matchedHubEvt.createdAt || 0).getTime();
            const hubHasExtraFields = Boolean(
              (matchedHubEvt.guestOfHonor && !singleEvt.guestOfHonor) ||
              (Array.isArray(matchedHubEvt.speakers) && matchedHubEvt.speakers.length > 0 && (!Array.isArray(singleEvt.speakers) || singleEvt.speakers.length === 0)) ||
              (matchedHubEvt.websiteUrl && !singleEvt.websiteUrl)
            );
            if (hubTs >= singleTs || hubHasExtraFields) {
              const rawResult = buildSingleEventPublicPage(matchedHubEvt, userEmail, parsedHub);
              const result = d1BizForEvt?.name
                ? applyLiveBusinessNameToPage(rawResult, d1BizForEvt.name, userEmail, { subdomain: d1BizForEvt.subdomain, category: 'events' })
                : rawResult;
              setCachedQuery(cacheKey, result, 10);
              return result;
            }
          }
          const rawResult = sanitizePublicQrPage(parsedSingle);
          const result = d1BizForEvt?.name
            ? applyLiveBusinessNameToPage(rawResult, d1BizForEvt.name, userEmail, { subdomain: d1BizForEvt.subdomain, category: 'events' })
            : rawResult;
          setCachedQuery(cacheKey, result, 10);
          return result;
        }

        if (matchedHubEvt) {
          const d1BizForEvt = await resolveD1BusinessProfile(db, userEmail);
          const rawResult = buildSingleEventPublicPage(matchedHubEvt, userEmail, parsedHub);
          const result = d1BizForEvt?.name
            ? applyLiveBusinessNameToPage(rawResult, d1BizForEvt.name, userEmail, { subdomain: d1BizForEvt.subdomain, category: 'events' })
            : rawResult;
          setCachedQuery(cacheKey, result, 10);
          return result;
        }
      }

      // 1a-room. Standalone single-room lookup
      if (isSingleRoom) {
        const singleKey = `user_${userEmail}_room_${pageId}`;
        const hubKey = `user_${userEmail}_rooms`;
        const [rowsRes, d1BizForRoom]: any[] = await Promise.all([
          runWithMissingTableRetry(db, () =>
            db.prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?, ?)').bind(singleKey, pageId, hubKey).all()
          ),
          resolveD1BusinessProfile(db, userEmail),
        ]);
        const rowsList: any[] = rowsRes?.results || [];
        const singleRow = rowsList.find((r) => r.id === singleKey || r.id === pageId);
        const hubRow = rowsList.find((r) => r.id === hubKey);

        let parsedSingle: any = null;
        if (singleRow?.page_json) {
          try { parsedSingle = JSON.parse(singleRow.page_json); } catch (_) {}
        }
        let parsedHub: any = null;
        if (hubRow?.page_json) {
          try { parsedHub = JSON.parse(hubRow.page_json); } catch (_) {}
        }

        const matchedHubRoom =
          parsedHub && Array.isArray(parsedHub.roomsQrItems)
            ? matchRoomItemById(parsedHub.roomsQrItems, pageId)
            : null;

        if (matchedHubRoom) {
          const rawResult = buildSingleRoomPublicPage(matchedHubRoom, userEmail, parsedHub);
          const result = d1BizForRoom?.name
            ? applyLiveBusinessNameToPage(rawResult, d1BizForRoom.name, userEmail, { subdomain: d1BizForRoom.subdomain, category: 'rooms' })
            : rawResult;
          setCachedQuery(cacheKey, result, 10);
          return result;
        }
        if (parsedSingle && hasRealQrPageContent(parsedSingle)) {
          const rawResult = sanitizePublicQrPage(parsedSingle);
          const result = d1BizForRoom?.name
            ? applyLiveBusinessNameToPage(rawResult, d1BizForRoom.name, userEmail, { subdomain: d1BizForRoom.subdomain, category: 'rooms' })
            : rawResult;
          setCachedQuery(cacheKey, result, 10);
          return result;
        }
      }

      // 1b. Business (including optional specific biz key) OR hub lookup in ONE single D1 query
      const canonicalId = `user_${userEmail}_${category}`;
      const isSpecificBusinessId =
        category === 'business' &&
        pageId &&
        normId !== 'default' &&
        normId !== 'latest' &&
        normId !== 'business' &&
        normId !== 'business-latest' &&
        !normId.startsWith('business-hub-');

      if (isSpecificBusinessId) {
        const strippedBizId = pageId.replace(/^business-/, '');
        const specKey1 = `user_${userEmail}_biz_${pageId}`;
        const specKey2 = `user_${userEmail}_biz_${strippedBizId}`;
        const [rowsRes, d1BizForSpec]: any[] = await Promise.all([
          runWithMissingTableRetry(db, () =>
            db.prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?, ?, ?)').bind(specKey1, specKey2, pageId, canonicalId).all()
          ),
          resolveD1BusinessProfile(db, userEmail),
        ]);
        const rowsList: any[] = rowsRes?.results || [];
        for (const candidateId of [specKey1, specKey2, pageId, canonicalId]) {
          const matchRow = rowsList.find((r) => r.id === candidateId);
          if (matchRow?.page_json) {
            try {
              const parsed = JSON.parse(matchRow.page_json);
              if (parsed && hasRealQrPageContent(parsed)) {
                const rawResult = sanitizePublicQrPage(parsed);
                const result = d1BizForSpec?.name
                  ? applyLiveBusinessNameToPage(rawResult, d1BizForSpec.name, userEmail, { subdomain: d1BizForSpec.subdomain, category: 'business' })
                  : rawResult;
                setCachedQuery(cacheKey, result, 10);
                return result;
              }
            } catch (_) {}
          }
        }
      } else if (category === 'customer_orders') {
        const coKey = `user_${userEmail}_customer_orders`;
        const bizKey = `user_${userEmail}_business`;
        const roomsKey = `user_${userEmail}_rooms`;
        const [rowsRes, d1BizProfile]: any[] = await Promise.all([
          runWithMissingTableRetry(db, () =>
            db.prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?, ?)').bind(coKey, bizKey, roomsKey).all()
          ),
          resolveD1BusinessProfile(db, userEmail),
        ]);
        const rowsList: any[] = rowsRes?.results || [];
        let coParsed: any = null;
        let bizParsed: any = null;
        let roomsParsed: any = null;
        for (const r of rowsList) {
          if (!r?.page_json) continue;
          try {
            const p = JSON.parse(r.page_json);
            if (r.id === coKey) coParsed = p;
            else if (r.id === bizKey) bizParsed = p;
            else if (r.id === roomsKey) roomsParsed = p;
          } catch (_) {}
        }
        const mergedSource = coParsed || bizParsed || roomsParsed;
        if (mergedSource || d1BizProfile?.name) {
          const resolvedBizName = d1BizProfile?.name || '';
          const syncedTitle = pickSyncedBusinessTitle(coParsed?.title || bizParsed?.title, resolvedBizName, {
            fallback: 'Customer Orders',
            userEmail,
            subdomain: d1BizProfile?.subdomain,
            alwaysPreferBizName: Boolean(resolvedBizName),
          });
          const assembled = sanitizePublicQrPage({
            ...(bizParsed || {}),
            ...(coParsed || {}),
            id: coParsed?.id || pageId || coKey,
            title: syncedTitle,
            businessName: resolvedBizName || syncedTitle,
            userEmail,
            email: d1BizProfile?.email || coParsed?.email || bizParsed?.email || userEmail,
            phone: d1BizProfile?.phone || coParsed?.phone || bizParsed?.phone || '',
            address: d1BizProfile?.address || coParsed?.address || bizParsed?.address || '',
            currency: d1BizProfile?.currency || coParsed?.currency || bizParsed?.currency || 'UGX',
            pageType: 'customer_orders',
            menuItems: Array.isArray(coParsed?.menuItems) && coParsed.menuItems.length > 0
              ? coParsed.menuItems
              : (Array.isArray(bizParsed?.menuItems) ? bizParsed.menuItems : []),
            roomsQrItems: Array.isArray(roomsParsed?.roomsQrItems) && roomsParsed.roomsQrItems.length > 0
              ? roomsParsed.roomsQrItems
              : (Array.isArray(coParsed?.roomsQrItems) ? coParsed.roomsQrItems : []),
            allowCustomerOrdering: coParsed?.allowCustomerOrdering !== undefined
              ? coParsed.allowCustomerOrdering
              : (bizParsed?.allowCustomerOrdering !== false),
          });
          if (assembled) {
            setCachedQuery(cacheKey, assembled, 10);
            return assembled;
          }
        }
      } else if (category === 'stock_catalog') {
        // Standalone live Stock Products storefront: always combine latest D1 products, business_profile, backup inventory/categories, and account WhatsApp number
        const stockKey = `user_${userEmail}_stock_catalog`;
        const bizKey = `user_${userEmail}_business`;
        let stockParsed: any = null;
        let bizParsed: any = null;
        let d1Products: any[] = [];
        let bData: any = null;
        const d1BizProfile = await resolveD1BusinessProfile(db, userEmail);

        try {
          const rowsRes: any = await runWithMissingTableRetry(db, () =>
            db.prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?)').bind(stockKey, bizKey).all()
          );
          for (const r of (rowsRes?.results || []) as any[]) {
            if (!r?.page_json) continue;
            try {
              const p = JSON.parse(r.page_json);
              if (r.id === stockKey) stockParsed = p;
              else if (r.id === bizKey) bizParsed = p;
            } catch (_) {}
          }
        } catch (_) {}

        try {
          const prodRes: any = await runWithMissingTableRetry(db, () =>
            db
              .prepare('SELECT id, name, barcode, category, selling_price, stock_quantity, image, updated_at FROM products WHERE LOWER(shop_id) = ?')
              .bind(userEmail)
              .all()
          );
          if (Array.isArray(prodRes?.results)) d1Products = prodRes.results;
        } catch (_) {}

        let stockBackupUpdatedAt: string | null = null;
        try {
          let bRow: any = await db
            .prepare('SELECT backup_data, updated_at FROM backups WHERE id = ? LIMIT 1')
            .bind(`user_${userEmail}`)
            .first()
            .catch(() => null);
          if (!bRow?.backup_data) {
            bRow = await db
              .prepare('SELECT backup_data, updated_at FROM backups WHERE user_email = ? LIMIT 1')
              .bind(userEmail)
              .first()
              .catch(() => null);
          }
          if (!bRow?.backup_data) {
            bRow = await db
              .prepare('SELECT backup_data, updated_at FROM backups WHERE LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
              .bind(userEmail)
              .first()
              .catch(() => null);
          }
          if (bRow?.backup_data) {
            bData = JSON.parse(bRow.backup_data);
            stockBackupUpdatedAt = bRow.updated_at ? String(bRow.updated_at) : null;
          }
        } catch (_) {}

        if (!bData && bucket) {
          try {
            const userKey = encodeURIComponent(userEmail);
            let backupObj = await bucket.get(`users/${userKey}/latest_backup.json`);
            if (!backupObj) backupObj = await bucket.get(`users/${userKey}/backup.json`);
            if (backupObj) bData = JSON.parse(await backupObj.text());
          } catch (_) {}
        }

        const profile = bData?.profile || {};
        const resolvedBizName = pickAuthoritativeBusinessName(d1BizProfile, profile, userEmail, stockBackupUpdatedAt);
        // Always prioritize the business owner's current account WhatsApp number first
        const resolvedWa = String(
          profile.whatsapp ||
          stockParsed?.whatsapp ||
          bizParsed?.whatsapp ||
          d1BizProfile?.phone ||
          profile.phone ||
          stockParsed?.phone ||
          bizParsed?.phone ||
          ''
        ).replace(/[^0-9]/g, '');
        const stockItems = buildPublicStockProductsFromSources(bData, d1Products, stockParsed?.stockItems);
        const catSet = new Set<string>(['All']);
        for (const it of stockItems) {
          if (it?.category && String(it.category).trim()) catSet.add(String(it.category).trim());
        }

        const resolvedTitle = pickSyncedBusinessTitle(stockParsed?.title || bizParsed?.title, resolvedBizName, {
          fallback: userEmail ? `${userEmail.split('@')[0]}'s Store` : 'Online Stock Store',
          userEmail,
          subdomain: d1BizProfile?.subdomain,
          alwaysPreferBizName: Boolean(resolvedBizName),
        });
        const staleStockDesc =
          !stockParsed?.description ||
          (resolvedBizName &&
            stockParsed?.title &&
            String(stockParsed.title).trim().toLowerCase() !== resolvedBizName.toLowerCase());
        const resolvedDesc = staleStockDesc
          ? `Shop stock items directly from ${resolvedBizName || resolvedTitle || 'our store'}. Add items to cart and send your order to WhatsApp.`
          : stockParsed.description;

        if (stockItems.length > 0 || stockParsed || resolvedBizName || bizParsed?.title || userEmail) {
          const assembled = sanitizePublicQrPage({
            id: stockParsed?.id || pageId || stockKey,
            userEmail,
            email: d1BizProfile?.email || profile.email || stockParsed?.email || bizParsed?.email || userEmail,
            pageType: 'stock_catalog',
            title: resolvedTitle,
            businessName: resolvedBizName || resolvedTitle,
            tagline: stockParsed?.tagline || 'Browse our products online and order via WhatsApp',
            description: resolvedDesc,
            accentColor: stockParsed?.accentColor || '#0E6A33',
            theme: stockParsed?.theme || 'emerald',
            logo: profile.logo || stockParsed?.logo || bizParsed?.logo,
            coverImage: undefined,
            phone: d1BizProfile?.phone || profile.phone || stockParsed?.phone || bizParsed?.phone || '',
            whatsapp: resolvedWa,
            address: d1BizProfile?.address || profile.address || stockParsed?.address || bizParsed?.address || '',
            currency: d1BizProfile?.currency || profile.currency || stockParsed?.currency || bizParsed?.currency || 'UGX',
            allowWhatsAppOrdering: true,
            allowCustomerOrdering: true,
            photos: [],
            menuCategories: Array.from(catSet),
            menuItems: [],
            stockItems,
            qrDarkColor: stockParsed?.qrDarkColor || '#0E6A33',
            qrLightColor: stockParsed?.qrLightColor || '#ffffff',
            qrEyeColor: stockParsed?.qrEyeColor || '#0B592B',
            qrBoxBgColor: stockParsed?.qrBoxBgColor || '#ffffff',
            qrBoxBorderColor: stockParsed?.qrBoxBorderColor || '#cbd5e1',
          });
          if (assembled) {
            setCachedQuery(cacheKey, assembled, 10);
            return assembled;
          }
        }
      } else if (category === 'business') {
        // Unified live Business Website: combine business profile, business QR page, live stock products,
        // customer online booking/order items, rooms, events, links/URLs, and socials in one shot.
        const bizKey = `user_${userEmail}_business`;
        const stockKey = `user_${userEmail}_stock_catalog`;
        const coKey = `user_${userEmail}_customer_orders`;
        const roomsKey = `user_${userEmail}_rooms`;
        const eventsKey = `user_${userEmail}_events`;
        const websitesKey = `user_${userEmail}_websites`;
        const socialsKey = `user_${userEmail}_socials`;

        const [rowsRes, d1BizProfile, prodRes, backupRow, d1Facilities]: any[] = await Promise.all([
          runWithMissingTableRetry(db, () =>
            db
              .prepare('SELECT id, page_json FROM qr_pages WHERE id IN (?, ?, ?, ?, ?, ?, ?)')
              .bind(bizKey, stockKey, coKey, roomsKey, eventsKey, websitesKey, socialsKey)
              .all()
          ),
          resolveD1BusinessProfile(db, userEmail),
          runWithMissingTableRetry(db, () =>
            db
              .prepare('SELECT id, name, barcode, category, selling_price, stock_quantity, image, updated_at FROM products WHERE LOWER(shop_id) = ?')
              .bind(userEmail)
              .all()
          ).catch(() => null),
          db
            .prepare('SELECT backup_data, updated_at FROM backups WHERE id = ? LIMIT 1')
            .bind(`user_${userEmail}`)
            .first()
            .catch(() => null),
          loadFacilitiesFromD1(db, userEmail).catch(() => []),
        ]);

        let resolvedBackupRow: any = backupRow;
        if (!resolvedBackupRow?.backup_data) {
          resolvedBackupRow = await db
            .prepare('SELECT backup_data, updated_at FROM backups WHERE user_email = ? ORDER BY updated_at DESC LIMIT 1')
            .bind(userEmail)
            .first()
            .catch(() => null);
        }

        let bizParsed: any = null;
        let stockParsed: any = null;
        let coParsed: any = null;
        let roomsParsed: any = null;
        let eventsParsed: any = null;
        let websitesParsed: any = null;
        let socialsParsed: any = null;
        for (const r of (rowsRes?.results || []) as any[]) {
          if (!r?.page_json) continue;
          try {
            const p = JSON.parse(r.page_json);
            if (r.id === bizKey) bizParsed = p;
            else if (r.id === stockKey) stockParsed = p;
            else if (r.id === coKey) coParsed = p;
            else if (r.id === roomsKey) roomsParsed = p;
            else if (r.id === eventsKey) eventsParsed = p;
            else if (r.id === websitesKey) websitesParsed = p;
            else if (r.id === socialsKey) socialsParsed = p;
          } catch (_) {}
        }

        let bData: any = null;
        if (resolvedBackupRow?.backup_data) {
          try {
            bData = JSON.parse(resolvedBackupRow.backup_data);
          } catch (_) {}
        }
        if (!bData && bucket) {
          try {
            const userKey = encodeURIComponent(userEmail);
            let backupObj = await bucket.get(`users/${userKey}/latest_backup.json`);
            if (!backupObj) backupObj = await bucket.get(`users/${userKey}/backup.json`);
            if (backupObj) bData = JSON.parse(await backupObj.text());
          } catch (_) {}
        }

        const profile = bData?.profile || {};
        const d1Products = Array.isArray(prodRes?.results) ? prodRes.results : [];
        const resolvedBizName = pickAuthoritativeBusinessName(
          d1BizProfile,
          profile,
          userEmail,
          resolvedBackupRow?.updated_at ? String(resolvedBackupRow.updated_at) : null
        );
        const stockItems = buildPublicStockProductsFromSources(bData, d1Products, stockParsed?.stockItems);

        // Merge business menuItems + customer online booking/ordering items (never duplicate prod- items)
        const bizMenuItems = Array.isArray(bizParsed?.menuItems)
          ? bizParsed.menuItems.filter((it: any) => it && !String(it.id || '').startsWith('prod-'))
          : [];
        const coMenuItems = Array.isArray(coParsed?.menuItems)
          ? coParsed.menuItems.filter((it: any) => it && !String(it.id || '').startsWith('prod-'))
          : [];
        const mergedMenuMap = new Map<string, any>();
        for (const it of [...bizMenuItems, ...coMenuItems]) {
          const key = String(it?.id || it?.name || '').trim().toLowerCase();
          if (key && !mergedMenuMap.has(key)) mergedMenuMap.set(key, it);
        }
        const mergedMenuItems = Array.from(mergedMenuMap.values());

        const deletedEvtSet = new Set<string>(
          Array.isArray(bData?.deletedEventIds)
            ? bData.deletedEventIds.map((id: any) => String(id || '').trim()).filter(Boolean)
            : []
        );
        const eventsQrItems = (
          Array.isArray(eventsParsed?.eventsQrItems) && eventsParsed.eventsQrItems.length > 0
            ? eventsParsed.eventsQrItems
            : Array.isArray(bData?.eventsQrItems)
            ? bData.eventsQrItems
            : []
        ).filter((e: any) => e && (!e.id || !deletedEvtSet.has(String(e.id).trim())));

        const roomsQrItems =
          Array.isArray(roomsParsed?.roomsQrItems) && roomsParsed.roomsQrItems.length > 0
            ? roomsParsed.roomsQrItems
            : Array.isArray(coParsed?.roomsQrItems) && coParsed.roomsQrItems.length > 0
            ? coParsed.roomsQrItems
            : Array.isArray(bData?.roomsQrItems)
            ? bData.roomsQrItems
            : [];

        const deletedWebSetBiz = new Set<string>(
          Array.isArray(bData?.deletedWebsiteIds)
            ? bData.deletedWebsiteIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
            : []
        );
        const rawBizWebsites = Array.isArray(bData?.websitesQrItems)
          ? bData.websitesQrItems
          : Array.isArray(websitesParsed?.websitesQrItems)
          ? websitesParsed.websitesQrItems
          : [];
        const websitesQrItems = rawBizWebsites.filter(
          (w: any) => w && w.id && !deletedWebSetBiz.has(String(w.id).trim().toLowerCase())
        );

        const socialsQrItems =
          Array.isArray(socialsParsed?.socialsQrItems) && socialsParsed.socialsQrItems.length > 0
            ? socialsParsed.socialsQrItems
            : Array.isArray(bData?.socialsQrItems)
            ? bData.socialsQrItems
            : [];

        // Hotel / Hospitality Services (strictly for hotels-restaurant business pages)
        const resolvedBizType = String(
          d1BizProfile?.businessType || profile?.businessType || bizParsed?.businessType || ''
        ).trim();
        const isHotelBiz = resolvedBizType.toLowerCase() === 'hotels-restaurant';
        const deletedFacSet = new Set<string>(
          Array.isArray(bData?.deletedFacilityIds)
            ? bData.deletedFacilityIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
            : []
        );
        const hospitalityServicesMap = new Map<string, any>();
        if (isHotelBiz) {
          for (const fac of [...(Array.isArray(d1Facilities) ? d1Facilities : []), ...(Array.isArray(bData?.hotelFacilities) ? bData.hotelFacilities : [])]) {
            if (!fac || !fac.id || !fac.name) continue;
            const fid = String(fac.id).trim().toLowerCase();
            if (deletedFacSet.has(fid)) continue;
            if (!hospitalityServicesMap.has(fid)) {
              hospitalityServicesMap.set(fid, fac);
            }
          }
        }
        const hospitalityServices = isHotelBiz ? Array.from(hospitalityServicesMap.values()) : [];

        // Keep business page photos strictly to photos explicitly added inside the Business Page
        const bizPhotos = Array.isArray(bizParsed?.photos) ? bizParsed.photos : [];
        const bizCustomPages = Array.isArray(bizParsed?.customPages) ? bizParsed.customPages : [];
        const bizStaffMembers = Array.isArray(bizParsed?.staffMembers) ? bizParsed.staffMembers : [];
        const hasAnyContent = Boolean(
          (bizParsed && hasRealQrPageContent(bizParsed)) ||
          resolvedBizName ||
          stockItems.length > 0 ||
          mergedMenuItems.length > 0 ||
          roomsQrItems.length > 0 ||
          hospitalityServices.length > 0 ||
          eventsQrItems.length > 0 ||
          websitesQrItems.length > 0 ||
          socialsQrItems.length > 0 ||
          bizPhotos.length > 0 ||
          bizCustomPages.length > 0 ||
          bizStaffMembers.length > 0
        );

        if (hasAnyContent) {
          const resolvedWa = String(
            profile.whatsapp ||
            bizParsed?.whatsapp ||
            coParsed?.whatsapp ||
            stockParsed?.whatsapp ||
            d1BizProfile?.phone ||
            profile.phone ||
            bizParsed?.phone ||
            ''
          ).replace(/[^0-9]/g, '');

          const syncedTitle = pickSyncedBusinessTitle(bizParsed?.title, resolvedBizName, {
            fallback: userEmail ? `${userEmail.split('@')[0]}'s Business` : 'Briivu Business',
            userEmail,
            subdomain: d1BizProfile?.subdomain,
            alwaysPreferBizName: Boolean(resolvedBizName),
          });

          const assembled = sanitizePublicQrPage({
            ...(bizParsed || {}),
            id: bizParsed?.id || `user_${userEmail}_business`,
            userEmail,
            pageType: bizParsed?.pageType || 'business_showcase',
            businessType: resolvedBizType || undefined,
            title: syncedTitle,
            businessName: resolvedBizName || syncedTitle,
            tagline: bizParsed?.tagline || profile.description || '',
            description: bizParsed?.description || profile.description || '',
            logo: profile.logo || bizParsed?.logo || coParsed?.logo || stockParsed?.logo,
            coverImage: bizParsed?.coverImage || undefined,
            phone: d1BizProfile?.phone || profile.phone || bizParsed?.phone || '',
            whatsapp: resolvedWa,
            email: d1BizProfile?.email || profile.email || bizParsed?.email || userEmail,
            address: d1BizProfile?.address || profile.address || bizParsed?.address || '',
            googleMapsUrl: bizParsed?.googleMapsUrl || profile.googleMapsUrl || undefined,
            currency: d1BizProfile?.currency || profile.currency || bizParsed?.currency || 'UGX',
            openingHours: bizParsed?.openingHours || profile.openingHours || '',
            allowWhatsAppOrdering: bizParsed?.allowWhatsAppOrdering !== false,
            allowCustomerOrdering: bizParsed?.allowCustomerOrdering !== false,
            photos: bizPhotos,
            menuItems: mergedMenuItems,
            stockItems,
            roomsQrItems,
            hospitalityServices,
            eventsQrItems,
            websitesQrItems,
            socialsQrItems,
            customPages: bizCustomPages,
            staffMembers: bizStaffMembers,
            staffSectionTitle: bizParsed?.staffSectionTitle,
            staffSectionDescription: bizParsed?.staffSectionDescription,
            staffSectionPlacement: bizParsed?.staffSectionPlacement,
          });
          if (assembled) {
            setCachedQuery(cacheKey, assembled, 10);
            return assembled;
          }
        }
      } else if (!isSingleEvent && !isSingleRoom) {
        const [row, d1BizProfile]: any[] = await Promise.all([
          runWithMissingTableRetry(db, () =>
            db.prepare('SELECT page_json FROM qr_pages WHERE id = ? LIMIT 1').bind(canonicalId).first()
          ),
          resolveD1BusinessProfile(db, userEmail),
        ]);
        if (row?.page_json) {
          try {
            const parsed = JSON.parse(row.page_json);
            if (parsed && hasRealQrPageContent(parsed)) {
              if (d1BizProfile?.name) {
                const liveName = String(d1BizProfile.name).trim();
                parsed.businessName = liveName;
                parsed.title = pickSyncedBusinessTitle(parsed.title, liveName, {
                  fallback:
                    category === 'rooms'
                      ? 'Rooms & Prices'
                      : category === 'events'
                      ? 'Our Events'
                      : category === 'websites'
                      ? 'Links/URLs'
                      : category === 'socials'
                      ? 'Socials'
                      : 'Briivu Business',
                  userEmail,
                  subdomain: d1BizProfile.subdomain,
                  roomsHub: category === 'rooms',
                  alwaysPreferBizName: true,
                });
              }
              const result = sanitizePublicQrPage(parsed);
              setCachedQuery(cacheKey, result, 10);
              return result;
            }
          } catch (_) {}
        }
      }

      // 1c. Indexed email scan in qr_pages (capped to 10 rows) before hitting multi-MB backups
      const emailRowsRes: any = await db
        .prepare('SELECT id, page_json FROM qr_pages WHERE user_email = ? LIMIT 10')
        .bind(userEmail)
        .all()
        .catch(() => null);
      if (emailRowsRes?.results && emailRowsRes.results.length > 0) {
        const d1BizForScan = await resolveD1BusinessProfile(db, userEmail);
        for (const r of emailRowsRes.results as any[]) {
          if (!r?.page_json) continue;
          try {
            const parsed = JSON.parse(r.page_json);
            if (!parsed || !hasRealQrPageContent(parsed)) continue;
            const pType = String(parsed.pageType || '').toLowerCase();
            if (isSingleEvent && Array.isArray(parsed.eventsQrItems)) {
              const matchedEvt = matchEventItemById(parsed.eventsQrItems, pageId);
              if (matchedEvt) {
                const rawResult = buildSingleEventPublicPage(matchedEvt, userEmail, parsed);
                const result = d1BizForScan?.name
                  ? applyLiveBusinessNameToPage(rawResult, d1BizForScan.name, userEmail, { subdomain: d1BizForScan.subdomain, category: 'events' })
                  : rawResult;
                setCachedQuery(cacheKey, result, 10);
                return result;
              }
            } else if (isSingleRoom && Array.isArray(parsed.roomsQrItems)) {
              const matchedRoom = matchRoomItemById(parsed.roomsQrItems, pageId);
              if (matchedRoom) {
                const rawResult = buildSingleRoomPublicPage(matchedRoom, userEmail, parsed);
                const result = d1BizForScan?.name
                  ? applyLiveBusinessNameToPage(rawResult, d1BizForScan.name, userEmail, { subdomain: d1BizForScan.subdomain, category: 'rooms' })
                  : rawResult;
                setCachedQuery(cacheKey, result, 10);
                return result;
              }
            } else if (
              (category === 'customer_orders' && (pType === 'customer_orders' || r.id.includes('customer_orders') || (!pType.includes('website') && !pType.includes('social') && !pType.includes('event') && !pType.includes('room') && pType !== 'stock_catalog'))) ||
              (category === 'websites' && (pType === 'websites_hub' || r.id.includes('websites'))) ||
              (category === 'socials' && (pType === 'socials_hub' || r.id.includes('socials'))) ||
              (category === 'events' && !isSingleEvent && (pType === 'events_hub' || r.id.includes('events'))) ||
              (category === 'rooms' && !isSingleRoom && (pType === 'rooms_hub' || r.id.includes('rooms'))) ||
              (category === 'business' && pType !== 'customer_orders' && pType !== 'stock_catalog' && !String(parsed.id || '').startsWith('stock-') && !pType.includes('website') && !pType.includes('social') && !pType.includes('event') && !pType.includes('room'))
            ) {
              const rawResult = sanitizePublicQrPage(category === 'customer_orders' ? { ...parsed, pageType: 'customer_orders' } : parsed);
              const result = d1BizForScan?.name
                ? applyLiveBusinessNameToPage(rawResult, d1BizForScan.name, userEmail, { subdomain: d1BizForScan.subdomain, category })
                : rawResult;
              setCachedQuery(cacheKey, result, 10);
              return result;
            }
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  // 2. Direct fallback lookup in D1 by exact pageId (only if not already checked when userEmail was empty)
  if (db && pageId && userEmail) {
    try {
      const [row, d1BizForFallback]: any[] = await Promise.all([
        db.prepare('SELECT page_json FROM qr_pages WHERE id = ? LIMIT 1').bind(pageId).first(),
        resolveD1BusinessProfile(db, userEmail),
      ]);
      if (row?.page_json) {
        try {
          const parsed = JSON.parse(row.page_json);
          if (parsed && hasRealQrPageContent(parsed)) {
            const rawResult = sanitizePublicQrPage(parsed);
            const result = d1BizForFallback?.name
              ? applyLiveBusinessNameToPage(rawResult, d1BizForFallback.name, userEmail, { subdomain: d1BizForFallback.subdomain, category })
              : rawResult;
            setCachedQuery(cacheKey, result, 10);
            return result;
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  // 3. Fallback: Reconstruct from user's D1 backup (or R2 latest_backup.json) if qr_pages row missing or empty
  if (userEmail && (db || bucket)) {
    try {
      let bData: any = null;
      let fallbackBackupUpdatedAt: string | null = null;
      if (db) {
        let bRow: any = await db
          .prepare('SELECT backup_data, updated_at FROM backups WHERE id = ? LIMIT 1')
          .bind(`user_${userEmail}`)
          .first()
          .catch(() => null);
        if (!bRow?.backup_data) {
          bRow = await db
            .prepare('SELECT backup_data, updated_at FROM backups WHERE user_email = ? LIMIT 1')
            .bind(userEmail)
            .first()
            .catch(() => null);
        }
        if (!bRow?.backup_data) {
          bRow = await db
            .prepare('SELECT backup_data, updated_at FROM backups WHERE LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1')
            .bind(userEmail)
            .first()
            .catch(() => null);
        }
        if (bRow?.backup_data) {
          bData = JSON.parse(bRow.backup_data);
          fallbackBackupUpdatedAt = bRow.updated_at ? String(bRow.updated_at) : null;
        }
      }
      if (!bData && bucket) {
        try {
          const userKey = encodeURIComponent(userEmail);
          let backupObj = await bucket.get(`users/${userKey}/latest_backup.json`);
          if (!backupObj) {
            backupObj = await bucket.get(`users/${userKey}/backup.json`);
          }
          if (backupObj) {
            bData = JSON.parse(await backupObj.text());
          }
        } catch (_) {}
      }

      if (bData) {
        const profile = bData?.profile || {};
        const hostedPages = Array.isArray(bData.qrHostedPages) ? bData.qrHostedPages : [];
        const cleanWa = (profile.whatsapp || profile.phone || '').replace(/[^0-9]/g, '');
        const d1BizForFallback = db ? await resolveD1BusinessProfile(db, userEmail) : null;
        const resolvedFallbackBizName = pickAuthoritativeBusinessName(
          d1BizForFallback,
          profile,
          userEmail,
          fallbackBackupUpdatedAt
        );

        if (category === 'websites') {
          const webHubPage = hostedPages.find((p: any) => p && (p.pageType === 'websites_hub' || String(p.id || '').includes('websites')));
          const delWebSetFallback = new Set<string>(
            Array.isArray(bData.deletedWebsiteIds)
              ? bData.deletedWebsiteIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
              : []
          );
          const rawWebItems = Array.isArray(bData.websitesQrItems)
            ? bData.websitesQrItems
            : (Array.isArray(webHubPage?.websitesQrItems) ? webHubPage.websitesQrItems : []);
          const webItems = rawWebItems.filter(
            (w: any) => w && w.id && !delWebSetFallback.has(String(w.id).trim().toLowerCase())
          );
          if (webItems.length > 0 || (webHubPage && hasRealQrPageContent(webHubPage))) {
            return sanitizePublicQrPage({
              ...(webHubPage || {}),
              id: `user_${userEmail}_websites`,
              userEmail,
              title: resolvedFallbackBizName || webHubPage?.title || 'Links/URLs',
              businessName: resolvedFallbackBizName || undefined,
              tagline: webHubPage?.tagline ?? (profile.tagline || ''),
              description: webHubPage?.description || `Official web links and verified online apps directory for ${resolvedFallbackBizName || 'our company'}.`,
              pageType: 'websites_hub',
              accentColor: '#2563eb',
              theme: 'indigo',
              logo: webHubPage?.logo || profile.logo,
              phone: webHubPage?.phone || profile.phone || '',
              whatsapp: webHubPage?.whatsapp || cleanWa,
              email: webHubPage?.email || profile.email || userEmail,
              address: webHubPage?.address || profile.address || '',
              currency: webHubPage?.currency || profile.currency || 'USD',
              websitesQrItems: webItems,
              menuCategories: ['Our Sites'],
              menuItems: webItems.map((w: any) => ({
                id: `web-${w.id}`,
                name: w.title,
                category: 'Our Sites',
                price: 0,
                description: w.description || w.url,
                url: w.url,
                ctaText: w.ctaText || 'Visit Website',
                itemType: w.type,
                phone: w.phone,
                phoneAction: w.phoneAction,
              })),
            });
          }
        }

        if (category === 'socials') {
          const socHubPage = hostedPages.find((p: any) => p && (p.pageType === 'socials_hub' || String(p.id || '').includes('socials')));
          const socItems = Array.isArray(bData.socialsQrItems) && bData.socialsQrItems.length > 0
            ? bData.socialsQrItems
            : (Array.isArray(socHubPage?.socialsQrItems) ? socHubPage.socialsQrItems : []);
          if (socItems.length > 0 || (socHubPage && hasRealQrPageContent(socHubPage))) {
            return sanitizePublicQrPage({
              ...(socHubPage || {}),
              id: `user_${userEmail}_socials`,
              userEmail,
              title: resolvedFallbackBizName || socHubPage?.title || 'Official Social Links',
              businessName: resolvedFallbackBizName || undefined,
              tagline: socHubPage?.tagline || 'Connect Across All Official Social Channels & Messaging Apps',
              description: socHubPage?.description || `Official social media profiles and community links for ${resolvedFallbackBizName || 'our brand'}.`,
              pageType: 'socials_hub',
              accentColor: '#059669',
              theme: 'emerald',
              logo: socHubPage?.logo || profile.logo,
              phone: socHubPage?.phone || profile.phone || '',
              whatsapp: socHubPage?.whatsapp || cleanWa,
              email: socHubPage?.email || profile.email || userEmail,
              address: socHubPage?.address || profile.address || '',
              currency: socHubPage?.currency || profile.currency || 'USD',
              socialsQrItems: socItems,
              menuCategories: ['Social Channels'],
              menuItems: socItems.map((s: any) => ({
                id: `soc-${s.id}`,
                name: s.title || s.customPlatformName || s.platform,
                category: 'Social Channels',
                price: 0,
                description: s.prefilledMessage || s.fullUrl,
                url: s.fullUrl,
                ctaText: s.ctaText || 'Connect',
                itemType: s.platform,
              })),
            });
          }
        }

        if (category === 'events') {
          const deletedEvtSet = new Set<string>(
            Array.isArray(bData.deletedEventIds)
              ? bData.deletedEventIds.map((id: any) => String(id || '').trim()).filter(Boolean)
              : []
          );
          const evtHubPage = hostedPages.find((p: any) => p && (p.pageType === 'events_hub' || String(p.id || '').includes('events-hub')));
          const hasExplicitEmptyEvents = Array.isArray(bData.eventsQrItems) && bData.eventsQrItems.length === 0;
          const topLevelEvents = Array.isArray(bData.eventsQrItems) ? bData.eventsQrItems : [];
          const hubEvents = hasExplicitEmptyEvents ? [] : (Array.isArray(evtHubPage?.eventsQrItems) ? evtHubPage.eventsQrItems : []);
          const singleEventItems = hasExplicitEmptyEvents
            ? []
            : hostedPages
                .filter((p: any) => p && p.pageType === 'event' && Array.isArray(p.eventsQrItems))
                .flatMap((p: any) => p.eventsQrItems);
          const mergedEvtMap = new Map<string, any>();
          for (const e of [...topLevelEvents, ...hubEvents, ...singleEventItems]) {
            if (e && e.id && !deletedEvtSet.has(String(e.id).trim()) && !mergedEvtMap.has(e.id)) {
              mergedEvtMap.set(e.id, e);
            }
          }
          const evtItems = Array.from(mergedEvtMap.values());

          if (isSingleEvent) {
            const matchedEvt = matchEventItemById(evtItems, pageId);
            if (matchedEvt) {
              return buildSingleEventPublicPage(matchedEvt, userEmail, profile);
            }
            const matchedHostedEvt = hasExplicitEmptyEvents
              ? null
              : hostedPages.find(
                  (p: any) => p && p.id === pageId && !deletedEvtSet.has(String(p.id || '').trim()) && hasRealQrPageContent(p)
                );
            if (matchedHostedEvt) {
              return sanitizePublicQrPage({ ...matchedHostedEvt, userEmail });
            }
          }

          if (evtItems.length > 0 || (evtHubPage && hasRealQrPageContent(evtHubPage))) {
            return sanitizePublicQrPage({
              ...(evtHubPage || {}),
              id: `user_${userEmail}_events`,
              userEmail,
              title: resolvedFallbackBizName || evtHubPage?.title || 'Our Events',
              businessName: resolvedFallbackBizName || undefined,
              description: evtHubPage?.description || `Browse our events and get access passes for ${resolvedFallbackBizName || 'our organization'}.`,
              pageType: 'events_hub',
              accentColor: '#7c3aed',
              theme: 'indigo',
              logo: evtHubPage?.logo || profile.logo,
              phone: evtHubPage?.phone || profile.phone || '',
              whatsapp: evtHubPage?.whatsapp || cleanWa,
              email: evtHubPage?.email || profile.email || userEmail,
              address: evtHubPage?.address || profile.address || '',
              currency: evtHubPage?.currency || profile.currency || 'USD',
              announcement: '',
              eventsQrItems: evtItems,
              menuCategories: ['Our Events'],
              menuItems: evtItems.map((e: any) => {
                const isWa = Boolean(e?.rsvpUrl && /wa\.me\/|whatsapp\.com\//i.test(String(e.rsvpUrl)));
                const rawSite = String(e?.websiteUrl || (!isWa ? e?.rsvpUrl : '') || '').trim();
                const evtSite = rawSite && rawSite !== 'https://' && rawSite !== 'http://'
                  ? (/^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`)
                  : '';
                return {
                  id: `rsvp-${e.id}`,
                  name: e.title,
                  category: 'Our Events',
                  price: 0,
                  description: e.description || '',
                  url: evtSite || e.rsvpUrl,
                  websiteUrl: evtSite || undefined,
                  guestOfHonor: e.guestOfHonor || undefined,
                  speakers: Array.isArray(e.speakers) && e.speakers.length > 0 ? e.speakers : undefined,
                  ctaText: e.ctaText || 'RSVP & Join',
                  photoUrl: e.photos?.[0] || undefined,
                };
              }),
            });
          }
        }

        if (category === 'rooms') {
          const roomHubPage = hostedPages.find((p: any) => p && (p.pageType === 'rooms_hub' || String(p.id || '').includes('rooms-hub')));
          const topLevelRooms = Array.isArray(bData.roomsQrItems) ? bData.roomsQrItems : [];
          const hubRooms = Array.isArray(roomHubPage?.roomsQrItems) ? roomHubPage.roomsQrItems : [];
          const singleRoomItems = hostedPages
            .filter((p: any) => p && p.pageType === 'room' && Array.isArray(p.roomsQrItems))
            .flatMap((p: any) => p.roomsQrItems);
          const mergedRoomMap = new Map<string, any>();
          for (const rm of [...topLevelRooms, ...hubRooms, ...singleRoomItems]) {
            if (rm && rm.id && !mergedRoomMap.has(rm.id)) mergedRoomMap.set(rm.id, rm);
          }
          const roomItems = Array.from(mergedRoomMap.values());

          if (isSingleRoom) {
            const matchedRoom = matchRoomItemById(roomItems, pageId);
            if (matchedRoom) {
              return buildSingleRoomPublicPage(matchedRoom, userEmail, profile);
            }
            const matchedHostedRoom = hostedPages.find((p: any) => p && p.id === pageId && hasRealQrPageContent(p));
            if (matchedHostedRoom) {
              return sanitizePublicQrPage({ ...matchedHostedRoom, userEmail });
            }
          }

          if (roomItems.length > 0 || (roomHubPage && hasRealQrPageContent(roomHubPage))) {
            return sanitizePublicQrPage({
              ...(roomHubPage || {}),
              id: `user_${userEmail}_rooms`,
              userEmail,
              title: resolvedFallbackBizName ? `${resolvedFallbackBizName} — Rooms & Prices` : (roomHubPage?.title || 'Rooms & Prices'),
              businessName: resolvedFallbackBizName || undefined,
              description: roomHubPage?.description || `Explore rooms, photos, nightly prices, occupancy & amenities for ${resolvedFallbackBizName || 'our property'}.`,
              pageType: 'rooms_hub',
              accentColor: '#059669',
              theme: 'emerald',
              logo: roomHubPage?.logo || profile.logo,
              phone: roomHubPage?.phone || profile.phone || '',
              whatsapp: roomHubPage?.whatsapp || cleanWa,
              email: roomHubPage?.email || profile.email || userEmail,
              address: roomHubPage?.address || profile.address || '',
              currency: roomHubPage?.currency || profile.currency || 'UGX',
              announcement: '',
              roomsQrItems: roomItems,
              menuCategories: ['Rooms & Prices'],
              menuItems: roomItems.map((rm: any) => ({
                id: `room-item-${rm.id}`,
                name: rm.name,
                category: 'Rooms & Prices',
                price: Number(rm.pricePerNight || 0),
                size: rm.occupancy,
                description: rm.description || '',
                photoUrl: rm.photos?.[0] || undefined,
                isAvailable: rm.isAvailable !== false,
                tags: Array.isArray(rm.amenities) ? rm.amenities : [],
                ctaText: rm.ctaText || 'Book',
              })),
            });
          }
        }

        if (category === 'customer_orders') {
          const coHosted = hostedPages.find((p: any) => p && (p.pageType === 'customer_orders' || String(p.id || '').includes('customer-orders')));
          const bizFallback = hostedPages.find(
            (p: any) =>
              p &&
              p.pageType !== 'customer_orders' &&
              p.pageType !== 'websites_hub' &&
              p.pageType !== 'socials_hub' &&
              p.pageType !== 'events_hub' &&
              p.pageType !== 'event' &&
              p.pageType !== 'rooms_hub' &&
              p.pageType !== 'room'
          );
          const roomHubPage = hostedPages.find((p: any) => p && (p.pageType === 'rooms_hub' || String(p.id || '').includes('rooms-hub')));
          const topLevelRooms = Array.isArray(bData.roomsQrItems) ? bData.roomsQrItems : [];
          const hubRooms = Array.isArray(roomHubPage?.roomsQrItems) ? roomHubPage.roomsQrItems : [];
          const mergedCoRooms = topLevelRooms.length > 0 ? topLevelRooms : hubRooms;
          const baseCo = coHosted || bizFallback;
          if (baseCo || mergedCoRooms.length > 0 || resolvedFallbackBizName) {
            const coFallbackTitle = pickSyncedBusinessTitle(coHosted?.title || bizFallback?.title, resolvedFallbackBizName, {
              fallback: 'Customer Orders',
              userEmail,
              subdomain: d1BizForFallback?.subdomain,
              alwaysPreferBizName: Boolean(resolvedFallbackBizName),
            });
            return sanitizePublicQrPage({
              ...(bizFallback || {}),
              ...(coHosted || {}),
              id: coHosted?.id || pageId || `user_${userEmail}_customer_orders`,
              userEmail,
              title: coFallbackTitle,
              businessName: resolvedFallbackBizName || coFallbackTitle,
              tagline: coHosted?.tagline || bizFallback?.tagline || profile.tagline || 'Order menu items, rooms & services',
              pageType: 'customer_orders',
              logo: coHosted?.logo || bizFallback?.logo || profile.logo,
              phone: d1BizForFallback?.phone || coHosted?.phone || bizFallback?.phone || profile.phone || '',
              whatsapp: coHosted?.whatsapp || bizFallback?.whatsapp || cleanWa,
              email: d1BizForFallback?.email || coHosted?.email || bizFallback?.email || profile.email || userEmail,
              address: d1BizForFallback?.address || coHosted?.address || bizFallback?.address || profile.address || '',
              currency: d1BizForFallback?.currency || coHosted?.currency || bizFallback?.currency || profile.currency || 'UGX',
              roomsQrItems: mergedCoRooms,
              menuItems: Array.isArray(coHosted?.menuItems) && coHosted.menuItems.length > 0
                ? coHosted.menuItems
                : (Array.isArray(bizFallback?.menuItems) ? bizFallback.menuItems : []),
              allowCustomerOrdering: coHosted?.allowCustomerOrdering !== undefined
                ? coHosted.allowCustomerOrdering
                : (bizFallback?.allowCustomerOrdering !== false),
            });
          }
        }

        if (category === 'stock_catalog') {
          const stockHosted = hostedPages.find((p: any) => p && (p.pageType === 'stock_catalog' || String(p.id || '').startsWith('stock-')));
          const stockItems = buildPublicStockProductsFromSources(bData, [], stockHosted?.stockItems);
          const catSet = new Set<string>(['All']);
          for (const it of stockItems) {
            if (it?.category && String(it.category).trim()) catSet.add(String(it.category).trim());
          }
          const resolvedWa = String(profile.whatsapp || stockHosted?.whatsapp || d1BizForFallback?.phone || profile.phone || '').replace(/[^0-9]/g, '');
          if (stockItems.length > 0 || stockHosted || resolvedFallbackBizName || userEmail) {
            const stockFallbackTitle = resolvedFallbackBizName || stockHosted?.title || 'Online Stock Store';
            return sanitizePublicQrPage({
              id: stockHosted?.id || pageId || `user_${userEmail}_stock_catalog`,
              userEmail,
              email: d1BizForFallback?.email || profile.email || stockHosted?.email || userEmail,
              pageType: 'stock_catalog',
              title: stockFallbackTitle,
              businessName: resolvedFallbackBizName || stockFallbackTitle,
              tagline: stockHosted?.tagline || 'Browse our products online and order via WhatsApp',
              description: `Shop stock items directly from ${resolvedFallbackBizName || 'our store'}. Add items to cart and send your order to WhatsApp.`,
              accentColor: stockHosted?.accentColor || '#0E6A33',
              theme: stockHosted?.theme || 'emerald',
              logo: profile.logo || stockHosted?.logo,
              coverImage: undefined,
              phone: d1BizForFallback?.phone || profile.phone || stockHosted?.phone || '',
              whatsapp: resolvedWa,
              address: d1BizForFallback?.address || profile.address || stockHosted?.address || '',
              currency: d1BizForFallback?.currency || profile.currency || stockHosted?.currency || 'UGX',
              allowWhatsAppOrdering: true,
              allowCustomerOrdering: true,
              photos: [],
              menuCategories: Array.from(catSet),
              menuItems: [],
              stockItems,
            });
          }
        }

        // Business Showcase / Menu Page (prefer exact match or populated qrHostedPages business entry, fall back to backup inventory/photos)
        const bizCandidates = hostedPages.filter((p: any) =>
          p &&
          p.pageType !== 'customer_orders' &&
          p.pageType !== 'stock_catalog' &&
          p.pageType !== 'websites_hub' &&
          p.pageType !== 'socials_hub' &&
          p.pageType !== 'events_hub' &&
          p.pageType !== 'event' &&
          p.pageType !== 'rooms_hub' &&
          p.pageType !== 'room' &&
          !String(p.id || '').startsWith('customer-orders') &&
          !String(p.id || '').startsWith('stock-') &&
          !String(p.id || '').startsWith('event-') &&
          !String(p.id || '').startsWith('events-hub') &&
          !String(p.id || '').startsWith('room-') &&
          !String(p.id || '').startsWith('rooms-hub') &&
          !String(p.id || '').startsWith('websites-hub') &&
          !String(p.id || '').startsWith('socials-hub')
        );
        const matchesBizPageId = (p: any) => {
          if (!p?.id || !pageId) return false;
          const pid = String(p.id).trim();
          return (
            pid === pageId ||
            `business-${pid}` === pageId ||
            pid.replace(/^qr-/, 'business-') === pageId ||
            pageId.replace(/^business-/, '') === pid
          );
        };
        const hostedBiz =
          bizCandidates.find((p: any) => matchesBizPageId(p) && hasRealQrPageContent(p)) ||
          bizCandidates.find((p: any) => hasRealQrPageContent(p)) ||
          bizCandidates[0];
        let photos = hostedBiz
          ? (Array.isArray(hostedBiz.photos) ? hostedBiz.photos : [])
          : (Array.isArray(bData.photos) ? bData.photos : []);

        // Only auto-recover orphaned photos/logo/cover from D1/R2 when no Business QR page exists yet
        let recoveredCover: string | undefined = hostedBiz ? hostedBiz.coverImage : undefined;
        let recoveredLogo: string | undefined = hostedBiz ? hostedBiz.logo : profile.logo;
        if (!hostedBiz && photos.length === 0 && userEmail) {
          try {
            if (db) {
              const fileRows: any = await db
                .prepare('SELECT id, filename, mime_type, created_at FROM files WHERE user_email = ? OR id LIKE ? OR id LIKE ? ORDER BY created_at DESC LIMIT 50')
                .bind(userEmail, `users/${encodeURIComponent(userEmail)}/%`, `users/${userEmail}/%`)
                .all();
              if (fileRows?.results && fileRows.results.length > 0) {
                const recovered = recoverQrPhotosFromFileRecords(fileRows.results, 'https://briivu.com');
                if (recovered.photos.length > 0) photos = recovered.photos;
                if (!recoveredCover && recovered.coverImage) recoveredCover = recovered.coverImage;
                if (!recoveredLogo && recovered.logo) recoveredLogo = recovered.logo;
              }
            }
            if (photos.length === 0 && bucket && typeof bucket.list === 'function') {
              const listed = await bucket.list({ prefix: `users/${encodeURIComponent(userEmail)}/photos/`, limit: 20 });
              if (listed?.objects && listed.objects.length > 0) {
                const r2Records = listed.objects.map((obj: any) => ({
                  key: obj.key,
                  id: obj.key,
                  filename: (obj.key.split('/').pop() || obj.key).replace(/^\d+_/, ''),
                  mime_type: obj.httpMetadata?.contentType || 'image/jpeg',
                  created_at: obj.uploaded ? new Date(obj.uploaded).toISOString() : '',
                }));
                const recovered = recoverQrPhotosFromFileRecords(r2Records, 'https://briivu.com');
                if (recovered.photos.length > 0) photos = recovered.photos;
              }
            }
          } catch (_) {}
        }

        // Merge business menuItems + customer online booking/ordering items (never duplicate prod- items)
        const bizMenuItemsFallback = Array.isArray(hostedBiz?.menuItems)
          ? hostedBiz.menuItems.filter((item: any) => item && !String(item.id || '').startsWith('prod-'))
          : [];
        const coHostedFallback = hostedPages.find((p: any) => p && (p.pageType === 'customer_orders' || String(p.id || '').includes('customer-orders')));
        const coMenuItemsFallback = Array.isArray(coHostedFallback?.menuItems)
          ? coHostedFallback.menuItems.filter((item: any) => item && !String(item.id || '').startsWith('prod-'))
          : [];
        const fallbackMenuMap = new Map<string, any>();
        for (const it of [...bizMenuItemsFallback, ...coMenuItemsFallback]) {
          const k = String(it?.id || it?.name || '').trim().toLowerCase();
          if (k && !fallbackMenuMap.has(k)) fallbackMenuMap.set(k, it);
        }
        const stockHostedFallback = hostedPages.find((p: any) => p && (p.pageType === 'stock_catalog' || String(p.id || '').startsWith('stock-')));
        const fallbackStockItems = buildPublicStockProductsFromSources(bData, [], stockHostedFallback?.stockItems);
        const deletedEvtSetFallback = new Set<string>(
          Array.isArray(bData.deletedEventIds)
            ? bData.deletedEventIds.map((id: any) => String(id || '').trim()).filter(Boolean)
            : []
        );
        const fallbackEvents = (Array.isArray(bData.eventsQrItems) ? bData.eventsQrItems : []).filter(
          (e: any) => e && (!e.id || !deletedEvtSetFallback.has(String(e.id).trim()))
        );
        const fallbackRooms = Array.isArray(bData.roomsQrItems) ? bData.roomsQrItems : [];
        const deletedWebFallbackBizSet = new Set<string>(
          Array.isArray(bData.deletedWebsiteIds)
            ? bData.deletedWebsiteIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
            : []
        );
        const fallbackWebsites = (Array.isArray(bData.websitesQrItems) ? bData.websitesQrItems : []).filter(
          (w: any) => w && w.id && !deletedWebFallbackBizSet.has(String(w.id).trim().toLowerCase())
        );
        const fallbackSocials = Array.isArray(bData.socialsQrItems) ? bData.socialsQrItems : [];
        const resolvedFallbackBizType = String(
          d1BizForFallback?.businessType || profile?.businessType || hostedBiz?.businessType || ''
        ).trim();
        const isFallbackHotelBiz = resolvedFallbackBizType.toLowerCase() === 'hotels-restaurant';
        const deletedFacFallbackSet = new Set<string>(
          Array.isArray(bData.deletedFacilityIds)
            ? bData.deletedFacilityIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
            : []
        );
        const fallbackHospitalityServices = isFallbackHotelBiz && Array.isArray(bData.hotelFacilities)
          ? bData.hotelFacilities.filter(
              (f: any) => f && f.id && !deletedFacFallbackSet.has(String(f.id).trim().toLowerCase())
            )
          : [];

        const bizFallbackTitle = pickSyncedBusinessTitle(hostedBiz?.title, resolvedFallbackBizName, {
          fallback: userEmail ? `${userEmail.split('@')[0]}'s Business` : 'Briivu Business',
          userEmail,
          subdomain: d1BizForFallback?.subdomain,
          alwaysPreferBizName: Boolean(resolvedFallbackBizName),
        });
        return sanitizePublicQrPage({
          ...(hostedBiz || {}),
          id: `user_${userEmail}_business`,
          userEmail,
          businessType: resolvedFallbackBizType || undefined,
          title: bizFallbackTitle,
          businessName: resolvedFallbackBizName || bizFallbackTitle,
          tagline: hostedBiz?.tagline || profile.description || '',
          description: hostedBiz?.description || profile.description || '',
          pageType: hostedBiz?.pageType || 'business_showcase',
          accentColor: hostedBiz?.accentColor || profile.themeColor || '#059669',
          theme: hostedBiz?.theme || 'emerald',
          logo: recoveredLogo,
          coverImage: hostedBiz ? recoveredCover : (recoveredCover || photos[0]?.url || (typeof photos[0] === 'string' ? photos[0] : undefined)),
          phone: d1BizForFallback?.phone || hostedBiz?.phone || profile.phone || '',
          whatsapp: hostedBiz?.whatsapp || cleanWa,
          email: d1BizForFallback?.email || hostedBiz?.email || profile.email || userEmail,
          address: d1BizForFallback?.address || hostedBiz?.address || profile.address || '',
          currency: d1BizForFallback?.currency || hostedBiz?.currency || profile.currency || 'UGX',
          openingHours: hostedBiz?.openingHours || '',
          allowWhatsAppOrdering: hostedBiz?.allowWhatsAppOrdering ?? true,
          photos,
          menuCategories: Array.isArray(hostedBiz?.menuCategories) && hostedBiz.menuCategories.length > 0
            ? hostedBiz.menuCategories
            : ['All'],
          menuItems: Array.from(fallbackMenuMap.values()),
          stockItems: fallbackStockItems,
          eventsQrItems: fallbackEvents,
          roomsQrItems: fallbackRooms,
          hospitalityServices: fallbackHospitalityServices,
          websitesQrItems: fallbackWebsites,
          socialsQrItems: fallbackSocials,
          customPages: Array.isArray(hostedBiz?.customPages) ? hostedBiz.customPages : [],
          staffMembers: Array.isArray(hostedBiz?.staffMembers) ? hostedBiz.staffMembers : [],
          staffSectionTitle: hostedBiz?.staffSectionTitle,
          staffSectionDescription: hostedBiz?.staffSectionDescription,
          staffSectionPlacement: hostedBiz?.staffSectionPlacement,
        });
      }
    } catch (_) {}
  }

  // 4. Default empty fallback (marked so client can distinguish empty template from saved data and run backup recovery)
  return {
    ...sanitizePublicQrPage({
      id: pageId || 'business',
      title: userEmail ? `${userEmail.split('@')[0]}'s Business` : 'Briivu Business',
      tagline: 'Welcome to our official business page',
      pageType: isStock ? 'stock_catalog' : isSingleRoom ? 'room' : isRooms ? 'rooms_hub' : isSingleEvent ? 'event' : isEvents ? 'events_hub' : isWebsites ? 'websites_hub' : isSocials ? 'socials_hub' : 'menu',
      email: userEmail,
      userEmail,
      currency: 'UGX',
      menuCategories: ['All'],
      menuItems: [],
      stockItems: isStock ? [] : undefined,
      photos: [],
    }),
    isEmptyFallback: true,
  };
}

const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  '97897075021-g672moeae0a7i2834ipcjpot5u7fur8e.apps.googleusercontent.com';

async function getUserDomainState(
  db: any,
  userEmail: string
): Promise<{ subdomain: string | null; aliases: string[] }> {
  const cleanEmail = String(userEmail || '').toLowerCase().trim();
  if (!db || !cleanEmail) return { subdomain: null, aliases: [] };
  try {
    const fetchDomainRows = (useLower: boolean) =>
      db
        .prepare(
          useLower
            ? `SELECT subdomain, is_primary FROM business_domains WHERE LOWER(user_email) = ? ORDER BY is_primary DESC, updated_at DESC`
            : `SELECT subdomain, is_primary FROM business_domains WHERE user_email = ? ORDER BY is_primary DESC, updated_at DESC`
        )
        .bind(cleanEmail)
        .all();
    let rowsRes: any = await runWithMissingTableRetry(db, () => fetchDomainRows(false));
    let rows = Array.isArray(rowsRes?.results) ? rowsRes.results : [];
    if (rows.length === 0) {
      rowsRes = await fetchDomainRows(true).catch(() => ({ results: [] }));
      rows = Array.isArray(rowsRes?.results) ? rowsRes.results : [];
    }
    const primaryRow = rows.find((r: any) => Number(r?.is_primary) === 1) || rows[0];
    let primarySub = primaryRow?.subdomain ? sanitizeSubdomainSlug(primaryRow.subdomain) : null;
    if (!primarySub) {
      let bizRow: any = await db
        .prepare(`SELECT subdomain FROM business_profile WHERE user_email = ? LIMIT 1`)
        .bind(cleanEmail)
        .first()
        .catch(() => null);
      if (!bizRow) {
        bizRow = await db
          .prepare(`SELECT subdomain FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1`)
          .bind(cleanEmail)
          .first()
          .catch(() => null);
      }
      const fallbackSub = sanitizeSubdomainSlug(bizRow?.subdomain);
      if (fallbackSub) {
        const nowIso = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO business_domains (subdomain, user_email, is_primary, created_at, updated_at)
             VALUES (?, ?, 1, ?, ?)
             ON CONFLICT(subdomain) DO NOTHING`
          )
          .bind(fallbackSub, cleanEmail, nowIso, nowIso)
          .run()
          .catch(() => {});
        primarySub = fallbackSub;
      }
    }
    const aliases = rows
      .map((r: any) => sanitizeSubdomainSlug(r?.subdomain))
      .filter((s: string) => s && s !== primarySub);
    return { subdomain: primarySub || null, aliases };
  } catch {
    return { subdomain: null, aliases: [] };
  }
}

async function resolveOrAutoAssignSubdomain(
  db: any,
  userEmail: string,
  businessName?: unknown
): Promise<{ subdomain: string | null; aliases: string[] }> {
  const cleanEmail = String(userEmail || '').toLowerCase().trim();
  if (!db || !cleanEmail || !cleanEmail.includes('@') || cleanEmail.startsWith('brivu-usr-')) {
    return { subdomain: null, aliases: [] };
  }

  const existing = await getUserDomainState(db, cleanEmail);
  if (existing.subdomain) {
    // Stability rule: once assigned, never auto-change subdomain when business name changes
    return existing;
  }

  let candidateName = typeof businessName === 'string' ? businessName.trim() : '';
  if (!isMeaningfulBusinessNameForSubdomain(candidateName)) {
    const bizRow: any = await db
      .prepare(`SELECT name FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1`)
      .bind(cleanEmail)
      .first()
      .catch(() => null);
    if (bizRow?.name && isMeaningfulBusinessNameForSubdomain(bizRow.name)) {
      candidateName = String(bizRow.name).trim();
    }
  }
  if (!isMeaningfulBusinessNameForSubdomain(candidateName)) {
    return { subdomain: null, aliases: [] };
  }

  const baseCandidates = buildSubdomainCandidatesFromName(candidateName, 20);
  if (baseCandidates.length === 0) {
    return { subdomain: null, aliases: [] };
  }
  const baseSlug = baseCandidates[0];
  const randomSuffixes = Array.from({ length: 4 }, () => {
    const rnd = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 4) || '1a2b';
    return `${baseSlug.slice(0, 40).replace(/-+$/g, '')}-${rnd}`;
  });
  const candidates = [...baseCandidates, ...randomSuffixes];
  const nowIso = new Date().toISOString();

  for (const candidate of candidates) {
    const validation = validateSubdomainCandidate(candidate);
    if (!validation.valid) continue;
    const slug = validation.slug;
    try {
      await runWithMissingTableRetry(db, () =>
        db
          .prepare(
            `INSERT INTO business_domains (subdomain, user_email, is_primary, created_at, updated_at)
             VALUES (?, ?, 1, ?, ?)
             ON CONFLICT(subdomain) DO NOTHING`
          )
          .bind(slug, cleanEmail, nowIso, nowIso)
          .run()
      );

      const ownerRow: any = await db
        .prepare(`SELECT user_email FROM business_domains WHERE subdomain = ? LIMIT 1`)
        .bind(slug)
        .first()
        .catch(() => null);
      if (ownerRow && String(ownerRow.user_email || '').toLowerCase().trim() === cleanEmail) {
        await db
          .prepare(`UPDATE business_profile SET subdomain = ? WHERE LOWER(user_email) = ?`)
          .bind(slug, cleanEmail)
          .run()
          .catch(() => {});
        return { subdomain: slug, aliases: [] };
      }
    } catch {
      // Try next candidate on transient conflict
    }
  }

  return await getUserDomainState(db, cleanEmail);
}

async function resolveUserBySubdomain(
  db: any,
  rawSubdomain: string
): Promise<{ userEmail: string; isPrimary: boolean; primarySubdomain: string } | null> {
  const cleanSub = sanitizeSubdomainSlug(rawSubdomain);
  if (!db || !cleanSub) return null;
  try {
    const row: any = await runWithMissingTableRetry(db, () =>
      db
        .prepare(`SELECT subdomain, user_email, is_primary FROM business_domains WHERE subdomain = ? LIMIT 1`)
        .bind(cleanSub)
        .first()
    ).catch(() => null);

    let ownerEmail = row?.user_email ? String(row.user_email).toLowerCase().trim() : '';
    let isPrimary = row ? Number(row.is_primary) === 1 : true;

    if (!ownerEmail) {
      const profileRow: any = await runWithMissingTableRetry(db, () =>
        db
          .prepare(`SELECT user_email FROM business_profile WHERE LOWER(subdomain) = ? LIMIT 1`)
          .bind(cleanSub)
          .first()
      ).catch(() => null);
      if (profileRow?.user_email) {
        ownerEmail = String(profileRow.user_email).toLowerCase().trim();
        isPrimary = true;
        const nowIso = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO business_domains (subdomain, user_email, is_primary, created_at, updated_at)
             VALUES (?, ?, 1, ?, ?)
             ON CONFLICT(subdomain) DO NOTHING`
          )
          .bind(cleanSub, ownerEmail, nowIso, nowIso)
          .run()
          .catch(() => {});
      }
    }

    if (!ownerEmail) return null;
    let primarySubdomain = cleanSub;
    if (!isPrimary) {
      const primaryRow: any = await db
        .prepare(
          `SELECT subdomain FROM business_domains WHERE LOWER(user_email) = ? AND is_primary = 1 ORDER BY updated_at DESC LIMIT 1`
        )
        .bind(ownerEmail)
        .first()
        .catch(() => null);
      if (primaryRow?.subdomain) {
        primarySubdomain = sanitizeSubdomainSlug(primaryRow.subdomain) || cleanSub;
      }
    }
    return { userEmail: ownerEmail, isPrimary, primarySubdomain };
  } catch {
    return null;
  }
}

function resolveSubdomainRoutePageId(url: URL): string {
  const params = url.searchParams;
  const fromQuery =
    params.get('qr') ||
    params.get('event') ||
    params.get('eventId') ||
    (params.get('events') ? 'events-hub-all' : '') ||
    params.get('website') ||
    params.get('websiteId') ||
    (params.get('websites') ? 'websites-hub-all' : '') ||
    params.get('social') ||
    params.get('socialId') ||
    (params.get('socials') ? 'socials-hub-all' : '') ||
    params.get('room') ||
    params.get('roomId') ||
    (params.get('rooms') ? 'rooms-hub-all' : '');
  if (fromQuery) return fromQuery;

  const p = (url.pathname || '/').replace(/\/+$/, '') || '/';
  const lower = p.toLowerCase();
  if (lower === '/orders' || lower === '/customer-orders') return 'customer-orders-all';
  if (lower === '/stock' || lower === '/shop' || lower === '/store') return 'stock-all';
  if (lower === '/menu-images' || lower === '/menu') return 'latest';
  if (lower === '/staff' || lower.startsWith('/page/')) return 'latest';
  if (lower === '/events') return 'events-hub-all';
  if (lower.startsWith('/events/')) return decodeURIComponent(p.slice('/events/'.length).split('/')[0] || 'events-hub-all');
  if (lower === '/websites') return 'websites-hub-all';
  if (lower === '/socials') return 'socials-hub-all';
  if (lower === '/rooms') return 'rooms-hub-all';
  if (lower.startsWith('/rooms/')) return decodeURIComponent(p.slice('/rooms/'.length).split('/')[0] || 'rooms-hub-all');
  if (lower.startsWith('/qr/')) return decodeURIComponent(p.slice('/qr/'.length).split('/')[0] || 'latest');

  const tab = (params.get('tab') || '').toLowerCase().trim();
  if (tab === 'stock' || tab === 'stock-catalog' || params.has('stock')) return 'stock-all';
  if (tab === 'customer-orders' || params.get('order') === '1') return 'customer-orders-all';
  if (tab === 'websites' || tab === 'website') return 'websites-hub-all';
  if (tab === 'socials' || tab === 'social') return 'socials-hub-all';
  if (tab === 'events' || tab === 'event') return 'events-hub-all';
  if (tab === 'rooms' || tab === 'room') return 'rooms-hub-all';
  return 'latest';
}

function escapeXmlText(str: unknown): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlText(str: unknown): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeScriptJson(val: any): string {
  return JSON.stringify(val)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function toSitemapLastmod(raw: unknown): string | null {
  if (!raw) return null;
  const parsed = Date.parse(String(raw));
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString().split('T')[0];
}

function isSubdomainUserIndexable(userRow: any): boolean {
  if (!userRow) return true;
  if (userRow.grace_purged_at) return false;
  const state = computeUserTrialState(userRow);
  return !state.isGracePeriodExpired;
}

interface SitemapUrlEntry {
  loc: string;
  lastmod?: string | null;
  changefreq: string;
  priority: string;
}

const ALLOWED_SEARCH_VISIBILITY_KEYS = new Set([
  'hub',
  'events',
  'orders',
  'stock',
  'rooms',
  'websites',
  'socials',
]);

let domainVisibilityTableReady = false;

async function ensureDomainVisibilityTable(db: any): Promise<void> {
  if (!db || domainVisibilityTableReady) return;
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS business_domain_visibility (
          user_email TEXT PRIMARY KEY,
          hidden_pages_json TEXT NOT NULL DEFAULT '[]',
          updated_at TEXT
        )`
      )
      .run();
    domainVisibilityTableReady = true;
  } catch {}
}

function sanitizeHiddenSearchPageKeys(input: any): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const raw of input) {
    const k = String(raw || '').toLowerCase().trim();
    if (ALLOWED_SEARCH_VISIBILITY_KEYS.has(k)) {
      seen.add(k);
    }
  }
  return Array.from(seen);
}

async function getHiddenSearchPages(db: any, ownerEmail: string): Promise<string[]> {
  const cleanEmail = String(ownerEmail || '').toLowerCase().trim();
  if (!db || !cleanEmail) return [];
  try {
    const row: any = await db
      .prepare(`SELECT hidden_pages_json FROM business_domain_visibility WHERE user_email = ? LIMIT 1`)
      .bind(cleanEmail)
      .first();
    if (!row?.hidden_pages_json) return [];
    const parsed = JSON.parse(String(row.hidden_pages_json));
    return sanitizeHiddenSearchPageKeys(parsed);
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('no such table')) {
      await ensureDomainVisibilityTable(db);
    }
    return [];
  }
}

async function setHiddenSearchPages(db: any, ownerEmail: string, keys: string[]): Promise<string[]> {
  const cleanEmail = String(ownerEmail || '').toLowerCase().trim();
  const sanitized = sanitizeHiddenSearchPageKeys(keys);
  if (!db || !cleanEmail) return sanitized;
  await ensureDomainVisibilityTable(db);
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO business_domain_visibility (user_email, hidden_pages_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_email) DO UPDATE SET
         hidden_pages_json = excluded.hidden_pages_json,
         updated_at = excluded.updated_at`
    )
    .bind(cleanEmail, JSON.stringify(sanitized), nowIso)
    .run();
  return sanitized;
}

function resolveSearchVisibilityKey(canonicalPath: string, pageType: string): string | null {
  const p = String(canonicalPath || '').toLowerCase().trim();
  const pt = String(pageType || '').toLowerCase().trim();
  if (p === '/stock' || p.startsWith('/stock/') || pt === 'stock_catalog') return 'stock';
  if (p === '/orders' || p.startsWith('/orders/') || pt === 'customer_orders') return 'orders';
  if (p === '/events' || p.startsWith('/events/') || pt === 'events_hub' || pt === 'event') return 'events';
  if (p === '/rooms' || p.startsWith('/rooms/') || pt === 'rooms_hub' || pt === 'room') return 'rooms';
  if (p === '/websites' || p.startsWith('/websites/') || pt === 'websites_hub') return 'websites';
  if (p === '/socials' || p.startsWith('/socials/') || pt === 'socials_hub') return 'socials';
  if (p === '/menu-images' || p === '/menu' || pt === 'menu_images') return null;
  if (p === '/' || p === '' || p.startsWith('/page/') || p === '/staff' || pt === 'business_showcase' || pt === 'menu') {
    return 'hub';
  }
  return null;
}

function isPageHiddenFromSearch(hiddenSet: Set<string>, canonicalPath: string, pageType: string): boolean {
  if (!hiddenSet || hiddenSet.size === 0) return false;
  const key = resolveSearchVisibilityKey(canonicalPath, pageType);
  return key ? hiddenSet.has(key) : false;
}

async function buildSubdomainSitemapUrls(
  db: any,
  ownerEmail: string,
  subdomain: string
): Promise<SitemapUrlEntry[]> {
  const cleanEmail = String(ownerEmail || '').toLowerCase().trim();
  const base = buildSubdomainOrigin(subdomain);
  if (!db || !cleanEmail) return [];

  const userRow: any = await db
    .prepare(
      `SELECT id, email, subscription_status, subscription_tier, subscription_expires_at, trial_started_at, created_at, grace_purged_at
       FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1`
    )
    .bind(cleanEmail, cleanEmail)
    .first()
    .catch(() => null);
  if (userRow && !isSubdomainUserIndexable(userRow)) {
    return [];
  }

  const hiddenPages = await getHiddenSearchPages(db, cleanEmail);
  const hiddenSet = new Set(hiddenPages);

  const [domainRow, bizRow, qrRowsRes, prodStats]: any[] = await Promise.all([
    db
      .prepare(`SELECT updated_at FROM business_domains WHERE subdomain = ? LIMIT 1`)
      .bind(subdomain)
      .first()
      .catch(() => null),
    db
      .prepare(`SELECT name, updated_at FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1`)
      .bind(cleanEmail)
      .first()
      .catch(() => null),
    db
      .prepare(`SELECT id, page_json, updated_at FROM qr_pages WHERE LOWER(user_email) = ? LIMIT 300`)
      .bind(cleanEmail)
      .all()
      .catch(() => null),
    db
      .prepare(`SELECT COUNT(*) AS cnt, MAX(updated_at) AS last_upd FROM products WHERE LOWER(shop_id) = ?`)
      .bind(cleanEmail)
      .first()
      .catch(() => null),
  ]);

  const qrRows = Array.isArray(qrRowsRes?.results) ? qrRowsRes.results : [];
  let hasBizHub = Boolean(bizRow?.name && String(bizRow.name).trim());
  let bizLastmod = toSitemapLastmod(bizRow?.updated_at || domainRow?.updated_at);
  let hasStock = Number(prodStats?.cnt || 0) > 0;
  let stockLastmod = toSitemapLastmod(prodStats?.last_upd);
  let hasOrders = false;
  let ordersLastmod: string | null = null;
  let hasWebsites = false;
  let websitesLastmod: string | null = null;
  let hasSocials = false;
  let socialsLastmod: string | null = null;
  let hasMenuImages = false;
  const eventMap = new Map<string, string | null>();
  const roomMap = new Map<string, string | null>();
  let eventsLastmod: string | null = null;
  let roomsLastmod: string | null = null;

  for (const row of qrRows) {
    const rowId = String(row?.id || '').toLowerCase();
    const rowMod = toSitemapLastmod(row?.updated_at);
    let parsed: any = null;
    try {
      parsed = row?.page_json ? JSON.parse(row.page_json) : null;
    } catch {}
    if (!parsed || typeof parsed !== 'object') continue;
    const pageType = String(parsed.pageType || '').toLowerCase();
    const real = hasRealQrPageContent(parsed);

    if (rowId.endsWith('_stock_catalog') || pageType === 'stock_catalog') {
      if (Array.isArray(parsed.stockItems) && parsed.stockItems.length > 0) {
        hasStock = true;
        stockLastmod = stockLastmod || rowMod;
      }
      continue;
    }

    if (rowId.endsWith('_customer_orders') || pageType === 'customer_orders') {
      if (real) {
        hasOrders = true;
        ordersLastmod = ordersLastmod || rowMod;
      }
      continue;
    }

    if (rowId.endsWith('_websites') || pageType === 'websites_hub') {
      if (Array.isArray(parsed.websitesQrItems) && parsed.websitesQrItems.length > 0) {
        hasWebsites = true;
        websitesLastmod = websitesLastmod || rowMod;
      }
      continue;
    }

    if (rowId.endsWith('_socials') || pageType === 'socials_hub') {
      if (Array.isArray(parsed.socialsQrItems) && parsed.socialsQrItems.length > 0) {
        hasSocials = true;
        socialsLastmod = socialsLastmod || rowMod;
      }
      continue;
    }

    if (rowId.endsWith('_events') || pageType === 'events_hub' || pageType === 'event') {
      const items = Array.isArray(parsed.eventsQrItems) ? parsed.eventsQrItems : [];
      if (items.length > 0) {
        eventsLastmod = eventsLastmod || rowMod;
        for (const evt of items) {
          if (evt?.id) eventMap.set(String(evt.id), rowMod);
        }
      } else if (pageType === 'event' && parsed.id) {
        eventsLastmod = eventsLastmod || rowMod;
        eventMap.set(String(parsed.id), rowMod);
      }
      continue;
    }

    if (rowId.endsWith('_rooms') || pageType === 'rooms_hub' || pageType === 'room') {
      const items = Array.isArray(parsed.roomsQrItems) ? parsed.roomsQrItems : [];
      if (items.length > 0) {
        hasOrders = true;
        roomsLastmod = roomsLastmod || rowMod;
        for (const rm of items) {
          if (rm?.id) roomMap.set(String(rm.id), rowMod);
        }
      } else if (pageType === 'room' && parsed.id) {
        hasOrders = true;
        roomsLastmod = roomsLastmod || rowMod;
        roomMap.set(String(parsed.id), rowMod);
      }
      continue;
    }

    if (real) {
      hasBizHub = true;
      bizLastmod = bizLastmod || rowMod;
      if (Array.isArray(parsed.menuImages) && parsed.menuImages.length > 0) {
        hasMenuImages = true;
      }
      if (Array.isArray(parsed.menuItems) && parsed.menuItems.length > 0) {
        hasOrders = true;
        ordersLastmod = ordersLastmod || rowMod;
      }
    }
  }

  const urls: SitemapUrlEntry[] = [];
  if (
    !hiddenSet.has('hub') &&
    (hasBizHub || hasStock || hasOrders || eventMap.size > 0 || roomMap.size > 0 || hasWebsites || hasSocials)
  ) {
    urls.push({ loc: `${base}/`, lastmod: bizLastmod, changefreq: 'daily', priority: '1.0' });
  }
  if (hasStock && !hiddenSet.has('stock')) {
    urls.push({ loc: `${base}/stock`, lastmod: stockLastmod || bizLastmod, changefreq: 'daily', priority: '0.9' });
  }
  if (hasOrders && !hiddenSet.has('orders')) {
    urls.push({ loc: `${base}/orders`, lastmod: ordersLastmod || bizLastmod, changefreq: 'daily', priority: '0.8' });
  }
  // Keep /menu-images out of public sitemaps so menu prices/items stay QR/link-only
  if (eventMap.size > 0 && !hiddenSet.has('events')) {
    urls.push({ loc: `${base}/events`, lastmod: eventsLastmod || bizLastmod, changefreq: 'daily', priority: '0.8' });
    for (const [evtId, evtMod] of Array.from(eventMap.entries()).slice(0, 200)) {
      urls.push({
        loc: `${base}/events/${encodeURIComponent(evtId)}`,
        lastmod: evtMod || eventsLastmod,
        changefreq: 'weekly',
        priority: '0.7',
      });
    }
  }
  if (roomMap.size > 0 && !hiddenSet.has('rooms')) {
    urls.push({ loc: `${base}/rooms`, lastmod: roomsLastmod || bizLastmod, changefreq: 'weekly', priority: '0.8' });
    for (const [roomId, roomMod] of Array.from(roomMap.entries()).slice(0, 200)) {
      urls.push({
        loc: `${base}/rooms/${encodeURIComponent(roomId)}`,
        lastmod: roomMod || roomsLastmod,
        changefreq: 'weekly',
        priority: '0.7',
      });
    }
  }
  if (hasWebsites && !hiddenSet.has('websites')) {
    urls.push({ loc: `${base}/websites`, lastmod: websitesLastmod || bizLastmod, changefreq: 'weekly', priority: '0.6' });
  }
  if (hasSocials && !hiddenSet.has('socials')) {
    urls.push({ loc: `${base}/socials`, lastmod: socialsLastmod || bizLastmod, changefreq: 'weekly', priority: '0.6' });
  }
  return urls;
}

async function renderPublicStoresDirectoryHtml(db: any, rootOrigin: string): Promise<string> {
  const entries: Array<{ subdomain: string; name: string; description: string; address: string; updatedAt: string | null }> = [];
  if (db) {
    try {
      await ensureD1Tables(db);
      const rowsRes: any = await db
        .prepare(
          `SELECT bd.subdomain, bd.updated_at AS domain_updated_at,
                  bp.name AS biz_name, bp.description AS biz_desc, bp.address AS biz_addr, bp.updated_at AS biz_updated_at,
                  u.id AS user_row_id, u.email AS user_row_email, u.subscription_status, u.subscription_tier,
                  u.subscription_expires_at, u.trial_started_at, u.created_at, u.grace_purged_at
           FROM business_domains bd
           LEFT JOIN business_profile bp ON LOWER(bp.user_email) = LOWER(bd.user_email)
           LEFT JOIN users u ON LOWER(u.email) = LOWER(bd.user_email)
           WHERE bd.is_primary = 1
           ORDER BY COALESCE(bp.updated_at, bd.updated_at) DESC
           LIMIT 500`
        )
        .all()
        .catch(() => null);

      for (const r of (rowsRes?.results || []) as any[]) {
        const sub = sanitizeSubdomainSlug(r?.subdomain);
        if (!sub) continue;
        if (r?.user_row_id && !isSubdomainUserIndexable(r)) continue;
        const bizName = String(r?.biz_name || '').trim() || sub;
        entries.push({
          subdomain: sub,
          name: bizName,
          description: String(r?.biz_desc || '').trim().slice(0, 180),
          address: String(r?.biz_addr || '').trim().slice(0, 120),
          updatedAt: toSitemapLastmod(r?.biz_updated_at || r?.domain_updated_at),
        });
      }
    } catch {}
  }

  const directoryJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Briivu Business Directory – Live Storefronts & Menus',
    url: `${rootOrigin}/stores`,
    description: 'Explore verified businesses, online stores, digital menus, and event pages powered by Briivu.',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: entries.length,
      itemListElement: entries.slice(0, 100).map((e, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: e.name,
        url: `${buildSubdomainOrigin(e.subdomain)}/`,
      })),
    },
  };

  const cardsHtml =
    entries.length > 0
      ? entries
          .map((e) => {
            const href = `${buildSubdomainOrigin(e.subdomain)}/`;
            const subLabel = `${e.subdomain}.${BRIIVU_ROOT_DOMAIN}`;
            return `<article style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:6px;">
              <h2 style="font-size:16px;font-weight:700;margin:0;color:#0f172a;"><a href="${escapeHtmlText(href)}" style="color:#059669;text-decoration:none;">${escapeHtmlText(e.name)}</a></h2>
              <div style="font-size:12px;font-family:ui-monospace,monospace;color:#475569;">${escapeHtmlText(subLabel)}</div>
              ${e.description ? `<p style="font-size:13px;color:#334155;margin:4px 0 0;line-height:1.45;">${escapeHtmlText(e.description)}</p>` : ''}
              ${e.address ? `<div style="font-size:12px;color:#64748b;">${escapeHtmlText(e.address)}</div>` : ''}
              <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:10px;font-size:12px;">
                <a href="${escapeHtmlText(href)}" style="color:#059669;font-weight:600;text-decoration:none;">Visit Storefront</a>
                <a href="${escapeHtmlText(`${buildSubdomainOrigin(e.subdomain)}/stock`)}" style="color:#0284c7;text-decoration:none;">Online Shop</a>
                <a href="${escapeHtmlText(`${buildSubdomainOrigin(e.subdomain)}/orders`)}" style="color:#0284c7;text-decoration:none;">Order Online</a>
              </div>
            </article>`;
          })
          .join('\n')
      : `<p style="color:#64748b;font-size:14px;">No public storefronts are listed yet. Create your business storefront on <a href="${escapeHtmlText(rootOrigin)}">Briivu</a>.</p>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Briivu Business Directory – Live Storefronts & Online Menus</title>
  <meta name="description" content="Discover live business storefronts, digital menus, online stock shops, and event pages powered by Briivu." />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtmlText(`${rootOrigin}/stores`)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Briivu" />
  <meta property="og:url" content="${escapeHtmlText(`${rootOrigin}/stores`)}" />
  <meta property="og:title" content="Briivu Business Directory – Live Storefronts & Online Menus" />
  <meta property="og:description" content="Discover live business storefronts, digital menus, online stock shops, and event pages powered by Briivu." />
  <meta property="og:image" content="${escapeHtmlText(`${rootOrigin}/icon-512.png`)}" />
  <script type="application/ld+json">${safeScriptJson(directoryJsonLd)}</script>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:32px 16px;">
  <main style="max-width:980px;margin:0 auto;">
    <header style="margin-bottom:24px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
      <div>
        <h1 style="font-size:24px;font-weight:800;margin:0 0 6px;">Briivu Business Storefronts Directory</h1>
        <p style="font-size:14px;color:#475569;margin:0;">Live storefronts, QR menus, stock catalogs, and online order pages hosted on Briivu.</p>
      </div>
      <a href="${escapeHtmlText(rootOrigin)}" style="background:#059669;color:#fff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 16px;border-radius:10px;">Open Briivu App</a>
    </header>
    <section style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px;">
      ${cardsHtml}
    </section>
    <footer style="margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;display:flex;gap:14px;flex-wrap:wrap;">
      <a href="${escapeHtmlText(rootOrigin)}" style="color:#475569;">Briivu Home</a>
      <a href="${escapeHtmlText(`${rootOrigin}/privacypolicy`)}" style="color:#475569;">Privacy Policy</a>
      <a href="${escapeHtmlText(`${rootOrigin}/termsofuse`)}" style="color:#475569;">Terms of Use</a>
      <a href="${escapeHtmlText(`${rootOrigin}/sitemap.xml`)}" style="color:#475569;">Sitemap</a>
    </footer>
  </main>
</body>
</html>`;
}

function injectSeoMetadataIntoHtml(
  html: string,
  seo: {
    title?: string;
    description?: string;
    canonicalUrl?: string;
    ogImage?: string;
    robots?: string;
    jsonLd?: Record<string, any>;
    noscriptHtml?: string;
  }
): string {
  let out = html;
  const upsertTag = (pattern: RegExp, replacement: string) => {
    if (pattern.test(out)) {
      out = out.replace(pattern, replacement);
    } else if (out.includes('</head>')) {
      out = out.replace('</head>', `    ${replacement}\n  </head>`);
    }
  };

  if (seo.title) {
    const safeTitle = escapeHtmlText(seo.title);
    out = out.replace(/<title>.*?<\/title>/i, `<title>${safeTitle}</title>`);
    upsertTag(/<meta property="og:title" content=".*?"\s*\/>/i, `<meta property="og:title" content="${safeTitle}" />`);
    upsertTag(/<meta name="twitter:title" content=".*?"\s*\/>/i, `<meta name="twitter:title" content="${safeTitle}" />`);
  }
  if (seo.description) {
    const cleanDesc = String(seo.description).replace(/\s+/g, ' ').trim().slice(0, 160);
    const safeDesc = escapeHtmlText(cleanDesc);
    upsertTag(/<meta name="description" content=".*?"\s*\/>/i, `<meta name="description" content="${safeDesc}" />`);
    upsertTag(/<meta property="og:description" content=".*?"\s*\/>/i, `<meta property="og:description" content="${safeDesc}" />`);
    upsertTag(/<meta name="twitter:description" content=".*?"\s*\/>/i, `<meta name="twitter:description" content="${safeDesc}" />`);
  }
  if (seo.canonicalUrl) {
    const safeUrl = escapeHtmlText(seo.canonicalUrl);
    upsertTag(/<link rel="canonical" href=".*?"\s*\/>/i, `<link rel="canonical" href="${safeUrl}" />`);
    upsertTag(/<meta property="og:url" content=".*?"\s*\/>/i, `<meta property="og:url" content="${safeUrl}" />`);
  }
  if (seo.ogImage) {
    const safeImg = escapeHtmlText(seo.ogImage);
    upsertTag(/<meta property="og:image" content=".*?"\s*\/>/i, `<meta property="og:image" content="${safeImg}" />`);
    upsertTag(/<meta name="twitter:image" content=".*?"\s*\/>/i, `<meta name="twitter:image" content="${safeImg}" />`);
  }
  if (seo.robots) {
    const safeRobots = escapeHtmlText(seo.robots);
    upsertTag(/<meta name="robots" content=".*?"\s*\/>/i, `<meta name="robots" content="${safeRobots}" />`);
    upsertTag(/<meta name="googlebot" content=".*?"\s*\/>/i, `<meta name="googlebot" content="${safeRobots}" />`);
  }
  if (seo.jsonLd) {
    const ldScript = `<script id="__SEO_JSON_LD__" type="application/ld+json">${safeScriptJson(seo.jsonLd)}</script>`;
    if (/<script id="__SEO_JSON_LD__"[^>]*>[\s\S]*?<\/script>/i.test(out)) {
      out = out.replace(/<script id="__SEO_JSON_LD__"[^>]*>[\s\S]*?<\/script>/i, ldScript);
    } else if (out.includes('</head>')) {
      out = out.replace('</head>', `    ${ldScript}\n  </head>`);
    }
  }
  if (seo.noscriptHtml) {
    out = out.replace(
      /<noscript>[\s\S]*?(?:<!--\/#noscript-seo-->|<\/noscript>)/i,
      `<noscript>${seo.noscriptHtml}</noscript><!--/#noscript-seo-->`
    );
  }
  return out;
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil?: (promise: Promise<any>) => void }): Promise<Response> {
    const url = new URL(request.url);
    const hostSubdomain = extractBusinessSubdomainFromHostname(url.hostname);
    const googleWebClientId =
      (env.GOOGLE_WEB_CLIENT_ID || '').trim().replace(/^['"]|['"]$/g, '') ||
      DEFAULT_GOOGLE_WEB_CLIENT_ID;

    // 1. Handle CORS Preflight OPTIONS requests
    if (request.method === 'OPTIONS') {
      const reqHeaders = request.headers.get('Access-Control-Request-Headers');
      const reqOrigin = request.headers.get('Origin') || '';
      const isIntPath =
        url.pathname.startsWith('/api/integrations/') ||
        url.pathname.startsWith('/api/afp/') ||
        url.pathname.startsWith('/api/pesapal/');
      const allowedIntOrigin = isIntPath && reqOrigin && /^https:\/\/(briivu\.com|www\.briivu\.com|brivu\.shapesmm\.com|www\.brivu\.shapesmm\.com|brivu\.shapesmm7\.workers\.dev|ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i.test(reqOrigin)
        ? reqOrigin
        : isIntPath && reqOrigin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin)
        ? reqOrigin
        : isIntPath && env.APP_URL && reqOrigin === String(env.APP_URL).replace(/\/+$/, '')
        ? reqOrigin
        : '';
      return new Response(null, {
        status: 204,
        headers: {
          ...CORS_HEADERS,
          ...(allowedIntOrigin
            ? {
                'Access-Control-Allow-Origin': allowedIntOrigin,
                'Access-Control-Allow-Credentials': 'true',
                Vary: 'Origin',
              }
            : {}),
          ...(reqHeaders ? { 'Access-Control-Allow-Headers': reqHeaders } : {}),
        },
      });
    }

    // 1b. Subdomain API isolation: business subdomains only serve public customer/QR/catalog/order/file endpoints.
    // All merchant logins, sync, integrations, and domain settings remain strictly on https://briivu.com.
    if (hostSubdomain && url.pathname.startsWith('/api/')) {
      const p = url.pathname;
      const isPublicSubdomainApi =
        p === '/api/health' ||
        (p.startsWith('/api/qr/') && request.method === 'GET') ||
        p.startsWith('/api/public/qr-catalog/') ||
        p === '/api/public/customer-orders' ||
        p.startsWith('/api/public/customer-orders/') ||
        (p.startsWith('/api/files/') && (request.method === 'GET' || request.method === 'HEAD'));
      if (!isPublicSubdomainApi) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: `Merchant login and account APIs are only available on https://${BRIIVU_ROOT_DOMAIN}.`,
          }),
          { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 1c. Digital Asset Links for Android Credential Sharing & App Links verification
    if (
      url.pathname === '/.well-known/assetlinks.json' ||
      url.pathname === '/.well-known/assetlinks'
    ) {
      return new Response(JSON.stringify(ASSET_LINKS_DATA, null, 2), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    // 2. Health check endpoint (/api/health)
    if (url.pathname === '/api/health') {
      const bucket = getR2Bucket(env);
      const db = getD1Database(env);
      const d1Bound = Boolean(db);
      const r2Bound = Boolean(bucket);
      return new Response(
        JSON.stringify({
          ok: true,
          status: 'connected',
          d1Bound,
          r2Bound,
          googleAuthConfigured: Boolean(googleWebClientId),
          authProvider: 'brivu-google',
          timestamp: new Date().toISOString(),
        }),
        {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    // 2. Public AT Protocol OAuth client metadata & public JWKS (no auth required)
    if (
      request.method === 'GET' &&
      (url.pathname === ATPROTO_CLIENT_METADATA_PATH ||
        url.pathname === `${ATPROTO_CLIENT_METADATA_PATH}/` ||
        url.pathname === ATPROTO_JWKS_PATH ||
        url.pathname === `${ATPROTO_JWKS_PATH}/`)
    ) {
      const atprotoRes = await handleAtprotoPublicMetadataRoutes(url, getD1Database(env), env.APP_URL || url.origin);
      if (atprotoRes) return atprotoRes;
    }

    // 2.0 Dynamic Google AFP Transparent /ads.txt (publishes seller lines only after Google approval)
    if (request.method === 'GET' && url.pathname === '/ads.txt') {
      return await handleAfpAdsTxt(request, env, getD1Database(env));
    }

    // 2.0b Public robots.txt, sitemaps (root sitemapindex + per-subdomain urlset), and /stores directory
    if (request.method === 'GET' && url.pathname === '/robots.txt') {
      const db = getD1Database(env);
      if (hostSubdomain) {
        const subInfo = db ? await resolveUserBySubdomain(db, hostSubdomain) : null;
        if (!subInfo) {
          return new Response('User-agent: *\nDisallow: /\n', {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'public, max-age=300',
            },
          });
        }
        const targetSlug = subInfo.primarySubdomain || hostSubdomain;
        const subOrigin = buildSubdomainOrigin(targetSlug);
        const hiddenPages = db ? await getHiddenSearchPages(db, subInfo.userEmail) : [];
        const hiddenSet = new Set(hiddenPages);
        const dynamicDisallows: string[] = [];
        if (hiddenSet.has('hub')) {
          dynamicDisallows.push('Disallow: /$', 'Disallow: /page/', 'Disallow: /staff');
        }
        if (hiddenSet.has('events')) dynamicDisallows.push('Disallow: /events');
        if (hiddenSet.has('orders')) dynamicDisallows.push('Disallow: /orders');
        if (hiddenSet.has('stock')) dynamicDisallows.push('Disallow: /stock');
        if (hiddenSet.has('rooms')) dynamicDisallows.push('Disallow: /rooms');
        if (hiddenSet.has('websites')) dynamicDisallows.push('Disallow: /websites');
        if (hiddenSet.has('socials')) dynamicDisallows.push('Disallow: /socials');
        const body = [
          'User-agent: *',
          'Allow: /',
          'Disallow: /api/',
          'Disallow: /menu-images',
          'Disallow: /menu',
          ...dynamicDisallows,
          '',
          'User-agent: Googlebot',
          'Allow: /',
          'Disallow: /api/',
          'Disallow: /menu-images',
          'Disallow: /menu',
          ...dynamicDisallows,
          '',
          `Sitemap: ${subOrigin}/sitemap.xml`,
          '',
        ].join('\n');
        return new Response(body, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
          },
        });
      }

      const origin =
        /^https:\/\/(briivu\.com|www\.briivu\.com)$/i.test(url.origin)
          ? `https://${BRIIVU_ROOT_DOMAIN}`
          : url.origin;
      const body = [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /auth/',
        'Disallow: /callback',
        '',
        'User-agent: Googlebot',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /auth/',
        'Disallow: /callback',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n');
      return new Response(body, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (request.method === 'GET' && url.pathname === '/sitemap-app.xml' && !hostSubdomain) {
      const origin =
        /^https:\/\/(briivu\.com|www\.briivu\.com)$/i.test(url.origin)
          ? `https://${BRIIVU_ROOT_DOMAIN}`
          : url.origin;
      const urls = [
        { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
        { loc: `${origin}/stores`, changefreq: 'daily', priority: '0.9' },
        { loc: `${origin}/privacypolicy`, changefreq: 'monthly', priority: '0.5' },
        { loc: `${origin}/termsofuse`, changefreq: 'monthly', priority: '0.5' },
      ];
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(
          (u) =>
            `  <url>\n    <loc>${escapeXmlText(u.loc)}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
        ),
        '</urlset>',
      ].join('\n');
      return new Response(xml, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (request.method === 'GET' && url.pathname === '/sitemap.xml') {
      const db = getD1Database(env);
      if (hostSubdomain) {
        const subInfo = db ? await resolveUserBySubdomain(db, hostSubdomain) : null;
        if (!subInfo) {
          return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>', {
            status: 404,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/xml; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          });
        }
        if (!subInfo.isPrimary && subInfo.primarySubdomain && subInfo.primarySubdomain !== hostSubdomain) {
          return Response.redirect(`${buildSubdomainOrigin(subInfo.primarySubdomain)}/sitemap.xml`, 301);
        }
        const entries = await buildSubdomainSitemapUrls(db, subInfo.userEmail, hostSubdomain);
        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...entries.map((u) =>
            [
              '  <url>',
              `    <loc>${escapeXmlText(u.loc)}</loc>`,
              u.lastmod ? `    <lastmod>${escapeXmlText(u.lastmod)}</lastmod>` : null,
              `    <changefreq>${u.changefreq}</changefreq>`,
              `    <priority>${u.priority}</priority>`,
              '  </url>',
            ]
              .filter(Boolean)
              .join('\n')
          ),
          '</urlset>',
        ].join('\n');
        return new Response(xml, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=1800',
          },
        });
      }

      const origin =
        /^https:\/\/(briivu\.com|www\.briivu\.com)$/i.test(url.origin)
          ? `https://${BRIIVU_ROOT_DOMAIN}`
          : url.origin;
      const sitemapRefs: Array<{ loc: string; lastmod?: string | null }> = [
        { loc: `${origin}/sitemap-app.xml`, lastmod: new Date().toISOString().split('T')[0] },
      ];
      if (db) {
        try {
          await ensureD1Tables(db);
          const rowsRes: any = await db
            .prepare(
              `SELECT bd.subdomain, bd.updated_at AS domain_updated_at,
                      u.id AS user_row_id, u.email AS user_row_email, u.subscription_status, u.subscription_tier,
                      u.subscription_expires_at, u.trial_started_at, u.created_at, u.grace_purged_at
               FROM business_domains bd
               LEFT JOIN users u ON LOWER(u.email) = LOWER(bd.user_email)
               WHERE bd.is_primary = 1
               ORDER BY bd.updated_at DESC
               LIMIT 2500`
            )
            .all()
            .catch(() => null);
          for (const r of (rowsRes?.results || []) as any[]) {
            const sub = sanitizeSubdomainSlug(r?.subdomain);
            if (!sub) continue;
            if (r?.user_row_id && !isSubdomainUserIndexable(r)) continue;
            sitemapRefs.push({
              loc: `${buildSubdomainOrigin(sub)}/sitemap.xml`,
              lastmod: toSitemapLastmod(r?.domain_updated_at),
            });
          }
        } catch {}
      }
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...sitemapRefs.map((s) =>
          [
            '  <sitemap>',
            `    <loc>${escapeXmlText(s.loc)}</loc>`,
            s.lastmod ? `    <lastmod>${escapeXmlText(s.lastmod)}</lastmod>` : null,
            '  </sitemap>',
          ]
            .filter(Boolean)
            .join('\n')
        ),
        '</sitemapindex>',
      ].join('\n');
      return new Response(xml, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=1800',
        },
      });
    }

    if (request.method === 'GET' && !hostSubdomain && (url.pathname === '/stores' || url.pathname === '/stores/')) {
      const origin =
        /^https:\/\/(briivu\.com|www\.briivu\.com)$/i.test(url.origin)
          ? `https://${BRIIVU_ROOT_DOMAIN}`
          : url.origin;
      const html = await renderPublicStoresDirectoryHtml(getD1Database(env), origin);
      return new Response(html, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=900',
        },
      });
    }

    // 2.1 Google AdSense for Platforms (AFP Transparent) API routes (/api/afp/*)
    if (url.pathname.startsWith('/api/afp/')) {
      const db = getD1Database(env);
      const reqOrigin = request.headers.get('Origin') || '';
      const allowedAfpOrigin =
        reqOrigin &&
        (/^https:\/\/(briivu\.com|www\.briivu\.com|brivu\.shapesmm\.com|www\.brivu\.shapesmm\.com|brivu\.shapesmm7\.workers\.dev|ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i.test(reqOrigin) ||
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin) ||
          (env.APP_URL && reqOrigin === String(env.APP_URL).replace(/\/+$/, '')))
          ? reqOrigin
          : '';
      const afpCorsHeaders: Record<string, string> = allowedAfpOrigin
        ? {
            'Access-Control-Allow-Origin': allowedAfpOrigin,
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Brivu-Session, X-User-Email, X-Admin-Secret',
            Vary: 'Origin',
          }
        : {
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Brivu-Session, X-User-Email, X-Admin-Secret',
          };
      const afpRes = await handleAfpRoutes({
        request,
        url,
        env,
        db,
        ctx,
        corsHeaders: afpCorsHeaders,
        resolveAuthenticatedSession,
        isAdminLifetimeEmail,
        verifyAdminSecretRequest,
      });
      if (afpRes) return afpRes;
    }

    // 2.2 Pesapal Web Subscription API routes (/api/pesapal/*)
    if (url.pathname.startsWith('/api/pesapal/')) {
      const db = getD1Database(env);
      const reqOrigin = request.headers.get('Origin') || '';
      const allowedPesapalOrigin =
        reqOrigin &&
        (/^https:\/\/(briivu\.com|www\.briivu\.com|brivu\.shapesmm\.com|www\.brivu\.shapesmm\.com|brivu\.shapesmm7\.workers\.dev|ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i.test(reqOrigin) ||
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin) ||
          (env.APP_URL && reqOrigin === String(env.APP_URL).replace(/\/+$/, '')))
          ? reqOrigin
          : '';
      const pesapalCorsHeaders: Record<string, string> = allowedPesapalOrigin
        ? {
            'Access-Control-Allow-Origin': allowedPesapalOrigin,
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Brivu-Session, X-User-Email, X-User-Id',
            Vary: 'Origin',
          }
        : {
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Brivu-Session, X-User-Email, X-User-Id',
          };
      const pesapalRes = await handlePesapalRoutes({
        request,
        url,
        env,
        db,
        ctx,
        corsHeaders: pesapalCorsHeaders,
        executeD1Batch,
        resolveAuthenticatedSession,
        computeUserTrialState,
        invalidateCachePattern,
      });
      if (pesapalRes) return pesapalRes;
    }

    // 2a. Integrations routes (/api/integrations/*, /callback, and /auth/social/callback)
    if (
      url.pathname.startsWith('/api/integrations/') ||
      url.pathname === '/callback' ||
      url.pathname === '/callback/' ||
      url.pathname === '/auth/social/callback' ||
      url.pathname === '/auth/social/callback/'
    ) {
      const db = getD1Database(env);
      const reqOrigin = request.headers.get('Origin') || '';
      const allowedIntOrigin =
        reqOrigin &&
        (/^https:\/\/(briivu\.com|www\.briivu\.com|brivu\.shapesmm\.com|www\.brivu\.shapesmm\.com|brivu\.shapesmm7\.workers\.dev|ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i.test(reqOrigin) ||
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin) ||
          (env.APP_URL && reqOrigin === String(env.APP_URL).replace(/\/+$/, '')))
          ? reqOrigin
          : '';
      const intCorsHeaders: Record<string, string> = allowedIntOrigin
        ? {
            ...CORS_HEADERS,
            'Access-Control-Allow-Origin': allowedIntOrigin,
            'Access-Control-Allow-Credentials': 'true',
            Vary: 'Origin',
          }
        : CORS_HEADERS;
      const intRes = await handleIntegrationsRoutes({
        request,
        url,
        env,
        db,
        bucket: getR2Bucket(env),
        ctx,
        corsHeaders: intCorsHeaders,
        executeD1Batch,
        verifySessionIfHeaderPresent,
        resolveStorageOwnerEmail,
        generateSecureToken,
      });
      if (intRes) return intRes;
    }

    // 2b. Live USD Exchange Rates proxy (/api/exchange-rates)
    if (url.pathname === '/api/exchange-rates' && request.method === 'GET') {
      try {
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const cacheKey = 'live_usd_exchange_rates_v2';
        if (!forceRefresh) {
          const cached = getCachedQuery(cacheKey);
          if (cached) {
            return new Response(JSON.stringify({ ok: true, cached: true, ...cached }), {
              status: 200,
              headers: {
                ...CORS_HEADERS,
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
              },
            });
          }
        }

        const normalizeRateMap = (raw: Record<string, unknown>): Record<string, number> => {
          const out: Record<string, number> = { USD: 1 };
          for (const [k, v] of Object.entries(raw)) {
            const num = Number(v);
            if (/^[a-zA-Z]{2,5}$/.test(k) && Number.isFinite(num) && num > 0) {
              out[k.toUpperCase()] = num;
            }
          }
          out.USD = 1;
          return out;
        };

        let resultPayload: {
          base: 'USD';
          rates: Record<string, number>;
          updatedAt: number;
          source: 'live';
          provider: string;
        } | null = null;

        // Provider 1 & 2: frequently updated market rates (currency-api mirrors)
        const currencyApiMirrors = [
          {
            url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.json',
            provider: 'currency-api-pages',
          },
          {
            url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
            provider: 'currency-api-cdn',
          },
        ];

        for (const mirror of currencyApiMirrors) {
          try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 5000);
            try {
              const res = await fetch(mirror.url, {
                signal: ctrl.signal,
                headers: { Accept: 'application/json' },
              });
              if (res.ok) {
                const json: any = await res.json();
                if (json && json.usd && typeof json.usd === 'object') {
                  const rates = normalizeRateMap(json.usd);
                  if (Object.keys(rates).length > 10) {
                    resultPayload = {
                      base: 'USD',
                      rates,
                      updatedAt: Date.now(),
                      source: 'live',
                      provider: mirror.provider,
                    };
                    break;
                  }
                }
              }
            } finally {
              clearTimeout(t);
            }
          } catch {}
        }

        // Provider 3: open.er-api.com fallback
        if (!resultPayload) {
          try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 5000);
            try {
              const res = await fetch('https://open.er-api.com/v6/latest/USD', {
                signal: ctrl.signal,
                headers: { Accept: 'application/json' },
              });
              if (res.ok) {
                const json: any = await res.json();
                if (json && json.result === 'success' && json.rates && typeof json.rates === 'object') {
                  const rates = normalizeRateMap(json.rates);
                  if (Object.keys(rates).length > 10) {
                    resultPayload = {
                      base: 'USD',
                      rates,
                      updatedAt: Date.now(),
                      source: 'live',
                      provider: 'open.er-api.com',
                    };
                  }
                }
              }
            } finally {
              clearTimeout(t);
            }
          } catch {}
        }

        if (!resultPayload) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Live exchange rate providers unavailable.' }),
            {
              status: 503,
              headers: {
                ...CORS_HEADERS,
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
              },
            }
          );
        }

        setCachedQuery(cacheKey, resultPayload, 300);
        return new Response(JSON.stringify({ ok: true, ...resultPayload }), {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
          },
        });
      } catch {
        return new Response(
          JSON.stringify({ ok: false, error: 'Failed to load live exchange rates.' }),
          {
            status: 500,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          }
        );
      }
    }

    // Optimized D1 Products API GET (/api/products)
    if (url.pathname === '/api/products' && request.method === 'GET') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(JSON.stringify({ ok: true, results: [] }), { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
        }
        await ensureD1Tables(db);
        const rawRequested = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          url.searchParams.get('shop_id') ||
          url.searchParams.get('email') ||
          ''
        ).toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, rawRequested);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const shopId = resolveStorageOwnerEmail(sessionCheck.session, rawRequested) || 'default_shop';

        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
        let limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10)));
        const offset = (page - 1) * limit;
        const cacheKey = `products_${shopId}_p${page}_l${limit}`;

        const cached = getCachedQuery(cacheKey);
        if (cached) {
          return new Response(JSON.stringify({ ok: true, cached: true, ...cached }), { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
        }

        const stmt = db.prepare(`
          SELECT id, shop_id, name, barcode, category, selling_price, cost_price, stock_quantity, image, updated_at
          FROM products
          WHERE LOWER(shop_id) = ?
          ORDER BY updated_at DESC
          LIMIT ? OFFSET ?
        `).bind(shopId, limit, offset);

        const res = await executeMeasuredQuery(stmt, 'GET_PRODUCTS');
        const results = res.results || [];
        const payload = { results, meta: res.meta || {} };
        setCachedQuery(cacheKey, payload, 60);

        return new Response(JSON.stringify({ ok: true, ...payload }), { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
      }
    }

    // Optimized D1 Products API POST (/api/products)
    if (url.pathname === '/api/products' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(JSON.stringify({ ok: false, error: 'Database not bound' }), { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
        }
        await ensureD1Tables(db);
        const body: any = await request.json().catch(() => ({}));
        const rawRequested = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          body?.shopId ||
          body?.userEmail ||
          ''
        ).toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, rawRequested);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const shopId = resolveStorageOwnerEmail(sessionCheck.session, rawRequested) || 'default_shop';

        const id = body.id || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const name = body.name || 'Unnamed Product';
        const barcode = body.barcode || null;
        const category = body.category || 'General';
        const sellingPrice = Number(body.sellingPrice || body.price || 0);
        const costPrice = Number(body.costPrice || 0);
        const stockQuantity = Number(body.stockQuantity || body.stock || 0);
        const image = typeof body.image === 'string' && body.image.trim().startsWith('data:') ? null : (body.image || null);
        const updatedAt = new Date().toISOString();

        const stmt = db.prepare(`
          INSERT INTO products (id, shop_id, name, barcode, category, selling_price, cost_price, stock_quantity, image, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            barcode = excluded.barcode,
            category = excluded.category,
            selling_price = excluded.selling_price,
            cost_price = excluded.cost_price,
            stock_quantity = excluded.stock_quantity,
            image = excluded.image,
            updated_at = excluded.updated_at
        `).bind(id, shopId, name, barcode, category, sellingPrice, costPrice, stockQuantity, image, updatedAt);

        await executeMeasuredQuery(stmt, 'UPSERT_PRODUCT');
        invalidateCachePattern(`products_${shopId}`);

        return new Response(JSON.stringify({ ok: true, success: true, id }), { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
      }
    }

    // D1 Products DELETE (/api/products/:id) - permanent D1 + R2 image + backup tombstone deletion
    if (url.pathname.startsWith('/api/products/') && request.method === 'DELETE') {
      try {
        const db = getD1Database(env);
        const bucket = getR2Bucket(env);
        const productId = decodeURIComponent(url.pathname.replace('/api/products/', '')).trim();
        const rawRequested = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          url.searchParams.get('shop_id') ||
          url.searchParams.get('email') ||
          ''
        ).toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, rawRequested);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const shopId = resolveStorageOwnerEmail(sessionCheck.session, rawRequested);
        if (!shopId || !shopId.includes('@')) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Authentication required to delete products.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        if (db && sessionCheck.session?.isAssignedAdmin && sessionCheck.session.businessOwnerEmail) {
          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            sessionCheck.session.businessOwnerEmail,
            sessionCheck.session.userEmail,
            sessionCheck.session.workerId
          );
          if (!adminRes.found || adminRes.deactivated || !adminRes.permissions?.delete) {
            return new Response(
              JSON.stringify({ ok: false, error: 'Permission denied: admin Delete permission is required to delete products.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        } else if (db && sessionCheck.session?.isWorkerSession && sessionCheck.session.workerId) {
          const staffRow: any = await db
            .prepare('SELECT * FROM staff_directory WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
            .bind(sessionCheck.session.workerId, shopId)
            .first()
            .catch(() => null);
          const worker = staffRow ? parseWorkerRow(staffRow) : null;
          if (!worker || worker.isActive === false || !worker.orderPermissions?.deleteStock) {
            return new Response(
              JSON.stringify({ ok: false, error: 'Permission denied: deleteStock permission required.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        }
        if (db && productId) {
          await ensureD1Tables(db);
          const existingRow: any = await db
            .prepare('SELECT id, image FROM products WHERE LOWER(id) = ? AND LOWER(shop_id) = ? LIMIT 1')
            .bind(productId.toLowerCase(), shopId)
            .first()
            .catch(() => null);
          if (existingRow?.image && typeof existingRow.image === 'string' && existingRow.image.includes('/api/files/')) {
            const rawKey = extractR2KeyFromFileUrl(existingRow.image);
            if (rawKey) {
              const variants = expandR2KeyVariants(rawKey);
              for (const k of variants) {
                if (bucket) await bucket.delete(k).catch(() => {});
              }
              if (variants.length > 0) {
                const k0 = variants[0];
                const k1 = variants[1] || k0;
                const k2 = variants[2] || k0;
                await db.prepare('DELETE FROM files WHERE id IN (?, ?, ?) OR r2_key IN (?, ?, ?)').bind(k0, k1, k2, k0, k1, k2).run().catch(() => {});
              }
            }
          }
          await db.prepare('DELETE FROM products WHERE LOWER(id) = ? AND LOWER(shop_id) = ?').bind(productId.toLowerCase(), shopId).run();

          try {
            const bRow: any = await db.prepare('SELECT backup_data FROM backups WHERE id = ?').bind(`user_${shopId}`).first();
            if (bRow?.backup_data) {
              const bData = JSON.parse(bRow.backup_data);
              const prevDeleted = Array.isArray(bData.deletedProductIds) ? bData.deletedProductIds : [];
              bData.deletedProductIds = Array.from(new Set([...prevDeleted, productId])).slice(-1000);
              if (Array.isArray(bData.inventoryProducts)) {
                bData.inventoryProducts = bData.inventoryProducts.filter(
                  (p: any) => p && String(p.id || '').trim().toLowerCase() !== productId.toLowerCase()
                );
              }
              await db.prepare('UPDATE backups SET backup_data = ?, updated_at = ? WHERE id = ?')
                .bind(JSON.stringify(bData), new Date().toISOString(), `user_${shopId}`).run();
            }
          } catch {}
          invalidateCachePattern(`products_${shopId}`);
        }
        return new Response(
          JSON.stringify({ ok: true, success: true, id: productId }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Optimized D1 Menu / Hotel Public API GET (/api/m/:hotelId)
    if (url.pathname.startsWith('/api/m/') && request.method === 'GET') {
      try {
        const hotelId = decodeURIComponent(url.pathname.replace('/api/m/', '')).trim();
        const db = getD1Database(env);
        if (!hotelId || !db) {
          return new Response(JSON.stringify({ ok: false, error: 'Not found' }), { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
        }
        await ensureD1Tables(db);
        const cacheKey = `menu_${hotelId}`;
        const cached = getCachedQuery(cacheKey);
        if (cached) {
          return new Response(JSON.stringify({ ok: true, cached: true, ...cached }), { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
        }

        const stmt = db.prepare(`
          SELECT id, hotel_id, title, menu_data, updated_at
          FROM menus
          WHERE hotel_id = ?
          LIMIT 1
        `).bind(hotelId);

        const res = await executeMeasuredQuery(stmt, 'GET_MENU');
        const row = res.results?.[0];
        if (!row) {
          return new Response(JSON.stringify({ ok: false, error: 'Menu not found' }), { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
        }

        const menuData = JSON.parse(row.menu_data || '{}');
        const payload = { menu: menuData, meta: res.meta || {} };
        setCachedQuery(cacheKey, payload, 60);

        return new Response(JSON.stringify({ ok: true, ...payload }), { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
      }
    }

    // 2a. Brivu Native Google Sign-In Configuration (/api/auth/config)
    if (url.pathname === '/api/auth/config' && request.method === 'GET') {
      const db = getD1Database(env);
      const warmTasks: Promise<any>[] = [fetchGoogleJwks(false).catch(() => {})];
      if (db) warmTasks.push(ensureD1Tables(db).catch(() => {}));
      if (ctx?.waitUntil) {
        ctx.waitUntil(Promise.all(warmTasks));
      }
      return new Response(
        JSON.stringify({
          ok: true,
          configured: Boolean(googleWebClientId),
          googleWebClientId,
          androidClientId: '97897075021-nm7g3g62r1hluqo2gc19k95fa32083k7.apps.googleusercontent.com',
          authProvider: 'brivu-google',
          message: googleWebClientId
            ? 'Briivu native Google authentication ready'
            : 'GOOGLE_WEB_CLIENT_ID is not set yet on the Cloudflare Worker.',
        }),
        {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    // 2b. Brivu Independent Google ID Token Verification & Session Issue (/api/auth/google)
    if (url.pathname === '/api/auth/google' && request.method === 'POST') {
      try {
        const body: any = await request.json().catch(() => ({}));
        const idToken = String(body?.idToken || '').trim();
        const db = getD1Database(env);

        if (!googleWebClientId) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              error: 'Google Web Client ID (GOOGLE_WEB_CLIENT_ID) is not configured on the Briivu server. Add the Web application OAuth 2.0 Client ID from Google Cloud Project Briivu (97897075021) to Cloudflare Worker settings.',
            }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (!idToken) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'Google ID token is required.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        let claims: VerifiedGoogleClaims;
        try {
          claims = await verifyGoogleIdToken(idToken, googleWebClientId);
        } catch (verifyErr: any) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              error: verifyErr?.message || 'Google ID token verification failed.',
            }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const baseUser = await upsertVerifiedGoogleUser(db, claims);
        const preferredBizEmail =
          typeof body?.businessEmail === 'string' ? body.businessEmail.toLowerCase().trim() : null;
        const workspaceSetup = await buildAssignedAdminSessionAndUser(
          db,
          baseUser.email,
          baseUser,
          preferredBizEmail
        );
        const user = workspaceSetup.user;
        const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
          db,
          ctx,
          user,
          claims.sub,
          request,
          workspaceSetup.sessionContext
        );

        if (db && user?.email) {
          dispatchBackgroundTask(
            ctx,
            sendBrevoWelcomeOnFirstSignup(env, db, {
              email: user.email,
              name: user.name,
              firstName: user.firstName,
              lastName: user.lastName,
              provider: 'google',
            })
          );
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            user,
            ownerSubscription: workspaceSetup.ownerSubscription || null,
            ownerTrialInfo: workspaceSetup.ownerTrialInfo || null,
            sessionToken: rawSessionToken,
            sessionId,
            expiresAt,
            inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
            storedInCloudflare: Boolean(db),
            message: 'Verified with Google and signed into Briivu.',
          }),
          {
            status: 200,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, success: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c. Brivu Session Validation & Sliding Inactivity Refresh (/api/auth/session)
    if (url.pathname === '/api/auth/session' && request.method === 'GET') {
      try {
        const db = getD1Database(env);
        if (!hasAnySessionCredentialHeader(request)) {
          return new Response(
            JSON.stringify({ ok: false, authenticated: false, expired: false, error: 'Missing Briivu session token.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const rawToken = extractBrivuSessionToken(request);
        if (!rawToken) {
          return new Response(
            JSON.stringify({ ok: false, authenticated: false, expired: true, error: 'Invalid Briivu session token format.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, authenticated: false, error: 'Database not bound.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const session = await resolveAuthenticatedSession(request, db, ctx, { forceTouch: true });
        if (!session) {
          return new Response(
            JSON.stringify({ ok: false, authenticated: false, expired: true, error: 'Your Briivu session has expired. Please sign in again.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (session.isWorkerSession && session.workerId && session.businessOwnerEmail) {
          const [staffRow, bizTypeRow]: any[] = await Promise.all([
            db
              .prepare('SELECT * FROM staff_directory WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
              .bind(session.workerId, session.businessOwnerEmail)
              .first()
              .catch(() => null),
            db
              .prepare('SELECT business_type FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
              .bind(session.businessOwnerEmail)
              .first()
              .catch(() => null),
          ]);
          const worker = staffRow ? parseWorkerRow(staffRow, bizTypeRow?.business_type) : null;
          if (!worker || worker.isActive === false) {
            return new Response(
              JSON.stringify({ ok: false, authenticated: false, error: 'Worker account has been deactivated.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            session.businessOwnerEmail,
            session.userEmail,
            worker.id
          );
          if (session.isAssignedAdmin && (!adminRes.found || adminRes.deactivated || !adminRes.permissions)) {
            return new Response(
              JSON.stringify({ ok: false, authenticated: false, error: 'Your admin access has been deactivated or removed.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          const isPromotedAdmin = Boolean(adminRes.found && !adminRes.deactivated && adminRes.permissions);
          const ownerSub = await buildOwnerSubscriptionPayload(db, session.businessOwnerEmail).catch(() => null);
          const workerUser = {
            id: `worker:${worker.id}`,
            email: session.userEmail,
            name: worker.name,
            emailVerified: true,
            provider: 'worker',
            syncedToCloudflare: true,
            isWorkerSession: true,
            workerId: worker.id,
            businessOwnerEmail: session.businessOwnerEmail,
            workerRole: worker.role || 'Waiter',
            branchId: isPromotedAdmin ? (adminRes.member?.branchId || 'all') : worker.branchId,
            branchName: isPromotedAdmin ? (adminRes.member?.branchName || worker.branchName) : worker.branchName,
            departmentIds: worker.departmentIds || [],
            defaultAttendantId: worker.defaultAttendantId,
            defaultAttendantName: worker.defaultAttendantName,
            isAssignedAdmin: isPromotedAdmin,
            adminMember: isPromotedAdmin ? adminRes.member : undefined,
            adminRole: isPromotedAdmin ? adminRes.role : undefined,
            adminPermissions: isPromotedAdmin ? adminRes.permissions : undefined,
            workerPermissions: isPromotedAdmin ? buildAdminOrderPermissions(adminRes.permissions!) : worker.orderPermissions,
            guestPermissions: worker.guestPermissions,
            allowedPages: isPromotedAdmin ? buildAdminAllowedPages(adminRes.permissions!) : worker.allowedPages,
            qrPermissions: isPromotedAdmin ? buildAdminQrPermissions(adminRes.permissions!) : worker.qrPermissions,
            subscriptionStatus: ownerSub?.ownerSubscription?.status,
            subscriptionTier: ownerSub?.ownerSubscription?.tier,
            subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt,
            trialInfo: ownerSub?.ownerTrialInfo || undefined,
            isActive: true,
          };
          return new Response(
            JSON.stringify({
              ok: true,
              authenticated: true,
              user: workerUser,
              worker,
              ownerSubscription: ownerSub?.ownerSubscription || null,
              ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
              sessionId: session.sessionId,
              expiresAt: session.expiresAt,
              lastSeenAt: session.lastSeenAt,
              inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
          );
        }

        const userRow: any = await db
          .prepare('SELECT * FROM users WHERE id = ? OR LOWER(email) = ? LIMIT 1')
          .bind(session.userId, session.userEmail)
          .first()
          .catch(() => null);

        const baseUser = userRow
          ? mapDbRowToBrivuUser(userRow)
          : {
              id: session.userId,
              googleSub: session.googleSub || undefined,
              email: session.userEmail,
              name: session.userEmail,
              emailVerified: true,
              provider: 'google',
              syncedToCloudflare: true,
            };

        const workspaces = await resolveAdminWorkspacesByEmail(db, session.userEmail);
        const availableAdminWorkspaces = workspaces.map((w) => ({
          businessEmail: w.businessEmail,
          businessName: w.businessName,
          adminName: w.member?.name,
          adminRoleName: w.role?.name || w.member?.adminRoleName,
          permissions: w.permissions,
        }));

        if (session.isAssignedAdmin && session.businessOwnerEmail) {
          const rawAdminMemberId = String(session.adminMemberId || '').trim();
          if (rawAdminMemberId.startsWith('branch:')) {
            const branchRes = await resolveBranchAssignmentForOwner(
              db,
              session.businessOwnerEmail,
              session.userEmail,
              rawAdminMemberId.slice('branch:'.length) || session.branchId
            );
            if (!branchRes.found || branchRes.deactivated || !branchRes.branch) {
              return new Response(
                JSON.stringify({
                  ok: false,
                  authenticated: false,
                  error: 'Your branch access has been deactivated or removed by the business owner.',
                }),
                { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }
            const ownerSub = await buildOwnerSubscriptionPayload(db, session.businessOwnerEmail).catch(() => null);
            const branchUser = {
              ...baseUser,
              name: (baseUser as any).name && (baseUser as any).name !== (baseUser as any).email ? (baseUser as any).name : branchRes.branch.name,
              isAssignedAdmin: true,
              isBranchAccount: true,
              businessOwnerEmail: session.businessOwnerEmail,
              adminPermissions: BRANCH_FULL_CRUD_PERMS,
              workerPermissions: buildAdminOrderPermissions(BRANCH_FULL_CRUD_PERMS),
              allowedPages: buildAdminAllowedPages(BRANCH_FULL_CRUD_PERMS),
              qrPermissions: buildAdminQrPermissions(BRANCH_FULL_CRUD_PERMS),
              branchId: branchRes.branch.id,
              branchName: branchRes.branch.name,
              availableAdminWorkspaces: [],
              subscriptionStatus: ownerSub?.ownerSubscription?.status || (baseUser as any).subscriptionStatus,
              subscriptionTier: ownerSub?.ownerSubscription?.tier || (baseUser as any).subscriptionTier,
              subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt || (baseUser as any).subscriptionExpiresAt,
              trialInfo: ownerSub?.ownerTrialInfo || (baseUser as any).trialInfo,
            };
            return new Response(
              JSON.stringify({
                ok: true,
                authenticated: true,
                user: branchUser,
                ownerSubscription: ownerSub?.ownerSubscription || null,
                ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
                sessionId: session.sessionId,
                expiresAt: session.expiresAt,
              }),
              { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }

          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            session.businessOwnerEmail,
            session.userEmail
          );
          if (!adminRes.found || adminRes.deactivated || !adminRes.permissions || !adminRes.member) {
            return new Response(
              JSON.stringify({
                ok: false,
                authenticated: false,
                error: 'Your admin access has been deactivated or removed by the business owner.',
              }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          const ownerSub = await buildOwnerSubscriptionPayload(db, session.businessOwnerEmail).catch(() => null);
          const perms = adminRes.permissions;
          const adminUser = {
            ...baseUser,
            isAssignedAdmin: true,
            businessOwnerEmail: session.businessOwnerEmail,
            adminMember: adminRes.member,
            adminRole: adminRes.role,
            adminPermissions: perms,
            workerPermissions: buildAdminOrderPermissions(perms),
            allowedPages: buildAdminAllowedPages(perms),
            qrPermissions: buildAdminQrPermissions(perms),
            branchId: adminRes.member?.branchId || 'all',
            branchName: adminRes.member?.branchName,
            availableAdminWorkspaces,
            subscriptionStatus: ownerSub?.ownerSubscription?.status || (baseUser as any).subscriptionStatus,
            subscriptionTier: ownerSub?.ownerSubscription?.tier || (baseUser as any).subscriptionTier,
            subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt || (baseUser as any).subscriptionExpiresAt,
            trialInfo: ownerSub?.ownerTrialInfo || (baseUser as any).trialInfo,
          };
          return new Response(
            JSON.stringify({
              ok: true,
              authenticated: true,
              user: adminUser,
              ownerSubscription: ownerSub?.ownerSubscription || null,
              ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
              sessionId: session.sessionId,
              expiresAt: session.expiresAt,
              lastSeenAt: session.lastSeenAt,
              inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
          );
        }

        const user = { ...baseUser, availableAdminWorkspaces };
        return new Response(
          JSON.stringify({
            ok: true,
            authenticated: true,
            user,
            sessionId: session.sessionId,
            expiresAt: session.expiresAt,
            lastSeenAt: session.lastSeenAt,
            inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, authenticated: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-switch-workspace. Switch between personal account and an invited admin business workspace (/api/auth/switch-workspace)
    if (url.pathname === '/api/auth/switch-workspace' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const session = await resolveAuthenticatedSession(request, db, ctx);
        if (!session) {
          return new Response(
            JSON.stringify({ ok: false, authenticated: false, expired: true, error: 'Authentication required.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        if (session.isWorkerSession) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Workspace switching requires a personal account session.' }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const body: any = await request.json().catch(() => ({}));
        const targetBizEmail = String(body?.businessEmail || '').toLowerCase().trim();
        const userRow: any = await db
          .prepare('SELECT * FROM users WHERE id = ? OR LOWER(email) = ? LIMIT 1')
          .bind(session.userId, session.userEmail)
          .first()
          .catch(() => null);
        const baseUser = userRow
          ? mapDbRowToBrivuUser(userRow)
          : {
              id: session.userId,
              googleSub: session.googleSub || undefined,
              email: session.userEmail,
              name: session.userEmail,
              emailVerified: true,
              provider: 'google',
              syncedToCloudflare: true,
            };

        const workspaces = await resolveAdminWorkspacesByEmail(db, session.userEmail);
        const availableAdminWorkspaces = workspaces.map((w) => ({
          businessEmail: w.businessEmail,
          businessName: w.businessName,
          adminName: w.member?.name,
          adminRoleName: w.role?.name || w.member?.adminRoleName,
          permissions: w.permissions,
        }));

        if (!targetBizEmail || targetBizEmail === 'self' || targetBizEmail === session.userEmail) {
          const ownerUser = {
            ...baseUser,
            isAssignedAdmin: false,
            businessOwnerEmail: undefined,
            adminMember: undefined,
            adminRole: undefined,
            adminPermissions: undefined,
            availableAdminWorkspaces,
          };
          const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
            db,
            ctx,
            ownerUser,
            session.googleSub,
            request
          );
          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              user: ownerUser,
              sessionToken: rawSessionToken,
              sessionId,
              expiresAt,
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const matched = workspaces.find((w) => w.businessEmail === targetBizEmail);
        if (!matched) {
          return new Response(
            JSON.stringify({ ok: false, error: 'You do not have active admin access to that business.' }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const ownerSub = await buildOwnerSubscriptionPayload(db, matched.businessEmail).catch(() => null);
        const perms = matched.permissions;
        const adminUser = {
          ...baseUser,
          isAssignedAdmin: true,
          businessOwnerEmail: matched.businessEmail,
          adminMember: matched.member,
          adminRole: matched.role,
          adminPermissions: perms,
          workerPermissions: buildAdminOrderPermissions(perms),
          allowedPages: buildAdminAllowedPages(perms),
          qrPermissions: buildAdminQrPermissions(perms),
          branchId: matched.member?.branchId || 'all',
          branchName: matched.member?.branchName,
          availableAdminWorkspaces,
          subscriptionStatus: ownerSub?.ownerSubscription?.status || (baseUser as any).subscriptionStatus,
          subscriptionTier: ownerSub?.ownerSubscription?.tier || (baseUser as any).subscriptionTier,
          subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt || (baseUser as any).subscriptionExpiresAt,
          trialInfo: ownerSub?.ownerTrialInfo || (baseUser as any).trialInfo,
        };
        const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
          db,
          ctx,
          adminUser,
          session.googleSub,
          request,
          {
            isAssignedAdmin: true,
            businessOwnerEmail: matched.businessEmail,
            adminMemberId: matched.member?.id || null,
            branchId: matched.member?.branchId || null,
          }
        );
        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            user: adminUser,
            ownerSubscription: ownerSub?.ownerSubscription || null,
            ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
            sessionToken: rawSessionToken,
            sessionId,
            expiresAt,
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-logout. Brivu Session Immediate Invalidation (/api/auth/logout)
    if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        const body: any = await request.json().catch(() => ({}));
        const headerToken = extractBrivuSessionToken(request);
        const bodyToken =
          typeof body?.sessionToken === 'string' && isValidBrivuSessionTokenFormat(body.sessionToken)
            ? body.sessionToken.trim()
            : '';
        const rawToken = headerToken || bodyToken;
        const revokeAllOthers = body?.allOtherDevices === true;
        const revokeAll = body?.allDevices === true;

        let revokedCount = 0;
        if (db && rawToken) {
          await ensureD1Tables(db);
          const tokenHash = await sha256Hex(rawToken);
          const sessionRow: any = await db
            .prepare('SELECT id, user_email, expires_at, revoked_at FROM brivu_sessions WHERE token_hash = ? LIMIT 1')
            .bind(tokenHash)
            .first()
            .catch(() => null);

          if (sessionRow) {
            const nowMs = Date.now();
            const isValidOwnerSession = !sessionRow.revoked_at && Number(sessionRow.expires_at) > nowMs;
            const ownerEmail = String(sessionRow.user_email || '').toLowerCase().trim();

            if (isValidOwnerSession && ownerEmail && revokeAll) {
              const res: any = await db
                .prepare('DELETE FROM brivu_sessions WHERE LOWER(user_email) = ?')
                .bind(ownerEmail)
                .run()
                .catch(() => null);
              revokedCount = Number(res?.meta?.changes || 0);
            } else if (isValidOwnerSession && ownerEmail && revokeAllOthers) {
              const res: any = await db
                .prepare('DELETE FROM brivu_sessions WHERE LOWER(user_email) = ? AND token_hash != ?')
                .bind(ownerEmail, tokenHash)
                .run()
                .catch(() => null);
              revokedCount = Number(res?.meta?.changes || 0);
            } else {
              const res: any = await db
                .prepare('DELETE FROM brivu_sessions WHERE token_hash = ?')
                .bind(tokenHash)
                .run()
                .catch(() => null);
              revokedCount = Number(res?.meta?.changes || 0);
            }
          }
          maybeCleanupExpiredSessions(db, ctx);
        }

        return new Response(
          JSON.stringify({ ok: true, loggedOut: true, revokedCount }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-sessions. Multi-Device Active Sessions List & Individual Device Revocation (/api/auth/sessions)
    if (url.pathname === '/api/auth/sessions' && request.method === 'GET') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const session = await resolveAuthenticatedSession(request, db, ctx);
        if (!session) {
          return new Response(
            JSON.stringify({ ok: false, authenticated: false, expired: true, error: 'Authentication required.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const nowMs = Date.now();
        const maxCreatedCutoff = nowMs - BRIVU_SESSION_MAX_AGE_MS;
        const rows: any = await db
          .prepare(
            `SELECT id, device_label, created_at, last_seen_at, expires_at
             FROM brivu_sessions
             WHERE LOWER(user_email) = ?
               AND revoked_at IS NULL
               AND expires_at > ?
               AND (created_at = 0 OR created_at > ?)
             ORDER BY last_seen_at DESC, created_at DESC
             LIMIT ?`
          )
          .bind(session.userEmail, nowMs, maxCreatedCutoff, MAX_ACTIVE_SESSIONS_PER_USER)
          .all()
          .catch(() => ({ results: [] }));

        const sessions = (rows?.results || []).map((r: any) => ({
          id: String(r.id),
          deviceLabel: String(r.device_label || 'Briivu Device'),
          createdAt: Number(r.created_at) || 0,
          lastSeenAt: Number(r.last_seen_at) || 0,
          expiresAt: Number(r.expires_at) || 0,
          isCurrent: String(r.id) === session.sessionId,
        }));

        return new Response(
          JSON.stringify({ ok: true, sessions }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    if (url.pathname.startsWith('/api/auth/sessions/') && request.method === 'DELETE') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const session = await resolveAuthenticatedSession(request, db, ctx);
        if (!session) {
          return new Response(
            JSON.stringify({ ok: false, authenticated: false, expired: true, error: 'Authentication required.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const targetId = decodeURIComponent(url.pathname.replace('/api/auth/sessions/', '')).trim();
        if (!targetId || !/^bsess_[a-f0-9]+$/i.test(targetId)) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Invalid session ID.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const res: any = await db
          .prepare('DELETE FROM brivu_sessions WHERE id = ? AND LOWER(user_email) = ?')
          .bind(targetId, session.userEmail)
          .run();

        return new Response(
          JSON.stringify({
            ok: true,
            revoked: Number(res?.meta?.changes || 0) > 0,
            isCurrent: targetId === session.sessionId,
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-register. Brivu Email & Password Account Creation or Unified Linking (/api/auth/register)
    if (url.pathname === '/api/auth/register' && request.method === 'POST') {
      try {
        const body: any = await request.json().catch(() => ({}));
        const cleanEmail = normalizeValidEmail(body?.email);
        if (!cleanEmail) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'Please enter a valid email address.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const pwCheck = validatePasswordStrength(body?.password);
        if (pwCheck.ok === false) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: pwCheck.error }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const cleanName = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        await ensureD1Tables(db);
        const nowIso = new Date().toISOString();

        const existingRow: any = await db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
          .bind(cleanEmail, cleanEmail)
          .first()
          .catch(() => null);

        if (existingRow) {
          if (existingRow.password_hash && existingRow.password_salt) {
            // If user already has a password and entered the right one, sign them in seamlessly
            const matches = await verifyPasswordPBKDF2(
              pwCheck.password,
              String(existingRow.password_hash),
              String(existingRow.password_salt)
            );
            if (!matches) {
              return new Response(
                JSON.stringify({
                  ok: false,
                  success: false,
                  alreadyExists: true,
                  error: 'An account with this email already exists. Switch to Login with your password or Continue with Google.',
                }),
                { status: 409, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }

            await db
              .prepare('UPDATE users SET updated_at = ?, last_login = ? WHERE id = ?')
              .bind(nowIso, nowIso, existingRow.id)
              .run();

            const baseExistingUser = mapDbRowToBrivuUser(
              { ...existingRow, updated_at: nowIso, last_login: nowIso },
              nowIso
            );
            const preferredBizEmail =
              typeof body?.businessEmail === 'string' ? body.businessEmail.toLowerCase().trim() : null;
            const workspaceSetup = await buildAssignedAdminSessionAndUser(
              db,
              cleanEmail,
              baseExistingUser,
              preferredBizEmail
            );
            const user = workspaceSetup.user;
            const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
              db,
              ctx,
              user,
              existingRow.google_sub,
              request,
              workspaceSetup.sessionContext
            );
            return new Response(
              JSON.stringify({
                ok: true,
                success: true,
                user,
                ownerSubscription: workspaceSetup.ownerSubscription || null,
                ownerTrialInfo: workspaceSetup.ownerTrialInfo || null,
                sessionToken: rawSessionToken,
                sessionId,
                expiresAt,
                inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
                linkedExistingGoogleAccount: Boolean(existingRow.google_sub),
                message: 'Signed into your existing Briivu account.',
              }),
              { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }

          // Account was previously created with Google Login and has no password yet -> attach password to the exact same account!
          const { hashHex, saltHex } = await hashPasswordPBKDF2(pwCheck.password);
          await db.prepare(`
            UPDATE users
            SET password_hash = ?,
                password_salt = ?,
                name = COALESCE(NULLIF(?, ''), name),
                updated_at = ?,
                last_login = ?
            WHERE id = ?
          `).bind(
            hashHex,
            saltHex,
            cleanName,
            nowIso,
            nowIso,
            existingRow.id
          ).run();

          const baseLinkedUser = mapDbRowToBrivuUser(
            {
              ...existingRow,
              password_hash: hashHex,
              password_salt: saltHex,
              name: cleanName || existingRow.name,
              updated_at: nowIso,
              last_login: nowIso,
            },
            nowIso
          );
          const preferredBizEmail =
            typeof body?.businessEmail === 'string' ? body.businessEmail.toLowerCase().trim() : null;
          const workspaceSetup = await buildAssignedAdminSessionAndUser(
            db,
            cleanEmail,
            baseLinkedUser,
            preferredBizEmail
          );
          const user = workspaceSetup.user;
          const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
            db,
            ctx,
            user,
            existingRow.google_sub,
            request,
            workspaceSetup.sessionContext
          );

          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              user,
              ownerSubscription: workspaceSetup.ownerSubscription || null,
              ownerTrialInfo: workspaceSetup.ownerTrialInfo || null,
              sessionToken: rawSessionToken,
              sessionId,
              expiresAt,
              inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
              linkedExistingGoogleAccount: true,
              message: 'Password added to your existing Google account. All your data remains linked under this email.',
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Brand new email/password account
        const { hashHex, saltHex } = await hashPasswordPBKDF2(pwCheck.password);
        const fallbackName = cleanName || cleanEmail.split('@')[0] || 'Briivu User';
        const nameParts = fallbackName.split(/\s+/);
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ');

        await db.prepare(`
          INSERT INTO users (id, email, password_hash, password_salt, name, first_name, last_name, profile_picture_url, provider, trial_started_at, subscription_status, created_at, updated_at, last_login)
          VALUES (?, ?, ?, ?, ?, ?, ?, '', 'email', ?, 'none', ?, ?, ?)
        `).bind(
          cleanEmail,
          cleanEmail,
          hashHex,
          saltHex,
          fallbackName,
          firstName,
          lastName,
          nowIso,
          nowIso,
          nowIso,
          nowIso
        ).run();

        const baseNewUser = mapDbRowToBrivuUser(
          {
            id: cleanEmail,
            email: cleanEmail,
            password_hash: hashHex,
            name: fallbackName,
            first_name: firstName,
            last_name: lastName,
            provider: 'email',
            trial_started_at: nowIso,
            subscription_status: 'none',
            created_at: nowIso,
            updated_at: nowIso,
            last_login: nowIso,
          },
          nowIso
        );
        const preferredBizEmail =
          typeof body?.businessEmail === 'string' ? body.businessEmail.toLowerCase().trim() : null;
        const workspaceSetup = await buildAssignedAdminSessionAndUser(
          db,
          cleanEmail,
          baseNewUser,
          preferredBizEmail
        );
        const user = workspaceSetup.user;
        const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
          db,
          ctx,
          user,
          null,
          request,
          workspaceSetup.sessionContext
        );

        dispatchBackgroundTask(
          ctx,
          sendBrevoWelcomeOnFirstSignup(env, db, {
            email: cleanEmail,
            name: fallbackName,
            firstName,
            lastName,
            provider: 'email',
          })
        );

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            user,
            ownerSubscription: workspaceSetup.ownerSubscription || null,
            ownerTrialInfo: workspaceSetup.ownerTrialInfo || null,
            sessionToken: rawSessionToken,
            sessionId,
            expiresAt,
            inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
            linkedExistingGoogleAccount: false,
            message: 'Account created and signed into Briivu.',
          }),
          { status: 201, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, success: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-login. Brivu Email & Password Login (/api/auth/login)
    if (url.pathname === '/api/auth/login' && request.method === 'POST') {
      try {
        const body: any = await request.json().catch(() => ({}));
        const cleanEmail = normalizeValidEmail(body?.email);
        if (!cleanEmail) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'Please enter a valid email address.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const rawPassword = typeof body?.password === 'string' ? body.password : '';
        if (!rawPassword) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'Password is required.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        await ensureD1Tables(db);
        const requestedBizEmail =
          typeof body?.businessEmail === 'string' ? body.businessEmail.toLowerCase().trim() : '';

        const existingRow: any = await db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
          .bind(cleanEmail, cleanEmail)
          .first()
          .catch(() => null);

        let authenticatedUserRow: any = null;
        if (existingRow && existingRow.password_hash && existingRow.password_salt) {
          const isValidUserPw = await verifyPasswordPBKDF2(
            rawPassword,
            String(existingRow.password_hash),
            String(existingRow.password_salt)
          );
          if (isValidUserPw) {
            authenticatedUserRow = existingRow;
          }
        }

        if (authenticatedUserRow) {
          const nowIso = new Date().toISOString();
          await db
            .prepare('UPDATE users SET updated_at = ?, last_login = ? WHERE id = ?')
            .bind(nowIso, nowIso, authenticatedUserRow.id)
            .run()
            .catch(() => {});

          const baseUser = mapDbRowToBrivuUser(
            { ...authenticatedUserRow, updated_at: nowIso, last_login: nowIso },
            nowIso
          );
          const workspaceSetup = await buildAssignedAdminSessionAndUser(
            db,
            cleanEmail,
            baseUser,
            requestedBizEmail || null
          );
          const user = workspaceSetup.user;
          const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
            db,
            ctx,
            user,
            authenticatedUserRow.google_sub,
            request,
            workspaceSetup.sessionContext
          );

          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              user,
              ownerSubscription: workspaceSetup.ownerSubscription || null,
              ownerTrialInfo: workspaceSetup.ownerTrialInfo || null,
              sessionToken: rawSessionToken,
              sessionId,
              expiresAt,
              inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
              message: 'Signed into Briivu.',
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Check email-based admin assignments with their own admin PIN/password before staff fallback
        let adminQuery = `SELECT * FROM admin_members WHERE LOWER(email) = ? AND LOWER(user_email) != ?`;
        const adminBinds: any[] = [cleanEmail, cleanEmail];
        if (requestedBizEmail) {
          adminQuery += ` AND LOWER(user_email) = ?`;
          adminBinds.push(requestedBizEmail);
        }
        const adminRowsRes: any = await db
          .prepare(adminQuery)
          .bind(...adminBinds)
          .all()
          .catch(() => ({ results: [] }));
        const adminMatches = adminRowsRes?.results || [];
        for (const aRow of adminMatches) {
          const aOwnerEmail = String(aRow.user_email || '').toLowerCase().trim();
          let adminCredOk = false;
          if (aRow.password_hash && aRow.password_salt) {
            adminCredOk = await verifyPasswordPBKDF2(rawPassword, String(aRow.password_hash), String(aRow.password_salt));
          } else if (aRow.pin_hash && aRow.pin_salt) {
            adminCredOk = await verifyPasswordPBKDF2(rawPassword, String(aRow.pin_hash), String(aRow.pin_salt));
          }
          if (!adminCredOk) continue;
          const adminRes = await resolveAdminAssignmentForOwner(db, aOwnerEmail, cleanEmail, aRow.staff_worker_id || undefined);
          if (!adminRes.found || adminRes.deactivated || !adminRes.permissions || !adminRes.member) {
            return new Response(
              JSON.stringify({
                ok: false,
                success: false,
                error: 'Your admin access has been deactivated or removed by the business owner.',
              }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          const ownerSub = await buildOwnerSubscriptionPayload(db, aOwnerEmail).catch(() => null);
          const perms = adminRes.permissions;
          const workspaces = await resolveAdminWorkspacesByEmail(db, cleanEmail);
          const adminUserPayload = {
            id: existingRow?.id || `admin:${adminRes.member.id}`,
            email: cleanEmail,
            name: adminRes.member.name || existingRow?.name || cleanEmail.split('@')[0],
            provider: 'email',
            emailVerified: true,
            syncedToCloudflare: true,
            isAssignedAdmin: true,
            businessOwnerEmail: aOwnerEmail,
            adminMember: adminRes.member,
            adminRole: adminRes.role,
            adminPermissions: perms,
            workerPermissions: buildAdminOrderPermissions(perms),
            allowedPages: buildAdminAllowedPages(perms),
            qrPermissions: buildAdminQrPermissions(perms),
            branchId: adminRes.member.branchId || 'all',
            branchName: adminRes.member.branchName,
            availableAdminWorkspaces: workspaces.map((w) => ({
              businessEmail: w.businessEmail,
              businessName: w.businessName,
              adminName: w.member?.name,
              adminRoleName: w.role?.name || w.member?.adminRoleName,
              permissions: w.permissions,
            })),
            subscriptionStatus: ownerSub?.ownerSubscription?.status,
            subscriptionTier: ownerSub?.ownerSubscription?.tier,
            subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt,
            trialInfo: ownerSub?.ownerTrialInfo || undefined,
          };
          const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
            db,
            ctx,
            adminUserPayload,
            existingRow?.google_sub || null,
            request,
            {
              isAssignedAdmin: true,
              businessOwnerEmail: aOwnerEmail,
              adminMemberId: adminRes.member.id,
              branchId: adminRes.member.branchId || null,
            }
          );
          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              user: adminUserPayload,
              ownerSubscription: ownerSub?.ownerSubscription || null,
              ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
              sessionToken: rawSessionToken,
              sessionId,
              expiresAt,
              inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
              message: `Signed in as ${adminUserPayload.name} (${adminRes.role?.name || adminRes.member.adminRoleName || 'Admin'}).`,
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Check branch-specific email logins with PBKDF2 password verification
        let branchLoginQuery = `SELECT id, user_email, name, email, is_active, password_hash, password_salt, branch_json FROM branches WHERE LOWER(email) = ? AND LOWER(user_email) != ?`;
        const branchLoginBinds: any[] = [cleanEmail, cleanEmail];
        if (requestedBizEmail) {
          branchLoginQuery += ` AND LOWER(user_email) = ?`;
          branchLoginBinds.push(requestedBizEmail);
        }
        const branchRowsRes: any = await db
          .prepare(branchLoginQuery)
          .bind(...branchLoginBinds)
          .all()
          .catch(() => ({ results: [] }));
        for (const bRow of branchRowsRes?.results || []) {
          if (!bRow.password_hash || !bRow.password_salt) continue;
          const bCredOk = await verifyPasswordPBKDF2(rawPassword, String(bRow.password_hash), String(bRow.password_salt));
          if (!bCredOk) continue;
          const bOwnerEmail = String(bRow.user_email || '').toLowerCase().trim();
          const bDoc = sanitizeBranchDoc({
            ...(bRow.branch_json ? (() => { try { return JSON.parse(bRow.branch_json); } catch { return {}; } })() : {}),
            id: String(bRow.id),
            name: String(bRow.name || 'Branch'),
            email: cleanEmail,
            isActive: Number(bRow.is_active) !== 0,
            hasPassword: true,
          });
          if (!bDoc || bDoc.isActive === false) {
            return new Response(
              JSON.stringify({
                ok: false,
                success: false,
                error: 'This branch account is inactive. Contact the main business owner.',
              }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          const ownerSub = await buildOwnerSubscriptionPayload(db, bOwnerEmail).catch(() => null);
          const branchUserPayload = {
            id: existingRow?.id || `branch:${bDoc.id}`,
            email: cleanEmail,
            name: bDoc.name || existingRow?.name || cleanEmail.split('@')[0],
            provider: 'email',
            emailVerified: true,
            syncedToCloudflare: true,
            isAssignedAdmin: true,
            isBranchAccount: true,
            businessOwnerEmail: bOwnerEmail,
            adminPermissions: BRANCH_FULL_CRUD_PERMS,
            workerPermissions: buildAdminOrderPermissions(BRANCH_FULL_CRUD_PERMS),
            allowedPages: buildAdminAllowedPages(BRANCH_FULL_CRUD_PERMS),
            qrPermissions: buildAdminQrPermissions(BRANCH_FULL_CRUD_PERMS),
            branchId: bDoc.id,
            branchName: bDoc.name,
            availableAdminWorkspaces: [],
            subscriptionStatus: ownerSub?.ownerSubscription?.status,
            subscriptionTier: ownerSub?.ownerSubscription?.tier,
            subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt,
            trialInfo: ownerSub?.ownerTrialInfo || undefined,
          };
          const { rawSessionToken, expiresAt, sessionId } = await issueBrivuSession(
            db,
            ctx,
            branchUserPayload,
            existingRow?.google_sub || null,
            request,
            {
              isAssignedAdmin: true,
              businessOwnerEmail: bOwnerEmail,
              adminMemberId: `branch:${bDoc.id}`,
              branchId: bDoc.id,
            }
          );
          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              user: branchUserPayload,
              ownerSubscription: ownerSub?.ownerSubscription || null,
              ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
              sessionToken: rawSessionToken,
              sessionId,
              expiresAt,
              inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
              message: `Signed into ${bDoc.name} branch.`,
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Check assigned staff/worker directory by email so invited workers can sign in via the main login screen
        let staffQuery = `SELECT * FROM staff_directory WHERE LOWER(email) = ?`;
        const staffBinds: any[] = [cleanEmail];
        if (requestedBizEmail) {
          staffQuery += ` AND LOWER(user_email) = ?`;
          staffBinds.push(requestedBizEmail);
        }
        const staffRowsRes: any = await db
          .prepare(staffQuery)
          .bind(...staffBinds)
          .all()
          .catch(() => ({ results: [] }));
        const staffMatches = staffRowsRes?.results || [];

        if (staffMatches.length > 1 && !requestedBizEmail) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              multipleWorkspaces: true,
              workspaces: staffMatches.map((m: any) => ({
                businessEmail: m.user_email,
                workerName: m.name,
                role: m.role,
              })),
              error: 'Multiple businesses found for this worker email. Please choose your workspace.',
            }),
            { status: 409, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (staffMatches.length === 1) {
          const staffRow = staffMatches[0];
          const staffOwnerEmail = String(staffRow.user_email || '').toLowerCase().trim();
          const bizRow: any = await db
            .prepare('SELECT * FROM business_profile WHERE LOWER(user_email) = ? LIMIT 1')
            .bind(staffOwnerEmail)
            .first()
            .catch(() => null);
          const worker = parseWorkerRow(staffRow, bizRow?.business_type);
          if (worker.isActive === false) {
            return new Response(
              JSON.stringify({
                ok: false,
                success: false,
                error: 'Your worker account is deactivated. Contact your owner or manager.',
              }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }

          let workerCredentialOk = false;
          if (staffRow.password_hash && staffRow.password_salt) {
            workerCredentialOk = await verifyPasswordPBKDF2(
              rawPassword,
              String(staffRow.password_hash),
              String(staffRow.password_salt)
            );
          } else if (staffRow.pin_hash && staffRow.pin_salt) {
            workerCredentialOk = await verifyPasswordPBKDF2(
              rawPassword,
              String(staffRow.pin_hash),
              String(staffRow.pin_salt)
            );
          }

          if (workerCredentialOk) {
            const ownerEmail = staffOwnerEmail;
            const adminRes = await resolveAdminAssignmentForOwner(db, ownerEmail, cleanEmail, worker.id);
            if (adminRes.found && adminRes.deactivated) {
              return new Response(
                JSON.stringify({
                  ok: false,
                  success: false,
                  error: 'Your admin access has been deactivated by the business owner.',
                }),
                { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }
            const isAssignedAdmin = Boolean(adminRes.found && !adminRes.deactivated && adminRes.permissions);
            const rawSessionToken = generateSecureToken(32);
            const tokenHash = await sha256Hex(rawSessionToken);
            const nowMs = Date.now();
            const expiresAt = nowMs + BRIVU_SESSION_INACTIVITY_MS;
            const sessionId = `bsess_${generateSecureToken(12)}`;
            const deviceLabel = parseDeviceLabel(request.headers.get('User-Agent'));
            const nowIso = new Date().toISOString();

            await db
              .prepare(`
                INSERT INTO brivu_sessions (
                  id, token_hash, user_id, user_email, worker_id, business_owner_email, branch_id,
                  is_worker_session, is_assigned_admin, admin_member_id,
                  device_label, created_at, expires_at, last_seen_at, revoked_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, NULL)
              `)
              .bind(
                sessionId,
                tokenHash,
                cleanEmail,
                cleanEmail,
                worker.id,
                ownerEmail,
                worker.branchId || null,
                isAssignedAdmin ? 1 : 0,
                adminRes.member?.id || null,
                deviceLabel,
                nowMs,
                expiresAt,
                nowMs
              )
              .run();

            await db
              .prepare(`UPDATE staff_directory SET last_login_at = ?, invite_status = 'active', updated_at = ? WHERE id = ? AND LOWER(user_email) = ?`)
              .bind(nowIso, nowIso, worker.id, ownerEmail)
              .run()
              .catch(() => {});

            const ownerSub = await buildOwnerSubscriptionPayload(db, ownerEmail).catch(() => null);
            const workerUserPayload = {
              id: `worker:${worker.id}`,
              email: cleanEmail,
              name: worker.name,
              provider: 'worker',
              emailVerified: true,
              syncedToCloudflare: true,
              isWorkerSession: true,
              workerId: worker.id,
              businessOwnerEmail: ownerEmail,
              workerRole: worker.role || 'Waiter',
              branchId: isAssignedAdmin ? (adminRes.member?.branchId || 'all') : worker.branchId,
              branchName: isAssignedAdmin ? (adminRes.member?.branchName || worker.branchName) : worker.branchName,
              departmentIds: worker.departmentIds || [],
              defaultAttendantId: worker.defaultAttendantId,
              defaultAttendantName: worker.defaultAttendantName,
              isAssignedAdmin,
              adminMember: isAssignedAdmin ? adminRes.member : undefined,
              adminRole: isAssignedAdmin ? adminRes.role : undefined,
              adminPermissions: isAssignedAdmin ? adminRes.permissions : undefined,
              workerPermissions: isAssignedAdmin ? buildAdminOrderPermissions(adminRes.permissions!) : worker.orderPermissions,
              guestPermissions: worker.guestPermissions,
              allowedPages: isAssignedAdmin ? buildAdminAllowedPages(adminRes.permissions!) : worker.allowedPages,
              qrPermissions: isAssignedAdmin ? buildAdminQrPermissions(adminRes.permissions!) : worker.qrPermissions,
              subscriptionStatus: ownerSub?.ownerSubscription?.status,
              subscriptionTier: ownerSub?.ownerSubscription?.tier,
              subscriptionExpiresAt: ownerSub?.ownerSubscription?.expiresAt,
              trialInfo: ownerSub?.ownerTrialInfo || undefined,
              isActive: true,
            };

            return new Response(
              JSON.stringify({
                ok: true,
                success: true,
                user: workerUserPayload,
                worker,
                ownerSubscription: ownerSub?.ownerSubscription || null,
                ownerTrialInfo: ownerSub?.ownerTrialInfo || null,
                sessionToken: rawSessionToken,
                sessionId,
                expiresAt,
                businessProfile: bizRow || null,
                inactivityTimeoutMs: BRIVU_SESSION_INACTIVITY_MS,
                message: `Signed in as ${worker.name} (${isAssignedAdmin ? (adminRes.member?.adminRoleName || 'Admin') : (worker.role || 'Worker')}).`,
              }),
              { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        }

        if (existingRow && (!existingRow.password_hash || !existingRow.password_salt)) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              needsPasswordSetup: true,
              error:
                'This email was created with Google Login and does not have a password yet. Switch to Create Account with this same email to set a password and keep all your existing data, or Continue with Google.',
            }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        return new Response(
          JSON.stringify({ ok: false, success: false, error: 'Invalid email or password.' }),
          { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, success: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-set-password. Authenticated user can add or update a backup password (/api/auth/set-password)
    if (url.pathname === '/api/auth/set-password' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const session = await resolveAuthenticatedSession(request, db, ctx);
        if (!session) {
          return new Response(
            JSON.stringify({ ok: false, success: false, expired: true, error: 'Your session expired. Please sign in again.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const body: any = await request.json().catch(() => ({}));
        const pwCheck = validatePasswordStrength(body?.password);
        if (pwCheck.ok === false) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: pwCheck.error }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const targetEmail = session.userEmail;
        const { hashHex, saltHex } = await hashPasswordPBKDF2(pwCheck.password);
        const nowIso = new Date().toISOString();

        await db.prepare(`
          UPDATE users
          SET password_hash = ?, password_salt = ?, updated_at = ?
          WHERE id = ? OR LOWER(email) = ?
        `).bind(hashHex, saltHex, nowIso, session.userId, targetEmail).run();

        const updatedRow: any = await db
          .prepare('SELECT * FROM users WHERE id = ? OR LOWER(email) = ? LIMIT 1')
          .bind(session.userId, targetEmail)
          .first()
          .catch(() => null);

        const user = updatedRow ? mapDbRowToBrivuUser(updatedRow, nowIso) : undefined;
        dispatchBackgroundTask(
          ctx,
          sendBrevoOperationalAlert(env, db, {
            type: 'password_reset_security',
            recipientEmail: targetEmail,
            recipientName: user?.name,
            subject: 'Briivu Account Security: Password Updated',
            htmlContent: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="color:#0E6A33;margin-top:0;">Password Updated</h2>
              <p>Hello ${user?.name || 'Briivu User'},</p>
              <p>Your Briivu account password was just updated on ${new Date().toUTCString()}.</p>
              <p>If you did not make this change, please reset your password immediately.</p>
            </div>`,
            eventProperties: { action: 'password_updated' },
          })
        );
        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            user,
            message: 'Backup password saved! You can now sign in with this email and password anytime.',
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, success: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-forgot-password. Request 6-digit password reset code via Brevo (/api/auth/forgot-password)
    if (url.pathname === '/api/auth/forgot-password' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        await ensureD1Tables(db);
        const body: any = await request.json().catch(() => ({}));
        const cleanEmail = normalizeValidEmail(body?.email);
        if (!cleanEmail) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Please enter a valid email address.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const userRow: any = await db
          .prepare('SELECT id, email, name FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
          .bind(cleanEmail, cleanEmail)
          .first()
          .catch(() => null);

        if (userRow) {
          const randBytes = new Uint32Array(1);
          crypto.getRandomValues(randBytes);
          const code = String(100000 + (randBytes[0] % 900000));
          const codeHash = await sha256Hex(`${cleanEmail}:${code}`);
          const expiresAt = Date.now() + 15 * 60 * 1000;
          const nowIso = new Date().toISOString();

          await db.prepare(`
            INSERT INTO password_reset_codes (email, code_hash, expires_at, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, created_at = excluded.created_at
          `).bind(cleanEmail, codeHash, expiresAt, nowIso).run();

          await sendBrevoOperationalAlert(env, db, {
            type: 'password_reset_security',
            recipientEmail: cleanEmail,
            recipientName: String(userRow.name || ''),
            subject: `Briivu Password Reset Code: ${code}`,
            htmlContent: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="color:#0E6A33;margin-top:0;">Password Reset Code</h2>
              <p>Hello ${String(userRow.name || 'Briivu User')},</p>
              <p>Use the verification code below to reset your Briivu password (valid for 15 minutes):</p>
              <div style="font-size:28px;font-weight:800;letter-spacing:6px;background:#f1f5f9;padding:16px;text-align:center;border-radius:10px;margin:16px 0;color:#0f172a;">${code}</div>
              <p style="color:#64748b;font-size:12px;">If you did not request a password reset, you can safely ignore this email.</p>
            </div>`,
            eventProperties: { action: 'password_reset_requested', resetCode: code },
          });
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            message: 'If this email is registered with Briivu, a 6-digit reset code has been sent.',
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-reset-password. Verify reset code & set new password (/api/auth/reset-password)
    if (url.pathname === '/api/auth/reset-password' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        await ensureD1Tables(db);
        const body: any = await request.json().catch(() => ({}));
        const cleanEmail = normalizeValidEmail(body?.email);
        const code = String(body?.code || '').trim();
        const pwCheck = validatePasswordStrength(body?.newPassword || body?.password);
        if (!cleanEmail || !code) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Email and 6-digit verification code are required.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        if (pwCheck.ok === false) {
          return new Response(
            JSON.stringify({ ok: false, error: pwCheck.error }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const resetRow: any = await db
          .prepare('SELECT email, code_hash, expires_at FROM password_reset_codes WHERE LOWER(email) = ? LIMIT 1')
          .bind(cleanEmail)
          .first()
          .catch(() => null);

        const expectedHash = await sha256Hex(`${cleanEmail}:${code}`);
        if (!resetRow || resetRow.code_hash !== expectedHash || Number(resetRow.expires_at) < Date.now()) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Invalid or expired reset code.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const { hashHex, saltHex } = await hashPasswordPBKDF2(pwCheck.password);
        const nowIso = new Date().toISOString();
        await db
          .prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE LOWER(email) = ? OR id = ?')
          .bind(hashHex, saltHex, nowIso, cleanEmail, cleanEmail)
          .run();
        await db.prepare('DELETE FROM password_reset_codes WHERE LOWER(email) = ?').bind(cleanEmail).run().catch(() => {});

        dispatchBackgroundTask(
          ctx,
          sendBrevoOperationalAlert(env, db, {
            type: 'password_reset_security',
            recipientEmail: cleanEmail,
            subject: 'Briivu Account Security: Password Reset Successful',
            htmlContent: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="color:#0E6A33;margin-top:0;">Password Reset Complete</h2>
              <p>Your Briivu account password has been reset successfully.</p>
              <p>If you did not perform this reset, please contact support immediately.</p>
            </div>`,
            eventProperties: { action: 'password_reset_completed' },
          })
        );

        return new Response(
          JSON.stringify({ ok: true, success: true, message: 'Password reset successfully! You can now sign in.' }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2c-brevo-alert. Operational Brevo email alerts (low stock & expiry warnings only)
    if (url.pathname === '/api/notifications/brevo-alert' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const session = await resolveAuthenticatedSession(request, db, ctx);
        if (!session) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Authentication required.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const ownerEmail = session.businessOwnerEmail || session.userEmail;
        const body: any = await request.json().catch(() => ({}));
        const alertType = String(body?.type || '').trim();
        if (alertType !== 'low_stock_alert' && alertType !== 'expiry_warning') {
          return new Response(
            JSON.stringify({ ok: false, error: 'Unsupported notification type.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const title = String(body?.title || 'Briivu Inventory Alert').slice(0, 140);
        const message = String(body?.message || '').slice(0, 1000);
        const itemKey = String(body?.itemKey || 'general').slice(0, 80);
        const dayStamp = new Date().toISOString().slice(0, 10);
        const dedupeKey = `${alertType}:${ownerEmail}:${itemKey}:${dayStamp}`;

        const res = await sendBrevoOperationalAlert(env, db, {
          type: alertType,
          recipientEmail: ownerEmail,
          dedupeKey,
          subject: title,
          htmlContent: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="color:${alertType === 'expiry_warning' ? '#b91c1c' : '#d97706'};margin-top:0;">${title}</h2>
            <p>${message}</p>
            <p style="color:#64748b;font-size:12px;">Sent by Briivu Inventory &amp; Pharmacy Monitor</p>
          </div>`,
          eventProperties: body?.meta && typeof body.meta === 'object' ? body.meta : {},
        });

        return new Response(
          JSON.stringify({ ok: true, ...res }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2d. Cloudflare User Profile & Emails Storage endpoint (/api/user/profile)
    if (url.pathname === '/api/user/profile' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        const body: any = await request.json().catch(() => ({}));
        const { user, businessProfile, appData } = body;

        if (!user || !user.email) {
          return new Response(
            JSON.stringify({ ok: false, success: false, error: 'User email and details are required' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const requestedEmail = String(user.email || '').toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const cleanEmail = sessionCheck.session?.userEmail || requestedEmail;
        const nowIso = new Date().toISOString();
        const userPayload = {
          ...user,
          id: cleanEmail,
          email: cleanEmail,
          syncedToCloudflare: true,
          cloudflareStoredAt: nowIso,
          businessProfile,
          appData,
        };

        if (db) {
          try {
            await ensureD1Tables(db);
            await db.prepare(`
              INSERT INTO users (id, email, name, first_name, last_name, profile_picture_url, provider, trial_started_at, subscription_status, created_at, updated_at, last_login)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'none', ?, ?, ?)
              ON CONFLICT(email) DO UPDATE SET
                name = excluded.name,
                trial_started_at = COALESCE(users.trial_started_at, users.created_at, excluded.trial_started_at),
                subscription_status = COALESCE(users.subscription_status, 'none'),
                updated_at = excluded.updated_at,
                last_login = excluded.last_login
            `).bind(
              cleanEmail,
              cleanEmail,
              user.name || '',
              user.firstName || '',
              user.lastName || '',
              user.profilePictureUrl || '',
              user.provider || 'google',
              nowIso,
              nowIso,
              nowIso,
              nowIso
            ).run();

            let assignedDomain: { subdomain: string | null; aliases: string[] } = { subdomain: null, aliases: [] };
            if (businessProfile) {
              const prevBizProfile = await resolveD1BusinessProfile(db, cleanEmail);
              assignedDomain = await resolveOrAutoAssignSubdomain(db, cleanEmail, businessProfile.name);
              await db.prepare(`
                INSERT INTO business_profile (user_email, name, description, phone, email, address, currency, subdomain, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_email) DO UPDATE SET
                  name = excluded.name,
                  description = excluded.description,
                  phone = excluded.phone,
                  email = excluded.email,
                  address = excluded.address,
                  currency = excluded.currency,
                  subdomain = COALESCE(business_profile.subdomain, excluded.subdomain),
                  updated_at = excluded.updated_at
              `).bind(
                cleanEmail,
                businessProfile.name || '',
                businessProfile.description || '',
                businessProfile.phone || '',
                businessProfile.email || cleanEmail,
                businessProfile.address || '',
                businessProfile.currency || 'UGX',
                assignedDomain.subdomain || null,
                nowIso
              ).run();
              if (businessProfile.name && String(businessProfile.name).trim()) {
                await syncBusinessNameAcrossQrPages(db, cleanEmail, businessProfile.name, {
                  prevBizName: prevBizProfile?.name,
                  subdomain: assignedDomain.subdomain || prevBizProfile?.subdomain,
                  description: businessProfile.description,
                  phone: businessProfile.phone,
                  whatsapp: businessProfile.whatsapp,
                  address: businessProfile.address,
                  currency: businessProfile.currency,
                });
              }
            } else {
              assignedDomain = await getUserDomainState(db, cleanEmail);
            }
            if (assignedDomain.subdomain && userPayload.businessProfile) {
              userPayload.businessProfile = {
                ...userPayload.businessProfile,
                subdomain: assignedDomain.subdomain,
                previousSubdomains: assignedDomain.aliases,
              };
            }
          } catch (d1Err) {
            console.warn('D1 profile store note:', d1Err);
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            message: 'User profile, email, and data stored successfully in Cloudflare D1',
            user: userPayload,
            subdomain: userPayload.businessProfile?.subdomain || null,
            previousSubdomains: userPayload.businessProfile?.previousSubdomains || [],
            timestamp: nowIso,
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
            },
          }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, success: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2e. Get stored user profile from Cloudflare (/api/user/profile?email=... or ?id=...)
    if (url.pathname === '/api/user/profile' && request.method === 'GET') {
      const db = getD1Database(env);
      const email = url.searchParams.get('email');
      const id = url.searchParams.get('id');
      const targetEmail = (email || id || '').toLowerCase().trim();

      if (db && targetEmail) {
        try {
          await ensureD1Tables(db);
          const uRow: any = await db.prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ?').bind(targetEmail, targetEmail).first();
          if (uRow) {
            const userObj = mapDbRowToBrivuUser(uRow);
            const domainState = await getUserDomainState(db, targetEmail);
            return new Response(
              JSON.stringify({
                ok: true,
                success: true,
                user: userObj,
                subdomain: domainState.subdomain,
                previousSubdomains: domainState.aliases,
              }),
              {
                status: 200,
                headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
              }
            );
          }
        } catch (_) {}
      }

      return new Response(
        JSON.stringify({ ok: false, success: false, message: 'User profile not found in Cloudflare' }),
        { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    // 2e-bis. Business Subdomain Management APIs (/api/domains/me, /api/domains/check, /api/domains/claim, /api/domains/release-alias)
    if (url.pathname.startsWith('/api/domains/')) {
      const domainJson = (payload: any, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Alt-Svc': 'clear',
          },
        });
      const db = getD1Database(env);
      if (!db) {
        return domainJson({ ok: false, error: 'Database not bound on server.' }, 503);
      }
      const session = await resolveAuthenticatedSession(request, db, ctx);
      if (!session) {
        return domainJson({ ok: false, expired: true, error: 'Please sign in on Briivu to manage your domain.' }, 401);
      }
      const ownerEmail = resolveStorageOwnerEmail(session);
      if (!ownerEmail || !ownerEmail.includes('@') || ownerEmail.startsWith('brivu-usr-')) {
        return domainJson({ ok: false, error: 'A signed-in Briivu account is required to manage domains.' }, 401);
      }

      if (url.pathname === '/api/domains/me' && request.method === 'GET') {
        const [domainState, bizRow, hiddenFromSearchPages] = await Promise.all([
          resolveOrAutoAssignSubdomain(db, ownerEmail),
          db
            .prepare(`SELECT name FROM business_profile WHERE user_email = ? LIMIT 1`)
            .bind(ownerEmail)
            .first()
            .catch(() => null),
          getHiddenSearchPages(db, ownerEmail),
        ]);
        const suggestedSlug =
          domainState.subdomain ||
          ((bizRow as any)?.name ? buildSubdomainCandidatesFromName((bizRow as any).name, 2)[0] || '' : '');
        return domainJson({
          ok: true,
          subdomain: domainState.subdomain,
          domainUrl: domainState.subdomain ? buildSubdomainOrigin(domainState.subdomain) : null,
          aliases: domainState.aliases,
          suggestedSlug,
          hiddenFromSearchPages,
        });
      }

      if (url.pathname === '/api/domains/check' && request.method === 'GET') {
        const rawCandidate = url.searchParams.get('subdomain') || '';
        const check = validateSubdomainCandidate(rawCandidate);
        if (!check.valid) {
          return domainJson({ ok: true, available: false, slug: check.slug, error: check.error });
        }
        const [existingRow, profileRow]: any[] = await Promise.all([
          runWithMissingTableRetry(db, () =>
            db
              .prepare(`SELECT user_email FROM business_domains WHERE subdomain = ? LIMIT 1`)
              .bind(check.slug)
              .first()
          ).catch(() => null),
          runWithMissingTableRetry(db, () =>
            db
              .prepare(`SELECT user_email FROM business_profile WHERE LOWER(subdomain) = ? LIMIT 1`)
              .bind(check.slug)
              .first()
          ).catch(() => null),
        ]);
        const existingOwner = String(existingRow?.user_email || profileRow?.user_email || '')
          .toLowerCase()
          .trim();
        const ownedBySelf = existingOwner === ownerEmail;
        const available = !existingOwner || ownedBySelf;
        return domainJson({
          ok: true,
          available,
          ownedBySelf,
          slug: check.slug,
          domainUrl: buildSubdomainOrigin(check.slug),
          error: available ? undefined : `"${check.slug}.${BRIIVU_ROOT_DOMAIN}" is already used by another business.`,
        });
      }

      if (url.pathname === '/api/domains/claim' && request.method === 'POST') {
        if (session.isWorkerSession && !session.isAssignedAdmin) {
          return domainJson(
            { ok: false, error: 'Only the business owner or an authorized admin can change the business subdomain.' },
            403
          );
        }
        if (session.isAssignedAdmin && session.businessOwnerEmail) {
          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            session.businessOwnerEmail,
            session.userEmail,
            session.workerId
          );
          if (!adminRes.found || adminRes.deactivated || !adminRes.permissions?.edit) {
            return domainJson(
              { ok: false, error: 'Permission denied: admin Edit permission is required to update domains.' },
              403
            );
          }
        }

        const body: any = await request.json().catch(() => ({}));
        const check = validateSubdomainCandidate(body?.subdomain);
        if (!check.valid) {
          return domainJson({ ok: false, error: check.error || 'Invalid subdomain.' }, 400);
        }

        const targetSlug = check.slug;
        const existingRow: any = await db
          .prepare(`SELECT user_email, is_primary FROM business_domains WHERE subdomain = ? LIMIT 1`)
          .bind(targetSlug)
          .first()
          .catch(() => null);
        const existingOwner = existingRow?.user_email ? String(existingRow.user_email).toLowerCase().trim() : '';
        if (existingOwner && existingOwner !== ownerEmail) {
          return domainJson(
            { ok: false, error: `"${targetSlug}.${BRIIVU_ROOT_DOMAIN}" is already taken by another business.` },
            409
          );
        }

        const nowIso = new Date().toISOString();
        // Demote previous primary subdomains to legacy redirect aliases (is_primary = 0) so old printed QR codes keep working
        await db
          .prepare(`UPDATE business_domains SET is_primary = 0, updated_at = ? WHERE LOWER(user_email) = ? AND subdomain != ?`)
          .bind(nowIso, ownerEmail, targetSlug)
          .run();

        if (existingOwner === ownerEmail) {
          await db
            .prepare(`UPDATE business_domains SET is_primary = 1, updated_at = ? WHERE subdomain = ? AND LOWER(user_email) = ?`)
            .bind(nowIso, targetSlug, ownerEmail)
            .run();
        } else {
          await db
            .prepare(
              `INSERT INTO business_domains (subdomain, user_email, is_primary, created_at, updated_at)
               VALUES (?, ?, 1, ?, ?)
               ON CONFLICT(subdomain) DO NOTHING`
            )
            .bind(targetSlug, ownerEmail, nowIso, nowIso)
            .run();

          const verifyRow: any = await db
            .prepare(`SELECT user_email FROM business_domains WHERE subdomain = ? LIMIT 1`)
            .bind(targetSlug)
            .first()
            .catch(() => null);
          if (!verifyRow || String(verifyRow.user_email || '').toLowerCase().trim() !== ownerEmail) {
            return domainJson(
              { ok: false, error: 'That subdomain was just claimed by someone else. Please pick another.' },
              409
            );
          }
        }

        // Cap legacy redirect aliases at 5 most recent so users cannot hoard arbitrary subdomains
        try {
          const aliasRows: any = await db
            .prepare(
              `SELECT subdomain FROM business_domains WHERE LOWER(user_email) = ? AND is_primary = 0 ORDER BY updated_at DESC`
            )
            .bind(ownerEmail)
            .all();
          const aliasList = Array.isArray(aliasRows?.results) ? aliasRows.results : [];
          if (aliasList.length > 5) {
            for (const stale of aliasList.slice(5)) {
              await db
                .prepare(`DELETE FROM business_domains WHERE subdomain = ? AND LOWER(user_email) = ? AND is_primary = 0`)
                .bind(stale.subdomain, ownerEmail)
                .run()
                .catch(() => {});
            }
          }
        } catch {}

        await db
          .prepare(`UPDATE business_profile SET subdomain = ?, updated_at = ? WHERE LOWER(user_email) = ?`)
          .bind(targetSlug, nowIso, ownerEmail)
          .run()
          .catch(() => {});

        const updatedState = await getUserDomainState(db, ownerEmail);
        return domainJson({
          ok: true,
          subdomain: updatedState.subdomain || targetSlug,
          domainUrl: buildSubdomainOrigin(updatedState.subdomain || targetSlug),
          aliases: updatedState.aliases,
        });
      }

      if (url.pathname === '/api/domains/release-alias' && request.method === 'POST') {
        if (session.isWorkerSession && !session.isAssignedAdmin) {
          return domainJson(
            { ok: false, error: 'Only the business owner or an authorized admin can manage domains.' },
            403
          );
        }
        const body: any = await request.json().catch(() => ({}));
        const targetAlias = sanitizeSubdomainSlug(body?.subdomain);
        if (!targetAlias) {
          return domainJson({ ok: false, error: 'Subdomain alias is required.' }, 400);
        }
        await db
          .prepare(`DELETE FROM business_domains WHERE subdomain = ? AND LOWER(user_email) = ? AND is_primary = 0`)
          .bind(targetAlias, ownerEmail)
          .run();
        const updatedState = await getUserDomainState(db, ownerEmail);
        return domainJson({ ok: true, aliases: updatedState.aliases });
      }

      if (url.pathname === '/api/domains/search-visibility' && request.method === 'POST') {
        if (session.isWorkerSession && !session.isAssignedAdmin) {
          return domainJson(
            { ok: false, error: 'Only the business owner or an authorized admin can update search visibility.' },
            403
          );
        }
        const body: any = await request.json().catch(() => ({}));
        let nextKeys: string[];
        if (Array.isArray(body?.hiddenFromSearchPages)) {
          nextKeys = sanitizeHiddenSearchPageKeys(body.hiddenFromSearchPages);
        } else {
          const pageKey = String(body?.pageKey || '').toLowerCase().trim();
          if (!ALLOWED_SEARCH_VISIBILITY_KEYS.has(pageKey)) {
            return domainJson({ ok: false, error: 'Invalid page key.' }, 400);
          }
          const hidden = Boolean(body?.hidden);
          const current = new Set(await getHiddenSearchPages(db, ownerEmail));
          if (hidden) {
            current.add(pageKey);
          } else {
            current.delete(pageKey);
          }
          nextKeys = Array.from(current);
        }
        const savedKeys = await setHiddenSearchPages(db, ownerEmail, nextKeys);
        return domainJson({ ok: true, hiddenFromSearchPages: savedKeys });
      }
    }

    // 2f. List all stored users & emails from Cloudflare (/api/users/all) with trial/grace visibility
    if (url.pathname === '/api/users/all') {
      const db = getD1Database(env);
      let users: any[] = [];
      if (db) {
        try {
          await ensureD1Tables(db);
          const rows: any = await db.prepare('SELECT * FROM users ORDER BY last_login DESC').all();
          if (rows && Array.isArray(rows.results)) {
            users = rows.results.map((u: any) => mapDbRowToBrivuUser(u));
          }
        } catch (_) {}
      }
      const summary = {
        total: users.length,
        subscribed: users.filter((u) => u.trialPhase === 'subscribed').length,
        freeTrial: users.filter((u) => u.trialPhase === 'free_trial').length,
        gracePeriod: users.filter((u) => u.trialPhase === 'grace_period').length,
        graceExpired: users.filter(
          (u) => u.trialPhase === 'grace_expired' || u.trialPhase === 'grace_expired_purged'
        ).length,
      };
      return new Response(
        JSON.stringify({
          ok: true,
          success: true,
          users,
          emails: users.map((u) => u.email),
          total: users.length,
          summary,
          timestamp: new Date().toISOString(),
        }),
        {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    // 2g. Sync Trial Start & Subscription Status (/api/subscription/sync)
    if (url.pathname === '/api/subscription/sync' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        const bucket = getR2Bucket(env);
        const body: any = await request.json().catch(() => ({}));
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        await ensureD1Tables(db);
        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          body?.userEmail ||
          body?.email ||
          ''
        ).toLowerCase().trim();

        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const session = sessionCheck.session;
        const userEmail = session?.userEmail || requestedEmail;
        if (!userEmail || !userEmail.includes('@') || userEmail.startsWith('brivu-usr-')) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Valid account email is required.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (session && requestedEmail && requestedEmail !== session.userEmail) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Forbidden: email mismatch with active session.' }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const existingRow: any = await db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
          .bind(userEmail, userEmail)
          .first()
          .catch(() => null);

        const nowIso = new Date().toISOString();
        const nowMs = Date.now();
        const incomingInstallDate = body?.installDate;
        const incomingStatus = String(body?.subscriptionStatus || '').toLowerCase().trim();
        const playVerifiedNoPurchase = body?.playVerifiedNoPurchase === true;
        const MAX_REAL_EXPIRY_MS = Date.UTC(2050, 0, 1);
        const parsedIncomingExpMs = typeof body?.subscriptionExpiresAt === 'string'
          ? Date.parse(body.subscriptionExpiresAt)
          : NaN;
        const incomingExpiresAt =
          Number.isFinite(parsedIncomingExpMs) &&
          parsedIncomingExpMs > nowMs &&
          parsedIncomingExpMs < MAX_REAL_EXPIRY_MS
            ? new Date(parsedIncomingExpMs).toISOString()
            : null;

        // Protect existing authenticated accounts against unauthenticated subscription spoofing
        const hasAuthCredential = Boolean(existingRow && (existingRow.password_hash || existingRow.google_sub));
        if (!session && hasAuthCredential) {
          // Only read/evaluate server-recorded expiry; never let unauthenticated callers mutate subscription status
          const currentTrial = computeUserTrialState(existingRow, nowMs);
          if (currentTrial.isGracePeriodExpired && !currentTrial.isSubscribed) {
            const purgeRes = await purgeUserQrAndCloudData(db, bucket, userEmail);
            return new Response(
              JSON.stringify({
                ok: true,
                success: true,
                isSubscribed: false,
                gracePeriodExpired: purgeRes.ok,
                purged: purgeRes.ok,
                purgeDetails: purgeRes,
                trialInfo: computeUserTrialState({ ...existingRow, grace_purged_at: purgeRes.ok ? purgeRes.purgedAt : existingRow.grace_purged_at }, nowMs),
                message: 'Your trial ended. Please you are advised to upgrade to a Basic plan to continue hosting your QR codes info. Thank you.',
              }),
              { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({
              ok: currentTrial.isSubscribed,
              success: currentTrial.isSubscribed,
              isSubscribed: currentTrial.isSubscribed,
              authRequired: !currentTrial.isSubscribed,
              gracePeriodExpired: false,
              purged: false,
              error: currentTrial.isSubscribed ? undefined : 'Session authentication required to update subscription status.',
              trialInfo: currentTrial,
            }),
            { status: currentTrial.isSubscribed ? 200 : 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const earliestTrialStart = pickEarliestValidPastIso(
          nowIso,
          existingRow?.trial_started_at,
          existingRow?.created_at,
          incomingInstallDate
        );

        let nextStatus = existingRow?.subscription_status || 'none';
        let nextTier: string = existingRow?.subscription_tier || 'basic';
        let nextExpiresAt: string | null = existingRow?.subscription_expires_at || null;
        let nextGracePurgedAt: string | null = existingRow?.grace_purged_at || null;

        if (incomingStatus === 'active' && session) {
          const existingExpMs = existingRow?.subscription_expires_at
            ? Date.parse(String(existingRow.subscription_expires_at))
            : NaN;
          const existingValidExpiry =
            Number.isFinite(existingExpMs) &&
            existingExpMs > nowMs &&
            existingExpMs < MAX_REAL_EXPIRY_MS
              ? new Date(existingExpMs).toISOString()
              : null;

          const planKey = String(body?.planId || '').toLowerCase().trim();
          const fallbackDays = planKey === '1-year' ? 365 : planKey === '6-months' ? 183 : 31;
          const validFutureExpiry =
            incomingExpiresAt ||
            existingValidExpiry ||
            new Date(nowMs + fallbackDays * DAY_MS).toISOString();

          nextStatus = 'active';
          nextTier = normalizeWorkerSubscriptionTier(body?.tierId || body?.planTier || body?.planName);
          nextExpiresAt = validFutureExpiry;
          nextGracePurgedAt = null;
        } else if (existingRow) {
          const existingExpMs = existingRow.subscription_expires_at ? Date.parse(existingRow.subscription_expires_at) : NaN;
          if (String(existingRow.subscription_status || '').toLowerCase() === 'active') {
            if (playVerifiedNoPurchase && (!existingRow.subscription_expires_at || (!isNaN(existingExpMs) && existingExpMs <= nowMs))) {
              // Only downgrade when Google Play on the owner's signed-in device explicitly verified no active purchase remains
              nextStatus = 'expired';
            } else if (!isNaN(existingExpMs) && existingExpMs + 14 * DAY_MS <= nowMs) {
              // Past the 14-day auto-renewal buffer
              nextStatus = 'expired';
            }
          }
        }

        if (existingRow) {
          await db
            .prepare(`
              UPDATE users
              SET trial_started_at = ?,
                  subscription_status = ?,
                  subscription_tier = ?,
                  subscription_expires_at = ?,
                  grace_purged_at = ?,
                  updated_at = ?
              WHERE id = ?
            `)
            .bind(
              earliestTrialStart,
              nextStatus,
              nextTier,
              nextExpiresAt,
              nextGracePurgedAt,
              nowIso,
              existingRow.id
            )
            .run();
        } else {
          await db
            .prepare(`
              INSERT INTO users (id, email, name, provider, trial_started_at, subscription_status, subscription_tier, subscription_expires_at, grace_purged_at, created_at, updated_at, last_login)
              VALUES (?, ?, ?, 'google', ?, ?, ?, ?, NULL, ?, ?, ?)
            `)
            .bind(
              userEmail,
              userEmail,
              userEmail.split('@')[0],
              earliestTrialStart,
              nextStatus,
              nextTier,
              nextExpiresAt,
              earliestTrialStart,
              nowIso,
              nowIso
            )
            .run();
        }

        const refreshedRow: any = await db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
          .bind(userEmail, userEmail)
          .first()
          .catch(() => ({
            id: userEmail,
            email: userEmail,
            trial_started_at: earliestTrialStart,
            subscription_status: nextStatus,
            subscription_tier: nextTier,
            subscription_expires_at: nextExpiresAt,
            grace_purged_at: nextGracePurgedAt,
            created_at: existingRow?.created_at || earliestTrialStart,
          }));

        const trialInfo = computeUserTrialState(refreshedRow, nowMs);
        invalidateCachePattern('qrCache:');

        if (trialInfo.isGracePeriodExpired && !trialInfo.isSubscribed) {
          const purgeRes = await purgeUserQrAndCloudData(db, bucket, userEmail);
          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              isSubscribed: false,
              gracePeriodExpired: purgeRes.ok,
              purged: purgeRes.ok,
              purgeDetails: purgeRes,
              trialInfo: {
                ...trialInfo,
                gracePurgedAt: purgeRes.ok ? purgeRes.purgedAt : trialInfo.gracePurgedAt,
                trialPhase: purgeRes.ok ? 'grace_expired_purged' : trialInfo.trialPhase,
              },
              message: purgeRes.ok
                ? 'Your trial ended. Please you are advised to upgrade to a Basic plan to continue hosting your QR codes info. Thank you.'
                : 'Subscription status verified.',
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            isSubscribed: Boolean(trialInfo.isSubscribed),
            gracePeriodExpired: false,
            purged: false,
            trialInfo,
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2h. User-Scoped QR + Cloud File Purge (/api/qr/purge-user)
    if (url.pathname === '/api/qr/purge-user' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        const bucket = getR2Bucket(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Database not bound on server.' }),
            { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        await ensureD1Tables(db);
        const session = await resolveAuthenticatedSession(request, db);
        const body: any = await request.json().catch(() => ({}));
        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          body?.userEmail ||
          body?.email ||
          ''
        ).toLowerCase().trim();

        const targetEmail = session?.userEmail || requestedEmail;
        if (!targetEmail || !targetEmail.includes('@')) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Valid account email is required.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (session && requestedEmail && requestedEmail !== session.userEmail) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Forbidden: session mismatch.' }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Verify D1 status first — never delete if user is subscribed or still inside trial/grace period
        const trialState = await getUserTrialState(db, targetEmail);
        if (!trialState || trialState.isSubscribed || !trialState.isGracePeriodExpired) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              skipped: true,
              isSubscribed: Boolean(trialState?.isSubscribed),
              gracePeriodExpired: false,
              error: trialState?.isSubscribed
                ? 'Account has an active subscription. QR data cannot be deleted.'
                : 'Trial or grace period is still active.',
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (!session && !trialState.isGracePeriodExpired) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Authentication required to purge QR cloud data.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        const purgeRes = await purgeUserQrAndCloudData(db, bucket, targetEmail);
        return new Response(
          JSON.stringify({
            ...purgeRes,
            success: purgeRes.ok,
            isSubscribed: purgeRes.skippedReason === 'user_is_subscribed',
            gracePeriodExpired: purgeRes.ok,
            message: purgeRes.ok
              ? 'QR code info and cloud QR files have been permanently deleted.'
              : 'Skipped deletion because user is subscribed or still within trial/grace period.',
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2i. Admin-Protected Expired Trials Sweep (/api/admin/purge-expired-trials)
    if (url.pathname === '/api/admin/purge-expired-trials' && request.method === 'POST') {
      const adminAuth = verifyAdminSecretRequest(request, env);
      if (!adminAuth.ok) {
        return new Response(
          JSON.stringify({ ok: false, error: adminAuth.error }),
          { status: adminAuth.status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
      try {
        const body: any = await request.json().catch(() => ({}));
        const result = await runScheduledGracePurgeSweep(env, {
          treatLegacyCreatedAtAsTrialStart: Boolean(body?.includeLegacyCreatedAt),
          limit: Number(body?.limit) || 200,
        });
        return new Response(
          JSON.stringify({ ok: true, success: true, ...result, timestamp: new Date().toISOString() }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // DELETE /api/receipts/:id - Delete receipt from D1 receipts table and update D1 backups + tombstones
    if (url.pathname.startsWith('/api/receipts/') && request.method === 'DELETE') {
      try {
        const receiptId = decodeURIComponent(url.pathname.replace('/api/receipts/', '')).trim();
        const db = getD1Database(env);
        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          url.searchParams.get('email') ||
          url.searchParams.get('user_id') ||
          ''
        ).toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail);

        if (db && sessionCheck.session?.isAssignedAdmin && sessionCheck.session.businessOwnerEmail) {
          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            sessionCheck.session.businessOwnerEmail,
            sessionCheck.session.userEmail,
            sessionCheck.session.workerId
          );
          if (!adminRes.found || adminRes.deactivated || !adminRes.permissions?.delete) {
            return new Response(
              JSON.stringify({ ok: false, error: 'Permission denied: admin Delete permission is required to delete receipts.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        } else if (db && sessionCheck.session?.isWorkerSession && sessionCheck.session.workerId && userEmail) {
          const staffRow: any = await db
            .prepare('SELECT * FROM staff_directory WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
            .bind(sessionCheck.session.workerId, userEmail)
            .first()
            .catch(() => null);
          const worker = staffRow ? parseWorkerRow(staffRow) : null;
          if (!worker || worker.isActive === false || !worker.orderPermissions?.deleteReceipts) {
            return new Response(
              JSON.stringify({ ok: false, error: 'Permission denied: deleteReceipts permission required.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        }

        if (db && receiptId) {
          await ensureD1Tables(db);
          if (userEmail && userEmail.includes('@')) {
            await db.prepare('DELETE FROM receipts WHERE (LOWER(id) = ? OR LOWER(receipt_number) = ?) AND LOWER(user_email) = ?')
              .bind(receiptId.toLowerCase(), receiptId.toLowerCase(), userEmail).run();
            try {
              const bRow: any = await db.prepare('SELECT backup_data FROM backups WHERE id = ?').bind(`user_${userEmail}`).first();
              if (bRow?.backup_data) {
                const bData = JSON.parse(bRow.backup_data);
                const prevDeleted = Array.isArray(bData.deletedReceiptIds) ? bData.deletedReceiptIds : [];
                bData.deletedReceiptIds = Array.from(new Set([...prevDeleted, receiptId])).slice(-1000);
                if (Array.isArray(bData.receipts)) {
                  bData.receipts = bData.receipts.filter(
                    (r: any) =>
                      r &&
                      String(r.id || '').trim().toLowerCase() !== receiptId.toLowerCase() &&
                      String(r.receiptNumber || '').trim().toLowerCase() !== receiptId.toLowerCase()
                  );
                }
                await db.prepare('UPDATE backups SET backup_data = ?, updated_at = ? WHERE id = ?')
                  .bind(JSON.stringify(bData), new Date().toISOString(), `user_${userEmail}`).run();
              }
            } catch (_) {}
          } else {
            await db.prepare('DELETE FROM receipts WHERE id = ? OR receipt_number = ?').bind(receiptId, receiptId).run();
          }
        }

        return new Response(
          JSON.stringify({ ok: true, success: true, message: `Receipt ${receiptId} deleted from D1` }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }
    if (false) {
      try {
        const receiptId = decodeURIComponent(url.pathname.replace('/api/receipts/', '')).trim();
        const db = getD1Database(env);
        const bucket = getR2Bucket(env);
        let receipt: any = null;

        if (db && receiptId) {
          try {
            await ensureD1Tables(db);
            const row: any = await db.prepare('SELECT data_json FROM receipts WHERE id = ?').bind(receiptId).first();
            if (row && row.data_json) {
              receipt = JSON.parse(row.data_json);
            }
          } catch (_) {}
        }

        if (!receipt && bucket && receiptId) {
          try {
            const obj = await bucket.get(`receipts/${encodeURIComponent(receiptId)}.json`);
            if (obj) {
              receipt = JSON.parse(await obj.text());
              if (db && receipt) {
                try {
                  await ensureD1Tables(db);
                  await db.prepare(`
                    INSERT INTO receipts (id, user_email, receipt_number, total, data_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json
                  `).bind(receiptId, receipt.userEmail || receipt.email || 'global', receipt.receiptNumber || receiptId, receipt.total || 0, JSON.stringify(receipt), receipt.createdAt || new Date().toISOString()).run();
                } catch (_) {}
              }
            }
          } catch (_) {}
        }

        const acceptHeader = request.headers.get('Accept') || '';
        if (acceptHeader.includes('application/json')) {
          if (receipt) {
            return new Response(JSON.stringify({ ok: true, success: true, receipt }), {
              status: 200,
              headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
            });
          }
          return new Response(JSON.stringify({ ok: false, error: 'Receipt not found' }), {
            status: 404,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }

        const isQuotation = receipt?.documentType === 'quotation';
        const isInvoice = receipt?.documentType === 'invoice';
        const isBillStyle = isQuotation || isInvoice;
        const docTitle = isQuotation
          ? `Quotation #${receipt?.receiptNumber || receiptId}`
          : isInvoice
          ? `Invoice #${receipt?.receiptNumber || receiptId}`
          : `Receipt #${receipt?.receiptNumber || receiptId}`;
        const bizName = receipt?.businessSnapshot?.name || 'Briivu Business';
        const currency = receipt?.businessSnapshot?.currency || 'UGX';
        const total = receipt?.total || 0;
        const amountPaid = receipt?.amountPaid || 0;
        const balance = receipt?.balance || (amountPaid - total);
        const items = Array.isArray(receipt?.items) ? receipt.items : [];

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${docTitle} | ${bizName}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background-color: #f8fafc;
      color: #0f172a;
      min-height: 100vh;
      padding: 1.5rem 1rem;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .receipt-container {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 1rem;
      max-width: 520px;
      width: 100%;
      padding: 2rem;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05);
      margin-bottom: 1.5rem;
    }
    .header { text-align: center; border-bottom: 2px dashed #e2e8f0; padding-bottom: 1.5rem; margin-bottom: 1.25rem; }
    .logo { width: 64px; height: 64px; object-fit: contain; border-radius: 50%; margin: 0 auto 0.75rem; display: block; border: 1px solid #e2e8f0; background: #f1f5f9; }
    .biz-name { font-size: 1.25rem; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.025em; margin-bottom: 0.25rem; }
    .biz-meta { font-size: 0.8rem; color: #64748b; line-height: 1.4; }
    .badge {
      display: inline-block;
      background: #d1fae5;
      color: #065f46;
      font-size: 0.75rem;
      font-weight: 700;
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      text-transform: uppercase;
      margin-top: 0.75rem;
    }
    .badge.invoice { background: #e0e7ff; color: #3730a3; }
    .meta-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 0.75rem;
      padding: 1rem;
      margin-bottom: 1.25rem;
      font-size: 0.85rem;
    }
    .meta-row { display: flex; justify-content: space-between; margin-bottom: 0.35rem; }
    .meta-row:last-child { margin-bottom: 0; }
    .label { color: #64748b; font-weight: 500; }
    .value { color: #0f172a; font-weight: 600; text-align: right; }
    .items-table { width: 100%; border-collapse: collapse; margin-bottom: 1.25rem; font-size: 0.875rem; }
    .items-table th { background: #f1f5f9; color: #475569; font-weight: 600; text-align: left; padding: 0.65rem 0.75rem; border-bottom: 1px solid #cbd5e1; }
    .items-table th:last-child { text-align: right; }
    .items-table td { padding: 0.75rem; border-bottom: 1px solid #f1f5f9; color: #1e293b; }
    .items-table td:last-child { text-align: right; font-weight: 600; }
    .summary-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 1rem; margin-bottom: 1.25rem; font-size: 0.9rem; }
    .summary-row { display: flex; justify-content: space-between; margin-bottom: 0.5rem; }
    .summary-row.total { font-size: 1.15rem; font-weight: 800; color: #0f172a; border-top: 1px solid #e2e8f0; padding-top: 0.65rem; margin-top: 0.5rem; }
    .footer-note { text-align: center; font-size: 0.75rem; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 1rem; }
    .btn {
      display: block;
      width: 100%;
      background: #0f172a;
      color: #ffffff;
      text-align: center;
      padding: 0.85rem;
      border-radius: 0.75rem;
      font-weight: 600;
      font-size: 0.9rem;
      text-decoration: none;
      margin-top: 1rem;
      transition: background 0.2s;
      cursor: pointer;
      border: none;
    }
    .btn:hover { background: #1e293b; }
    .empty-state { text-align: center; padding: 3rem 1rem; color: #64748b; }
  </style>
</head>
<body>
  <div class="receipt-container">
    ${receipt ? `
      <div class="header">
        ${receipt.businessSnapshot?.logo ? `<img src="${receipt.businessSnapshot.logo}" class="logo" alt="Logo">` : ''}
        <div class="biz-name">${receipt.businessSnapshot?.name || 'Briivu Business'}</div>
        <div class="biz-meta">
          ${receipt.businessSnapshot?.address ? `${receipt.businessSnapshot.address}<br>` : ''}
          ${receipt.businessSnapshot?.phone ? `Tel: ${receipt.businessSnapshot.phone}` : ''}
          ${receipt.businessSnapshot?.taxNumber ? `<br>TIN/VAT: ${receipt.businessSnapshot.taxNumber}` : ''}
        </div>
        <div class="badge ${isBillStyle ? 'invoice' : ''}">${isQuotation ? 'Official Quotation' : isInvoice ? 'Official Invoice' : 'Verified Receipt'}</div>
      </div>

      <div class="meta-box">
        <div class="meta-row">
          <span class="label">${isQuotation ? 'Quotation No' : isInvoice ? 'Invoice No' : 'Receipt No'}</span>
          <span class="value">${receipt.receiptNumber || 'N/A'}</span>
        </div>
        <div class="meta-row">
          <span class="label">Date & Time</span>
          <span class="value">${receipt.createdAt ? new Date(receipt.createdAt).toLocaleString() : 'N/A'}</span>
        </div>
        ${receipt.customerName ? `
          <div class="meta-row">
            <span class="label">Customer</span>
            <span class="value">${receipt.customerName}</span>
          </div>
        ` : ''}
        ${receipt.customerPhone ? `
          <div class="meta-row">
            <span class="label">Cust Phone</span>
            <span class="value">${receipt.customerPhone}</span>
          </div>
        ` : ''}
        ${!isBillStyle ? `
          <div class="meta-row">
            <span class="label">Payment Method</span>
            <span class="value">${receipt.paymentMethod || 'Cash'}</span>
          </div>
        ` : ''}
        ${receipt.dueDate ? `
          <div class="meta-row">
            <span class="label">${isQuotation ? 'Valid Until' : 'Due Date'}</span>
            <span class="value">${receipt.dueDate}</span>
          </div>
        ` : ''}
      </div>

      <table class="items-table">
        <thead>
          <tr>
            <th>Item / Description</th>
            <th>Qty</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((item: any) => `
            <tr>
              <td>
                <div style="font-weight: 600;">${item.name}</div>
                ${item.unitPrice ? `<div style="font-size: 0.75rem; color: #64748b;">${item.quantity} × ${currency} ${Number(item.unitPrice).toLocaleString()}</div>` : ''}
              </td>
              <td>${item.quantity || 1}</td>
              <td>${currency} ${Number(item.subtotal || (item.quantity * item.unitPrice) || 0).toLocaleString()}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div class="summary-box">
        <div class="summary-row">
          <span class="label">Subtotal</span>
          <span class="value">${currency} ${Number(receipt.subtotal || 0).toLocaleString()}</span>
        </div>
        ${receipt.discountAmount && receipt.discountAmount > 0 ? `
          <div class="summary-row">
            <span class="label">Discount</span>
            <span class="value" style="color: #ef4444;">-${currency} ${Number(receipt.discountAmount).toLocaleString()}</span>
          </div>
        ` : ''}
        <div class="summary-row total">
          <span>TOTAL</span>
          <span>${currency} ${Number(receipt.total || 0).toLocaleString()}</span>
        </div>
        <div class="summary-row" style="margin-top: 0.5rem; font-size: 0.85rem;">
          <span class="label">Amount Paid</span>
          <span class="value">${currency} ${Number(receipt.amountPaid || 0).toLocaleString()}</span>
        </div>
        ${balance > 0 ? `
          <div class="summary-row" style="font-size: 0.85rem;">
            <span class="label">Change Due</span>
            <span class="value">${currency} ${Number(balance).toLocaleString()}</span>
          </div>
        ` : balance < 0 ? `
          <div class="summary-row" style="font-size: 0.85rem; color: #ef4444;">
            <span class="label">Balance Due</span>
            <span class="value">${currency} ${Number(Math.abs(balance)).toLocaleString()}</span>
          </div>
        ` : ''}
      </div>

      ${receipt.notes ? `
        <div style="background: #fefce8; border: 1px solid #fde047; border-radius: 0.75rem; padding: 0.85rem; font-size: 0.8rem; color: #854d0e; margin-bottom: 1.25rem;">
          <strong>Notes:</strong> ${receipt.notes}
        </div>
      ` : ''}

      <div class="footer-note">
        Receipt ID: ${receipt.id}<br>
        🔒 Securely Verified & Synced via Briivu Cloud
      </div>

      <button class="btn" onclick="window.print()">Print / Save as PDF</button>
    ` : `
      <div class="empty-state">
        <h2>Receipt Not Found</h2>
        <p style="margin-top: 0.5rem; font-size: 0.85rem;">The requested receipt or invoice record could not be found or has not been synchronized to cloud storage yet.</p>
        <a href="/" class="btn" style="margin-top: 1.5rem;">Return to Briivu</a>
      </div>
    `}
  </div>
</body>
</html>`;

        return new Response(html, {
          status: receipt ? 200 : 404,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'text/html; charset=utf-8',
          },
        });
      } catch (err: any) {
        return new Response('Error loading receipt: ' + String(err?.message || err), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain' },
        });
      }
    }

    // 2c. Single Receipt Sync endpoint (/api/receipts) - D1 ONLY (never saved to R2)
    if (url.pathname === '/api/receipts' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        const receipt: any = await request.json().catch(() => ({}));
        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          receipt?.userEmail ||
          url.searchParams.get('email') ||
          ''
        ).toLowerCase().trim();

        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail) || 'global';

        if (receipt && receipt.id && db) {
          try {
            await ensureD1Tables(db);
            const items = Array.isArray(receipt.items) ? receipt.items : [];
            const compactItems = items.map((it: any) => ({
              id: it.id || undefined,
              name: it.name || it.description || '',
              quantity: Number(it.quantity || 1),
              unitPrice: Number(it.unitPrice || it.price || 0),
              subtotal: Number(it.subtotal || it.total || (it.quantity * it.unitPrice) || 0),
              n: it.name || it.description || '',
              q: Number(it.quantity || 1),
              p: Number(it.unitPrice || it.price || 0),
              t: Number(it.subtotal || it.total || (it.quantity * it.unitPrice) || 0),
            }));
            const customerObj = receipt.customer || {
              name: receipt.customerName || '',
              phone: receipt.customerPhone || '',
              email: receipt.customerEmail || '',
            };
            const itemsJson = JSON.stringify(compactItems);
            const customerJson = JSON.stringify({
              name: customerObj.name || '',
              phone: customerObj.phone || '',
              email: customerObj.email || '',
            });

            // Compact data_json omitting base64/pdf bytes (PDFs are generated locally on demand)
            const compactData = {
              id: receipt.id,
              receiptNumber: receipt.receiptNumber || receipt.id,
              documentType: receipt.documentType || 'receipt',
              status: receipt.status || undefined,
              total: Number(receipt.total || 0),
              subtotal: Number(receipt.subtotal || 0),
              discountAmount: Number(receipt.discountAmount || 0),
              taxAmount: Number(receipt.taxAmount || 0),
              amountPaid: Number(receipt.amountPaid ?? receipt.total ?? 0),
              balance: Number(receipt.balance || 0),
              paymentMethod: receipt.paymentMethod || 'cash',
              currency: receipt.currency || 'UGX',
              customerName: receipt.customerName || customerObj.name || '',
              customerPhone: receipt.customerPhone || customerObj.phone || '',
              customerEmail: receipt.customerEmail || customerObj.email || '',
              items: compactItems,
              customer: customerObj,
              notes: receipt.notes || '',
              dueDate: receipt.dueDate || undefined,
              createdAt: receipt.createdAt || new Date().toISOString(),
            };

            await db.prepare(`
              INSERT INTO receipts (id, user_email, receipt_number, total, data_json, items_json, customer_json, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET 
                user_email = excluded.user_email,
                receipt_number = excluded.receipt_number,
                total = excluded.total,
                data_json = excluded.data_json,
                items_json = excluded.items_json,
                customer_json = excluded.customer_json
            `).bind(
              receipt.id,
              userEmail,
              receipt.receiptNumber || receipt.id,
              Number(receipt.total || 0),
              JSON.stringify(compactData),
              itemsJson,
              customerJson,
              receipt.createdAt || new Date().toISOString()
            ).run();

            // Also keep the owner's backups record updated with this receipt
            if (userEmail && userEmail.includes('@') && !userEmail.startsWith('brivu-usr-')) {
              try {
                const bRow: any = await db.prepare('SELECT backup_data FROM backups WHERE id = ?').bind(`user_${userEmail}`).first();
                let bData: any = null;
                if (bRow?.backup_data) {
                  try { bData = JSON.parse(bRow.backup_data); } catch (_) {}
                }
                if (!bData) {
                  bData = {
                    version: 1,
                    exportedAt: new Date().toISOString(),
                    profile: { name: '', currency: 'UGX' },
                    receipts: [],
                    inventoryProducts: [],
                    customers: [],
                  };
                }
                if (!Array.isArray(bData.receipts)) {
                  bData.receipts = [];
                }
                if (Array.isArray(bData.deletedReceiptIds)) {
                  bData.deletedReceiptIds = bData.deletedReceiptIds.filter(
                    (id: any) => String(id || '').trim().toLowerCase() !== String(receipt.id).trim().toLowerCase()
                  );
                }
                const existingIdx = bData.receipts.findIndex((r: any) => r.id === receipt.id || r.receiptNumber === receipt.receiptNumber);
                if (existingIdx >= 0) {
                  bData.receipts[existingIdx] = { ...bData.receipts[existingIdx], ...compactData };
                } else {
                  bData.receipts.unshift(compactData);
                }
                await db.prepare(`
                  INSERT INTO backups (id, user_email, backup_data, updated_at)
                  VALUES (?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET 
                    backup_data = excluded.backup_data,
                    user_email = excluded.user_email,
                    updated_at = excluded.updated_at
                `).bind(`user_${userEmail}`, userEmail, JSON.stringify(bData), new Date().toISOString()).run();
              } catch (bErr) {
                console.warn('Backup sync on receipt save note:', bErr);
              }
            }
          } catch (insertErr) {
            console.error('Error inserting receipt into D1:', insertErr);
          }
        }

        return new Response(
          JSON.stringify({ ok: true, success: true, message: 'Receipt synchronized' }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 3. File Upload endpoint (/api/files/upload)
    if (url.pathname === '/api/files/upload' && request.method === 'POST') {
      try {
        const bucket = getR2Bucket(env);
        const db = getD1Database(env);
        const body: any = await request.json().catch(() => ({}));
        const {
          filename,
          data,
          mimeType = 'application/octet-stream',
          folder = 'photos',
          customKey,
          slotId,
          ownerKey,
        } = body;

        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          body?.userEmail ||
          body?.email ||
          url.searchParams.get('email') ||
          ''
        ).toLowerCase().trim();

        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail);

        const lowerFolder = (folder || '').toLowerCase().trim();
        const lowerFilename = (filename || '').toLowerCase().trim();
        const lowerMime = String(mimeType || '').toLowerCase().trim();
        const hasValidEmail = Boolean(userEmail && userEmail.includes('@') && !userEmail.startsWith('brivu-usr-'));
        const cleanOwnerKey = String(ownerKey || '').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 64);

        if (!hasValidEmail && !(lowerFolder === 'menu' && cleanOwnerKey)) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              error: 'Authentication required. File uploads are restricted to logged-in users with a valid email address.',
            }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Server-side trial / grace period enforcement for QR & file uploads (checked against admin/owner account)
        const ownerEmailForTrial = hasValidEmail
          ? userEmail
          : await resolveOwnerEmailFromAssetKey(db, cleanOwnerKey ? [`menu-public/${cleanOwnerKey}/menu_main.webp`] : []);
        if (db && ownerEmailForTrial) {
          await ensureUserTrialStart(db, ownerEmailForTrial);
          const trialState = await getUserTrialState(db, ownerEmailForTrial);
          if (trialState && trialState.isExpired && !trialState.isSubscribed) {
            if (trialState.isGracePeriodExpired) {
              await purgeUserQrAndCloudData(db, bucket, ownerEmailForTrial);
            }
            return new Response(
              JSON.stringify({
                ok: false,
                success: false,
                requiresSubscription: true,
                gracePeriodExpired: trialState.isGracePeriodExpired,
                error: trialState.isGracePeriodExpired
                  ? 'Your grace period has ended without a subscription. QR files were removed from cloud. Subscribe to Basic to upload again.'
                  : 'Your 7-day free trial has ended. Subscribe to Basic to upload QR photos or menu images.',
              }),
              { status: 402, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        }

        // Photo-only R2 storage across ALL plans — generated receipts, invoices, quotations & PDFs are stored as D1 data only
        const ALLOWED_R2_FOLDERS = new Set([
          'photos',
          'menu',
          'events',
          'signatures',
          'avatars',
          'manual_uploads',
        ]);
        const isPdfUpload = lowerMime === 'application/pdf' || lowerFilename.endsWith('.pdf');
        const isImageUpload =
          lowerMime.startsWith('image/') ||
          /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(lowerFilename) ||
          (typeof data === 'string' && data.startsWith('data:image/'));
        const isDisallowedExt =
          isPdfUpload ||
          lowerFilename.endsWith('.json') ||
          lowerFilename.endsWith('.csv') ||
          lowerFilename.endsWith('.txt');
        const isAllowedR2Upload = !isDisallowedExt && ALLOWED_R2_FOLDERS.has(lowerFolder) && isImageUpload;

        if (!isAllowedR2Upload) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              error:
                'Only photos can be saved in cloud storage. Receipts, invoices, quotations, and PDF reports are stored in your database and generated on demand.',
            }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Fixed key for logo, signature, and replaceable menu photos to preserve a single permanent link
        const isSignature = lowerFolder === 'signatures' || lowerFilename.includes('signature');
        const isLogo =
          lowerFolder === 'photos' &&
          !lowerFilename.includes('qr_logo') &&
          !lowerFilename.startsWith('gbp_') &&
          (lowerFilename.includes('logo') || lowerFilename === 'logo.webp');

        let cleanFilename = (filename || `file_${Date.now()}`).replace(/[^a-zA-Z0-9_.-]/g, '_');
        let fileType = 'file';
        let key = '';

        if (isSignature && hasValidEmail) {
          cleanFilename = 'signature.webp';
          fileType = 'signature';
          key = `users/${encodeURIComponent(userEmail)}/signature.webp`;
        } else if (isLogo && hasValidEmail) {
          cleanFilename = 'logo.webp';
          fileType = 'logo';
          key = `users/${encodeURIComponent(userEmail)}/logo.webp`;
        } else if (lowerFolder === 'menu') {
          fileType = 'menu_image';
          const allowedUserPrefixes = hasValidEmail
            ? [
                `users/${encodeURIComponent(userEmail)}/menu/`,
                `users/${userEmail}/menu/`,
              ]
            : [];
          const allowedPublicPrefix = cleanOwnerKey ? `menu-public/${cleanOwnerKey}/` : '';
          const rawCustomKey = typeof customKey === 'string' ? customKey.trim() : '';
          let decodedCustomKey = rawCustomKey;
          try {
            decodedCustomKey = decodeURIComponent(rawCustomKey).trim();
          } catch {}
          const customCandidates = Array.from(new Set([rawCustomKey, decodedCustomKey].filter(Boolean)));
          const matchedCustomKey = customCandidates.find(
            (cand) =>
              !cand.includes('..') &&
              (allowedUserPrefixes.some((p) => cand.startsWith(p)) ||
                (allowedPublicPrefix && cand.startsWith(allowedPublicPrefix)))
          );

          if (matchedCustomKey) {
            key =
              hasValidEmail && matchedCustomKey.startsWith(`users/${userEmail}/`)
                ? `users/${encodeURIComponent(userEmail)}/${matchedCustomKey.slice(`users/${userEmail}/`.length)}`
                : matchedCustomKey;
            cleanFilename = key.split('/').pop() || cleanFilename;
          } else {
            const extMatch = cleanFilename.match(/\.(webp|png|jpe?g|gif)$/i);
            const ext = extMatch ? extMatch[1].toLowerCase() : 'webp';
            const cleanSlot = String(slotId || `menu_${Date.now()}`)
              .replace(/[^a-zA-Z0-9_-]/g, '_')
              .slice(0, 64);
            cleanFilename = `${cleanSlot}.${ext}`;
            key = hasValidEmail
              ? `users/${encodeURIComponent(userEmail)}/menu/${cleanFilename}`
              : `menu-public/${cleanOwnerKey}/${cleanFilename}`;
          }
        } else {
          const userPrefix = hasValidEmail ? `users/${encodeURIComponent(userEmail)}/` : '';
          key = `${userPrefix}${lowerFolder}/${Date.now()}_${cleanFilename}`;
        }

        const publicUrl = `${url.origin}/api/files/${encodeURIComponent(key)}`;

        // Calculate incoming size in bytes
        let incomingBytes = 0;
        if (typeof data === 'string') {
          const cleanBase64 = data.includes(',') ? data.split(',')[1] : data;
          incomingBytes = Math.round((cleanBase64.length * 3) / 4);
        } else if (data && typeof data === 'object' && 'byteLength' in data) {
          incomingBytes = (data as any).byteLength;
        }

        // Enforce tier-based storage limit per user account / email (unlimited for lifetime admin accounts)
        if (userEmail && !isAdminLifetimeEmail(userEmail)) {
          const entitlements = await resolveUserWorkerEntitlements(db, userEmail);
          const currentUsage = await getUserStorageUsageBytes(userEmail, env);
          if (!entitlements.isUnlimited && currentUsage + incomingBytes > entitlements.limitBytes) {
            const limitMB = entitlements.limitMB;
            const usedMB = (currentUsage / (1024 * 1024)).toFixed(1);
            const quotaMsg = `You have used up your ${entitlements.limitLabel} storage so delete some files that are no longer needed to save new files`;
            return new Response(
              JSON.stringify({
                ok: false,
                success: false,
                storageLimitExceeded: true,
                usedBytes: currentUsage,
                limitBytes: entitlements.limitBytes,
                usedMB: Number(usedMB),
                limitMB,
                limitLabel: entitlements.limitLabel,
                subscriptionTier: entitlements.tier,
                error: quotaMsg,
                message: quotaMsg,
              }),
              {
                status: 400,
                headers: {
                  ...CORS_HEADERS,
                  'Content-Type': 'application/json',
                },
              }
            );
          }
        }

        // Overwrite file in R2
        if (bucket) {
          const buffer = typeof data === 'string' ? decodeBase64ToUint8Array(data) : new Uint8Array(0);

          await bucket.put(key, buffer, {
            httpMetadata: { contentType: mimeType },
          });

          if (lowerFolder === 'menu') {
            const altKey = key.includes('%40') ? key.replace(/%40/gi, '@') : key.replace(/@/g, '%40');
            if (altKey && altKey !== key) {
              await bucket.delete(altKey).catch(() => {});
            }
          }
        }

        // In D1: Store METADATA ONLY, NEVER store data_base64
        if (db) {
          try {
            await ensureD1Tables(db);
            // If signature or logo, purge old metadata records for this user
            if ((isSignature || isLogo) && userEmail) {
              await db.prepare('DELETE FROM files WHERE user_email = ? AND file_type = ?').bind(userEmail, fileType).run();
            }
            await db.prepare(`
              INSERT INTO files (id, user_email, filename, mime_type, size, r2_key, file_type, data_base64, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
              ON CONFLICT(id) DO UPDATE SET 
                user_email = excluded.user_email,
                filename = excluded.filename,
                mime_type = excluded.mime_type,
                size = excluded.size,
                r2_key = excluded.r2_key,
                file_type = excluded.file_type,
                data_base64 = NULL,
                created_at = excluded.created_at
            `).bind(
              key,
              userEmail || null,
              cleanFilename,
              mimeType,
              incomingBytes,
              key,
              fileType,
              new Date().toISOString()
            ).run();
          } catch (d1Err) {
            console.warn('D1 file metadata note:', d1Err);
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            url: publicUrl,
            key,
            filename: cleanFilename,
            size: incomingBytes,
            message: `File ${cleanFilename} saved to Cloudflare`,
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
            },
          }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({
            ok: false,
            success: false,
            error: String(err?.message || err),
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
            },
          }
        );
      }
    }

    // 3b. File Listing endpoint (GET /api/files)
    if ((url.pathname === '/api/files' || url.pathname === '/api/files/') && request.method === 'GET') {
      const bucket = getR2Bucket(env);
      const db = getD1Database(env);
      const requestedEmail = (
        request.headers.get('X-User-Email') ||
        request.headers.get('X-User-Id') ||
        url.searchParams.get('email') ||
        url.searchParams.get('user_id') ||
        ''
      ).toLowerCase().trim();
      const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
      if (!sessionCheck.ok && sessionCheck.response) {
        return sessionCheck.response;
      }
      const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail);
      const prefixParam = url.searchParams.get('prefix') || '';
      const limit = Math.min(Number(url.searchParams.get('limit')) || 200, 500);

      const files: any[] = [];
      const seenKeys = new Set<string>();

      const isSystemBackupFile = (k: string, mimeType = '') => {
        const lower = k.toLowerCase();
        const lowerMime = mimeType.toLowerCase();
        const isJsonMeta =
          lower.endsWith('backup.json') ||
          lower.endsWith('latest_backup.json') ||
          lower.endsWith('data.json') ||
          lower.endsWith('profile.json') ||
          lower.endsWith('all_users.json');
        return (
          isJsonMeta ||
          lower.includes('/documents/') ||
          lower.startsWith('documents/') ||
          lower.includes('/receipts/') ||
          lower.startsWith('receipts/') ||
          lower.includes('/invoices/') ||
          lower.startsWith('invoices/') ||
          lower.includes('/quotations/') ||
          lower.startsWith('quotations/') ||
          lower.includes('/reports/') ||
          lower.startsWith('reports/') ||
          lower.includes('/qr_codes/') ||
          lower.startsWith('qr_codes/') ||
          lower.includes('/qr_stands/') ||
          lower.startsWith('qr_stands/') ||
          lower.endsWith('.pdf') ||
          lowerMime === 'application/pdf'
        );
      };

      const parseFileRecord = (key: string, size: number, mimeType: string, uploadedAt: string) => {
        const parts = key.split('/');
        let folder = 'files';
        let rawFilename = parts[parts.length - 1] || key;
        if (key.startsWith('users/') && parts.length >= 4) {
          folder = parts[2];
          rawFilename = parts.slice(3).join('_');
        } else if (parts.length > 1) {
          folder = parts[parts.length - 2];
        }
        const cleanFilename = rawFilename.replace(/^\d+_/, '');
        return {
          key,
          filename: cleanFilename,
          size,
          mimeType,
          uploadedAt,
          url: `${url.origin}/api/files/${encodeURIComponent(key)}`,
          folder,
        };
      };

      // If no user email provided, return empty files list to prevent data leakage
      if (!userEmail) {
        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            files: [],
            count: 0,
            message: 'User email is required to list files',
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      // 1. Fetch from R2 if bucket is bound strictly for this user email
      if (bucket && typeof bucket.list === 'function') {
        try {
          const listPrefixes: string[] = [
            `users/${encodeURIComponent(userEmail)}/`,
            `users/${userEmail}/`,
          ];
          if (prefixParam && prefixParam.startsWith('users/')) {
            listPrefixes.push(prefixParam);
          }

          for (const pfx of listPrefixes) {
            const listed = await bucket.list({ prefix: pfx, limit });
            if (listed && Array.isArray(listed.objects)) {
              for (const obj of listed.objects) {
                const mime = obj.httpMetadata?.contentType || 'application/octet-stream';
                if (isSystemBackupFile(obj.key, mime)) continue;
                if (!seenKeys.has(obj.key)) {
                  seenKeys.add(obj.key);
                  files.push(
                    parseFileRecord(
                      obj.key,
                      obj.size || 0,
                      mime,
                      obj.uploaded ? new Date(obj.uploaded).toISOString() : new Date().toISOString()
                    )
                  );
                }
              }
            }
          }
        } catch (r2Err) {
          console.warn('R2 file list note:', r2Err);
        }
      }

      // 2. Also check D1 if db is bound strictly for this user email
      if (db) {
        try {
          await ensureD1Tables(db);
          let query = 'SELECT id, filename, mime_type, size, created_at FROM files';
          const params: any[] = [];
          const whereClauses: string[] = [
            '(user_email = ? OR id LIKE ? OR id LIKE ?)'
          ];
          params.push(userEmail);
          params.push(`users/${encodeURIComponent(userEmail)}/%`);
          params.push(`users/${userEmail}/%`);

          if (whereClauses.length > 0) {
            query += ' WHERE ' + whereClauses.join(' AND ');
          }
          query += ' ORDER BY created_at DESC LIMIT ?';
          params.push(limit);

          const rows: any = await db.prepare(query).bind(...params).all();
          if (rows && Array.isArray(rows.results)) {
            for (const row of rows.results) {
              if (isSystemBackupFile(row.id, row.mime_type || '')) continue;
              if (!seenKeys.has(row.id)) {
                seenKeys.add(row.id);
                files.push(
                  parseFileRecord(
                    row.id,
                    row.size || 0,
                    row.mime_type || 'application/octet-stream',
                    row.created_at || new Date().toISOString()
                  )
                );
              }
            }
          }
        } catch (d1Err) {
          console.warn('D1 file list note:', d1Err);
        }
      }

      const totalUsedBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
      const entitlements = await resolveUserWorkerEntitlements(db, userEmail);
      const isUnlimited = entitlements.isUnlimited;
      const limitBytes = entitlements.limitBytes;
      const isExceeded = isUnlimited ? false : totalUsedBytes >= limitBytes;
      const percent = isUnlimited
        ? 0
        : Math.min(100, Math.round((totalUsedBytes / limitBytes) * 100));

      return new Response(
        JSON.stringify({
          ok: true,
          success: true,
          files,
          total: files.length,
          usedBytes: totalUsedBytes,
          limitBytes,
          usedMB: Number((totalUsedBytes / (1024 * 1024)).toFixed(2)),
          limitMB: entitlements.limitMB,
          limitLabel: entitlements.limitLabel,
          subscriptionTier: entitlements.tier,
          percent,
          isExceeded,
          isUnlimited,
          warning: isExceeded
            ? `You have used up your ${entitlements.limitLabel} storage so delete some files that are no longer needed to save new files`
            : null,
          d1Bound: Boolean(db),
          r2Bound: Boolean(bucket),
        }),
        {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    // 3c. Storage Quota endpoint (/api/storage/quota)
    if (url.pathname === '/api/storage/quota' && request.method === 'GET') {
      try {
        const db = getD1Database(env);
        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          url.searchParams.get('email') ||
          url.searchParams.get('user_id') ||
          ''
        ).toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail);

        const usedBytes = await getUserStorageUsageBytes(userEmail, env);
        const entitlements = await resolveUserWorkerEntitlements(db, userEmail);
        const isUnlimited = entitlements.isUnlimited;
        const limitBytes = entitlements.limitBytes;
        const isExceeded = isUnlimited ? false : usedBytes >= limitBytes;
        const percent = isUnlimited ? 0 : Math.min(100, Math.round((usedBytes / limitBytes) * 100));

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            userEmail,
            usedBytes,
            limitBytes,
            usedMB: Number((usedBytes / (1024 * 1024)).toFixed(2)),
            limitMB: entitlements.limitMB,
            limitLabel: entitlements.limitLabel,
            subscriptionTier: entitlements.tier,
            percent,
            isExceeded,
            isUnlimited,
            warning: isExceeded
              ? `You have used up your ${entitlements.limitLabel} storage so delete some files that are no longer needed to save new files`
              : null,
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
            },
          }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 4. File Download & Delete endpoint (/api/files/:key)
    if (url.pathname.startsWith('/api/files/')) {
      const bucket = getR2Bucket(env);
      const db = getD1Database(env);
      const key = decodeURIComponent(url.pathname.replace('/api/files/', ''));

      // Delete file
      if (request.method === 'DELETE') {
        let deletedR2 = false;
        let deletedD1 = false;
        let decodedKey = key;
        try {
          decodedKey = decodeURIComponent(key);
        } catch {}

        const isPublicMenuAssetKey = key.startsWith('menu-public/') || decodedKey.startsWith('menu-public/');
        let altKey = key.includes('%40') ? key.replace(/%40/gi, '@') : key.replace(/@/g, '%40');
        let resolvedOwnerEmail = '';
        if (!isPublicMenuAssetKey) {
          const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx);
          if (!sessionCheck.ok && sessionCheck.response) {
            return sessionCheck.response;
          }
          if (sessionCheck.session) {
            const ownerEmail = resolveStorageOwnerEmail(sessionCheck.session);
            if (sessionCheck.session.isAssignedAdmin && sessionCheck.session.businessOwnerEmail && db) {
              const adminRes = await resolveAdminAssignmentForOwner(
                db,
                sessionCheck.session.businessOwnerEmail,
                sessionCheck.session.userEmail,
                sessionCheck.session.workerId
              );
              if (!adminRes.found || adminRes.deactivated || !adminRes.permissions?.delete) {
                return new Response(
                  JSON.stringify({ ok: false, error: 'Permission denied: admin Delete permission is required to delete files.' }),
                  { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
                );
              }
            } else if (sessionCheck.session.isWorkerSession && sessionCheck.session.workerId && db) {
              const staffRow: any = await db
                .prepare('SELECT * FROM staff_directory WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
                .bind(sessionCheck.session.workerId, ownerEmail)
                .first()
                .catch(() => null);
              const worker = staffRow ? parseWorkerRow(staffRow) : null;
              const canDeleteWorkerFile = Boolean(
                worker &&
                  worker.isActive !== false &&
                  (worker.orderPermissions?.deleteStock ||
                    worker.orderPermissions?.deleteReceipts ||
                    worker.orderPermissions?.deleteExpenses ||
                    worker.qrPermissions?.uploadQrPhotosAndItems)
              );
              if (!canDeleteWorkerFile) {
                return new Response(
                  JSON.stringify({ ok: false, error: 'Permission denied: file deletion permission required.' }),
                  { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
                );
              }
            }
            resolvedOwnerEmail = ownerEmail;
            const allowedPrefixes = [
              `users/${encodeURIComponent(ownerEmail)}/`,
              `users/${ownerEmail}/`,
            ];
            const isOwned =
              allowedPrefixes.some((p) => key.startsWith(p) || decodedKey.startsWith(p));
            if (!isOwned) {
              return new Response(
                JSON.stringify({ ok: false, error: 'Forbidden: you can only delete your own files.' }),
                { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }
          }
        }
        if (!resolvedOwnerEmail) {
          const hdrEmail = (request.headers.get('X-User-Email') || request.headers.get('X-User-Id') || '').toLowerCase().trim();
          if (hdrEmail && hdrEmail.includes('@')) {
            resolvedOwnerEmail = hdrEmail;
          } else {
            const match = decodedKey.match(/^users\/([^/]+)\//i) || key.match(/^users\/([^/]+)\//i);
            if (match?.[1]) {
              try {
                const decodedOwner = decodeURIComponent(match[1]).toLowerCase().trim();
                if (decodedOwner.includes('@')) resolvedOwnerEmail = decodedOwner;
              } catch {}
            }
          }
        }

        if (bucket && key) {
          try {
            await bucket.delete(key);
            if (decodedKey !== key) await bucket.delete(decodedKey).catch(() => {});
            if (altKey && altKey !== key && altKey !== decodedKey) {
              await bucket.delete(altKey).catch(() => {});
            }
            deletedR2 = true;
          } catch {}
        }
        if (db && key) {
          try {
            await ensureD1Tables(db);
            await db.prepare(`
              DELETE FROM files 
              WHERE id IN (?, ?, ?) OR r2_key IN (?, ?, ?)
            `).bind(key, decodedKey, altKey, key, decodedKey, altKey).run();
            deletedD1 = true;
          } catch {}
          if (!resolvedOwnerEmail && isPublicMenuAssetKey) {
            resolvedOwnerEmail = (await resolveOwnerEmailFromAssetKey(db, [key, decodedKey, altKey]).catch(() => '')) || '';
          }
          if (resolvedOwnerEmail) {
            await stripDeletedFileFromBusinessQrRows(db, resolvedOwnerEmail, [key, decodedKey, altKey]);
          }
        }
        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            message: `File ${key} deleted`,
            deletedR2,
            deletedD1,
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
            },
          }
        );
      }

      // Get/Serve file (supports HEAD & GET)
      const isHeadRequest = request.method === 'HEAD';
      const rawKey = url.pathname.replace('/api/files/', '');
      const candidateKeys = Array.from(
        new Set(
          [
            key,
            rawKey,
            (() => {
              try {
                return decodeURIComponent(key);
              } catch {
                return key;
              }
            })(),
            key.replace(/%40/gi, '@'),
            key.replace(/@/g, '%40'),
          ].filter(Boolean)
        )
      );

      const isMenuAsset = candidateKeys.some((ck) => ck.includes('/menu/') || ck.startsWith('menu-public/'));
      const isQrAsset = candidateKeys.some((ck) => isQrProtectedAssetKey(ck));

      // Enforce grace-period auto-purge when a direct QR/menu/photo asset link is accessed
      if (isQrAsset && db) {
        const assetOwnerEmail = await resolveOwnerEmailFromAssetKey(db, candidateKeys);
        if (assetOwnerEmail) {
          const trialState = await getUserTrialState(db, assetOwnerEmail);
          if (trialState?.isGracePeriodExpired) {
            await purgeUserQrAndCloudData(db, bucket, assetOwnerEmail);
            return new Response(
              isHeadRequest ? null : JSON.stringify({
                ok: false,
                expired: true,
                graceExpired: true,
                error: 'QR hosting grace period expired. Files were automatically removed.',
              }),
              {
                status: 410,
                headers: {
                  ...CORS_HEADERS,
                  'Content-Type': 'application/json',
                  'Cache-Control': 'no-store, no-cache, must-revalidate',
                },
              }
            );
          }
        }
      }

      if (bucket && candidateKeys.length > 0) {
        const rangeHdr = !isHeadRequest ? request.headers.get('Range') : null;
        for (const k of candidateKeys) {
          try {
            if (rangeHdr && rangeHdr.startsWith('bytes=')) {
              const headObj = await bucket.head(k);
              if (headObj && typeof headObj.size === 'number' && headObj.size > 0) {
                const totalSize = headObj.size;
                const rm = /^bytes=(\d*)-(\d*)$/i.exec(rangeHdr.trim());
                if (rm) {
                  const start = rm[1] ? Number(rm[1]) : Math.max(0, totalSize - Number(rm[2] || 0));
                  const end = rm[1] && rm[2] ? Math.min(totalSize - 1, Number(rm[2])) : totalSize - 1;
                  if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < totalSize) {
                    const length = end - start + 1;
                    const rangedObj = await bucket.get(k, { range: { offset: start, length } });
                    if (rangedObj) {
                      const headers = new Headers(CORS_HEADERS);
                      const contentType = headObj.httpMetadata?.contentType || 'application/octet-stream';
                      headers.set('Content-Type', contentType);
                      headers.set('Content-Disposition', 'inline');
                      headers.set('X-Content-Type-Options', 'nosniff');
                      headers.set('Accept-Ranges', 'bytes');
                      headers.set('Content-Range', `bytes ${start}-${end}/${totalSize}`);
                      headers.set('Content-Length', String(length));
                      headers.set('Alt-Svc', 'clear');
                      if (headObj.httpEtag) headers.set('ETag', headObj.httpEtag);
                      headers.set('Cache-Control', isMenuAsset ? 'no-cache, no-store, must-revalidate' : 'public, max-age=3600');
                      return new Response(rangedObj.body, { status: 206, headers });
                    }
                  }
                }
              }
            }

            const object = isHeadRequest ? await bucket.head(k) : await bucket.get(k);
            if (object) {
              const headers = new Headers(CORS_HEADERS);
              const contentType = object.httpMetadata?.contentType || 'application/octet-stream';
              headers.set('Content-Type', contentType);
              headers.set('Content-Disposition', 'inline');
              headers.set('X-Content-Type-Options', 'nosniff');
              if (object.httpEtag) {
                headers.set('ETag', object.httpEtag);
              }
              headers.set('Accept-Ranges', 'bytes');
              headers.set('Alt-Svc', 'clear');
              if (isMenuAsset) {
                headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
                headers.set('Pragma', 'no-cache');
                headers.set('Expires', '0');
              } else {
                headers.set('Cache-Control', 'public, max-age=3600');
              }
              if (typeof object.size === 'number') {
                headers.set('Content-Length', String(object.size));
              }
              if (isHeadRequest) {
                return new Response(null, { status: 200, headers });
              }
              // Buffer files up to 5 MB cleanly so Content-Length matches exact bytes and avoids chunked R2 stream resets on HTTP/3
              if (typeof object.size === 'number' && object.size <= 5 * 1024 * 1024) {
                const buf = await object.arrayBuffer();
                headers.set('Content-Length', String(buf.byteLength));
                return new Response(buf, { status: 200, headers });
              }
              return new Response(object.body, { status: 200, headers });
            }
          } catch {}
        }
      }

      if (db && candidateKeys.length > 0) {
        try {
          await ensureD1Tables(db);
          for (const k of candidateKeys) {
            const row: any = await db
              .prepare(isHeadRequest ? 'SELECT mime_type, size FROM files WHERE id = ? OR r2_key = ?' : 'SELECT data_base64, mime_type FROM files WHERE id = ? OR r2_key = ?')
              .bind(k, k)
              .first();
            if (isHeadRequest && row) {
              return new Response(null, {
                status: 200,
                headers: {
                  ...CORS_HEADERS,
                  'Content-Type': row.mime_type || 'application/octet-stream',
                  ...(typeof row.size === 'number' ? { 'Content-Length': String(row.size) } : {}),
                  'Cache-Control': 'public, max-age=3600',
                },
              });
            }
            if (row && row.data_base64) {
              const buffer = decodeBase64ToUint8Array(row.data_base64);
              return new Response(buffer, {
                status: 200,
                headers: {
                  ...CORS_HEADERS,
                  'Content-Type': row.mime_type || 'application/octet-stream',
                  'Content-Length': String(buffer.byteLength),
                  'Content-Disposition': 'inline',
                  'Alt-Svc': 'clear',
                  ...(isMenuAsset ? { 'Cache-Control': 'no-cache, no-store, must-revalidate' } : { 'Cache-Control': 'public, max-age=3600' }),
                },
              });
            }
          }
        } catch {}
      }

      return new Response(
        isHeadRequest ? null : JSON.stringify({ ok: false, error: 'File not found' }),
        {
          status: 404,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    // 5. QR Page Save endpoint (/api/qr)
    if (url.pathname === '/api/qr' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        const page: any = await request.json().catch(() => ({}));
        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          url.searchParams.get('email') ||
          url.searchParams.get('user_id') ||
          page?.userEmail ||
          page?.email ||
          ''
        ).toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail);

        if (!userEmail || !userEmail.includes('@') || userEmail.startsWith('brivu-usr-')) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Authentication required. Saving QR pages is restricted to logged-in users with a valid email.' }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        if (db && sessionCheck.session?.isAssignedAdmin && sessionCheck.session.businessOwnerEmail) {
          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            sessionCheck.session.businessOwnerEmail,
            sessionCheck.session.userEmail,
            sessionCheck.session.workerId
          );
          if (!adminRes.found || adminRes.deactivated || (!adminRes.permissions?.add && !adminRes.permissions?.edit)) {
            return new Response(
              JSON.stringify({ ok: false, error: 'Permission denied: admin Add or Edit permission is required to save QR pages.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        }

        if (db) {
          await ensureUserTrialStart(db, userEmail, page?.installDate);
          const trialState = await getUserTrialState(db, userEmail);
          if (trialState && trialState.isExpired && !trialState.isSubscribed) {
            if (trialState.isGracePeriodExpired) {
              const bucket = getR2Bucket(env);
              await purgeUserQrAndCloudData(db, bucket, userEmail);
            }
            return new Response(
              JSON.stringify({
                ok: false,
                success: false,
                requiresSubscription: true,
                gracePeriodExpired: trialState.isGracePeriodExpired,
                error: trialState.isGracePeriodExpired
                  ? 'Your grace period has ended without a subscription. QR data has been removed from cloud.'
                  : 'Your 7-day free trial has ended. Subscribe to Basic to save or host QR pages.',
              }),
              { status: 402, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        }

        // Determine category: canonical types (business, events, rooms, socials, websites, customer_orders, stock_catalog) + single events/rooms
        const rawType = (page?.pageType || '').toLowerCase();
        const rawPageId = (page?.id || '').toLowerCase();
        let category: 'business' | 'events' | 'rooms' | 'socials' | 'websites' | 'customer_orders' | 'stock_catalog' = 'business';
        if (rawType === 'stock_catalog' || rawPageId.startsWith('stock-') || rawPageId === 'stock_catalog' || rawPageId === 'stock-catalog') {
          category = 'stock_catalog';
        } else if (rawType === 'customer_orders' || rawPageId.includes('customer-orders') || rawPageId.includes('customer_orders')) {
          category = 'customer_orders';
        } else if (rawType.includes('website') || rawPageId.includes('website') || rawType === 'websites_hub') {
          category = 'websites';
        } else if (rawType.includes('social') || rawPageId.includes('social') || rawType === 'socials_hub') {
          category = 'socials';
        } else if (rawType.includes('event') || rawPageId.includes('event') || rawType === 'events_hub') {
          category = 'events';
        } else if (rawType.includes('room') || rawPageId.includes('room') || rawType === 'rooms_hub') {
          category = 'rooms';
        }

        const isSingleEvent =
          category === 'events' &&
          (rawType === 'event' || (rawPageId.startsWith('event-') && !rawPageId.startsWith('events-hub') && !rawPageId.startsWith('event-hub')));
        const isSingleRoom =
          category === 'rooms' &&
          (rawType === 'room' || (rawPageId.startsWith('room-') && !rawPageId.startsWith('rooms-hub') && !rawPageId.startsWith('room-hub')));
        const canonicalId = isSingleEvent
          ? `user_${userEmail}_event_${String(page?.id || 'item').trim()}`
          : isSingleRoom
          ? `user_${userEmail}_room_${String(page?.id || 'item').trim()}`
          : `user_${userEmail}_${category}`;

        let existing: any = null;
        let existingParsedPage: any = null;
        if (db) {
          await ensureD1Tables(db);
          existing = await db.prepare('SELECT content_hash, page_json FROM qr_pages WHERE id = ?').bind(canonicalId).first();
          if (existing?.page_json) {
            try {
              existingParsedPage = JSON.parse(existing.page_json);
            } catch (_) {}
          }
        }

        const workerEntitlements = await resolveUserWorkerEntitlements(db, userEmail);
        if (category === 'events' && !workerEntitlements.canUseEvents) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              requiresTierUpgrade: true,
              requiredTier: 'growth',
              error: 'Events QR hosting requires a Growth or Enterprise plan.',
            }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        if (category === 'customer_orders' && !workerEntitlements.canUseCustomerOrders) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              requiresTierUpgrade: true,
              requiredTier: 'enterprise',
              error: 'Customer Orders QR requires an Enterprise plan.',
            }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Only skip empty template saves when creating a brand-new row; allow explicit updates to existing rows (e.g. deletions)
        const hasPageContent = hasRealQrPageContent(page);
        if (!hasPageContent && !existing) {
          return new Response(
            JSON.stringify({ ok: true, success: true, skipped: true, message: 'QR page contains default template data. Save skipped until content is added.' }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // Guard against sparse/photo-recovery payloads overwriting rich business QR text/menu/social fields in D1
        let pageToSanitize = {
          ...page,
          id: (isSingleEvent || isSingleRoom) ? (page?.id || canonicalId) : canonicalId,
          userEmail,
          email: page?.email || userEmail,
        };
        if (page?.preserveExistingIfEmpty && existingParsedPage && typeof existingParsedPage === 'object') {
          const hasMeaningfulTitle = (t?: string) => Boolean(t && t.trim() && t.trim() !== 'Briivu Business' && t.trim() !== 'Brivu Business' && t.trim() !== 'My Business' && !t.trim().endsWith("'s Business"));
          pageToSanitize = {
            ...existingParsedPage,
            ...pageToSanitize,
            title: hasMeaningfulTitle(pageToSanitize.title) ? pageToSanitize.title : (existingParsedPage.title || pageToSanitize.title),
            tagline: pageToSanitize.tagline || existingParsedPage.tagline || '',
            description: pageToSanitize.description || existingParsedPage.description || '',
            phone: pageToSanitize.phone || existingParsedPage.phone || '',
            whatsapp: pageToSanitize.whatsapp || existingParsedPage.whatsapp || '',
            address: pageToSanitize.address || existingParsedPage.address || '',
            openingHours: pageToSanitize.openingHours || existingParsedPage.openingHours || '',
            wifiName: pageToSanitize.wifiName || existingParsedPage.wifiName,
            wifiPassword: pageToSanitize.wifiPassword || existingParsedPage.wifiPassword,
            wifiSecurity: pageToSanitize.wifiSecurity || existingParsedPage.wifiSecurity,
            announcement: pageToSanitize.announcement || existingParsedPage.announcement || '',
            coverImage: pageToSanitize.coverImage || existingParsedPage.coverImage,
            logo: pageToSanitize.logo || existingParsedPage.logo,
            photos: Array.isArray(pageToSanitize.photos) && pageToSanitize.photos.length > 0 ? pageToSanitize.photos : (existingParsedPage.photos || []),
            menuImages: Array.isArray(pageToSanitize.menuImages) && pageToSanitize.menuImages.length > 0 ? pageToSanitize.menuImages : (existingParsedPage.menuImages || []),
            menuCategories: Array.isArray(pageToSanitize.menuCategories) && pageToSanitize.menuCategories.length > 1 ? pageToSanitize.menuCategories : (existingParsedPage.menuCategories || ['All']),
            menuItems: Array.isArray(pageToSanitize.menuItems) && pageToSanitize.menuItems.length > 0
              ? pageToSanitize.menuItems
              : (Array.isArray(existingParsedPage.menuItems)
                  ? existingParsedPage.menuItems.filter((i: any) => i && !String(i.id || '').startsWith('prod-'))
                  : []),
            customSocialLinks: Array.isArray(pageToSanitize.customSocialLinks) && pageToSanitize.customSocialLinks.length > 0 ? pageToSanitize.customSocialLinks : existingParsedPage.customSocialLinks,
            socialLinks: { ...(existingParsedPage.socialLinks || {}), ...(pageToSanitize.socialLinks || {}) },
            websitesQrItems:
              category === 'websites'
                ? (Array.isArray(pageToSanitize.websitesQrItems) ? pageToSanitize.websitesQrItems : [])
                : (Array.isArray(pageToSanitize.websitesQrItems) && pageToSanitize.websitesQrItems.length > 0
                    ? pageToSanitize.websitesQrItems
                    : (existingParsedPage.websitesQrItems || [])),
            socialsQrItems: Array.isArray(pageToSanitize.socialsQrItems) && pageToSanitize.socialsQrItems.length > 0 ? pageToSanitize.socialsQrItems : (existingParsedPage.socialsQrItems || []),
            eventsQrItems: Array.isArray(pageToSanitize.eventsQrItems) && pageToSanitize.eventsQrItems.length > 0 ? pageToSanitize.eventsQrItems : (existingParsedPage.eventsQrItems || []),
            roomsQrItems: Array.isArray(pageToSanitize.roomsQrItems) && pageToSanitize.roomsQrItems.length > 0 ? pageToSanitize.roomsQrItems : (existingParsedPage.roomsQrItems || []),
            stockItems: Array.isArray(pageToSanitize.stockItems) && pageToSanitize.stockItems.length > 0 ? pageToSanitize.stockItems : (existingParsedPage.stockItems || []),
            customPages: Array.isArray(pageToSanitize.customPages) && pageToSanitize.customPages.length > 0 ? pageToSanitize.customPages : (existingParsedPage.customPages || []),
            staffMembers: Array.isArray(pageToSanitize.staffMembers) && pageToSanitize.staffMembers.length > 0 ? pageToSanitize.staffMembers : (existingParsedPage.staffMembers || []),
            staffSectionTitle: pageToSanitize.staffSectionTitle || existingParsedPage.staffSectionTitle,
            staffSectionDescription: pageToSanitize.staffSectionDescription || existingParsedPage.staffSectionDescription,
            staffSectionPlacement: pageToSanitize.staffSectionPlacement || existingParsedPage.staffSectionPlacement,
          };
        }

        // Enforce Website access gate & tier limits without blocking core QR sections (menuImages, wifi, contacts, location)
        if (category === 'business') {
          if (Array.isArray(pageToSanitize.menuImages)) {
            pageToSanitize.menuImages = capMenuImagesForWorker(pageToSanitize.menuImages, workerEntitlements.maxMenuImages);
          }
          if (!workerEntitlements.canUseWebsite) {
            const existingNonStockItems = Array.isArray(existingParsedPage?.menuItems)
              ? existingParsedPage.menuItems.filter((i: any) => i && !String(i.id || '').startsWith('prod-'))
              : [];
            const existingPhotos = Array.isArray(existingParsedPage?.photos) ? existingParsedPage.photos : [];
            pageToSanitize.menuItems = existingNonStockItems;
            pageToSanitize.photos = existingPhotos;
          } else {
            if (Array.isArray(pageToSanitize.photos)) {
              pageToSanitize.photos = pageToSanitize.photos.slice(0, workerEntitlements.maxWebsitePhotos);
            }
            if (Array.isArray(pageToSanitize.menuItems)) {
              pageToSanitize.menuItems = pageToSanitize.menuItems
                .filter((i: any) => i && !String(i.id || '').startsWith('prod-'))
                .slice(0, workerEntitlements.maxWebsiteItems);
            }
          }
        }

        const sanitized = sanitizePublicQrPage(pageToSanitize);
        const sanitizedJson = JSON.stringify(sanitized);

        // Compute fast content hash (SHA-256) to eliminate redundant writes
        const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sanitizedJson));
        const hashHex = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

        if (db) {
          const isSpecificBizPage =
            category === 'business' &&
            page?.id &&
            rawPageId !== 'default' &&
            rawPageId !== 'latest' &&
            rawPageId !== 'business' &&
            rawPageId !== 'business-latest' &&
            !rawPageId.startsWith('business-hub-');
          const specificBizKey = isSpecificBizPage ? `user_${userEmail}_biz_${String(page.id).trim()}` : '';

          if (existing?.content_hash === hashHex && !specificBizKey) {
            return new Response(
              JSON.stringify({
                ok: true,
                success: true,
                unchanged: true,
                message: `QR page ${category} unchanged (write skipped)`,
                data: { page: sanitized },
              }),
              { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }

          const now = new Date().toISOString();
          if (existing?.content_hash !== hashHex) {
            await db.prepare(`
              INSERT INTO qr_pages (id, user_email, page_json, content_hash, updated_at)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET 
                user_email = excluded.user_email,
                page_json = excluded.page_json,
                content_hash = excluded.content_hash,
                updated_at = excluded.updated_at
            `).bind(canonicalId, userEmail, sanitizedJson, hashHex, now).run();
          }

          if (specificBizKey) {
            const specificExisting: any = await db.prepare('SELECT content_hash FROM qr_pages WHERE id = ?').bind(specificBizKey).first();
            if (specificExisting?.content_hash !== hashHex) {
              await db.prepare(`
                INSERT INTO qr_pages (id, user_email, page_json, content_hash, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET 
                  user_email = excluded.user_email,
                  page_json = excluded.page_json,
                  content_hash = excluded.content_hash,
                  updated_at = excluded.updated_at
              `).bind(specificBizKey, userEmail, sanitizedJson, hashHex, now).run();
            }
          }
          invalidateCachePattern(`qrCache:`);
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            message: `QR page ${category} saved in D1`,
            data: { page: sanitized },
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
            },
          }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, success: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 6. QR Page Delete & Fetch endpoint (/api/qr/:pageId)
    if (url.pathname.startsWith('/api/qr/')) {
      const pageId = decodeURIComponent(url.pathname.replace('/api/qr/', '')).trim();

      if (request.method === 'DELETE') {
        try {
          const db = getD1Database(env);
          const bucket = getR2Bucket(env);
          if (!db) {
            return new Response(
              JSON.stringify({ ok: false, error: 'Database not bound on server.' }),
              { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          await ensureD1Tables(db);
          const session = await resolveAuthenticatedSession(request, db, ctx);
          if (!session) {
            return new Response(
              JSON.stringify({ ok: false, expired: true, error: 'Authentication required to delete QR pages.' }),
              { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }

          if (session.isAssignedAdmin && session.businessOwnerEmail) {
            const adminRes = await resolveAdminAssignmentForOwner(
              db,
              session.businessOwnerEmail,
              session.userEmail,
              session.workerId
            );
            if (!adminRes.found || adminRes.deactivated || !adminRes.permissions?.delete) {
              return new Response(
                JSON.stringify({ ok: false, error: 'Permission denied: admin Delete permission is required to delete QR pages.' }),
                { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }
          } else if (session.isWorkerSession && session.workerId && session.businessOwnerEmail) {
            const staffRow: any = await db
              .prepare('SELECT * FROM staff_directory WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
              .bind(session.workerId, session.businessOwnerEmail)
              .first()
              .catch(() => null);
            const worker = staffRow ? parseWorkerRow(staffRow) : null;
            if (
              !worker ||
              worker.isActive === false ||
              (!worker.qrPermissions?.deleteQrPhotosAndItems)
            ) {
              return new Response(
                JSON.stringify({ ok: false, error: 'Permission denied: QR delete permission required.' }),
                { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }
          }

          const ownerEmail = resolveStorageOwnerEmail(session);
          const candidateIds = Array.from(
            new Set([
              pageId,
              `user_${ownerEmail}_${pageId}`,
              `user_${ownerEmail}_biz_${pageId}`,
              `user_${ownerEmail}_event_${pageId}`,
              `user_${ownerEmail}_room_${pageId}`,
            ])
          ).filter(Boolean);

          const placeholders = candidateIds.map(() => '?').join(', ');
          const matchedRows: any = await db
            .prepare(`SELECT id, user_email, page_json FROM qr_pages WHERE LOWER(user_email) = ? AND id IN (${placeholders})`)
            .bind(ownerEmail, ...candidateIds)
            .all()
            .catch(() => ({ results: [] }));

          const keysToDelete = new Set<string>();
          const subPageIds = new Set<string>();
          for (const row of matchedRows?.results || []) {
            if (row?.id) subPageIds.add(String(row.id));
            if (row?.page_json) {
              try {
                collectQrAssetKeysAndPageIds(JSON.parse(row.page_json), keysToDelete, subPageIds, false);
              } catch {}
            }
          }

          const deletedR2 = await deleteR2KeysSafely(bucket, db, keysToDelete);
          const delRes: any = await db
            .prepare(`DELETE FROM qr_pages WHERE LOWER(user_email) = ? AND id IN (${placeholders})`)
            .bind(ownerEmail, ...candidateIds)
            .run();

          invalidateCachePattern('qrCache:');
          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              deletedCount: Number(delRes?.meta?.changes || 0),
              deletedR2,
              message: `QR page ${pageId} deleted`,
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        } catch (err: any) {
          return new Response(
            JSON.stringify({ ok: false, error: String(err?.message || err) }),
            { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
      }

      let userEmail = (
        url.searchParams.get('email') ||
        url.searchParams.get('u') ||
        url.searchParams.get('user') ||
        url.searchParams.get('user_id') ||
        request.headers.get('X-User-Email') ||
        request.headers.get('X-User-Id') ||
        ''
      ).toLowerCase().trim();

      if (hostSubdomain) {
        const hostDb = getD1Database(env);
        const subDomainInfo = await resolveUserBySubdomain(hostDb, hostSubdomain);
        if (!subDomainInfo) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Business subdomain not found' }),
            { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        // Scope strictly to the subdomain owner to prevent cross-tenant spoofing
        userEmail = subDomainInfo.userEmail;
      }

      const page = await resolveHostedQrPage(env, pageId, userEmail, {
        skipCache: url.searchParams.has('_t') || url.searchParams.has('verify') || request.headers.get('Cache-Control') === 'no-cache',
      });

      if (page) {
        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            qrExpired: Boolean(page.qrExpired),
            graceExpired: Boolean(page.graceExpired),
            isEmptyFallback: Boolean(page.isEmptyFallback),
            data: { page },
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
          }
        );
      }

      return new Response(
        JSON.stringify({ ok: false, error: 'QR Page not found' }),
        { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    // 6B. Hospitality Worker Auth, Permissions, Branches, Departments, Menu, Rooms, Facilities, Real-time Orders & Live Sync
    if (
      url.pathname === '/api/worker/login' ||
      url.pathname === '/api/worker/pages-data' ||
      url.pathname === '/api/workers' ||
      url.pathname.startsWith('/api/workers/') ||
      url.pathname === '/api/branches' ||
      url.pathname.startsWith('/api/branches/') ||
      url.pathname === '/api/departments' ||
      url.pathname.startsWith('/api/departments/') ||
      url.pathname === '/api/menu' ||
      url.pathname.startsWith('/api/menu/') ||
      url.pathname === '/api/rooms' ||
      url.pathname.startsWith('/api/rooms/') ||
      url.pathname === '/api/facilities' ||
      url.pathname.startsWith('/api/facilities/') ||
      url.pathname === '/api/facility-usages' ||
      url.pathname.startsWith('/api/facility-usages/') ||
      url.pathname.startsWith('/api/notifications/') ||
      url.pathname === '/api/orders' ||
      url.pathname.startsWith('/api/orders/') ||
      url.pathname.startsWith('/api/public/qr-catalog/') ||
      url.pathname === '/api/public/customer-orders' ||
      url.pathname.startsWith('/api/public/customer-orders/')
    ) {
      const db = getD1Database(env);
      const r2Bucket = getR2Bucket(env);
      if (db) {
        await ensureD1Tables(db);
      }
      const subdomainOwnerInfo = hostSubdomain && db ? await resolveUserBySubdomain(db, hostSubdomain) : null;
      const hospResp = await handleHospitalityApiRequest(request, url, db, ctx, {
        corsHeaders: CORS_HEADERS,
        sha256Hex,
        hashPasswordPBKDF2,
        verifyPasswordPBKDF2,
        executeD1Batch,
        extractBrivuSessionToken,
        generateSecureToken,
        parseDeviceLabel,
        sessionInactivityMs: BRIVU_SESSION_INACTIVITY_MS,
        sessionMaxAgeMs: BRIVU_SESSION_MAX_AGE_MS,
        r2Bucket,
        getOwnerSubscription: (ownerEmail: string) => buildOwnerSubscriptionPayload(db, ownerEmail),
        sendPushNotifications: (pushParams) => sendFcmPushForRecipients(env, pushParams),
        resolveQrContext: async (pageId, emailHint) => {
          const effectiveEmail = subdomainOwnerInfo?.userEmail || emailHint;
          const resolvedPage = await resolveHostedQrPage(env, pageId, effectiveEmail, { skipCache: true });
          const resolvedEmail = String(subdomainOwnerInfo?.userEmail || resolvedPage?.userEmail || resolvedPage?.email || emailHint || '')
            .toLowerCase()
            .trim();
          if (!resolvedPage && !resolvedEmail) return null;
          return {
            ownerEmail: resolvedEmail,
            page: resolvedPage,
            expired: Boolean(resolvedPage?.qrExpired || resolvedPage?.graceExpired),
          };
        },
      });
      if (hospResp) return hospResp;
    }

    // 6C. Direct Management Admin Assignment API (/api/management/admins & /api/management/admins/:id)
    if (url.pathname === '/api/management/admins' || url.pathname.startsWith('/api/management/admins/')) {
      const db = getD1Database(env);
      const actorOrErr = await resolveActorContext(
        request,
        db,
        {
          corsHeaders: CORS_HEADERS,
          sha256Hex,
          hashPasswordPBKDF2,
          verifyPasswordPBKDF2,
          executeD1Batch,
          extractBrivuSessionToken,
          generateSecureToken,
          parseDeviceLabel,
          sessionInactivityMs: BRIVU_SESSION_INACTIVITY_MS,
          sessionMaxAgeMs: BRIVU_SESSION_MAX_AGE_MS,
        },
        ctx
      );
      if ('ok' in actorOrErr && actorOrErr.ok === false) {
        return new Response(
          JSON.stringify({ ok: false, expired: actorOrErr.expired, error: actorOrErr.error }),
          { status: actorOrErr.status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
      const actor = actorOrErr as any;
      if (!actor.isOwner && !actor.isAssignedAdmin) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Only the business owner or assigned admins can manage admins.' }),
          { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
      await ensureD1Tables(db);
      const ownerEmail = String(actor.ownerEmail || '').toLowerCase().trim();

      if (url.pathname === '/api/management/admins' && request.method === 'GET') {
        if (!actor.isOwner && !actor.adminPermissions?.view) {
          return new Response(JSON.stringify({ ok: false, error: 'View permission required.' }), {
            status: 403,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const rowsRes: any = await db
          .prepare('SELECT * FROM admin_members WHERE LOWER(user_email) = ? ORDER BY updated_at DESC')
          .bind(ownerEmail)
          .all()
          .catch(() => ({ results: [] }));
        const members = (rowsRes?.results || []).map((r: any) => parseAdminMemberRow(r));
        return new Response(JSON.stringify({ ok: true, success: true, adminMembers: members }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }

      if (url.pathname === '/api/management/admins' && request.method === 'POST') {
        try {
          const body: any = await request.json().catch(() => ({}));
          const rawMember = body?.member || body;
          const cleanEmail = normalizeValidEmail(rawMember?.email);
          if (!cleanEmail) {
            return new Response(
              JSON.stringify({ ok: false, error: 'A valid admin email address is required.' }),
              { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          const memberId = String(rawMember?.id || `adm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`).trim();
          const existingRow: any = await db
            .prepare('SELECT * FROM admin_members WHERE id = ? AND LOWER(user_email) = ? LIMIT 1')
            .bind(memberId, ownerEmail)
            .first()
            .catch(() => null);
          const isExisting = Boolean(existingRow?.id);
          if (!actor.isOwner) {
            const allowedWrite = isExisting ? Boolean(actor.adminPermissions?.edit) : Boolean(actor.adminPermissions?.add);
            if (!allowedWrite) {
              return new Response(
                JSON.stringify({ ok: false, error: `Permission denied: admin ${isExisting ? 'Edit' : 'Add'} permission required.` }),
                { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
              );
            }
          }

          let passwordHash = existingRow?.password_hash || null;
          let passwordSalt = existingRow?.password_salt || null;
          let pinHash = existingRow?.pin_hash || null;
          let pinSalt = existingRow?.pin_salt || null;
          const rawPassword = typeof body?.password === 'string' ? body.password.trim() : '';
          const rawPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
          if (rawPassword) {
            const hashed = await hashPasswordPBKDF2(rawPassword);
            passwordHash = hashed.hashHex;
            passwordSalt = hashed.saltHex;
          }
          if (rawPin) {
            const hashedPin = await hashPasswordPBKDF2(rawPin);
            pinHash = hashedPin.hashHex;
            pinSalt = hashedPin.saltHex;
          }

          const nowIso = new Date().toISOString();
          const sanitizedDoc = {
            id: memberId,
            name: String(rawMember?.name || cleanEmail.split('@')[0] || 'Admin').trim(),
            email: cleanEmail,
            source: rawMember?.source === 'staff' ? 'staff' : 'email',
            staffWorkerId: rawMember?.staffWorkerId || undefined,
            staffRoleSnapshot: rawMember?.staffRoleSnapshot || undefined,
            adminRoleId: String(rawMember?.adminRoleId || 'role-manager'),
            adminRoleName: String(rawMember?.adminRoleName || 'Manager'),
            customPermissions: rawMember?.customPermissions
              ? {
                  view: Boolean(rawMember.customPermissions.view),
                  add: Boolean(rawMember.customPermissions.add),
                  edit: Boolean(rawMember.customPermissions.edit),
                  delete: Boolean(rawMember.customPermissions.delete),
                }
              : undefined,
            branchId: rawMember?.branchId || undefined,
            branchName: rawMember?.branchName || undefined,
            isActive: rawMember?.isActive !== false,
            notes: rawMember?.notes || undefined,
            assignedBy: rawMember?.assignedBy || actor.actorName || ownerEmail,
            hasPinConfigured: Boolean(pinHash),
            passwordConfigured: Boolean(passwordHash),
            createdAt: String(rawMember?.createdAt || existingRow?.created_at || nowIso),
            updatedAt: nowIso,
          };

          await db
            .prepare(`
              INSERT INTO admin_members (
                id, user_email, name, email, source, staff_worker_id, admin_role_id, admin_role_name,
                custom_permissions_json, branch_id, branch_name, pin_hash, pin_salt, password_hash, password_salt,
                is_active, admin_json, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                email = excluded.email,
                source = excluded.source,
                staff_worker_id = excluded.staff_worker_id,
                admin_role_id = excluded.admin_role_id,
                admin_role_name = excluded.admin_role_name,
                custom_permissions_json = excluded.custom_permissions_json,
                branch_id = excluded.branch_id,
                branch_name = excluded.branch_name,
                pin_hash = COALESCE(excluded.pin_hash, admin_members.pin_hash),
                pin_salt = COALESCE(excluded.pin_salt, admin_members.pin_salt),
                password_hash = COALESCE(excluded.password_hash, admin_members.password_hash),
                password_salt = COALESCE(excluded.password_salt, admin_members.password_salt),
                is_active = excluded.is_active,
                admin_json = excluded.admin_json,
                updated_at = excluded.updated_at
            `)
            .bind(
              memberId,
              ownerEmail,
              sanitizedDoc.name,
              cleanEmail,
              sanitizedDoc.source,
              sanitizedDoc.staffWorkerId || null,
              sanitizedDoc.adminRoleId,
              sanitizedDoc.adminRoleName,
              sanitizedDoc.customPermissions ? JSON.stringify(sanitizedDoc.customPermissions) : null,
              sanitizedDoc.branchId || null,
              sanitizedDoc.branchName || null,
              pinHash,
              pinSalt,
              passwordHash,
              passwordSalt,
              sanitizedDoc.isActive ? 1 : 0,
              JSON.stringify(sanitizedDoc),
              sanitizedDoc.createdAt,
              nowIso
            )
            .run();

          // Mirror into backups.backup_data.adminMembers & roles immediately
          try {
            const bRow: any = await db.prepare('SELECT backup_data FROM backups WHERE id = ?').bind(`user_${ownerEmail}`).first();
            const bData = bRow?.backup_data ? JSON.parse(bRow.backup_data) : { version: 1, profile: { email: ownerEmail }, receipts: [], adminMembers: [], adminRoles: [] };
            if (!Array.isArray(bData.adminMembers)) bData.adminMembers = [];
            bData.adminMembers = [sanitizedDoc, ...bData.adminMembers.filter((m: any) => m && m.id !== memberId)];
            if (Array.isArray(body?.adminRoles)) {
              bData.adminRoles = body.adminRoles;
            }
            if (Array.isArray(bData.deletedAdminMemberIds)) {
              bData.deletedAdminMemberIds = bData.deletedAdminMemberIds.filter(
                (id: any) => String(id || '').trim().toLowerCase() !== memberId.toLowerCase()
              );
            }
            await db
              .prepare(`
                INSERT INTO backups (id, user_email, backup_data, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET backup_data = excluded.backup_data, updated_at = excluded.updated_at
              `)
              .bind(`user_${ownerEmail}`, ownerEmail, JSON.stringify(bData), nowIso)
              .run();
          } catch {}

          return new Response(
            JSON.stringify({ ok: true, success: true, member: sanitizedDoc }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        } catch (err: any) {
          return new Response(
            JSON.stringify({ ok: false, error: String(err?.message || err) }),
            { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
      }

      if (url.pathname.startsWith('/api/management/admins/') && request.method === 'DELETE') {
        if (!actor.isOwner && !actor.adminPermissions?.delete) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Permission denied: admin Delete permission is required.' }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const memberId = decodeURIComponent(url.pathname.replace('/api/management/admins/', '')).trim();
        await db
          .prepare('DELETE FROM admin_members WHERE LOWER(id) = ? AND LOWER(user_email) = ?')
          .bind(memberId.toLowerCase(), ownerEmail)
          .run()
          .catch(() => {});
        try {
          const bRow: any = await db.prepare('SELECT backup_data FROM backups WHERE id = ?').bind(`user_${ownerEmail}`).first();
          if (bRow?.backup_data) {
            const bData = JSON.parse(bRow.backup_data);
            if (Array.isArray(bData.adminMembers)) {
              bData.adminMembers = bData.adminMembers.filter(
                (m: any) => m && String(m.id || '').trim().toLowerCase() !== memberId.toLowerCase()
              );
            }
            const prevDel = Array.isArray(bData.deletedAdminMemberIds) ? bData.deletedAdminMemberIds : [];
            bData.deletedAdminMemberIds = Array.from(new Set([...prevDel, memberId])).slice(-500);
            await db
              .prepare('UPDATE backups SET backup_data = ?, updated_at = ? WHERE id = ?')
              .bind(JSON.stringify(bData), new Date().toISOString(), `user_${ownerEmail}`)
              .run();
          }
        } catch {}
        return new Response(
          JSON.stringify({ ok: true, success: true, id: memberId }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 7. Data Sync Push endpoint (/api/sync/push)
    if (url.pathname === '/api/sync/push' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        const body: any = await request.json().catch(() => ({}));
        const backupData = body?.backupData || body;

        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          url.searchParams.get('email') ||
          url.searchParams.get('user_id') ||
          body?.userEmail ||
          body?.user_id ||
          body?.email ||
          body?.user?.email ||
          backupData?.profile?.email ||
          ''
        ).toLowerCase().trim();

        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const isWorkerOnlySession = Boolean(sessionCheck.session?.isWorkerSession && !sessionCheck.session?.isAssignedAdmin);
        if (isWorkerOnlySession) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              error: 'Worker accounts cannot push full business backups. Use order, menu, and room endpoints.',
            }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail);
        let syncAdminPerms: { view: boolean; add: boolean; edit: boolean; delete: boolean } | null = null;
        if (db && sessionCheck.session?.isAssignedAdmin && sessionCheck.session.businessOwnerEmail) {
          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            sessionCheck.session.businessOwnerEmail,
            sessionCheck.session.userEmail,
            sessionCheck.session.workerId
          );
          if (!adminRes.found || adminRes.deactivated || !adminRes.permissions) {
            return new Response(
              JSON.stringify({ ok: false, success: false, error: 'Admin access deactivated or removed.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          if (!adminRes.permissions.add && !adminRes.permissions.edit && !adminRes.permissions.delete) {
            return new Response(
              JSON.stringify({ ok: false, success: false, error: 'Permission denied: view-only admins cannot save changes.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
          syncAdminPerms = adminRes.permissions;
        }

        // 1. REJECT UNAUTHENTICATED OR GUEST SYNC REQUESTS
        if (!userEmail || !userEmail.includes('@') || userEmail.startsWith('brivu-usr-') || userEmail.includes('default_user')) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              error: 'Authentication required. Server sync is restricted to logged-in users with a valid email address.',
            }),
            { status: 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        // 2. CHECK IF USER HAS REAL CONTENT (Do not write empty default backups/qr_pages rows)
        const hasRealContent = hasRealUserContent(backupData);

        if (!hasRealContent) {
          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              skipped: true,
              message: 'User has no real content yet. Server backups/qr_pages write skipped until content is created.',
            }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }

        if (backupData && db) {
          const now = new Date().toISOString();
          const bucket = getR2Bucket(env);

          await ensureD1Tables(db);
          await ensureHospitalityD1Tables(db, executeD1Batch);
          await ensureUserTrialStart(db, userEmail, body?.installDate || backupData?.installDate);

          const syncTrialState = await getUserTrialState(db, userEmail);
          if (syncTrialState && syncTrialState.isExpired && !syncTrialState.isSubscribed) {
            if (syncTrialState.isGracePeriodExpired) {
              await purgeUserQrAndCloudData(db, bucket, userEmail);
            }
            return new Response(
              JSON.stringify({
                ok: false,
                success: false,
                requiresSubscription: true,
                gracePeriodExpired: syncTrialState.isGracePeriodExpired,
                error: syncTrialState.isGracePeriodExpired
                  ? 'Your grace period has ended without a subscription. Cloud QR data has been purged.'
                  : 'Your 7-day free trial has ended. Subscribe to Basic to use cloud sync.',
              }),
              { status: 402, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }

          let existingBackupRow: any = null;
          let existingQrRow: any = null;
          let existingParsedBackup: any = null;
          try {
            existingBackupRow = await db.prepare('SELECT backup_data FROM backups WHERE id = ?').bind(`user_${userEmail}`).first();
            if (existingBackupRow?.backup_data) {
              existingParsedBackup = JSON.parse(existingBackupRow.backup_data);
            }
            existingQrRow = await db.prepare('SELECT id FROM qr_pages WHERE user_email = ? LIMIT 1').bind(userEmail).first();
          } catch (_) {}

          const mergeTombstoneArrays = (keyName: string): string[] => {
            const existingArr = Array.isArray(existingParsedBackup?.[keyName]) ? existingParsedBackup[keyName] : [];
            if (syncAdminPerms && !syncAdminPerms.delete) {
              return Array.from(
                new Set(existingArr.map((x: any) => String(x || '').trim()).filter(Boolean))
              ).slice(-1000);
            }
            const incomingArr = Array.isArray(backupData?.[keyName]) ? backupData[keyName] : [];
            const merged = new Set<string>();
            for (const x of [...existingArr, ...incomingArr]) {
              const s = String(x || '').trim();
              if (s) merged.add(s);
            }
            return Array.from(merged).slice(-1000);
          };

          const mergedDeletedReceiptIds = mergeTombstoneArrays('deletedReceiptIds');
          const mergedDeletedOrderIds = mergeTombstoneArrays('deletedOrderIds');
          const mergedDeletedProductIds = mergeTombstoneArrays('deletedProductIds');
          const mergedDeletedMenuItemIds = mergeTombstoneArrays('deletedMenuItemIds');
          const mergedDeletedMenuCategoryIds = mergeTombstoneArrays('deletedMenuCategoryIds');
          const mergedDeletedFacilityIds = mergeTombstoneArrays('deletedFacilityIds');
          const mergedDeletedFacilityUsageIds = mergeTombstoneArrays('deletedFacilityUsageIds');
          const mergedDeletedRoomIds = mergeTombstoneArrays('deletedRoomIds');
          const mergedDeletedEventIds = mergeTombstoneArrays('deletedEventIds');
          const mergedDeletedWebsiteIds = mergeTombstoneArrays('deletedWebsiteIds');
          const mergedDeletedAdminMemberIds = mergeTombstoneArrays('deletedAdminMemberIds');
          const mergedDeletedAdminRoleIds = mergeTombstoneArrays('deletedAdminRoleIds');
          const mergedDeletedSectorRecordIds = mergeTombstoneArrays('deletedSectorRecordIds');

          if (syncAdminPerms && existingParsedBackup) {
            const reconcileSyncArray = (existingRaw: unknown, incomingRaw: unknown): any[] => {
              const exArr = Array.isArray(existingRaw) ? existingRaw : [];
              const inArr = Array.isArray(incomingRaw) ? incomingRaw : [];
              const exMap = new Map<string, any>();
              for (const item of exArr) {
                if (item && item.id !== undefined && item.id !== null) {
                  exMap.set(String(item.id), item);
                }
              }
              const res: any[] = [];
              const seen = new Set<string>();
              for (const item of inArr) {
                if (!item || typeof item !== 'object') continue;
                const itemId = item.id !== undefined && item.id !== null ? String(item.id) : '';
                if (itemId && exMap.has(itemId)) {
                  seen.add(itemId);
                  res.push(syncAdminPerms!.edit ? item : exMap.get(itemId));
                } else if (syncAdminPerms!.add) {
                  if (itemId) seen.add(itemId);
                  res.push(item);
                }
              }
              if (!syncAdminPerms!.delete) {
                for (const item of exArr) {
                  const itemId = item && item.id !== undefined && item.id !== null ? String(item.id) : '';
                  if (itemId && !seen.has(itemId)) {
                    res.push(item);
                  }
                }
              }
              return res;
            };
            const protectedArrayKeys = [
              'receipts', 'inventoryProducts', 'inventorySales', 'inventoryExpenses', 'inventoryDebts',
              'suppliers', 'stockPurchases', 'stockMovements', 'businessStores', 'stockTransfers',
              'returnedItems', 'cashRegisterSessions', 'posDrafts', 'salesLeads', 'moneyTransactions', 'financialYears',
              'customers', 'guestVisits', 'guestRoomAssignments', 'guestAmenities', 'guestRequests',
              'orders', 'menuCategories', 'menuItems', 'businessRooms', 'hotelFacilities', 'facilityUsages',
              'branches', 'departments', 'agents', 'agentLedger', 'workers', 'shoppingListItems',
              'shoppingCategories', 'shoppingFolders', 'customerPayments', 'priceOverrides',
              'qrHostedPages', 'eventsQrItems', 'roomsQrItems', 'websitesQrItems', 'socialsQrItems',
              'adminRoles', 'adminMembers', 'sectorRecords', 'schoolTerms', 'schoolTermArchives', 'productCategories',
            ];
            for (const arrKey of protectedArrayKeys) {
              if (Array.isArray(backupData[arrKey]) || Array.isArray(existingParsedBackup[arrKey])) {
                backupData[arrKey] = reconcileSyncArray(existingParsedBackup[arrKey], backupData[arrKey]);
              }
            }
          } else if (existingParsedBackup) {
            const delSecTombstones = new Set(
              mergedDeletedSectorRecordIds.map((x: string) => String(x || '').trim().toLowerCase())
            );
            const exSec = Array.isArray(existingParsedBackup.sectorRecords) ? existingParsedBackup.sectorRecords : [];
            const inSec = Array.isArray(backupData.sectorRecords) ? backupData.sectorRecords : undefined;
            if (inSec !== undefined) {
              const secMap = new Map<string, any>();
              for (const item of exSec) {
                if (item?.id && !delSecTombstones.has(String(item.id).trim().toLowerCase())) {
                  secMap.set(String(item.id), item);
                }
              }
              for (const item of inSec) {
                if (!item?.id) continue;
                const sid = String(item.id);
                if (delSecTombstones.has(sid.trim().toLowerCase())) continue;
                const prev = secMap.get(sid);
                if (!prev) {
                  secMap.set(sid, item);
                } else {
                  const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime() || 0;
                  const incTs = new Date(item.updatedAt || item.createdAt || 0).getTime() || 0;
                  if (incTs >= prevTs) {
                    secMap.set(sid, item);
                  }
                }
              }
              backupData.sectorRecords = Array.from(secMap.values());
            } else if (exSec.length > 0) {
              backupData.sectorRecords = exSec.filter(
                (item: any) => item?.id && !delSecTombstones.has(String(item.id).trim().toLowerCase())
              );
            }
            if (!Array.isArray(backupData.schoolTerms) && Array.isArray(existingParsedBackup.schoolTerms)) {
              backupData.schoolTerms = existingParsedBackup.schoolTerms;
            }
            if (!Array.isArray(backupData.schoolTermArchives) && Array.isArray(existingParsedBackup.schoolTermArchives)) {
              backupData.schoolTermArchives = existingParsedBackup.schoolTermArchives;
            }
          }

          const toLowerSet = (arr: string[]) => new Set(arr.map((x) => x.toLowerCase()));
          const deletedReceiptSet = toLowerSet(mergedDeletedReceiptIds);
          const deletedOrderSet = toLowerSet(mergedDeletedOrderIds);
          const deletedProductSet = toLowerSet(mergedDeletedProductIds);
          const deletedMenuItemSet = toLowerSet(mergedDeletedMenuItemIds);
          const deletedMenuCategorySet = toLowerSet(mergedDeletedMenuCategoryIds);
          const deletedFacilitySet = toLowerSet(mergedDeletedFacilityIds);
          const deletedFacilityUsageSet = toLowerSet(mergedDeletedFacilityUsageIds);
          const deletedRoomSet = toLowerSet(mergedDeletedRoomIds);
          const deletedEventSetLower = toLowerSet(mergedDeletedEventIds);
          const deletedWebsiteSetLower = toLowerSet(mergedDeletedWebsiteIds);
          const deletedAdminMemberSet = toLowerSet(mergedDeletedAdminMemberIds);
          const deletedAdminRoleSet = toLowerSet(mergedDeletedAdminRoleIds);
          const deletedSectorRecordSet = toLowerSet(mergedDeletedSectorRecordIds);

          backupData.deletedReceiptIds = mergedDeletedReceiptIds;
          backupData.deletedOrderIds = mergedDeletedOrderIds;
          backupData.deletedProductIds = mergedDeletedProductIds;
          backupData.deletedMenuItemIds = mergedDeletedMenuItemIds;
          backupData.deletedMenuCategoryIds = mergedDeletedMenuCategoryIds;
          backupData.deletedFacilityIds = mergedDeletedFacilityIds;
          backupData.deletedFacilityUsageIds = mergedDeletedFacilityUsageIds;
          backupData.deletedRoomIds = mergedDeletedRoomIds;
          backupData.deletedEventIds = mergedDeletedEventIds;
          backupData.deletedWebsiteIds = mergedDeletedWebsiteIds;
          backupData.deletedAdminMemberIds = mergedDeletedAdminMemberIds;
          backupData.deletedAdminRoleIds = mergedDeletedAdminRoleIds;
          backupData.deletedSectorRecordIds = mergedDeletedSectorRecordIds;

          if (Array.isArray(backupData.sectorRecords) && deletedSectorRecordSet.size > 0) {
            backupData.sectorRecords = backupData.sectorRecords.filter(
              (r: any) => r && r.id && !deletedSectorRecordSet.has(String(r.id).trim().toLowerCase())
            );
          }

          if (Array.isArray(backupData.websitesQrItems) && deletedWebsiteSetLower.size > 0) {
            backupData.websitesQrItems = backupData.websitesQrItems.filter(
              (w: any) => w && w.id && !deletedWebsiteSetLower.has(String(w.id).trim().toLowerCase())
            );
          }

          if (Array.isArray(backupData.adminMembers) && deletedAdminMemberSet.size > 0) {
            backupData.adminMembers = backupData.adminMembers.filter(
              (m: any) => m && !deletedAdminMemberSet.has(String(m.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.adminRoles) && deletedAdminRoleSet.size > 0) {
            backupData.adminRoles = backupData.adminRoles.filter(
              (r: any) => r && !deletedAdminRoleSet.has(String(r.id || '').trim().toLowerCase())
            );
          }

          if (Array.isArray(backupData.receipts) && deletedReceiptSet.size > 0) {
            backupData.receipts = backupData.receipts.filter(
              (r: any) => r && !deletedReceiptSet.has(String(r.id || '').trim().toLowerCase()) && !deletedReceiptSet.has(String(r.receiptNumber || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.orders) && deletedOrderSet.size > 0) {
            backupData.orders = backupData.orders.filter(
              (o: any) => o && !deletedOrderSet.has(String(o.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.inventoryProducts) && deletedProductSet.size > 0) {
            backupData.inventoryProducts = backupData.inventoryProducts.filter(
              (p: any) => p && !deletedProductSet.has(String(p.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.menuItems) && deletedMenuItemSet.size > 0) {
            backupData.menuItems = backupData.menuItems.filter(
              (m: any) => m && !deletedMenuItemSet.has(String(m.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.menuCategories) && deletedMenuCategorySet.size > 0) {
            backupData.menuCategories = backupData.menuCategories.filter(
              (c: any) => c && !deletedMenuCategorySet.has(String(c.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.hotelFacilities) && deletedFacilitySet.size > 0) {
            backupData.hotelFacilities = backupData.hotelFacilities.filter(
              (f: any) => f && !deletedFacilitySet.has(String(f.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.facilityUsages) && deletedFacilityUsageSet.size > 0) {
            backupData.facilityUsages = backupData.facilityUsages.filter(
              (u: any) => u && !deletedFacilityUsageSet.has(String(u.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.businessRooms) && deletedRoomSet.size > 0) {
            backupData.businessRooms = backupData.businessRooms.filter((rm: any) => {
              const ids = [rm?.id, rm?.linkedQrRoomId, rm?.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
              return !ids.some((id) => deletedRoomSet.has(id));
            });
          }
          if (Array.isArray(backupData.roomsQrItems) && deletedRoomSet.size > 0) {
            backupData.roomsQrItems = backupData.roomsQrItems.filter(
              (rm: any) => rm && !deletedRoomSet.has(String(rm.id || '').trim().toLowerCase())
            );
          }
          if (Array.isArray(backupData.eventsQrItems) && deletedEventSetLower.size > 0) {
            backupData.eventsQrItems = backupData.eventsQrItems.filter(
              (e: any) => e && !deletedEventSetLower.has(String(e.id || '').trim().toLowerCase())
            );
          }

          const backupJson = JSON.stringify(backupData);

          if (existingBackupRow?.backup_data === backupJson && existingQrRow?.id) {
            return new Response(
              JSON.stringify({
                ok: true,
                success: true,
                unchanged: true,
                d1Saved: true,
                r2Saved: false,
                message: 'Cloud records already up to date',
                timestamp: now,
              }),
              { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }

          const batchStatements: any[] = [];

          // 0. Propagate all tombstones to D1 tables & R2 media so deleted items NEVER resurrect on pull
          const purgeMediaUrl = async (rawUrl: unknown) => {
            if (typeof rawUrl !== 'string' || !rawUrl.includes('/api/files/')) return;
            const rawKey = extractR2KeyFromFileUrl(rawUrl);
            if (!rawKey) return;
            const variants = expandR2KeyVariants(rawKey);
            for (const k of variants) {
              if (bucket) await bucket.delete(k).catch(() => {});
            }
            if (variants.length > 0) {
              const k0 = variants[0];
              const k1 = variants[1] || k0;
              const k2 = variants[2] || k0;
              batchStatements.push(
                db.prepare('DELETE FROM files WHERE id IN (?, ?, ?) OR r2_key IN (?, ?, ?)').bind(k0, k1, k2, k0, k1, k2)
              );
            }
          };

          for (const delReceiptId of Array.from(deletedReceiptSet)) {
            batchStatements.push(
              db.prepare('DELETE FROM receipts WHERE (LOWER(id) = ? OR LOWER(receipt_number) = ?) AND LOWER(user_email) = ?')
                .bind(delReceiptId, delReceiptId, userEmail)
            );
          }
          for (const delOrderId of Array.from(deletedOrderSet)) {
            batchStatements.push(
              db.prepare('DELETE FROM order_items WHERE LOWER(order_id) = ? AND LOWER(user_email) = ?').bind(delOrderId, userEmail),
              db.prepare('DELETE FROM order_payments WHERE LOWER(order_id) = ? AND LOWER(user_email) = ?').bind(delOrderId, userEmail),
              db.prepare('DELETE FROM order_activity_logs WHERE LOWER(order_id) = ? AND LOWER(user_email) = ?').bind(delOrderId, userEmail),
              db.prepare('DELETE FROM order_department_tasks WHERE LOWER(order_id) = ? AND LOWER(user_email) = ?').bind(delOrderId, userEmail),
              db.prepare('DELETE FROM order_notifications WHERE LOWER(order_id) = ? AND LOWER(user_email) = ?').bind(delOrderId, userEmail),
              db.prepare('DELETE FROM orders WHERE LOWER(id) = ? AND LOWER(user_email) = ?').bind(delOrderId, userEmail)
            );
          }
          for (const delProdId of Array.from(deletedProductSet)) {
            try {
              const pRow: any = await db
                .prepare('SELECT image FROM products WHERE LOWER(id) = ? AND LOWER(shop_id) = ? LIMIT 1')
                .bind(delProdId, userEmail)
                .first()
                .catch(() => null);
              if (pRow?.image) await purgeMediaUrl(pRow.image);
            } catch {}
            batchStatements.push(
              db.prepare('DELETE FROM products WHERE LOWER(id) = ? AND LOWER(shop_id) = ?').bind(delProdId, userEmail)
            );
          }
          for (const delMenuId of Array.from(deletedMenuItemSet)) {
            try {
              const mRow: any = await db
                .prepare('SELECT item_json FROM menu_items WHERE LOWER(id) = ? AND LOWER(user_email) = ? LIMIT 1')
                .bind(delMenuId, userEmail)
                .first()
                .catch(() => null);
              if (mRow?.item_json) {
                const parsedM = JSON.parse(mRow.item_json);
                if (parsedM?.photoUrl) await purgeMediaUrl(parsedM.photoUrl);
                if (parsedM?.image) await purgeMediaUrl(parsedM.image);
              }
            } catch {}
            batchStatements.push(
              db.prepare('DELETE FROM menu_items WHERE LOWER(id) = ? AND LOWER(user_email) = ?').bind(delMenuId, userEmail)
            );
          }
          for (const delCatId of Array.from(deletedMenuCategorySet)) {
            batchStatements.push(
              db.prepare('DELETE FROM menu_categories WHERE (LOWER(id) = ? OR LOWER(id) = ?) AND LOWER(user_email) = ?')
                .bind(delCatId, `${userEmail}::${delCatId}`, userEmail)
            );
          }
          for (const delFacId of Array.from(deletedFacilitySet)) {
            batchStatements.push(
              db.prepare('DELETE FROM hotel_facilities WHERE LOWER(id) = ? AND LOWER(user_email) = ?').bind(delFacId, userEmail)
            );
          }
          for (const delUsageId of Array.from(deletedFacilityUsageSet)) {
            batchStatements.push(
              db.prepare('DELETE FROM facility_usages WHERE LOWER(id) = ? AND LOWER(user_email) = ?').bind(delUsageId, userEmail)
            );
          }
          for (const delRmId of Array.from(deletedRoomSet)) {
            try {
              const rmRow: any = await db
                .prepare('SELECT room_json FROM business_rooms WHERE LOWER(id) = ? AND LOWER(user_email) = ? LIMIT 1')
                .bind(delRmId, userEmail)
                .first()
                .catch(() => null);
              if (rmRow?.room_json) {
                const parsedRm = JSON.parse(rmRow.room_json);
                if (parsedRm?.photoUrl) await purgeMediaUrl(parsedRm.photoUrl);
                if (parsedRm?.image) await purgeMediaUrl(parsedRm.image);
                if (Array.isArray(parsedRm?.photos)) {
                  for (const ph of parsedRm.photos) await purgeMediaUrl(ph);
                }
              }
            } catch {}
            batchStatements.push(
              db.prepare('DELETE FROM business_rooms WHERE LOWER(id) = ? AND LOWER(user_email) = ?').bind(delRmId, userEmail)
            );
          }

          // 1. User record
          batchStatements.push(
            db.prepare(`
              INSERT INTO users (id, email, name, provider, trial_started_at, subscription_status, created_at, updated_at, last_login)
              VALUES (?, ?, ?, 'google', ?, 'none', ?, ?, ?)
              ON CONFLICT(email) DO UPDATE SET 
                trial_started_at = COALESCE(users.trial_started_at, users.created_at, excluded.trial_started_at),
                subscription_status = COALESCE(users.subscription_status, 'none'),
                last_login = excluded.last_login,
                updated_at = excluded.updated_at
            `).bind(userEmail, userEmail, userEmail.split('@')[0], now, now, now, now)
          );

          // 2. Single canonical backup row per user
          batchStatements.push(
            db.prepare(`
              INSERT INTO backups (id, user_email, backup_data, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET 
                backup_data = excluded.backup_data,
                user_email = excluded.user_email,
                updated_at = excluded.updated_at
            `).bind(`user_${userEmail}`, userEmail, backupJson, now)
          );

          // 3. Batch Receipts
          if (Array.isArray(backupData.receipts)) {
            for (const r of backupData.receipts) {
              if (r && r.id && !deletedReceiptSet.has(String(r.id).trim().toLowerCase())) {
                const items = Array.isArray(r.items) ? r.items : [];
                const compactItems = items.map((it: any) => ({
                  id: it.id || undefined,
                  name: it.name || it.description || '',
                  quantity: Number(it.quantity || 1),
                  unitPrice: Number(it.unitPrice || it.price || 0),
                  subtotal: Number(it.subtotal || it.total || (it.quantity * it.unitPrice) || 0),
                  n: it.name || it.description || '',
                  q: Number(it.quantity || 1),
                  p: Number(it.unitPrice || it.price || 0),
                  t: Number(it.subtotal || it.total || (it.quantity * it.unitPrice) || 0),
                }));
                const cust = r.customer || {
                  name: r.customerName || '',
                  phone: r.customerPhone || '',
                  email: r.customerEmail || '',
                };
                const itemsJson = JSON.stringify(compactItems);
                const customerJson = JSON.stringify({
                  name: cust.name || '',
                  phone: cust.phone || '',
                  email: cust.email || '',
                });
                const compactData = {
                  id: r.id,
                  receiptNumber: r.receiptNumber || r.id,
                  documentType: r.documentType || 'receipt',
                  status: r.status || undefined,
                  total: Number(r.total || 0),
                  subtotal: Number(r.subtotal || 0),
                  discountAmount: Number(r.discountAmount || 0),
                  taxAmount: Number(r.taxAmount || 0),
                  amountPaid: Number(r.amountPaid ?? r.total ?? 0),
                  balance: Number(r.balance || 0),
                  paymentMethod: r.paymentMethod || 'cash',
                  currency: r.currency || 'UGX',
                  customerName: r.customerName || cust.name || '',
                  customerPhone: r.customerPhone || cust.phone || '',
                  customerEmail: r.customerEmail || cust.email || '',
                  items: compactItems,
                  customer: cust,
                  notes: r.notes || '',
                  dueDate: r.dueDate || undefined,
                  createdAt: r.createdAt || now,
                };
                batchStatements.push(
                  db.prepare(`
                    INSERT INTO receipts (id, user_email, receipt_number, total, data_json, items_json, customer_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET 
                      total = excluded.total,
                      data_json = excluded.data_json,
                      items_json = excluded.items_json,
                      customer_json = excluded.customer_json
                  `).bind(
                    r.id,
                    userEmail,
                    r.receiptNumber || r.id,
                    Number(r.total || 0),
                    JSON.stringify(compactData),
                    itemsJson,
                    customerJson,
                    r.createdAt || now
                  )
                );
              }
            }
          }

          // 4. Batch Products
          const productsList = Array.isArray(backupData.inventoryProducts)
            ? backupData.inventoryProducts
            : (Array.isArray(backupData.products) ? backupData.products : []);
          for (const p of productsList) {
            if (p && p.id && !deletedProductSet.has(String(p.id).trim().toLowerCase())) {
              batchStatements.push(
                db.prepare(`
                  INSERT INTO products (id, shop_id, name, barcode, category, selling_price, cost_price, stock_quantity, image, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET 
                    name = excluded.name,
                    barcode = excluded.barcode,
                    category = excluded.category,
                    selling_price = excluded.selling_price,
                    cost_price = excluded.cost_price,
                    stock_quantity = excluded.stock_quantity,
                    image = excluded.image,
                    updated_at = excluded.updated_at
                `).bind(
                  p.id,
                  userEmail,
                  p.name || 'Unnamed Product',
                  p.itemId || p.barcode || null,
                  p.category || 'General',
                  Number(p.sellingPrice || p.price || 0),
                  Number(p.costPrice || 0),
                  Number(p.quantity ?? p.stockQuantity ?? p.stock ?? 0),
                  typeof p.image === 'string' && p.image.trim().startsWith('data:') ? null : (p.image || null),
                  now
                )
              );
            }
          }

          // 5. Shopping List
          const shoppingList = Array.isArray(backupData.shoppingList)
            ? backupData.shoppingList
            : (Array.isArray(backupData.shopping)
              ? backupData.shopping
              : (Array.isArray(backupData.shoppingListItems) ? backupData.shoppingListItems : []));
          if (shoppingList.length > 0) {
            batchStatements.push(
              db.prepare(`
                INSERT INTO shopping_lists (id, user_email, title, items_json, total_estimated, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
                ON CONFLICT(id) DO UPDATE SET 
                  items_json = excluded.items_json,
                  total_estimated = excluded.total_estimated,
                  updated_at = excluded.updated_at
              `).bind(`shop_${userEmail}`, userEmail, 'My Shopping List', JSON.stringify(shoppingList), 0, now, now)
            );
          }

          // 6. Batch Staff Directory (preserving credentials/active flags safely)
          const staffList = Array.isArray(backupData.staff)
            ? backupData.staff
            : (Array.isArray(backupData.workers) ? backupData.workers : []);
          const existingStaffMap = new Map<string, { hasPw: boolean; hasPin: boolean; prevWorker?: any }>();
          if (staffList.length > 0) {
            try {
              const existingStaffRows: any = await db
                .prepare('SELECT * FROM staff_directory WHERE LOWER(user_email) = ?')
                .bind(userEmail)
                .all();
              for (const row of (existingStaffRows?.results || [])) {
                if (row?.id) {
                  existingStaffMap.set(String(row.id), {
                    hasPw: Boolean(row.password_hash),
                    hasPin: Boolean(row.pin_hash),
                    prevWorker: parseWorkerRow(row),
                  });
                }
              }
            } catch {}
          }
          const hasObjKeys = (v: any) => Boolean(v && typeof v === 'object' && Object.keys(v).length > 0);
          for (const s of staffList) {
            if (s && (s.id || s.name)) {
              const staffId = s.id || `staff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              const prevInfo = existingStaffMap.get(String(staffId));
              const prevW = prevInfo?.prevWorker;
              const resolvedOrderPerms = hasObjKeys(s.orderPermissions)
                ? s.orderPermissions
                : hasObjKeys(prevW?.orderPermissions)
                ? prevW.orderPermissions
                : undefined;
              const resolvedGuestPerms = hasObjKeys(s.guestPermissions)
                ? s.guestPermissions
                : hasObjKeys(prevW?.guestPermissions)
                ? prevW.guestPermissions
                : undefined;
              const resolvedAllowedPages = hasObjKeys(s.allowedPages)
                ? s.allowedPages
                : hasObjKeys(prevW?.allowedPages)
                ? prevW.allowedPages
                : undefined;
              const resolvedQrPerms = hasObjKeys(s.qrPermissions)
                ? s.qrPermissions
                : hasObjKeys(prevW?.qrPermissions)
                ? prevW.qrPermissions
                : undefined;
              const safeWorkerDoc = {
                ...s,
                ...(resolvedOrderPerms ? { orderPermissions: resolvedOrderPerms } : {}),
                ...(resolvedGuestPerms ? { guestPermissions: resolvedGuestPerms } : {}),
                ...(resolvedAllowedPages ? { allowedPages: resolvedAllowedPages } : {}),
                ...(resolvedQrPerms ? { qrPermissions: resolvedQrPerms } : {}),
                passwordConfigured: Boolean(s.passwordConfigured || prevInfo?.hasPw),
                hasPinConfigured: Boolean(s.hasPinConfigured || prevInfo?.hasPin),
              };
              batchStatements.push(
                db.prepare(`
                  INSERT INTO staff_directory (
                    id, user_email, name, role, phone, email, hourly_rate, notes,
                    is_active, branch_id, branch_name, department_ids_json,
                    default_attendant_id, default_attendant_name,
                    order_permissions_json, guest_permissions_json, is_attendant, worker_json, updated_at
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET 
                    name = excluded.name,
                    role = excluded.role,
                    phone = excluded.phone,
                    email = excluded.email,
                    hourly_rate = excluded.hourly_rate,
                    notes = excluded.notes,
                    is_active = excluded.is_active,
                    branch_id = excluded.branch_id,
                    branch_name = excluded.branch_name,
                    department_ids_json = excluded.department_ids_json,
                    default_attendant_id = excluded.default_attendant_id,
                    default_attendant_name = excluded.default_attendant_name,
                    order_permissions_json = COALESCE(excluded.order_permissions_json, staff_directory.order_permissions_json),
                    guest_permissions_json = COALESCE(excluded.guest_permissions_json, staff_directory.guest_permissions_json),
                    is_attendant = excluded.is_attendant,
                    worker_json = excluded.worker_json,
                    updated_at = excluded.updated_at
                `).bind(
                  staffId,
                  userEmail,
                  s.name || 'Staff Member',
                  s.role || null,
                  s.phone || null,
                  s.email ? String(s.email).toLowerCase().trim() : null,
                  Number(s.hourlyRate || s.salary || s.rate || 0),
                  s.notes || null,
                  s.isActive === false ? 0 : 1,
                  s.branchId || null,
                  s.branchName || null,
                  JSON.stringify(s.departmentIds || []),
                  s.defaultAttendantId || null,
                  s.defaultAttendantName || null,
                  resolvedOrderPerms ? JSON.stringify(resolvedOrderPerms) : null,
                  resolvedGuestPerms ? JSON.stringify(resolvedGuestPerms) : null,
                  s.isAttendant ? 1 : 0,
                  JSON.stringify(safeWorkerDoc),
                  now
                )
              );
            }
          }

          // 6B. Batch Branches, Departments, Menu Categories, Menu Items, Rooms & Facilities
          for (const br of (Array.isArray(backupData.branches) ? backupData.branches : [])) {
            if (br?.id) {
              batchStatements.push(
                db.prepare(`
                  INSERT INTO branches (id, user_email, name, code, address, phone, is_default, is_active, branch_json, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET name = excluded.name, code = excluded.code, address = excluded.address, phone = excluded.phone, is_default = excluded.is_default, is_active = excluded.is_active, branch_json = excluded.branch_json, updated_at = excluded.updated_at
                `).bind(br.id, userEmail, br.name || 'Branch', br.code || null, br.address || null, br.phone || null, br.isDefault ? 1 : 0, br.isActive === false ? 0 : 1, JSON.stringify(br), br.createdAt || now, now)
              );
            }
          }

          const incomingDepts = Array.isArray(backupData.departments) ? backupData.departments : [];
          if (incomingDepts.length > 0) {
            const ownerDeptRowMap = new Map<string, string>();
            try {
              const existingDepts: any = await db
                .prepare('SELECT id, department_json FROM departments WHERE LOWER(user_email) = ?')
                .bind(userEmail)
                .all();
              for (const r of (existingDepts?.results || [])) {
                ownerDeptRowMap.set(String(r.id), String(r.id));
                try {
                  const parsed = JSON.parse(r.department_json || '{}');
                  if (parsed?.id && !parsed._seededMarker) ownerDeptRowMap.set(String(parsed.id), String(r.id));
                } catch {}
              }
            } catch {}
            for (const dep of incomingDepts) {
              if (dep?.id) {
                const targetDeptRowId = ownerDeptRowMap.get(String(dep.id)) || `${userEmail}::${dep.id}`;
                batchStatements.push(
                  db.prepare(`
                    INSERT INTO departments (id, user_email, name, code, branch_id, default_fallback, is_active, department_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET name = excluded.name, code = excluded.code, branch_id = excluded.branch_id, default_fallback = excluded.default_fallback, is_active = excluded.is_active, department_json = excluded.department_json, updated_at = excluded.updated_at
                  `).bind(targetDeptRowId, userEmail, dep.name || 'Department', dep.code || dep.id, dep.branchId || null, dep.defaultFallback ? 1 : 0, dep.isActive === false ? 0 : 1, JSON.stringify(dep), dep.createdAt || now, now)
                );
              }
            }
          }

          const incomingMenuCats = Array.isArray(backupData.menuCategories) ? backupData.menuCategories : [];
          if (incomingMenuCats.length > 0) {
            const ownerCatRowMap = new Map<string, string>();
            try {
              const existingCats: any = await db
                .prepare('SELECT id, category_json FROM menu_categories WHERE LOWER(user_email) = ?')
                .bind(userEmail)
                .all();
              for (const r of (existingCats?.results || [])) {
                ownerCatRowMap.set(String(r.id), String(r.id));
                try {
                  const parsed = JSON.parse(r.category_json || '{}');
                  if (parsed?.id && !parsed._seededMarker) ownerCatRowMap.set(String(parsed.id), String(r.id));
                } catch {}
              }
            } catch {}
            for (const mc of incomingMenuCats) {
              if (mc?.id && !mc._seededMarker && !deletedMenuCategorySet.has(String(mc.id).trim().toLowerCase())) {
                const targetCatRowId = ownerCatRowMap.get(String(mc.id)) || `${userEmail}::${mc.id}`;
                batchStatements.push(
                  db.prepare(`
                    INSERT INTO menu_categories (id, user_email, name, kind, sort_order, default_department_id, is_active, category_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET name = excluded.name, kind = excluded.kind, sort_order = excluded.sort_order, default_department_id = excluded.default_department_id, is_active = excluded.is_active, category_json = excluded.category_json, updated_at = excluded.updated_at
                  `).bind(targetCatRowId, userEmail, mc.name || 'Category', mc.kind || 'food', Number(mc.sortOrder || 0), mc.defaultDepartmentId || null, mc.isActive === false ? 0 : 1, JSON.stringify(mc), mc.createdAt || now, now)
                );
              }
            }
          }
          for (const mi of (Array.isArray(backupData.menuItems) ? backupData.menuItems : [])) {
            if (mi?.id && !deletedMenuItemSet.has(String(mi.id).trim().toLowerCase())) {
              batchStatements.push(
                db.prepare(`
                  INSERT INTO menu_items (id, user_email, category_id, category_name, name, price, department_id, branch_id, is_available, item_json, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET category_id = excluded.category_id, category_name = excluded.category_name, name = excluded.name, price = excluded.price, department_id = excluded.department_id, branch_id = excluded.branch_id, is_available = excluded.is_available, item_json = excluded.item_json, updated_at = excluded.updated_at
                `).bind(mi.id, userEmail, mi.categoryId || 'uncategorized', mi.categoryName || 'General', mi.name || 'Item', Number(mi.price || 0), mi.departmentId || null, mi.branchId || null, mi.isAvailable === false ? 0 : 1, JSON.stringify(mi), mi.createdAt || now, now)
              );
            }
          }
          for (const rm of (Array.isArray(backupData.businessRooms) ? backupData.businessRooms : [])) {
            const rmIds = [rm?.id, rm?.linkedQrRoomId, rm?.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
            if (rm?.id && !rmIds.some((id) => deletedRoomSet.has(id))) {
              batchStatements.push(
                db.prepare(`
                  INSERT INTO business_rooms (id, user_email, room_number, name, room_type, branch_id, overnight_price, short_stay_price, short_stay_hours, hourly_price, is_available, room_json, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET room_number = excluded.room_number, name = excluded.name, room_type = excluded.room_type, branch_id = excluded.branch_id, overnight_price = excluded.overnight_price, short_stay_price = excluded.short_stay_price, short_stay_hours = excluded.short_stay_hours, hourly_price = excluded.hourly_price, is_available = excluded.is_available, room_json = excluded.room_json, updated_at = excluded.updated_at
                `).bind(rm.id, userEmail, rm.roomNumber || rm.name, rm.name || 'Room', rm.roomType || 'Standard', rm.branchId || null, Number(rm.overnightPrice || 0), Number(rm.shortStayPrice || 0), Number(rm.shortStayDurationHours || 4), Number(rm.hourlyPrice || 0), rm.isAvailable === false ? 0 : 1, JSON.stringify(rm), rm.createdAt || now, now)
              );
            }
          }
          for (const fac of (Array.isArray(backupData.hotelFacilities) ? backupData.hotelFacilities : [])) {
            if (fac?.id && fac?.name && !deletedFacilitySet.has(String(fac.id).trim().toLowerCase())) {
              batchStatements.push(
                db.prepare(`
                  INSERT INTO hotel_facilities (id, user_email, name, preset_key, pricing_method, price, is_available, branch_id, facility_json, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET name = excluded.name, preset_key = excluded.preset_key, pricing_method = excluded.pricing_method, price = excluded.price, is_available = excluded.is_available, branch_id = excluded.branch_id, facility_json = excluded.facility_json, updated_at = excluded.updated_at
                `).bind(fac.id, userEmail, fac.name, fac.presetKey || 'custom', fac.pricingMethod || 'per_person', Number(fac.price || 0), fac.isAvailable === false ? 0 : 1, fac.branchId || null, JSON.stringify(fac), fac.createdAt || now, fac.updatedAt || now)
              );
            }
          }
          for (const fu of (Array.isArray(backupData.facilityUsages) ? backupData.facilityUsages : [])) {
            if (fu?.id && fu?.facilityId && fu?.customerName && !deletedFacilityUsageSet.has(String(fu.id).trim().toLowerCase())) {
              batchStatements.push(
                db.prepare(`
                  INSERT INTO facility_usages (id, user_email, facility_id, facility_name, customer_name, customer_type, payment_status, total_amount, amount_paid, usage_date, used_at, assigned_worker_id, registered_by_worker_id, branch_id, usage_json, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET facility_id = excluded.facility_id, facility_name = excluded.facility_name, customer_name = excluded.customer_name, customer_type = excluded.customer_type, payment_status = excluded.payment_status, total_amount = excluded.total_amount, amount_paid = excluded.amount_paid, usage_date = excluded.usage_date, used_at = excluded.used_at, assigned_worker_id = excluded.assigned_worker_id, branch_id = excluded.branch_id, usage_json = excluded.usage_json, updated_at = excluded.updated_at
                `).bind(fu.id, userEmail, fu.facilityId, fu.facilityName || 'Facility', fu.customerName, fu.customerType || 'external', fu.paymentStatus || 'unpaid', Number(fu.totalAmount || 0), Number(fu.amountPaid || 0), fu.usageDate || now.slice(0, 10), fu.usedAt || now, fu.assignedWorkerId || null, fu.registeredByWorkerId || null, fu.branchId || null, JSON.stringify(fu), fu.createdAt || now, fu.updatedAt || now)
              );
            }
          }

          // 7. Batch Client Directory
          const clientList = Array.isArray(backupData.clients)
            ? backupData.clients
            : (Array.isArray(backupData.customers) ? backupData.customers : []);
          for (const c of clientList) {
            if (c && (c.id || c.name)) {
              const clientId = c.id || `client_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              batchStatements.push(
                db.prepare(`
                  INSERT INTO client_directory (id, user_email, name, phone, email, address, notes, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET 
                    name = excluded.name,
                    phone = excluded.phone,
                    email = excluded.email,
                    address = excluded.address,
                    notes = excluded.notes,
                    updated_at = excluded.updated_at
                `).bind(
                  clientId,
                  userEmail,
                  c.name || 'Client',
                  c.phone || null,
                  c.email || null,
                  c.address || null,
                  c.notes || null,
                  now
                )
              );
            }
          }

          // 6C. Sync admin_members D1 table (preserving existing pin/password hashes and enforcing tombstones)
          for (const delAdmId of Array.from(deletedAdminMemberSet)) {
            batchStatements.push(
              db.prepare('DELETE FROM admin_members WHERE LOWER(id) = ? AND LOWER(user_email) = ?').bind(delAdmId, userEmail)
            );
          }
          if (Array.isArray(backupData.adminMembers)) {
            for (const adm of backupData.adminMembers) {
              const cleanAdmEmail = normalizeValidEmail(adm?.email);
              if (!adm?.id || !cleanAdmEmail || deletedAdminMemberSet.has(String(adm.id).trim().toLowerCase())) continue;
              const safeAdminDoc = {
                ...adm,
                email: cleanAdmEmail,
              };
              delete (safeAdminDoc as any).password;
              delete (safeAdminDoc as any).pin;
              batchStatements.push(
                db.prepare(`
                  INSERT INTO admin_members (
                    id, user_email, name, email, source, staff_worker_id, admin_role_id, admin_role_name,
                    custom_permissions_json, branch_id, branch_name, is_active, admin_json, created_at, updated_at
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name,
                    email = excluded.email,
                    source = excluded.source,
                    staff_worker_id = excluded.staff_worker_id,
                    admin_role_id = excluded.admin_role_id,
                    admin_role_name = excluded.admin_role_name,
                    custom_permissions_json = excluded.custom_permissions_json,
                    branch_id = excluded.branch_id,
                    branch_name = excluded.branch_name,
                    is_active = excluded.is_active,
                    admin_json = excluded.admin_json,
                    updated_at = excluded.updated_at
                `).bind(
                  String(adm.id),
                  userEmail,
                  String(adm.name || cleanAdmEmail.split('@')[0] || 'Admin'),
                  cleanAdmEmail,
                  adm.source === 'staff' ? 'staff' : 'email',
                  adm.staffWorkerId || null,
                  String(adm.adminRoleId || 'role-manager'),
                  String(adm.adminRoleName || 'Manager'),
                  adm.customPermissions ? JSON.stringify(adm.customPermissions) : null,
                  adm.branchId || null,
                  adm.branchName || null,
                  adm.isActive === false ? 0 : 1,
                  JSON.stringify(safeAdminDoc),
                  String(adm.createdAt || now),
                  String(adm.updatedAt || now)
                )
              );
            }
          }

          await executeD1Batch(db, batchStatements, 40);

          // 7B. Batch Hospitality Orders & Items cleanly using shared upsertOrderToD1 (excluding tombstoned deleted orders)
          const ordersList = Array.isArray(backupData.orders) ? backupData.orders : [];
          for (const ord of ordersList) {
            if (ord && ord.id && !deletedOrderSet.has(String(ord.id).trim().toLowerCase())) {
              await upsertOrderToD1(db, executeD1Batch, userEmail, ord);
            }
          }

          // 8. Update canonical QR records safely (reading from qrHostedPages first so photos & styling are NEVER overwritten)
          const profile = backupData.profile || {};
          const prevSyncBizProfile = await resolveD1BusinessProfile(db, userEmail);
          const cleanWa = (profile.whatsapp || profile.phone || '').replace(/[^0-9]/g, '');
          const incomingPages = Array.isArray(backupData.qrHostedPages) ? backupData.qrHostedPages : [];

          const incomingWebHub = incomingPages.find((p: any) => p && (p.pageType === 'websites_hub' || String(p.id || '').includes('websites-hub')));
          const hasAuthoritativeWebArray = Array.isArray(backupData.websitesQrItems);
          const rawSyncWebItems = hasAuthoritativeWebArray
            ? backupData.websitesQrItems
            : (Array.isArray(incomingWebHub?.websitesQrItems) ? incomingWebHub.websitesQrItems : []);
          const syncWebItems = rawSyncWebItems.filter(
            (w: any) => w && w.id && !deletedWebsiteSetLower.has(String(w.id).trim().toLowerCase())
          );
          if (syncWebItems.length > 0 || hasAuthoritativeWebArray || deletedWebsiteSetLower.size > 0) {
            const webPage = {
              ...(incomingWebHub || {}),
              title: incomingWebHub?.title || 'Our Sites',
              description: incomingWebHub?.description || `Official web links and verified online apps directory for ${profile.name || 'our company'}.`,
              pageType: 'websites_hub',
              accentColor: '#2563eb',
              theme: 'indigo',
              logo: incomingWebHub?.logo || profile.logo,
              phone: incomingWebHub?.phone || profile.phone || '',
              whatsapp: incomingWebHub?.whatsapp || cleanWa,
              email: incomingWebHub?.email || profile.email || userEmail,
              address: incomingWebHub?.address || profile.address || '',
              currency: incomingWebHub?.currency || profile.currency || 'USD',
              websitesQrItems: syncWebItems,
              menuCategories: ['Our Sites'],
              menuItems: syncWebItems.map((w: any) => ({
                id: `web-${w.id}`,
                name: w.title,
                category: 'Our Sites',
                price: 0,
                description: w.description || w.url,
                url: w.url,
                ctaText: w.ctaText || 'Visit Website',
                itemType: w.type,
                phone: w.phone,
                phoneAction: w.phoneAction,
              })),
            };
            await saveCanonicalQrPage(db, userEmail, 'websites', webPage, { preserveExistingIfEmpty: false });
          }

          const incomingSocHub = incomingPages.find((p: any) => p && (p.pageType === 'socials_hub' || String(p.id || '').includes('socials-hub')));
          const syncSocItems = Array.isArray(backupData.socialsQrItems) && backupData.socialsQrItems.length > 0
            ? backupData.socialsQrItems
            : (Array.isArray(incomingSocHub?.socialsQrItems) ? incomingSocHub.socialsQrItems : []);
          if (syncSocItems.length > 0) {
            const socPage = {
              ...(incomingSocHub || {}),
              title: incomingSocHub?.title || 'our social media platforms',
              tagline: incomingSocHub?.tagline || 'Connect Across All Official Social Channels & Messaging Apps',
              description: incomingSocHub?.description || `Official social media profiles and community links for ${profile.name || 'our brand'}.`,
              pageType: 'socials_hub',
              accentColor: '#059669',
              theme: 'emerald',
              logo: incomingSocHub?.logo || profile.logo,
              phone: incomingSocHub?.phone || profile.phone || '',
              whatsapp: incomingSocHub?.whatsapp || cleanWa,
              email: incomingSocHub?.email || profile.email || userEmail,
              address: incomingSocHub?.address || profile.address || '',
              currency: incomingSocHub?.currency || profile.currency || 'USD',
              socialsQrItems: syncSocItems,
              menuCategories: ['Official Social Media & Messaging'],
              menuItems: syncSocItems.map((s: any) => ({
                id: `social-${s.id}`,
                name: s.title || s.customPlatformName || s.platform,
                category: 'Official Social Media & Messaging',
                price: 0,
                description: s.prefilledMessage || s.fullUrl,
                url: s.fullUrl,
                ctaText: s.ctaText || 'Connect',
                itemType: s.platform,
              })),
            };
            await saveCanonicalQrPage(db, userEmail, 'socials', socPage, { preserveExistingIfEmpty: true });
          }

          const syncEntitlements = await resolveUserWorkerEntitlements(db, userEmail);

          const deletedEventSet = new Set<string>(
            Array.isArray(backupData.deletedEventIds)
              ? backupData.deletedEventIds.map((id: any) => String(id || '').trim()).filter(Boolean)
              : []
          );
          const incomingEvtHub = incomingPages.find((p: any) => p && (p.pageType === 'events_hub' || String(p.id || '').includes('events-hub')));
          const hasAuthoritativeEventsArray = Array.isArray(backupData.eventsQrItems);
          const rawSyncEvtItems = hasAuthoritativeEventsArray
            ? backupData.eventsQrItems
            : (Array.isArray(incomingEvtHub?.eventsQrItems) ? incomingEvtHub.eventsQrItems : []);
          const syncEvtItems = syncEntitlements.canUseEvents
            ? rawSyncEvtItems.filter((e: any) => e && e.id && !deletedEventSet.has(String(e.id).trim()))
            : [];

          if (syncEntitlements.canUseEvents && syncEvtItems.length > 0) {
            const evtPage = {
              ...(incomingEvtHub || {}),
              title: incomingEvtHub?.title || 'Our Events',
              description: incomingEvtHub?.description || `Browse our events and get access passes for ${profile.name || 'our organization'}.`,
              pageType: 'events_hub',
              accentColor: incomingEvtHub?.accentColor || '#7c3aed',
              theme: 'indigo',
              logo: incomingEvtHub?.logo || profile.logo,
              phone: incomingEvtHub?.phone || profile.phone || '',
              whatsapp: incomingEvtHub?.whatsapp || cleanWa,
              email: incomingEvtHub?.email || profile.email || userEmail,
              address: incomingEvtHub?.address || profile.address || '',
              currency: incomingEvtHub?.currency || profile.currency || 'UGX',
              announcement: '',
              eventsQrItems: syncEvtItems,
              menuCategories: ['Our Events'],
              menuItems: syncEvtItems.map((e: any) => {
                const isWa = Boolean(e?.rsvpUrl && /wa\.me\/|whatsapp\.com\//i.test(String(e.rsvpUrl)));
                const rawSite = String(e?.websiteUrl || (!isWa ? e?.rsvpUrl : '') || '').trim();
                const evtSite = rawSite && rawSite !== 'https://' && rawSite !== 'http://'
                  ? (/^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`)
                  : '';
                return {
                  id: `rsvp-${e.id}`,
                  name: e.title,
                  category: 'Our Events',
                  price: 0,
                  description: e.description || '',
                  url: evtSite || e.rsvpUrl,
                  websiteUrl: evtSite || undefined,
                  guestOfHonor: e.guestOfHonor || undefined,
                  speakers: Array.isArray(e.speakers) && e.speakers.length > 0 ? e.speakers : undefined,
                  ctaText: e.ctaText || 'RSVP & Join',
                  photoUrl: e.photos?.[0] || undefined,
                };
              }),
            };
            await saveCanonicalQrPage(db, userEmail, 'events', evtPage);
            const expectedEventRowIds = new Set<string>([`user_${userEmail}_events`]);
            for (const singleEvt of syncEvtItems) {
              if (singleEvt && singleEvt.id) {
                const singleKey = `user_${userEmail}_event_${String(singleEvt.id).trim()}`;
                expectedEventRowIds.add(singleKey);
                expectedEventRowIds.add(String(singleEvt.id).trim());
                const singlePage = buildSingleEventPublicPage(singleEvt, userEmail, profile);
                await saveCanonicalQrPage(db, userEmail, 'events', singlePage, {
                  explicitId: singleKey,
                });
              }
            }
            try {
              const existingEvtRows: any = await db
                .prepare(`SELECT id FROM qr_pages WHERE LOWER(user_email) = ? AND (id LIKE ? OR id LIKE ?)`)
                .bind(userEmail, `user_${userEmail}_event_%`, `event-%`)
                .all();
              for (const row of existingEvtRows?.results || []) {
                if (row?.id && !expectedEventRowIds.has(String(row.id))) {
                  await db.prepare('DELETE FROM qr_pages WHERE id = ?').bind(row.id).run();
                }
              }
            } catch (_) {}
          } else if (hasAuthoritativeEventsArray || deletedEventSet.size > 0) {
            try {
              await db
                .prepare(`DELETE FROM qr_pages WHERE LOWER(user_email) = ? AND (id = ? OR id = ? OR id LIKE ? OR id LIKE ?)`)
                .bind(userEmail, `user_${userEmail}_events`, 'events-hub-all', `user_${userEmail}_event_%`, `event-%`)
                .run();
              invalidateCachePattern('qrCache:');
            } catch (_) {}
          }

          const incomingRoomsHub = incomingPages.find((p: any) => p && (p.pageType === 'rooms_hub' || String(p.id || '').includes('rooms-hub')));
          const hasAuthoritativeRoomsArray = Array.isArray(backupData.roomsQrItems);
          const rawSyncRoomItems = hasAuthoritativeRoomsArray
            ? backupData.roomsQrItems
            : (Array.isArray(incomingRoomsHub?.roomsQrItems) ? incomingRoomsHub.roomsQrItems : []);
          const syncRoomItems = rawSyncRoomItems.filter(
            (rm: any) => rm && rm.id && !deletedRoomSet.has(String(rm.id).trim().toLowerCase())
          );
          if (syncRoomItems.length > 0) {
            const roomsPage = {
              ...(incomingRoomsHub || {}),
              title: incomingRoomsHub?.title || (profile.name ? `${profile.name} — Rooms & Prices` : 'Rooms & Prices'),
              description: incomingRoomsHub?.description || `Explore rooms, photos, nightly prices, occupancy & amenities for ${profile.name || 'our property'}.`,
              pageType: 'rooms_hub',
              accentColor: incomingRoomsHub?.accentColor || '#059669',
              theme: 'emerald',
              logo: incomingRoomsHub?.logo || profile.logo,
              phone: incomingRoomsHub?.phone || profile.phone || '',
              whatsapp: incomingRoomsHub?.whatsapp || cleanWa,
              email: incomingRoomsHub?.email || profile.email || userEmail,
              address: incomingRoomsHub?.address || profile.address || '',
              currency: incomingRoomsHub?.currency || profile.currency || 'UGX',
              announcement: '',
              roomsQrItems: syncRoomItems,
              menuCategories: ['Rooms & Prices'],
              menuItems: syncRoomItems.map((rm: any) => ({
                id: `room-item-${rm.id}`,
                name: rm.name,
                category: 'Rooms & Prices',
                price: Number(rm.pricePerNight || 0),
                size: rm.occupancy,
                description: rm.description || '',
                photoUrl: rm.photos?.[0] || undefined,
                isAvailable: rm.isAvailable !== false,
                tags: Array.isArray(rm.amenities) ? rm.amenities : [],
                ctaText: rm.ctaText || 'Book',
              })),
            };
            await saveCanonicalQrPage(db, userEmail, 'rooms', roomsPage);
            const expectedRoomRowIds = new Set<string>([`user_${userEmail}_rooms`]);
            for (const singleRoom of syncRoomItems) {
              if (singleRoom && singleRoom.id) {
                const singleRoomKey = `user_${userEmail}_room_${String(singleRoom.id).trim()}`;
                expectedRoomRowIds.add(singleRoomKey);
                expectedRoomRowIds.add(String(singleRoom.id).trim());
                const singleRoomPage = buildSingleRoomPublicPage(singleRoom, userEmail, profile);
                await saveCanonicalQrPage(db, userEmail, 'rooms', singleRoomPage, {
                  explicitId: singleRoomKey,
                });
              }
            }
            try {
              const existingRoomRows: any = await db
                .prepare(`SELECT id FROM qr_pages WHERE LOWER(user_email) = ? AND (id LIKE ? OR id LIKE ?)`)
                .bind(userEmail, `user_${userEmail}_room_%`, `room-%`)
                .all();
              for (const row of existingRoomRows?.results || []) {
                if (row?.id && !expectedRoomRowIds.has(String(row.id))) {
                  await db.prepare('DELETE FROM qr_pages WHERE id = ?').bind(row.id).run();
                }
              }
            } catch (_) {}
          } else if (hasAuthoritativeRoomsArray || deletedRoomSet.size > 0) {
            try {
              await db
                .prepare(`DELETE FROM qr_pages WHERE LOWER(user_email) = ? AND (id = ? OR id = ? OR id LIKE ? OR id LIKE ?)`)
                .bind(userEmail, `user_${userEmail}_rooms`, 'rooms-hub-all', `user_${userEmail}_room_%`, `room-%`)
                .run();
              invalidateCachePattern('qrCache:');
            } catch (_) {}
          }

          // D. Business Showcase — read from backupData.qrHostedPages instead of non-existent backupData.photos
          const bizCandidates = incomingPages.filter((p: any) =>
            p &&
            p.pageType !== 'customer_orders' &&
            p.pageType !== 'stock_catalog' &&
            p.pageType !== 'websites_hub' &&
            p.pageType !== 'socials_hub' &&
            p.pageType !== 'events_hub' &&
            p.pageType !== 'event' &&
            p.pageType !== 'rooms_hub' &&
            p.pageType !== 'room' &&
            !String(p.id || '').startsWith('customer-orders') &&
            !String(p.id || '').startsWith('stock-') &&
            !String(p.id || '').startsWith('event-') &&
            !String(p.id || '').startsWith('events-hub') &&
            !String(p.id || '').startsWith('room-') &&
            !String(p.id || '').startsWith('rooms-hub') &&
            !String(p.id || '').startsWith('websites-hub') &&
            !String(p.id || '').startsWith('socials-hub')
          );
          let existingBizRow: any = null;
          let existingBizParsed: any = null;
          try {
            existingBizRow = await db.prepare('SELECT id, page_json FROM qr_pages WHERE id = ? LIMIT 1').bind(`user_${userEmail}_business`).first();
            if (existingBizRow?.page_json) {
              existingBizParsed = JSON.parse(existingBizRow.page_json);
            }
          } catch (_) {}

          const incomingBizPage = bizCandidates.find(hasRealQrPageContent) || bizCandidates[0];
          const hasIncomingBizPage = Boolean(incomingBizPage);
          const rawPhotos = hasIncomingBizPage
            ? (Array.isArray(incomingBizPage.photos) ? incomingBizPage.photos : [])
            : (Array.isArray(backupData.photos) ? backupData.photos : []);

          // Strict Separation: Business QR Digital Items MUST NEVER copy stock/inventory products
          const rawBizMenuItems = Array.isArray(incomingBizPage?.menuItems)
            ? incomingBizPage.menuItems.filter((item: any) => item && !String(item.id || '').startsWith('prod-'))
            : [];

          const photos = syncEntitlements.canUseWebsite
            ? rawPhotos.slice(0, syncEntitlements.maxWebsitePhotos)
            : (Array.isArray(existingBizParsed?.photos) ? existingBizParsed.photos : []);
          const bizMenuItems = syncEntitlements.canUseWebsite
            ? rawBizMenuItems.slice(0, syncEntitlements.maxWebsiteItems)
            : (Array.isArray(existingBizParsed?.menuItems)
                ? existingBizParsed.menuItems.filter((i: any) => i && !String(i.id || '').startsWith('prod-'))
                : []);
          const cappedMenuImages = capMenuImagesForWorker(
            Array.isArray(incomingBizPage?.menuImages) ? incomingBizPage.menuImages : [],
            syncEntitlements.maxMenuImages
          );

          const syncProfileName = String(profile.name || '').trim();
          const bizPage = {
            ...(incomingBizPage || {}),
            businessName: syncProfileName || incomingBizPage?.businessName || undefined,
            title: pickSyncedBusinessTitle(incomingBizPage?.title, syncProfileName, {
              fallback: userEmail ? `${userEmail.split('@')[0]}'s Business` : 'Briivu Business',
              userEmail,
              subdomain: prevSyncBizProfile?.subdomain || profile.subdomain,
              prevBizName: prevSyncBizProfile?.name,
              alwaysPreferBizName: Boolean(syncProfileName),
            }),
            tagline: incomingBizPage?.tagline || profile.description || 'Welcome to our official business page',
            description: hasIncomingBizPage ? (incomingBizPage?.description ?? '') : (profile.description || ''),
            pageType: incomingBizPage?.pageType || 'menu',
            accentColor: incomingBizPage?.accentColor || profile.themeColor || '#059669',
            theme: incomingBizPage?.theme || 'emerald',
            logo: hasIncomingBizPage ? incomingBizPage.logo : profile.logo,
            coverImage: hasIncomingBizPage
              ? incomingBizPage.coverImage
              : (photos[0]?.url || (typeof photos[0] === 'string' ? photos[0] : undefined)),
            phone: incomingBizPage?.phone || profile.phone || '',
            whatsapp: incomingBizPage?.whatsapp || cleanWa,
            email: incomingBizPage?.email || profile.email || userEmail,
            address: incomingBizPage?.address || profile.address || '',
            currency: incomingBizPage?.currency || profile.currency || 'UGX',
            openingHours: incomingBizPage?.openingHours || '',
            allowWhatsAppOrdering: incomingBizPage?.allowWhatsAppOrdering ?? true,
            photos,
            menuImages: cappedMenuImages,
            menuCategories: Array.isArray(incomingBizPage?.menuCategories) && incomingBizPage.menuCategories.length > 0
              ? incomingBizPage.menuCategories
              : ['All'],
            menuItems: bizMenuItems,
          };

          if (hasRealQrPageContent(bizPage) || (hasIncomingBizPage && existingBizRow)) {
            await saveCanonicalQrPage(
              db,
              userEmail,
              'business',
              bizPage,
              hasIncomingBizPage
                ? undefined
                : { preserveExistingPhotosIfEmpty: true, preserveExistingIfEmpty: true }
            );
            if (hasIncomingBizPage && incomingBizPage?.id && !String(incomingBizPage.id).startsWith('user_')) {
              const specificBizKey = `user_${userEmail}_biz_${String(incomingBizPage.id).trim()}`;
              try {
                const existingSpecificBiz = await db.prepare('SELECT id FROM qr_pages WHERE id = ? LIMIT 1').bind(specificBizKey).first();
                if (existingSpecificBiz) {
                  await saveCanonicalQrPage(db, userEmail, 'business', bizPage, { explicitId: specificBizKey });
                }
              } catch (_) {}
            }
          }
        }

        let syncDomainState: { subdomain: string | null; aliases: string[] } = { subdomain: null, aliases: [] };
        if (db) {
          const prevBizProfileForPush = await resolveD1BusinessProfile(db, userEmail);
          syncDomainState = await resolveOrAutoAssignSubdomain(db, userEmail, backupData?.profile?.name);
          if (backupData?.profile) {
            await db
              .prepare(
                `INSERT INTO business_profile (user_email, name, description, phone, email, address, currency, subdomain, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(user_email) DO UPDATE SET
                   name = COALESCE(NULLIF(excluded.name, ''), business_profile.name),
                   description = COALESCE(NULLIF(excluded.description, ''), business_profile.description),
                   phone = COALESCE(NULLIF(excluded.phone, ''), business_profile.phone),
                   email = COALESCE(NULLIF(excluded.email, ''), business_profile.email),
                   address = COALESCE(NULLIF(excluded.address, ''), business_profile.address),
                   currency = COALESCE(NULLIF(excluded.currency, ''), business_profile.currency),
                   subdomain = COALESCE(business_profile.subdomain, excluded.subdomain),
                   updated_at = excluded.updated_at`
              )
              .bind(
                userEmail,
                backupData.profile.name || '',
                backupData.profile.description || '',
                backupData.profile.phone || '',
                backupData.profile.email || userEmail,
                backupData.profile.address || '',
                backupData.profile.currency || 'UGX',
                syncDomainState.subdomain || null,
                new Date().toISOString()
              )
              .run()
              .catch(() => {});

            if (backupData.profile.name && String(backupData.profile.name).trim()) {
              await syncBusinessNameAcrossQrPages(db, userEmail, backupData.profile.name, {
                prevBizName: prevBizProfileForPush?.name,
                subdomain: syncDomainState.subdomain || prevBizProfileForPush?.subdomain,
                description: backupData.profile.description,
                phone: backupData.profile.phone,
                whatsapp: backupData.profile.whatsapp,
                address: backupData.profile.address,
                currency: backupData.profile.currency,
              });
            }
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            d1Saved: Boolean(db),
            r2Saved: false,
            subdomain: syncDomainState.subdomain,
            previousSubdomains: syncDomainState.aliases,
            message: 'All records successfully synchronized to D1 database',
            timestamp: new Date().toISOString(),
          }),
          {
            status: 200,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 8. Data Sync Pull endpoint (/api/sync/pull)
    if (url.pathname === '/api/sync/pull' && request.method === 'GET') {
      try {
        const bucket = getR2Bucket(env);
        const db = getD1Database(env);
        const requestedEmail = (
          request.headers.get('X-User-Email') ||
          request.headers.get('X-User-Id') ||
          url.searchParams.get('email') ||
          url.searchParams.get('user_id') ||
          ''
        ).toLowerCase().trim();
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx, requestedEmail);
        if (!sessionCheck.ok && sessionCheck.response) {
          return sessionCheck.response;
        }
        const isWorkerOnlySyncPull = Boolean(
          sessionCheck.session?.isWorkerSession && !sessionCheck.session?.isAssignedAdmin
        );
        if (isWorkerOnlySyncPull) {
          return new Response(
            JSON.stringify({
              ok: false,
              success: false,
              error: 'Worker accounts must load workspace data via /api/orders, /api/menu, /api/rooms, and /api/workers.',
            }),
            { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const userEmail = resolveStorageOwnerEmail(sessionCheck.session, requestedEmail);
        if (db && sessionCheck.session?.isAssignedAdmin && sessionCheck.session.businessOwnerEmail) {
          const adminRes = await resolveAdminAssignmentForOwner(
            db,
            sessionCheck.session.businessOwnerEmail,
            sessionCheck.session.userEmail,
            sessionCheck.session.workerId
          );
          if (!adminRes.found || adminRes.deactivated || !adminRes.permissions?.view) {
            return new Response(
              JSON.stringify({ ok: false, success: false, error: 'Permission denied: admin View access required.' }),
              { status: 403, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
            );
          }
        }

        let backupData: any = null;

        // If no user email provided, return empty data (never leak someone else's data)
        if (!userEmail) {
          return new Response(
            JSON.stringify({
              ok: true,
              success: true,
              userEmail: '',
              backupData: null,
              data: { backupData: null },
              message: 'User email is required to pull cloud backup',
            }),
            {
              status: 200,
              headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
            }
          );
        }

        // 1. Check D1 user backup first (updated on every /api/sync/push), then compare against legacy R2 backup JSON if present
        let d1BackupData: any = null;
        let d1BackupTs = 0;
        if (db) {
          try {
            await ensureD1Tables(db);
            const row: any = await db.prepare('SELECT backup_data, updated_at FROM backups WHERE id = ? OR LOWER(user_email) = ? ORDER BY updated_at DESC LIMIT 1').bind(`user_${userEmail}`, userEmail).first();
            if (row && row.backup_data) {
              d1BackupData = JSON.parse(row.backup_data);
              d1BackupTs = new Date(row.updated_at || d1BackupData?.exportedAt || 0).getTime() || 0;
            }
          } catch (_) {}
        }

        let r2BackupData: any = null;
        let r2BackupTs = 0;
        if (bucket) {
          try {
            const userKey = encodeURIComponent(userEmail);
            let backupObj = await bucket.get(`users/${userKey}/latest_backup.json`);
            if (!backupObj) {
              backupObj = await bucket.get(`users/${userKey}/backup.json`);
            }
            if (backupObj) {
              r2BackupData = JSON.parse(await backupObj.text());
              const objTs = backupObj.uploaded ? new Date(backupObj.uploaded).getTime() : 0;
              const expTs = r2BackupData?.exportedAt ? new Date(r2BackupData.exportedAt).getTime() : 0;
              r2BackupTs = Math.max(objTs || 0, expTs || 0);
            }
          } catch (_) {}
        }

        if (d1BackupData && r2BackupData) {
          backupData = r2BackupTs > d1BackupTs ? r2BackupData : d1BackupData;
        } else {
          backupData = d1BackupData || r2BackupData || null;
        }

        // 3. Enrich backupData with all live records in D1 (receipts, products, clients, staff, qr_pages, files)
        if (db) {
          try {
            await ensureD1Tables(db);
            if (!backupData) backupData = {};

            const mergeQrPagesPreservingRich = (a: any, b: any): any => {
              if (!a) return b;
              if (!b) return a;
              const isGenericTitle = (t?: string) => !t || !t.trim() || t.trim() === 'Briivu Business' || t.trim() === 'Brivu Business' || t.trim() === 'My Business' || t.trim().endsWith("'s Business");
              const pickNonEmptyArr = (primary: any, fallback: any) =>
                Array.isArray(primary) && primary.length > 0 ? primary : (Array.isArray(fallback) ? fallback : []);
              const pickCats = (c1: any, c2: any) => {
                const set = new Set<string>(['All']);
                for (const c of [...(Array.isArray(c1) ? c1 : []), ...(Array.isArray(c2) ? c2 : [])]) {
                  if (typeof c === 'string' && c.trim() && c.trim() !== 'All') set.add(c.trim());
                }
                return Array.from(set);
              };
              const mergedSocialLinks = {
                instagram: b.socialLinks?.instagram || a.socialLinks?.instagram || '',
                facebook: b.socialLinks?.facebook || a.socialLinks?.facebook || '',
                website: b.socialLinks?.website || a.socialLinks?.website || '',
              };
              const tsA = new Date(a.updatedAt || 0).getTime() || 0;
              const tsB = new Date(b.updatedAt || 0).getTime() || 0;
              const newer = tsB >= tsA ? b : a;
              const older = tsB >= tsA ? a : b;
              const pType = String(newer.pageType || older.pageType || '').toLowerCase();
              const isBusinessPage =
                pType !== 'websites_hub' &&
                pType !== 'socials_hub' &&
                pType !== 'events_hub' &&
                pType !== 'event' &&
                pType !== 'rooms_hub' &&
                pType !== 'room';
              const hasStrictlyNewerBiz = isBusinessPage && Math.max(tsA, tsB) > 0 && tsA !== tsB && !newer.isEmptyFallback;

              return {
                ...older,
                ...newer,
                title: !isGenericTitle(newer.title) ? newer.title : (!isGenericTitle(older.title) ? older.title : (newer.title || older.title)),
                tagline: newer.tagline || older.tagline || '',
                description: hasStrictlyNewerBiz ? (newer.description ?? '') : (newer.description || older.description || ''),
                phone: newer.phone || older.phone || '',
                whatsapp: newer.whatsapp || older.whatsapp || '',
                email: newer.email || older.email || '',
                userEmail: newer.userEmail || older.userEmail || userEmail,
                address: newer.address || older.address || '',
                googleMapsUrl: newer.googleMapsUrl || older.googleMapsUrl,
                wifiName: newer.wifiName || older.wifiName,
                wifiPassword: newer.wifiPassword || older.wifiPassword,
                wifiSecurity: newer.wifiSecurity || older.wifiSecurity,
                openingHours: hasStrictlyNewerBiz ? (newer.openingHours ?? '') : (newer.openingHours || older.openingHours || ''),
                announcement: hasStrictlyNewerBiz ? (newer.announcement ?? '') : (newer.announcement || older.announcement || ''),
                coverImage: hasStrictlyNewerBiz ? newer.coverImage : (newer.coverImage || older.coverImage),
                logo: hasStrictlyNewerBiz ? newer.logo : (newer.logo || older.logo),
                socialLinks: mergedSocialLinks,
                customSocialLinks: hasStrictlyNewerBiz
                  ? (Array.isArray(newer.customSocialLinks) ? newer.customSocialLinks : [])
                  : pickNonEmptyArr(newer.customSocialLinks, older.customSocialLinks),
                photos: hasStrictlyNewerBiz
                  ? (Array.isArray(newer.photos) ? newer.photos : [])
                  : pickNonEmptyArr(newer.photos, older.photos),
                menuImages: hasStrictlyNewerBiz
                  ? (Array.isArray(newer.menuImages) ? newer.menuImages : [])
                  : pickNonEmptyArr(newer.menuImages, older.menuImages),
                menuCategories: hasStrictlyNewerBiz && Array.isArray(newer.menuCategories)
                  ? newer.menuCategories
                  : pickCats(older.menuCategories, newer.menuCategories),
                menuItems: hasStrictlyNewerBiz
                  ? (Array.isArray(newer.menuItems) ? newer.menuItems : [])
                  : pickNonEmptyArr(newer.menuItems, older.menuItems),
                websitesQrItems: hasStrictlyNewerBiz
                  ? (Array.isArray(newer.websitesQrItems) ? newer.websitesQrItems : [])
                  : pickNonEmptyArr(newer.websitesQrItems, older.websitesQrItems),
                socialsQrItems: pickNonEmptyArr(newer.socialsQrItems, older.socialsQrItems),
                eventsQrItems: pickNonEmptyArr(newer.eventsQrItems, older.eventsQrItems),
                roomsQrItems: pickNonEmptyArr(newer.roomsQrItems, older.roomsQrItems),
                customPages: hasStrictlyNewerBiz
                  ? (Array.isArray(newer.customPages) ? newer.customPages : [])
                  : pickNonEmptyArr(newer.customPages, older.customPages),
                staffMembers: hasStrictlyNewerBiz
                  ? (Array.isArray(newer.staffMembers) ? newer.staffMembers : [])
                  : pickNonEmptyArr(newer.staffMembers, older.staffMembers),
                staffSectionTitle: hasStrictlyNewerBiz
                  ? (newer.staffSectionTitle ?? older.staffSectionTitle)
                  : (newer.staffSectionTitle || older.staffSectionTitle),
                staffSectionDescription: hasStrictlyNewerBiz
                  ? (newer.staffSectionDescription ?? older.staffSectionDescription)
                  : (newer.staffSectionDescription || older.staffSectionDescription),
                staffSectionPlacement: hasStrictlyNewerBiz
                  ? (newer.staffSectionPlacement || older.staffSectionPlacement)
                  : (newer.staffSectionPlacement || older.staffSectionPlacement),
              };
            };

            const deletedEventSet = new Set<string>(
              Array.isArray(backupData.deletedEventIds)
                ? backupData.deletedEventIds.map((id: any) => String(id || '').trim()).filter(Boolean)
                : []
            );
            const deletedRoomSet = new Set<string>(
              Array.isArray(backupData.deletedRoomIds)
                ? backupData.deletedRoomIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
                : []
            );
            const isDeletedRoomPage = (pg: any): boolean => {
              if (!pg || deletedRoomSet.size === 0) return false;
              const pid = String(pg.id || '').trim().toLowerCase();
              const isSingleRoomPg = pg.pageType === 'room' || pid.startsWith('room-') || pid.includes('_room_');
              if (!isSingleRoomPg) return false;
              const roomSubId = pid.includes('_room_') ? pid.split('_room_').slice(1).join('_room_') : pid;
              if (deletedRoomSet.has(pid) || deletedRoomSet.has(roomSubId)) return true;
              if (Array.isArray(pg.roomsQrItems) && pg.roomsQrItems.some((r: any) => deletedRoomSet.has(String(r?.id || '').trim().toLowerCase()))) {
                return true;
              }
              return false;
            };

            // A. QR Pages
            const qrRows = await db.prepare('SELECT id, page_json, updated_at FROM qr_pages WHERE LOWER(user_email) = ? OR id LIKE ?').bind(userEmail, `user_${userEmail}_%`).all();
            const hostedPages: any[] = [];
            if (qrRows?.results) {
              for (const r of qrRows.results as any[]) {
                if (r?.page_json) {
                  try {
                    const parsedPage = JSON.parse(r.page_json);
                    if (parsedPage && parsedPage.id && parsedPage.id !== 'default' && parsedPage.id !== 'latest') {
                      if (
                        (parsedPage.pageType === 'event' || String(parsedPage.id || '').startsWith('event-')) &&
                        deletedEventSet.has(String(parsedPage.id).trim())
                      ) {
                        continue;
                      }
                      if (isDeletedRoomPage(parsedPage)) {
                        continue;
                      }
                      if (!parsedPage.updatedAt && r.updated_at) parsedPage.updatedAt = r.updated_at;
                      hostedPages.push(parsedPage);
                    }
                  } catch (_) {}
                }
              }
            }
            const existingPages = Array.isArray(backupData.qrHostedPages) ? backupData.qrHostedPages : [];
            const pageMap = new Map<string, any>();
            for (const p of [...existingPages, ...hostedPages]) {
              if (p?.id) {
                if (
                  (p.pageType === 'event' || String(p.id || '').startsWith('event-')) &&
                  deletedEventSet.has(String(p.id).trim())
                ) {
                  continue;
                }
                if (isDeletedRoomPage(p)) {
                  continue;
                }
                const prev = pageMap.get(p.id);
                pageMap.set(p.id, prev ? mergeQrPagesPreservingRich(prev, p) : p);
              }
            }
            const deletedWebSetPull = new Set<string>(
              Array.isArray(backupData.deletedWebsiteIds)
                ? backupData.deletedWebsiteIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
                : []
            );
            const combinedQrPages = Array.from(pageMap.values()).map((p: any) => {
              let nextP = p;
              if (p && (p.pageType === 'events_hub' || String(p.id || '').includes('events-hub')) && Array.isArray(p.eventsQrItems)) {
                nextP = {
                  ...nextP,
                  eventsQrItems: p.eventsQrItems.filter((e: any) => e && e.id && !deletedEventSet.has(String(e.id).trim())),
                };
              }
              if (nextP && Array.isArray(nextP.roomsQrItems) && deletedRoomSet.size > 0) {
                nextP = {
                  ...nextP,
                  roomsQrItems: nextP.roomsQrItems.filter(
                    (rm: any) => rm && rm.id && !deletedRoomSet.has(String(rm.id).trim().toLowerCase())
                  ),
                };
              }
              if (nextP && Array.isArray(nextP.websitesQrItems) && deletedWebSetPull.size > 0) {
                nextP = {
                  ...nextP,
                  websitesQrItems: nextP.websitesQrItems.filter(
                    (w: any) => w && w.id && !deletedWebSetPull.has(String(w.id).trim().toLowerCase())
                  ),
                };
              }
              return nextP;
            });
            if (combinedQrPages.length > 0) {
              backupData.qrHostedPages = combinedQrPages;
            }
            // A2. Ensure top-level websitesQrItems, socialsQrItems, eventsQrItems are reconstructed from qr_pages hubs if backupData lacks them (respecting tombstones)
            const webHubs = combinedQrPages.filter((p: any) => p && (p.pageType === 'websites_hub' || String(p.id || '').includes('websites')));
            const mergedWebMap = new Map<string, any>();
            for (const w of (Array.isArray(backupData.websitesQrItems) ? backupData.websitesQrItems : [])) {
              if (w?.id && !deletedWebSetPull.has(String(w.id).trim().toLowerCase())) {
                mergedWebMap.set(w.id, w);
              }
            }
            if (!Array.isArray(backupData.websitesQrItems)) {
              for (const hub of webHubs) {
                if (Array.isArray(hub.websitesQrItems)) {
                  for (const w of hub.websitesQrItems) {
                    if (w?.id && !deletedWebSetPull.has(String(w.id).trim().toLowerCase()) && !mergedWebMap.has(w.id)) {
                      mergedWebMap.set(w.id, w);
                    }
                  }
                }
              }
            }
            if (mergedWebMap.size > 0 || Array.isArray(backupData.websitesQrItems) || deletedWebSetPull.size > 0) {
              backupData.websitesQrItems = Array.from(mergedWebMap.values());
            }

            const socHubs = combinedQrPages.filter((p: any) => p && (p.pageType === 'socials_hub' || String(p.id || '').includes('socials')));
            const mergedSocMap = new Map<string, any>();
            for (const s of (Array.isArray(backupData.socialsQrItems) ? backupData.socialsQrItems : [])) {
              if (s?.id) mergedSocMap.set(s.id, s);
            }
            for (const hub of socHubs) {
              if (Array.isArray(hub.socialsQrItems)) {
                for (const s of hub.socialsQrItems) {
                  if (s?.id && !mergedSocMap.has(s.id)) mergedSocMap.set(s.id, s);
                }
              }
            }
            if (mergedSocMap.size > 0) {
              backupData.socialsQrItems = Array.from(mergedSocMap.values());
            }

            const hasExplicitEmptyEvents = Array.isArray(backupData.eventsQrItems) && backupData.eventsQrItems.length === 0;
            const hasEventsHubRowInD1 = hostedPages.some(
              (p: any) => p && (p.pageType === 'events_hub' || String(p.id || '').includes('events'))
            );
            const evtPages = combinedQrPages.filter((p: any) => p && (p.pageType === 'events_hub' || p.pageType === 'event' || String(p.id || '').includes('event')));
            const mergedEvtMap = new Map<string, any>();
            for (const e of (Array.isArray(backupData.eventsQrItems) ? backupData.eventsQrItems : [])) {
              if (e?.id && !deletedEventSet.has(String(e.id).trim())) mergedEvtMap.set(e.id, e);
            }
            if (!hasExplicitEmptyEvents || hasEventsHubRowInD1) {
              for (const ep of evtPages) {
                if (Array.isArray(ep.eventsQrItems)) {
                  for (const e of ep.eventsQrItems) {
                    if (e?.id && !deletedEventSet.has(String(e.id).trim()) && !mergedEvtMap.has(e.id)) {
                      mergedEvtMap.set(e.id, e);
                    }
                  }
                }
              }
            }
            if (mergedEvtMap.size > 0 || hasExplicitEmptyEvents) {
              backupData.eventsQrItems = Array.from(mergedEvtMap.values());
            }

            const hasExplicitEmptyRooms = Array.isArray(backupData.roomsQrItems) && backupData.roomsQrItems.length === 0;
            const hasRoomsHubRowInD1 = hostedPages.some(
              (p: any) => p && (p.pageType === 'rooms_hub' || String(p.id || '').includes('rooms'))
            );
            const roomPages = combinedQrPages.filter((p: any) => p && (p.pageType === 'rooms_hub' || p.pageType === 'room' || String(p.id || '').includes('room')));
            const mergedRoomMap = new Map<string, any>();
            for (const rm of (Array.isArray(backupData.roomsQrItems) ? backupData.roomsQrItems : [])) {
              if (rm?.id && !deletedRoomSet.has(String(rm.id).trim().toLowerCase())) mergedRoomMap.set(rm.id, rm);
            }
            if (!hasExplicitEmptyRooms || hasRoomsHubRowInD1) {
              for (const rp of roomPages) {
                if (Array.isArray(rp.roomsQrItems)) {
                  for (const rm of rp.roomsQrItems) {
                    if (rm?.id && !deletedRoomSet.has(String(rm.id).trim().toLowerCase()) && !mergedRoomMap.has(rm.id)) {
                      mergedRoomMap.set(rm.id, rm);
                    }
                  }
                }
              }
            }
            if (mergedRoomMap.size > 0 || hasExplicitEmptyRooms) {
              backupData.roomsQrItems = Array.from(mergedRoomMap.values());
            }
            if (Array.isArray(backupData.businessRooms) && deletedRoomSet.size > 0) {
              backupData.businessRooms = backupData.businessRooms.filter((rm: any) => {
                const ids = [rm?.id, rm?.linkedQrRoomId, rm?.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
                return !ids.some((id) => deletedRoomSet.has(id));
              });
            }

            const toPullLowerSet = (arr: any) =>
              new Set<string>(
                Array.isArray(arr) ? arr.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean) : []
              );
            const deletedReceiptSet = toPullLowerSet(backupData.deletedReceiptIds);
            const deletedOrderSet = toPullLowerSet(backupData.deletedOrderIds);
            const deletedProductSet = toPullLowerSet(backupData.deletedProductIds);
            const deletedMenuItemSet = toPullLowerSet(backupData.deletedMenuItemIds);
            const deletedMenuCategorySet = toPullLowerSet(backupData.deletedMenuCategoryIds);
            const deletedFacilitySet = toPullLowerSet(backupData.deletedFacilityIds);
            const deletedFacilityUsageSet = toPullLowerSet(backupData.deletedFacilityUsageIds);
            const deletedSectorRecordSet = toPullLowerSet(backupData.deletedSectorRecordIds);
            if (Array.isArray(backupData.sectorRecords) && deletedSectorRecordSet.size > 0) {
              backupData.sectorRecords = backupData.sectorRecords.filter(
                (r: any) => r?.id && !deletedSectorRecordSet.has(String(r.id).trim().toLowerCase())
              );
            }

            // B. Receipts & Invoices (respecting deletedReceiptIds tombstones)
            const receiptRows = await db.prepare('SELECT data_json FROM receipts WHERE LOWER(user_email) = ?').bind(userEmail).all();
            {
              const existingReceipts = Array.isArray(backupData.receipts) ? backupData.receipts : [];
              const receiptMap = new Map();
              for (const r of existingReceipts) {
                const rid = String(r?.id || '').trim().toLowerCase();
                const rnum = String(r?.receiptNumber || '').trim().toLowerCase();
                if (r?.id && !deletedReceiptSet.has(rid) && (!rnum || !deletedReceiptSet.has(rnum))) {
                  receiptMap.set(r.id, r);
                }
              }
              for (const row of (receiptRows?.results || []) as any[]) {
                if (row?.data_json) {
                  try {
                    const parsed = JSON.parse(row.data_json);
                    const pid = String(parsed?.id || '').trim().toLowerCase();
                    const pnum = String(parsed?.receiptNumber || '').trim().toLowerCase();
                    if (parsed?.id && !receiptMap.has(parsed.id) && !deletedReceiptSet.has(pid) && (!pnum || !deletedReceiptSet.has(pnum))) {
                      receiptMap.set(parsed.id, parsed);
                    }
                  } catch (_) {}
                }
              }
              if (receiptRows?.results?.length > 0 || deletedReceiptSet.size > 0) {
                backupData.receipts = Array.from(receiptMap.values());
              }
            }

            // C. Inventory Products (respecting deletedProductIds tombstones)
            const productRows = await db.prepare('SELECT id, name, barcode, category, selling_price, cost_price, stock_quantity, image FROM products WHERE LOWER(shop_id) = ?').bind(userEmail).all();
            {
              const existingProducts = Array.isArray(backupData.inventoryProducts) ? backupData.inventoryProducts : [];
              const productMap = new Map();
              for (const p of existingProducts) {
                if (p?.id && !deletedProductSet.has(String(p.id).trim().toLowerCase())) {
                  productMap.set(p.id, p);
                }
              }
              for (const row of (productRows?.results || []) as any[]) {
                if (row?.id && !deletedProductSet.has(String(row.id).trim().toLowerCase())) {
                  const existingProd = productMap.get(row.id);
                  if (!existingProd) {
                    productMap.set(row.id, {
                      id: row.id,
                      itemId: row.barcode || row.id,
                      name: row.name,
                      category: row.category || 'General',
                      sellingPrice: Number(row.selling_price || 0),
                      costPrice: Number(row.cost_price || 0),
                      quantity: Number(row.stock_quantity || 0),
                      image: row.image || undefined,
                      unit: 'Pcs'
                    });
                  } else if (!existingProd.image && row.image) {
                    productMap.set(row.id, {
                      ...existingProd,
                      image: row.image,
                    });
                  }
                }
              }
              if (productRows?.results?.length > 0 || deletedProductSet.size > 0) {
                backupData.inventoryProducts = Array.from(productMap.values());
              }
            }

            // C2. Hospitality Orders & Structured Hospitality Config (respecting tombstones)
            const orderRows = await db
              .prepare('SELECT id, order_json, updated_at FROM orders WHERE LOWER(user_email) = ? ORDER BY created_at DESC LIMIT 500')
              .bind(userEmail)
              .all();
            {
              const existingOrders = Array.isArray(backupData.orders) ? backupData.orders : [];
              const orderMap = new Map<string, any>();
              for (const o of existingOrders) {
                if (o?.id && !deletedOrderSet.has(String(o.id).trim().toLowerCase())) {
                  orderMap.set(o.id, o);
                }
              }
              for (const row of (orderRows?.results || []) as any[]) {
                if (row?.order_json) {
                  try {
                    const parsedOrd = JSON.parse(row.order_json);
                    if (parsedOrd?.id && !deletedOrderSet.has(String(parsedOrd.id).trim().toLowerCase())) {
                      const prevOrd = orderMap.get(parsedOrd.id);
                      const prevTs = prevOrd?.updatedAt ? new Date(prevOrd.updatedAt).getTime() : 0;
                      const rowTs = parsedOrd?.updatedAt ? new Date(parsedOrd.updatedAt).getTime() : 0;
                      if (!prevOrd || rowTs >= prevTs) {
                        orderMap.set(parsedOrd.id, parsedOrd);
                      }
                    }
                  } catch (_) {}
                }
              }
              if (orderRows?.results?.length > 0 || deletedOrderSet.size > 0) {
                backupData.orders = Array.from(orderMap.values());
              }
            }

            try {
              const hospCfg = await loadBusinessConfig(db, userEmail);
              if (hospCfg.branches.length > 0) backupData.branches = hospCfg.branches;
              if (hospCfg.departments.length > 0 && (!Array.isArray(backupData.departments) || backupData.departments.length === 0)) {
                backupData.departments = hospCfg.departments;
              }
              if (hospCfg.menuCategories.length > 0) {
                backupData.menuCategories = hospCfg.menuCategories.filter(
                  (c: any) => c && !deletedMenuCategorySet.has(String(c.id || '').trim().toLowerCase())
                );
              } else if (Array.isArray(backupData.menuCategories) && deletedMenuCategorySet.size > 0) {
                backupData.menuCategories = backupData.menuCategories.filter(
                  (c: any) => c && !deletedMenuCategorySet.has(String(c.id || '').trim().toLowerCase())
                );
              }
              if (hospCfg.menuItems.length > 0) {
                backupData.menuItems = hospCfg.menuItems.filter(
                  (m: any) => m && !deletedMenuItemSet.has(String(m.id || '').trim().toLowerCase())
                );
              } else if (Array.isArray(backupData.menuItems) && deletedMenuItemSet.size > 0) {
                backupData.menuItems = backupData.menuItems.filter(
                  (m: any) => m && !deletedMenuItemSet.has(String(m.id || '').trim().toLowerCase())
                );
              }
              if (hospCfg.rooms.length > 0) {
                backupData.businessRooms = hospCfg.rooms.filter((rm: any) => {
                  const ids = [rm?.id, rm?.linkedQrRoomId, rm?.qrRoomId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
                  return !ids.some((id) => deletedRoomSet.has(id));
                });
              }
              if (hospCfg.workers.length > 0) {
                const wMap = new Map<string, any>();
                for (const w of (Array.isArray(backupData.workers) ? backupData.workers : [])) {
                  if (w?.id) wMap.set(w.id, w);
                }
                for (const w of hospCfg.workers) {
                  if (w?.id) {
                    const prev = wMap.get(w.id) || {};
                    wMap.set(w.id, { ...prev, ...w });
                  }
                }
                backupData.workers = Array.from(wMap.values());
              }
              const [d1Facilities, d1FacilityUsages] = await Promise.all([
                loadFacilitiesFromD1(db, userEmail).catch(() => []),
                loadFacilityUsagesFromD1(db, userEmail).catch(() => []),
              ]);
              {
                const facMap = new Map<string, any>();
                for (const f of (Array.isArray(backupData.hotelFacilities) ? backupData.hotelFacilities : [])) {
                  if (f?.id && !deletedFacilitySet.has(String(f.id).trim().toLowerCase())) facMap.set(f.id, f);
                }
                for (const f of d1Facilities) {
                  if (!f?.id || deletedFacilitySet.has(String(f.id).trim().toLowerCase())) continue;
                  const prev = facMap.get(f.id);
                  const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
                  const rowTs = f?.updatedAt ? new Date(f.updatedAt).getTime() : 0;
                  if (!prev || rowTs >= prevTs) facMap.set(f.id, f);
                }
                if (d1Facilities.length > 0 || deletedFacilitySet.size > 0) {
                  backupData.hotelFacilities = Array.from(facMap.values());
                }
              }
              {
                const usageMap = new Map<string, any>();
                for (const u of (Array.isArray(backupData.facilityUsages) ? backupData.facilityUsages : [])) {
                  if (u?.id && !deletedFacilityUsageSet.has(String(u.id).trim().toLowerCase())) usageMap.set(u.id, u);
                }
                for (const u of d1FacilityUsages) {
                  if (!u?.id || deletedFacilityUsageSet.has(String(u.id).trim().toLowerCase())) continue;
                  const prev = usageMap.get(u.id);
                  const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
                  const rowTs = u?.updatedAt ? new Date(u.updatedAt).getTime() : 0;
                  if (!prev || rowTs >= prevTs) usageMap.set(u.id, u);
                }
                if (d1FacilityUsages.length > 0 || deletedFacilityUsageSet.size > 0) {
                  backupData.facilityUsages = Array.from(usageMap.values());
                }
              }
            } catch (_) {}

            // C3. Merge live D1 admin_members respecting deletedAdminMemberIds
            try {
              const delAdmSet = toPullLowerSet(backupData.deletedAdminMemberIds);
              const delRoleSet = toPullLowerSet(backupData.deletedAdminRoleIds);
              if (Array.isArray(backupData.adminRoles) && delRoleSet.size > 0) {
                backupData.adminRoles = backupData.adminRoles.filter(
                  (r: any) => r?.id && !delRoleSet.has(String(r.id).trim().toLowerCase())
                );
              }
              const admRows: any = await db
                .prepare('SELECT * FROM admin_members WHERE LOWER(user_email) = ? ORDER BY updated_at DESC')
                .bind(userEmail)
                .all()
                .catch(() => ({ results: [] }));
              const admMap = new Map<string, any>();
              for (const m of (Array.isArray(backupData.adminMembers) ? backupData.adminMembers : [])) {
                if (m?.id && !delAdmSet.has(String(m.id).trim().toLowerCase())) {
                  admMap.set(m.id, m);
                }
              }
              for (const row of (admRows?.results || [])) {
                const parsed = parseAdminMemberRow(row);
                if (parsed?.id && !delAdmSet.has(String(parsed.id).trim().toLowerCase())) {
                  const prev = admMap.get(parsed.id);
                  const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
                  const rowTs = parsed?.updatedAt ? new Date(parsed.updatedAt).getTime() : 0;
                  if (!prev || rowTs >= prevTs) {
                    admMap.set(parsed.id, parsed);
                  }
                }
              }
              if (admMap.size > 0 || delAdmSet.size > 0) {
                backupData.adminMembers = Array.from(admMap.values());
              }
            } catch (_) {}

            // D. Uploaded Files & Photos (strictly from live D1 files + live R2 bucket so deleted files never resurrect)
            const fileMap = new Map<string, any>();

            const fileRows = await db.prepare('SELECT id, filename, mime_type, size, created_at FROM files WHERE user_email = ? OR id LIKE ? OR id LIKE ?').bind(userEmail, `users/${encodeURIComponent(userEmail)}/%`, `users/${userEmail}/%`).all();
            if (fileRows?.results && fileRows.results.length > 0) {
              for (const row of fileRows.results as any[]) {
                if (row?.id && !fileMap.has(row.id)) {
                  fileMap.set(row.id, {
                    key: row.id,
                    id: row.id,
                    filename: row.filename,
                    mimeType: row.mime_type,
                    size: row.size,
                    uploadedAt: row.created_at,
                    url: `${url.origin}/api/files/${encodeURIComponent(row.id)}`,
                  });
                }
              }
            }

            // Also scan R2 photos & menu prefixes so R2-only photos/menus are never missed
            if (bucket && typeof bucket.list === 'function') {
              try {
                const scanPrefixes = [
                  `users/${encodeURIComponent(userEmail)}/photos/`,
                  `users/${encodeURIComponent(userEmail)}/menu/`,
                  `users/${userEmail}/menu/`,
                ];
                for (const pfx of scanPrefixes) {
                  const listed = await bucket.list({ prefix: pfx, limit: 200 });
                  if (listed && Array.isArray(listed.objects)) {
                    for (const obj of listed.objects) {
                      if (!fileMap.has(obj.key)) {
                        const rawName = (obj.key.split('/').pop() || obj.key).replace(/^\d+_/, '');
                        fileMap.set(obj.key, {
                          key: obj.key,
                          id: obj.key,
                          filename: rawName,
                          mimeType: obj.httpMetadata?.contentType || 'image/jpeg',
                          size: obj.size || 0,
                          uploadedAt: obj.uploaded ? new Date(obj.uploaded).toISOString() : new Date().toISOString(),
                          url: `${url.origin}/api/files/${encodeURIComponent(obj.key)}`,
                        });
                      }
                    }
                  }
                }
              } catch (_) {}
            }

            const allUserFiles = Array.from(fileMap.values());
            backupData.files = allUserFiles;

            // D2. Prune deleted /api/files/ references from Business QR pages so deleted photos/cover/logo never resurrect as broken shadows
            const liveFileKeySet = new Set<string>();
            for (const f of allUserFiles) {
              if (f?.key) {
                for (const v of expandR2KeyVariants(String(f.key))) {
                  liveFileKeySet.add(v);
                }
              }
            }
            const fileExistsCache = new Map<string, boolean>();
            const isLiveBusinessFileUrl = async (rawUrl: unknown): Promise<boolean> => {
              if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
              if (!rawUrl.includes('/api/files/')) return true;
              const extracted = extractR2KeyFromFileUrl(rawUrl);
              if (!extracted) return true;
              const variants = expandR2KeyVariants(extracted);
              const isManagedCloudKey = variants.some((v) => v.startsWith('users/') || v.startsWith('menu-public/'));
              if (!isManagedCloudKey) return true;
              if (variants.some((v) => liveFileKeySet.has(v))) return true;
              const cacheKey = variants[0];
              if (fileExistsCache.has(cacheKey)) {
                return Boolean(fileExistsCache.get(cacheKey));
              }
              let exists = false;
              if (bucket) {
                for (const v of variants) {
                  try {
                    const headObj = await bucket.head(v);
                    if (headObj) {
                      exists = true;
                      break;
                    }
                  } catch {}
                }
              }
              if (!exists && db) {
                try {
                  const k0 = variants[0] || '';
                  const k1 = variants[1] || k0;
                  const k2 = variants[2] || k0;
                  const fRow: any = await db
                    .prepare('SELECT id FROM files WHERE id IN (?, ?, ?) OR r2_key IN (?, ?, ?) LIMIT 1')
                    .bind(k0, k1, k2, k0, k1, k2)
                    .first();
                  if (fRow?.id) exists = true;
                } catch {}
              }
              fileExistsCache.set(cacheKey, exists);
              return exists;
            };

            if (Array.isArray(backupData.qrHostedPages)) {
              const deadKeysForCleanup = new Set<string>();
              const prunedPages: any[] = [];
              for (const p of backupData.qrHostedPages) {
                if (!p || isNonBusinessQrPageObj(p)) {
                  prunedPages.push(p);
                  continue;
                }
                const nextPage = { ...p };
                if (Array.isArray(nextPage.photos)) {
                  const keptPhotos: any[] = [];
                  for (const ph of nextPage.photos) {
                    const phUrl = typeof ph === 'string' ? ph : ph?.url;
                    if (await isLiveBusinessFileUrl(phUrl)) {
                      keptPhotos.push(ph);
                    } else if (phUrl) {
                      const ek = extractR2KeyFromFileUrl(phUrl);
                      if (ek) deadKeysForCleanup.add(ek);
                    }
                  }
                  nextPage.photos = keptPhotos;
                }
                if (Array.isArray(nextPage.menuImages)) {
                  const keptMenuImages: any[] = [];
                  for (const mi of nextPage.menuImages) {
                    const miUrl = typeof mi === 'string' ? mi : mi?.url;
                    if (await isLiveBusinessFileUrl(miUrl)) {
                      keptMenuImages.push(mi);
                    } else if (miUrl) {
                      const ek = extractR2KeyFromFileUrl(miUrl);
                      if (ek) deadKeysForCleanup.add(ek);
                    }
                  }
                  nextPage.menuImages = keptMenuImages;
                }
                if (Array.isArray(nextPage.menuItems)) {
                  const nextMenuItems: any[] = [];
                  for (const it of nextPage.menuItems) {
                    if (it && it.photoUrl && !(await isLiveBusinessFileUrl(it.photoUrl))) {
                      const ek = extractR2KeyFromFileUrl(it.photoUrl);
                      if (ek) deadKeysForCleanup.add(ek);
                      const { photoUrl, ...rest } = it;
                      nextMenuItems.push(rest);
                    } else {
                      nextMenuItems.push(it);
                    }
                  }
                  nextPage.menuItems = nextMenuItems;
                }
                if (nextPage.coverImage && !(await isLiveBusinessFileUrl(nextPage.coverImage))) {
                  const ek = extractR2KeyFromFileUrl(nextPage.coverImage);
                  if (ek) deadKeysForCleanup.add(ek);
                  delete nextPage.coverImage;
                }
                if (nextPage.logo && !(await isLiveBusinessFileUrl(nextPage.logo))) {
                  const ek = extractR2KeyFromFileUrl(nextPage.logo);
                  if (ek) deadKeysForCleanup.add(ek);
                  delete nextPage.logo;
                }
                prunedPages.push(nextPage);
              }
              backupData.qrHostedPages = prunedPages;
              if (deadKeysForCleanup.size > 0 && db) {
                const cleanupWork = stripDeletedFileFromBusinessQrRows(db, userEmail, Array.from(deadKeysForCleanup));
                if (ctx && typeof ctx.waitUntil === 'function') {
                  ctx.waitUntil(cleanupWork);
                } else {
                  cleanupWork.catch(() => {});
                }
              }
            }

            // E. Only auto-recover QR gallery photos from R2/D1 when NO Business QR page exists yet (never overwrite intentional deletions)
            const recoveredAssets = recoverQrPhotosFromFileRecords(allUserFiles, url.origin);
            const existingBizPages = Array.isArray(backupData.qrHostedPages)
              ? backupData.qrHostedPages.filter((p: any) => !isNonBusinessQrPageObj(p))
              : [];
            if (existingBizPages.length === 0 && recoveredAssets.photos.length > 0) {
              const basePages = Array.isArray(backupData.qrHostedPages) ? backupData.qrHostedPages : [];
              backupData.qrHostedPages = [
                {
                  id: `qr-${Date.now().toString(36)}`,
                  title: backupData?.profile?.name || 'Briivu Business',
                  tagline: backupData?.profile?.description || '',
                  description: '',
                  pageType: 'menu',
                  accentColor: '#059669',
                  theme: 'emerald',
                  logo: recoveredAssets.logo || backupData?.profile?.logo,
                  coverImage: recoveredAssets.coverImage || recoveredAssets.photos[0]?.url,
                  phone: backupData?.profile?.phone || '',
                  whatsapp: backupData?.profile?.whatsapp || backupData?.profile?.phone || '',
                  email: backupData?.profile?.email || userEmail,
                  address: backupData?.profile?.address || '',
                  currency: backupData?.profile?.currency || 'UGX',
                  allowWhatsAppOrdering: true,
                  photos: recoveredAssets.photos,
                  menuCategories: ['All'],
                  menuItems: [],
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
                ...basePages,
              ];
            }

          } catch (_) {}

          try {
            const pullDomainState = await resolveOrAutoAssignSubdomain(
              db,
              userEmail,
              backupData?.profile?.name
            );
            if (pullDomainState.subdomain) {
              if (!backupData.profile) backupData.profile = {};
              backupData.profile.subdomain = pullDomainState.subdomain;
              backupData.profile.previousSubdomains = pullDomainState.aliases;
            }
          } catch (_) {}
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            userEmail,
            backupData: backupData || null,
            data: { backupData: backupData || null },
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
          }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

// 8z. Educational Image Library Endpoints (D1 metadata + R2 asset storage)
    const sanitizeEduSvg = (rawSvg: string): string => {
      return rawSvg
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
        .replace(/<(iframe|object|embed|applet|meta|link)[^>]*\/?>/gi, '')
        .replace(/<\/(iframe|object|embed|applet)>/gi, '')
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\s(href|xlink:href)\s*=\s*(?:"\s*(?:javascript|data):[^"]*"|'\s*(?:javascript|data):[^']*')/gi, '');
    };

    const parseEduDataUrlOrSvg = (
      input: string
    ): { ok: boolean; bytes?: Uint8Array; mimeType?: string; ext?: string; error?: string } => {
      const trimmed = String(input || '').trim();
      if (!trimmed) return { ok: false, error: 'Empty image payload.' };
      const MAX_BYTES = 2 * 1024 * 1024;
      if (trimmed.startsWith('<svg') || trimmed.startsWith('<?xml')) {
        const clean = sanitizeEduSvg(trimmed);
        const bytes = new TextEncoder().encode(clean);
        if (bytes.byteLength > MAX_BYTES) return { ok: false, error: 'SVG exceeds 2 MB limit.' };
        return { ok: true, bytes, mimeType: 'image/svg+xml', ext: 'svg' };
      }
      const match = /^data:(image\/(?:svg\+xml|png|jpeg|webp))(;charset=[^;,]+)?(;base64)?,([\s\S]+)$/i.exec(trimmed);
      if (!match) return { ok: false, error: 'Unsupported format. Use SVG, PNG, JPEG, or WebP.' };
      const mimeType = match[1].toLowerCase();
      const isBase64 = Boolean(match[3]);
      const payload = match[4];
      if (mimeType === 'image/svg+xml') {
        let svgText = '';
        if (isBase64) {
          const bin = atob(payload);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          svgText = new TextDecoder().decode(arr);
        } else {
          try {
            svgText = decodeURIComponent(payload);
          } catch {
            svgText = payload;
          }
        }
        const clean = sanitizeEduSvg(svgText);
        const bytes = new TextEncoder().encode(clean);
        if (bytes.byteLength > MAX_BYTES) return { ok: false, error: 'SVG exceeds 2 MB limit.' };
        return { ok: true, bytes, mimeType: 'image/svg+xml', ext: 'svg' };
      }
      if (!isBase64) return { ok: false, error: 'Raster images must be base64-encoded.' };
      const bin = atob(payload);
      if (bin.length > MAX_BYTES) return { ok: false, error: 'Image exceeds 2 MB limit.' };
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      return { ok: true, bytes, mimeType, ext };
    };

    const verifyEduLibraryAdmin = async (): Promise<{
      ok: boolean;
      actorEmail?: string;
      response?: Response;
    }> => {
      const secretCheck = verifyAdminSecretRequest(request, env);
      if (secretCheck.ok) {
        return { ok: true, actorEmail: 'system-admin' };
      }
      const db = getD1Database(env);
      const session = await resolveAuthenticatedSession(request, db, ctx).catch(() => null);
      if (session && isAdminLifetimeEmail(session.userEmail)) {
        return { ok: true, actorEmail: String(session.userEmail || '').toLowerCase() };
      }
      return {
        ok: false,
        response: new Response(
          JSON.stringify({ ok: false, error: 'Forbidden: Brivu administrator access required.' }),
          { status: session ? 403 : 401, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        ),
      };
    };

    const safeJsonArray = (val: unknown): string[] => {
      if (Array.isArray(val)) return val.map((x) => String(x || '').trim()).filter(Boolean);
      if (typeof val === 'string' && val.trim()) {
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) return parsed.map((x) => String(x || '').trim()).filter(Boolean);
        } catch {
          return val.split(',').map((x) => x.trim()).filter(Boolean);
        }
      }
      return [];
    };

    const mapEduAssetRow = (row: any) => ({
      id: String(row.id || ''),
      name: String(row.name || ''),
      altNames: safeJsonArray(row.alt_names),
      subject: String(row.subject || ''),
      topic: String(row.topic || ''),
      subtopic: String(row.subtopic || ''),
      educationalLevels: safeJsonArray(row.educational_levels),
      classes: safeJsonArray(row.classes),
      institutionTypes: safeJsonArray(row.institution_types),
      keywords: safeJsonArray(row.keywords),
      diagramType: String(row.diagram_type || 'diagram'),
      supportsLabels: Boolean(Number(row.supports_labels || 0)),
      caption: String(row.caption || `Fig: ${row.name || ''}`),
      urlUnlabelled: row.r2_key_unlabelled ? `/api/edu-library/asset/${String(row.r2_key_unlabelled)}` : null,
      urlLabelled: row.r2_key_labelled ? `/api/edu-library/asset/${String(row.r2_key_labelled)}` : null,
      urlLetter: row.r2_key_letter ? `/api/edu-library/asset/${String(row.r2_key_letter)}` : null,
      mimeType: String(row.mime_type || 'image/svg+xml'),
      sourceType: String(row.source_type || 'r2_upload'),
      createdBy: row.created_by ? String(row.created_by) : null,
      createdAt: String(row.created_at || ''),
      updatedAt: String(row.updated_at || ''),
      isActive: Number(row.is_active ?? 1) === 1,
    });

    // Public read: serve R2-backed educational illustration safely
    if (url.pathname.startsWith('/api/edu-library/asset/') && request.method === 'GET') {
      try {
        const key = decodeURIComponent(url.pathname.slice('/api/edu-library/asset/'.length)).trim();
        if (!key || !key.startsWith('edu-library/') || key.includes('..') || key.includes('\\')) {
          return new Response(JSON.stringify({ ok: false, error: 'Invalid asset key.' }), {
            status: 400,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const bucket = getR2Bucket(env);
        if (!bucket || typeof bucket.get !== 'function') {
          return new Response(JSON.stringify({ ok: false, error: 'R2 storage unavailable.' }), {
            status: 503,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const obj = await bucket.get(key);
        if (!obj) {
          return new Response(JSON.stringify({ ok: false, error: 'Asset not found.' }), {
            status: 404,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const contentType = String(
          obj.httpMetadata?.contentType ||
            (key.endsWith('.svg')
              ? 'image/svg+xml'
              : key.endsWith('.png')
              ? 'image/png'
              : key.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg')
        );
        const resHeaders: Record<string, string> = {
          ...CORS_HEADERS,
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
          'X-Content-Type-Options': 'nosniff',
        };
        if (contentType === 'image/svg+xml') {
          resHeaders['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
        }
        return new Response(obj.body, { status: 200, headers: resHeaders });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Public read: paginated custom educational assets from D1 (max 20/page)
    if (url.pathname === '/api/edu-library/assets' && request.method === 'GET') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(
            JSON.stringify({ ok: true, items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 }),
            { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
        const subject = String(url.searchParams.get('subject') || '').trim().toLowerCase();
        const level = String(url.searchParams.get('level') || '').trim().toLowerCase();
        const browseAll = url.searchParams.get('browseAll') === '1' || url.searchParams.get('browseAll') === 'true';
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
        const pageSize = Math.min(20, Math.max(1, parseInt(url.searchParams.get('pageSize') || '20', 10) || 20));
        const offset = (page - 1) * pageSize;

        const clauses: string[] = ['is_active = 1'];
        const bindings: any[] = [];
        if (q) {
          const tokens = q.split(/\s+/).filter(Boolean).slice(0, 6);
          for (const tk of tokens) {
            const like = `%${tk}%`;
            clauses.push(
              '(LOWER(name) LIKE ? OR LOWER(alt_names) LIKE ? OR LOWER(subject) LIKE ? OR LOWER(topic) LIKE ? OR LOWER(subtopic) LIKE ? OR LOWER(keywords) LIKE ? OR LOWER(classes) LIKE ?)'
            );
            bindings.push(like, like, like, like, like, like, like);
          }
        }
        if (subject && !browseAll && !q) {
          clauses.push('LOWER(subject) LIKE ?');
          bindings.push(`%${subject}%`);
        }
        if (level && !browseAll && !q) {
          clauses.push('(LOWER(educational_levels) LIKE ? OR LOWER(classes) LIKE ?)');
          bindings.push(`%${level}%`, `%${level}%`);
        }
        const whereSql = clauses.join(' AND ');
        const countRow: any = await db
          .prepare(`SELECT COUNT(*) as cnt FROM educational_assets WHERE ${whereSql}`)
          .bind(...bindings)
          .first()
          .catch(() => ({ cnt: 0 }));
        const total = Number(countRow?.cnt || 0);
        const res: any = await db
          .prepare(
            `SELECT * FROM educational_assets WHERE ${whereSql} ORDER BY updated_at DESC, name ASC LIMIT ? OFFSET ?`
          )
          .bind(...bindings, pageSize, offset)
          .all()
          .catch(() => ({ results: [] }));
        const items = (res?.results || []).map(mapEduAssetRow);
        return new Response(
          JSON.stringify({
            ok: true,
            items,
            total,
            page,
            pageSize,
            totalPages: total > 0 ? Math.ceil(total / pageSize) : 0,
          }),
          {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'application/json',
              'Cache-Control': 'public, max-age=60',
            },
          }
        );
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Teacher submits missing illustration request
    if (url.pathname === '/api/edu-library/requests' && request.method === 'POST') {
      try {
        const db = getD1Database(env);
        if (!db) {
          return new Response(JSON.stringify({ ok: false, error: 'Database unavailable.' }), {
            status: 503,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const body: any = await request.json().catch(() => ({}));
        const requestedName = String(body?.requestedName || '').trim().slice(0, 140);
        if (!requestedName) {
          return new Response(JSON.stringify({ ok: false, error: 'Please enter the illustration name.' }), {
            status: 400,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const sessionCheck = await verifySessionIfHeaderPresent(request, db, ctx);
        if (!sessionCheck.ok && sessionCheck.response) return sessionCheck.response;
        const email = String(sessionCheck.session?.userEmail || body?.requestedByEmail || '')
          .trim()
          .toLowerCase()
          .slice(0, 160);
        const name = String(body?.requestedByName || '').trim().slice(0, 120);
        const now = new Date().toISOString();
        const id = `edureq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        await db
          .prepare(
            `INSERT INTO educational_asset_requests
              (id, requested_name, subject, class_name, institution_type, topic, notes, status, requested_by_email, requested_by_name, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`
          )
          .bind(
            id,
            requestedName,
            String(body?.subject || '').trim().slice(0, 120),
            String(body?.className || '').trim().slice(0, 80),
            String(body?.institutionType || '').trim().slice(0, 80),
            String(body?.topic || '').trim().slice(0, 120),
            String(body?.notes || '').trim().slice(0, 500),
            email || null,
            name || null,
            now,
            now
          )
          .run();
        return new Response(
          JSON.stringify({
            ok: true,
            request: {
              id,
              requestedName,
              subject: String(body?.subject || '').trim(),
              className: String(body?.className || '').trim(),
              institutionType: String(body?.institutionType || '').trim(),
              topic: String(body?.topic || '').trim(),
              notes: String(body?.notes || '').trim(),
              status: 'open',
              requestedByEmail: email || null,
              requestedByName: name || null,
              createdAt: now,
              updatedAt: now,
            },
          }),
          { status: 201, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Admin: list missing illustration requests
    if (url.pathname === '/api/admin/edu-library/requests' && request.method === 'GET') {
      const auth = await verifyEduLibraryAdmin();
      if (!auth.ok && auth.response) return auth.response;
      try {
        const db = getD1Database(env);
        const statusFilter = String(url.searchParams.get('status') || '').trim().toLowerCase();
        const sql =
          statusFilter && ['open', 'fulfilled', 'dismissed'].includes(statusFilter)
            ? `SELECT * FROM educational_asset_requests WHERE status = ? ORDER BY created_at DESC LIMIT 200`
            : `SELECT * FROM educational_asset_requests ORDER BY created_at DESC LIMIT 200`;
        const stmt =
          statusFilter && ['open', 'fulfilled', 'dismissed'].includes(statusFilter)
            ? db.prepare(sql).bind(statusFilter)
            : db.prepare(sql);
        const res: any = await stmt.all().catch(() => ({ results: [] }));
        const requests = (res?.results || []).map((r: any) => ({
          id: String(r.id || ''),
          requestedName: String(r.requested_name || ''),
          subject: String(r.subject || ''),
          className: String(r.class_name || ''),
          institutionType: String(r.institution_type || ''),
          topic: String(r.topic || ''),
          notes: String(r.notes || ''),
          status: String(r.status || 'open'),
          requestedByEmail: r.requested_by_email ? String(r.requested_by_email) : null,
          requestedByName: r.requested_by_name ? String(r.requested_by_name) : null,
          fulfilledAssetId: r.fulfilled_asset_id ? String(r.fulfilled_asset_id) : null,
          createdAt: String(r.created_at || ''),
          updatedAt: String(r.updated_at || ''),
        }));
        return new Response(JSON.stringify({ ok: true, requests }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Admin: update missing illustration request status
    if (url.pathname.startsWith('/api/admin/edu-library/requests/') && request.method === 'PATCH') {
      const auth = await verifyEduLibraryAdmin();
      if (!auth.ok && auth.response) return auth.response;
      try {
        const reqId = decodeURIComponent(url.pathname.slice('/api/admin/edu-library/requests/'.length)).trim();
        if (!reqId) {
          return new Response(JSON.stringify({ ok: false, error: 'Missing request ID.' }), {
            status: 400,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const body: any = await request.json().catch(() => ({}));
        const nextStatus = String(body?.status || '').trim().toLowerCase();
        if (!['open', 'fulfilled', 'dismissed'].includes(nextStatus)) {
          return new Response(JSON.stringify({ ok: false, error: 'Invalid status.' }), {
            status: 400,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const db = getD1Database(env);
        const now = new Date().toISOString();
        await db
          .prepare(
            `UPDATE educational_asset_requests SET status = ?, fulfilled_asset_id = ?, updated_at = ? WHERE id = ?`
          )
          .bind(
            nextStatus,
            body?.fulfilledAssetId ? String(body.fulfilledAssetId).trim().slice(0, 120) : null,
            now,
            reqId
          )
          .run();
        return new Response(JSON.stringify({ ok: true, id: reqId, status: nextStatus, updatedAt: now }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Admin: list all custom assets (including inactive)
    if (url.pathname === '/api/admin/edu-library/assets' && request.method === 'GET') {
      const auth = await verifyEduLibraryAdmin();
      if (!auth.ok && auth.response) return auth.response;
      try {
        const db = getD1Database(env);
        const res: any = await db
          .prepare(`SELECT * FROM educational_assets ORDER BY updated_at DESC LIMIT 300`)
          .all()
          .catch(() => ({ results: [] }));
        return new Response(JSON.stringify({ ok: true, items: (res?.results || []).map(mapEduAssetRow) }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Admin: create/upload new educational asset to R2 + D1
    if (url.pathname === '/api/admin/edu-library/assets' && request.method === 'POST') {
      const auth = await verifyEduLibraryAdmin();
      if (!auth.ok && auth.response) return auth.response;
      try {
        const db = getD1Database(env);
        const bucket = getR2Bucket(env);
        if (!db || !bucket) {
          return new Response(JSON.stringify({ ok: false, error: 'D1 or R2 storage unavailable.' }), {
            status: 503,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const body: any = await request.json().catch(() => ({}));
        const name = String(body?.name || '').trim().slice(0, 140);
        const subject = String(body?.subject || '').trim().slice(0, 120);
        const topic = String(body?.topic || '').trim().slice(0, 120);
        if (!name || !subject || !topic) {
          return new Response(
            JSON.stringify({ ok: false, error: 'Name, subject, and topic are required.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const unlabelledInput = String(body?.unlabelledData || body?.imageData || '').trim();
        if (!unlabelledInput) {
          return new Response(
            JSON.stringify({ ok: false, error: 'An image or SVG file is required.' }),
            { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
          );
        }
        const parsedUnlab = parseEduDataUrlOrSvg(unlabelledInput);
        if (!parsedUnlab.ok) {
          return new Response(JSON.stringify({ ok: false, error: parsedUnlab.error }), {
            status: 400,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48) || 'asset';
        const id = `r2-${slug}-${Date.now().toString(36)}`;
        const baseKey = `edu-library/${id}`;
        const keyUnlab = `${baseKey}/unlabelled.${parsedUnlab.ext}`;
        await bucket.put(keyUnlab, parsedUnlab.bytes, {
          httpMetadata: { contentType: parsedUnlab.mimeType },
        });

        let keyLab: string | null = null;
        if (body?.labelledData && String(body.labelledData).trim()) {
          const p = parseEduDataUrlOrSvg(String(body.labelledData));
          if (!p.ok) {
            await bucket.delete(keyUnlab).catch(() => {});
            return new Response(JSON.stringify({ ok: false, error: `Labelled version: ${p.error}` }), {
              status: 400,
              headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
            });
          }
          keyLab = `${baseKey}/labelled.${p.ext}`;
          await bucket.put(keyLab, p.bytes, { httpMetadata: { contentType: p.mimeType } });
        }

        let keyLetter: string | null = null;
        if (body?.letterData && String(body.letterData).trim()) {
          const p = parseEduDataUrlOrSvg(String(body.letterData));
          if (!p.ok) {
            await bucket.delete(keyUnlab).catch(() => {});
            if (keyLab) await bucket.delete(keyLab).catch(() => {});
            return new Response(JSON.stringify({ ok: false, error: `Letter-labelled version: ${p.error}` }), {
              status: 400,
              headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
            });
          }
          keyLetter = `${baseKey}/letter.${p.ext}`;
          await bucket.put(keyLetter, p.bytes, { httpMetadata: { contentType: p.mimeType } });
        }

        const now = new Date().toISOString();
        const supportsLabels = Boolean(keyLab || keyLetter || body?.supportsLabels);
        await db
          .prepare(
            `INSERT INTO educational_assets
              (id, name, alt_names, subject, topic, subtopic, educational_levels, classes, institution_types, keywords, diagram_type, supports_labels, caption, r2_key_unlabelled, r2_key_labelled, r2_key_letter, mime_type, source_type, created_by, created_at, updated_at, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'r2_upload', ?, ?, ?, 1)`
          )
          .bind(
            id,
            name,
            JSON.stringify(safeJsonArray(body?.altNames)),
            subject,
            topic,
            String(body?.subtopic || '').trim().slice(0, 120),
            JSON.stringify(safeJsonArray(body?.educationalLevels)),
            JSON.stringify(safeJsonArray(body?.classes)),
            JSON.stringify(safeJsonArray(body?.institutionTypes)),
            JSON.stringify(safeJsonArray(body?.keywords)),
            String(body?.diagramType || 'diagram').trim().slice(0, 60),
            supportsLabels ? 1 : 0,
            String(body?.caption || `Fig: ${name}`).trim().slice(0, 160),
            keyUnlab,
            keyLab,
            keyLetter,
            parsedUnlab.mimeType,
            auth.actorEmail,
            now,
            now
          )
          .run();

        const created: any = await db.prepare(`SELECT * FROM educational_assets WHERE id = ?`).bind(id).first();
        if (body?.requestId) {
          await db
            .prepare(
              `UPDATE educational_asset_requests SET status = 'fulfilled', fulfilled_asset_id = ?, updated_at = ? WHERE id = ?`
            )
            .bind(id, now, String(body.requestId).trim())
            .run()
            .catch(() => {});
        }
        return new Response(JSON.stringify({ ok: true, item: mapEduAssetRow(created) }), {
          status: 201,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Admin: update metadata / active flag on educational asset
    if (url.pathname.startsWith('/api/admin/edu-library/assets/') && request.method === 'PATCH') {
      const auth = await verifyEduLibraryAdmin();
      if (!auth.ok && auth.response) return auth.response;
      try {
        const assetId = decodeURIComponent(url.pathname.slice('/api/admin/edu-library/assets/'.length)).trim();
        const db = getD1Database(env);
        const existing: any = await db
          .prepare(`SELECT * FROM educational_assets WHERE id = ?`)
          .bind(assetId)
          .first();
        if (!existing) {
          return new Response(JSON.stringify({ ok: false, error: 'Asset not found.' }), {
            status: 404,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const body: any = await request.json().catch(() => ({}));
        const now = new Date().toISOString();
        await db
          .prepare(
            `UPDATE educational_assets SET
              name = ?, alt_names = ?, subject = ?, topic = ?, subtopic = ?,
              educational_levels = ?, classes = ?, institution_types = ?, keywords = ?,
              diagram_type = ?, caption = ?, is_active = ?, updated_at = ?
             WHERE id = ?`
          )
          .bind(
            body?.name !== undefined ? String(body.name).trim().slice(0, 140) : existing.name,
            body?.altNames !== undefined ? JSON.stringify(safeJsonArray(body.altNames)) : existing.alt_names,
            body?.subject !== undefined ? String(body.subject).trim().slice(0, 120) : existing.subject,
            body?.topic !== undefined ? String(body.topic).trim().slice(0, 120) : existing.topic,
            body?.subtopic !== undefined ? String(body.subtopic).trim().slice(0, 120) : existing.subtopic,
            body?.educationalLevels !== undefined
              ? JSON.stringify(safeJsonArray(body.educationalLevels))
              : existing.educational_levels,
            body?.classes !== undefined ? JSON.stringify(safeJsonArray(body.classes)) : existing.classes,
            body?.institutionTypes !== undefined
              ? JSON.stringify(safeJsonArray(body.institutionTypes))
              : existing.institution_types,
            body?.keywords !== undefined ? JSON.stringify(safeJsonArray(body.keywords)) : existing.keywords,
            body?.diagramType !== undefined ? String(body.diagramType).trim().slice(0, 60) : existing.diagram_type,
            body?.caption !== undefined ? String(body.caption).trim().slice(0, 160) : existing.caption,
            body?.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
            now,
            assetId
          )
          .run();
        const updated: any = await db
          .prepare(`SELECT * FROM educational_assets WHERE id = ?`)
          .bind(assetId)
          .first();
        return new Response(JSON.stringify({ ok: true, item: mapEduAssetRow(updated) }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Admin: delete educational asset from D1 and R2
    if (url.pathname.startsWith('/api/admin/edu-library/assets/') && request.method === 'DELETE') {
      const auth = await verifyEduLibraryAdmin();
      if (!auth.ok && auth.response) return auth.response;
      try {
        const assetId = decodeURIComponent(url.pathname.slice('/api/admin/edu-library/assets/'.length)).trim();
        const db = getD1Database(env);
        const bucket = getR2Bucket(env);
        const existing: any = await db
          .prepare(`SELECT * FROM educational_assets WHERE id = ?`)
          .bind(assetId)
          .first();
        if (!existing) {
          return new Response(JSON.stringify({ ok: false, error: 'Asset not found.' }), {
            status: 404,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        if (bucket && typeof bucket.delete === 'function') {
          const keys = [existing.r2_key_unlabelled, existing.r2_key_labelled, existing.r2_key_letter].filter(Boolean);
          await Promise.allSettled(keys.map((k: string) => bucket.delete(k)));
        }
        await db.prepare(`DELETE FROM educational_assets WHERE id = ?`).bind(assetId).run();
        return new Response(JSON.stringify({ ok: true, deletedId: assetId }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

// 9. Admin Cleanup endpoint (/api/admin/cleanup)
    if (url.pathname === '/api/admin/cleanup' && request.method === 'POST') {
      try {
        const bucket = getR2Bucket(env);
        const db = getD1Database(env);
        const report: any = {
          r2DeletedObjects: [],
          d1Cleaned: {
            qrPagesAliasesRemoved: 0,
            backupsLatestRemoved: 0,
            filesBase64Purged: 0,
            duplicateSignaturesRemoved: 0,
          },
          errors: [],
        };

        // 1. Clean R2 Bucket
        if (bucket && typeof bucket.list === 'function') {
          try {
            const targetPrefixes = ['documents/', 'receipts/', 'invoices/', 'quotations/', 'reports/', 'qr_codes/', 'qr_stands/', 'qr_pages/'];
            for (const pfx of targetPrefixes) {
              let cursor: string | undefined = undefined;
              let hasMore = true;
              while (hasMore) {
                const listed: any = await bucket.list({ prefix: pfx, limit: 500, cursor });
                if (listed?.objects && Array.isArray(listed.objects)) {
                  for (const obj of listed.objects) {
                    try {
                      await bucket.delete(obj.key);
                      report.r2DeletedObjects.push(obj.key);
                    } catch (e: any) {
                      report.errors.push(`Failed to delete R2 ${obj.key}: ${e.message}`);
                    }
                  }
                }
                if (listed?.truncated && listed?.cursor) {
                  cursor = listed.cursor;
                } else {
                  hasMore = false;
                }
              }
            }

            try {
              await bucket.delete('users/all_users.json');
              report.r2DeletedObjects.push('users/all_users.json');
            } catch (_) {}

            let userCursor: string | undefined = undefined;
            let userHasMore = true;
            while (userHasMore) {
              const listed: any = await bucket.list({ prefix: 'users/', limit: 500, cursor: userCursor });
              if (listed?.objects && Array.isArray(listed.objects)) {
                for (const obj of listed.objects) {
                  const key = obj.key;
                  const lowerKey = key.toLowerCase();
                  const isDeprecatedUserFile =
                    lowerKey.endsWith('/backup.json') ||
                    lowerKey.endsWith('/latest_backup.json') ||
                    lowerKey.endsWith('/profile.json') ||
                    lowerKey.endsWith('/data.json') ||
                    lowerKey.includes('/qr_pages/') ||
                    lowerKey.includes('/documents/') ||
                    lowerKey.includes('/receipts/') ||
                    lowerKey.includes('/invoices/') ||
                    lowerKey.includes('/quotations/') ||
                    lowerKey.includes('/reports/') ||
                    lowerKey.includes('/qr_codes/') ||
                    lowerKey.includes('/qr_stands/') ||
                    lowerKey.endsWith('.pdf') ||
                    lowerKey.endsWith('.csv') ||
                    lowerKey.endsWith('.json') ||
                    (lowerKey.includes('/signatures/signature_') && !lowerKey.endsWith('signature.webp')) ||
                    (lowerKey.includes('/photos/logo_') && !lowerKey.endsWith('logo.webp'));

                  if (isDeprecatedUserFile) {
                    try {
                      await bucket.delete(key);
                      report.r2DeletedObjects.push(key);
                    } catch (e: any) {
                      report.errors.push(`Failed to delete R2 ${key}: ${e.message}`);
                    }
                  }
                }
              }
              if (listed?.truncated && listed?.cursor) {
                userCursor = listed.cursor;
              } else {
                userHasMore = false;
              }
            }
          } catch (r2Err: any) {
            report.errors.push(`R2 cleanup error: ${r2Err.message}`);
          }
        }

        // 2. Clean D1 Database
        if (db) {
          try {
            await ensureD1Tables(db);

            const d1Aliases = await db.prepare(`
              DELETE FROM qr_pages 
              WHERE id IN ('business', 'business-latest', 'events', 'socials', 'websites')
                 OR id LIKE '%-hub-%'
                 OR id LIKE 'qr-%'
                 OR id LIKE 'business-%'
                 OR id LIKE '%_latest'
            `).run();
            report.d1Cleaned.qrPagesAliasesRemoved = d1Aliases?.meta?.changes || 0;

            const d1Backups = await db.prepare("DELETE FROM backups WHERE id = 'latest_backup'").run();
            report.d1Cleaned.backupsLatestRemoved = d1Backups?.meta?.changes || 0;

            const d1FilesBase64 = await db.prepare("UPDATE files SET data_base64 = NULL WHERE data_base64 IS NOT NULL").run();
            report.d1Cleaned.filesBase64Purged = d1FilesBase64?.meta?.changes || 0;

            const d1Dups = await db.prepare(`
              DELETE FROM files 
              WHERE (file_type IN ('signature', 'logo') OR filename LIKE 'signature_%' OR filename LIKE 'logo_%')
                AND id NOT LIKE '%signature.webp'
                AND id NOT LIKE '%logo.webp'
            `).run();
            report.d1Cleaned.duplicateSignaturesRemoved = d1Dups?.meta?.changes || 0;

            const d1DocsRemoved = await db.prepare(`
              DELETE FROM files
              WHERE id LIKE '%/documents/%'
                 OR id LIKE 'documents/%'
                 OR id LIKE '%/receipts/%'
                 OR id LIKE 'receipts/%'
                 OR id LIKE '%/invoices/%'
                 OR id LIKE 'invoices/%'
                 OR id LIKE '%/quotations/%'
                 OR id LIKE 'quotations/%'
                 OR id LIKE '%/reports/%'
                 OR id LIKE 'reports/%'
                 OR id LIKE '%/qr_codes/%'
                 OR id LIKE 'qr_codes/%'
                 OR id LIKE '%/qr_stands/%'
                 OR id LIKE 'qr_stands/%'
                 OR LOWER(filename) LIKE '%.pdf'
                 OR LOWER(filename) LIKE '%.csv'
                 OR LOWER(filename) LIKE '%.json'
            `).run();
            report.d1Cleaned.documentFilesRemoved = d1DocsRemoved?.meta?.changes || 0;
          } catch (d1Err: any) {
            report.errors.push(`D1 cleanup error: ${d1Err.message}`);
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            success: true,
            message: 'Cleanup executed successfully',
            report,
            timestamp: new Date().toISOString(),
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 10. Audit Report Endpoint (/api/admin/audit-report)
    if (url.pathname === '/api/admin/audit-report' && request.method === 'GET') {
      try {
        const bucket = getR2Bucket(env);
        const db = getD1Database(env);
        const report: any = {
          r2Objects: [],
          d1Files: [],
          d1QrPages: [],
          d1Users: [],
          errors: [],
        };

        if (bucket && typeof bucket.list === 'function') {
          try {
            let cursor: string | undefined = undefined;
            let hasMore = true;
            while (hasMore) {
              const listed: any = await bucket.list({ limit: 1000, cursor });
              if (listed?.objects && Array.isArray(listed.objects)) {
                for (const obj of listed.objects) {
                  report.r2Objects.push({
                    key: obj.key,
                    size: obj.size,
                    uploaded: obj.uploaded,
                    httpMetadata: obj.httpMetadata,
                  });
                }
              }
              if (listed?.truncated && listed?.cursor) {
                cursor = listed.cursor;
              } else {
                hasMore = false;
              }
            }
          } catch (e: any) {
            report.errors.push(`R2 list error: ${e.message}`);
          }
        }

        if (db) {
          try {
            await ensureD1Tables(db);
            try {
              const filesRes = await db.prepare('SELECT id, user_email, r2_key, filename, mime_type, size, created_at FROM files').all();
              report.d1Files = filesRes?.results || [];
            } catch (fe: any) {
              report.errors.push(`Files query note: ${fe.message}`);
            }

            try {
              const qrRes = await db.prepare('SELECT id, user_email, content_hash, updated_at, LENGTH(page_json) as json_len, page_json FROM qr_pages').all();
              report.d1QrPages = (qrRes?.results || []).map((r: any) => {
                let parsed: any = null;
                try { parsed = JSON.parse(r.page_json); } catch (_) {}
                return {
                  id: r.id,
                  user_email: r.user_email,
                  content_hash: r.content_hash,
                  updated_at: r.updated_at,
                  json_len: r.json_len,
                  page_title: parsed?.title || '',
                  page_type: parsed?.pageType || '',
                  internal_id: parsed?.id || '',
                  is_brivu_usr: String(r.id || '').includes('brivu-usr') || String(r.user_email || '').includes('brivu-usr'),
                  has_content: parsed ? (
                    (parsed.eventsQrItems?.length || 0) > 0 ||
                    (parsed.websitesQrItems?.length || 0) > 0 ||
                    (parsed.socialsQrItems?.length || 0) > 0 ||
                    (parsed.menuItems?.length || 0) > 0 ||
                    (parsed.photos?.length || 0) > 0
                  ) : false,
                };
              });
            } catch (qe: any) {
              report.errors.push(`QrPages query note: ${qe.message}`);
            }

            try {
              const backupsRes = await db.prepare('SELECT id, user_email, updated_at, LENGTH(backup_data) as json_len, backup_data FROM backups').all();
              report.d1Backups = (backupsRes?.results || []).map((r: any) => {
                let parsed: any = null;
                try { parsed = JSON.parse(r.backup_data); } catch (_) {}
                const isReal = parsed ? (
                  (parsed.receipts?.length || 0) > 0 ||
                  (parsed.inventoryProducts?.length || 0) > 0 ||
                  (parsed.customers?.length || 0) > 0 ||
                  (parsed.shoppingListItems?.length || 0) > 0 ||
                  (parsed.eventsQrItems?.length || 0) > 0 ||
                  (parsed.websitesQrItems?.length || 0) > 0 ||
                  (parsed.socialsQrItems?.length || 0) > 0 ||
                  Boolean(parsed.profile?.phone || parsed.profile?.logo || parsed.profile?.signature)
                ) : false;
                return {
                  id: r.id,
                  user_email: r.user_email,
                  updated_at: r.updated_at,
                  json_len: r.json_len,
                  is_brivu_usr: String(r.id || '').includes('brivu-usr') || String(r.user_email || '').includes('brivu-usr'),
                  has_content: isReal,
                  is_default_only: !isReal,
                };
              });
            } catch (be: any) {
              report.errors.push(`Backups query note: ${be.message}`);
            }

            try {
              const usersRes = await db.prepare('SELECT id, email, google_sub, name, first_name, last_name, profile_picture_url, provider, created_at, updated_at, last_login FROM users').all();
              report.d1Users = (usersRes?.results || []).map((u: any) => ({
                ...u,
                is_brivu_usr: String(u.id || '').includes('brivu-usr') || String(u.email || '').includes('brivu-usr'),
              }));
            } catch (ue: any) {
              report.errors.push(`Users query note: ${ue.message}`);
            }

            try {
              const recRes = await db.prepare('SELECT id, user_email, receipt_number, total, created_at FROM receipts').all();
              report.d1Receipts = recRes?.results || [];
            } catch (re: any) {
              report.errors.push(`Receipts query note: ${re.message}`);
            }
          } catch (e: any) {
            report.errors.push(`D1 query error: ${e.message}`);
          }
        }

        return new Response(
          JSON.stringify({ ok: true, report, timestamp: new Date().toISOString() }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ ok: false, error: String(err?.message || err) }),
          { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }
    }

    const workerDb = getD1Database(env);
    const withSsrTimeout = <T>(p: Promise<T>, ms = 2500): Promise<T | null> =>
      Promise.race([
        p.catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    const subdomainInfo =
      hostSubdomain && workerDb
        ? await withSsrTimeout(resolveUserBySubdomain(workerDb, hostSubdomain), 4500)
        : null;

    // 4b. Google Merchant Center / Search Console HTML File Verification (/googleXXXX.html or /qr/.../googleXXXX.html)
    const googleVerifyFileMatch =
      request.method === 'GET' ? url.pathname.match(/\/(google[a-zA-Z0-9_-]{4,80}\.html)$/i) : null;
    if (googleVerifyFileMatch?.[1] && workerDb) {
      const requestedFile = googleVerifyFileMatch[1].toLowerCase();
      const matchedRow: any = await withSsrTimeout(
        subdomainInfo?.userEmail
          ? workerDb
              .prepare(`SELECT file_name FROM site_verifications WHERE LOWER(file_name) = ? AND LOWER(user_email) = ? LIMIT 1`)
              .bind(requestedFile, subdomainInfo.userEmail)
              .first()
              .catch(() => null)
          : workerDb
              .prepare(`SELECT file_name FROM site_verifications WHERE LOWER(file_name) = ? LIMIT 1`)
              .bind(requestedFile)
              .first()
              .catch(() => null),
        1500
      );
      if (matchedRow?.file_name) {
        return new Response(`google-site-verification: ${matchedRow.file_name}`, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }
    }

    // Detect QR HTML routes upfront so `not_found_handling = "single-page-application"` doesn't short-circuit Step 6 SSR injection
    const isStaticAssetExt = /\.[a-z0-9]{1,8}$/i.test(url.pathname) && !url.pathname.endsWith('.html');

    // Safeguard: If someone visits an unclaimed or legacy-aliased *.briivu.com subdomain for an HTML route:
    // - Legacy alias (isPrimary === false) -> 301 redirect to current primary subdomain so old QR codes never break.
    // - Unclaimed subdomain -> Clean 404 storefront page (never expose merchant POS login on arbitrary subdomains).
    if (hostSubdomain && !isStaticAssetExt && (request.method === 'GET' || request.method === 'HEAD')) {
      if (!subdomainInfo) {
        return new Response(
          `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Storefront Not Found | Briivu</title></head><body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;margin:0;"><main style="max-width:440px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;text-align:center;"><h1 style="font-size:20px;margin:0 0 8px;">Storefront not found</h1><p style="font-size:14px;color:#475569;line-height:1.5;margin:0 0 20px;">This Briivu business address is not active yet. Merchants can sign in and configure their domain on Briivu.</p><a href="https://${BRIIVU_ROOT_DOMAIN}" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:10px 18px;border-radius:10px;">Go to Briivu</a></main></body></html>`,
          {
            status: 404,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          }
        );
      }
      if (!subdomainInfo.isPrimary && subdomainInfo.primarySubdomain && subdomainInfo.primarySubdomain !== hostSubdomain) {
        const redirectTarget = `${buildSubdomainOrigin(subdomainInfo.primarySubdomain)}${url.pathname}${url.search}`;
        return Response.redirect(redirectTarget, 301);
      }
    }

    const isQrRoute =
      Boolean(hostSubdomain && subdomainInfo && !isStaticAssetExt) ||
      url.pathname === '/qr' ||
      url.pathname.startsWith('/qr/') ||
      url.pathname === '/menu' ||
      url.pathname.startsWith('/menu/') ||
      url.searchParams.has('qr') ||
      url.searchParams.has('email') ||
      url.searchParams.has('u') ||
      url.searchParams.has('user') ||
      url.searchParams.has('event') ||
      url.searchParams.has('eventId') ||
      url.searchParams.has('events') ||
      url.searchParams.has('website') ||
      url.searchParams.has('websiteId') ||
      url.searchParams.has('websites') ||
      url.searchParams.has('social') ||
      url.searchParams.has('socialId') ||
      url.searchParams.has('socials') ||
      url.searchParams.has('stock');
    const normalizedRoutePath = (url.pathname || '').toLowerCase().replace(/\/+$/, '');
    const isLegalHtmlRoute =
      !hostSubdomain && (normalizedRoutePath === '/privacypolicy' || normalizedRoutePath === '/termsofuse');
    const isRootHtmlRoute =
      !hostSubdomain && request.method === 'GET' && (normalizedRoutePath === '' || normalizedRoutePath === '/index.html');

    let rootVerificationTokens: string[] = [];
    if (isRootHtmlRoute && !isQrRoute && workerDb) {
      const rootRows: any = await withSsrTimeout(
        workerDb
          .prepare(
            `SELECT DISTINCT meta_token FROM site_verifications WHERE meta_token IS NOT NULL AND meta_token != '' ORDER BY updated_at DESC LIMIT 50`
          )
          .all()
          .catch(() => null),
        900
      );
      if (Array.isArray(rootRows?.results)) {
        rootVerificationTokens = rootRows.results
          .map((r: any) => String(r?.meta_token || '').trim())
          .filter(Boolean);
      }
    }

    const shouldInjectSsrHtml =
      request.method === 'GET' &&
      !isStaticAssetExt &&
      (isQrRoute || isLegalHtmlRoute || rootVerificationTokens.length > 0);

    // 5. Try serving exact static asset from ASSETS binding (skip for HTML QR routes so Step 6 preloads user data)
    if (!shouldInjectSsrHtml) {
      try {
        const response = await env.ASSETS.fetch(request);
        if (response.status !== 404) {
          const newHeaders = new Headers(response.headers);
          Object.entries(CORS_HEADERS).forEach(([k, v]) => newHeaders.set(k, v));
          newHeaders.set('Alt-Svc', 'clear');
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: newHeaders,
          });
        }
      } catch {
        // Ignore asset lookup errors and proceed to SPA fallback
      }
    }

    // 6. SPA Fallback: Serve /index.html for client-side React routes with pre-injected QR data
    try {
      const indexUrl = new URL('/index.html', url.origin);
      const cleanIndexReq = new Request(indexUrl.toString(), { method: 'GET' });

      const emailParam = subdomainInfo?.userEmail
        ? subdomainInfo.userEmail
        : (
            url.searchParams.get('email') ||
            url.searchParams.get('u') ||
            url.searchParams.get('user') ||
            url.searchParams.get('user_id') ||
            request.headers.get('X-User-Email') ||
            request.headers.get('X-User-Id') ||
            ''
          ).toLowerCase().trim();

      const tabParam = (url.searchParams.get('tab') || '').toLowerCase().trim();
      let pageIdParam = '';
      if (isQrRoute) {
        if (hostSubdomain && subdomainInfo) {
          pageIdParam = resolveSubdomainRoutePageId(url);
        } else {
          pageIdParam =
            url.searchParams.get('qr') ||
            url.searchParams.get('event') ||
            url.searchParams.get('eventId') ||
            (url.searchParams.get('events') ? 'events-hub-all' : '') ||
            url.searchParams.get('website') ||
            url.searchParams.get('websiteId') ||
            (url.searchParams.get('websites') ? 'websites-hub-all' : '') ||
            url.searchParams.get('social') ||
            url.searchParams.get('socialId') ||
            (url.searchParams.get('socials') ? 'socials-hub-all' : '') ||
            '';
          if (!pageIdParam && url.pathname.includes('/qr/')) {
            pageIdParam = decodeURIComponent(url.pathname.split('/qr/')[1]?.split('?')[0]?.split('/')[0] || '').trim();
          }
          if (!pageIdParam) {
            if (tabParam === 'stock' || tabParam === 'stock-catalog' || url.searchParams.has('stock')) pageIdParam = 'stock-all';
            else if (tabParam === 'customer-orders' || url.searchParams.get('order') === '1') pageIdParam = 'customer-orders-all';
            else if (tabParam === 'websites' || tabParam === 'website') pageIdParam = 'websites-hub-all';
            else if (tabParam === 'socials' || tabParam === 'social') pageIdParam = 'socials-hub-all';
            else if (tabParam === 'events' || tabParam === 'event') pageIdParam = 'events-hub-all';
            else pageIdParam = 'latest';
          }
        }
      }

      const [indexResponse, preloadedPage] = await Promise.all([
        env.ASSETS.fetch(cleanIndexReq),
        isQrRoute ? withSsrTimeout(resolveHostedQrPage(env, pageIdParam, emailParam), 5000) : Promise.resolve(null),
      ]);

      let html = await indexResponse.text();

      const lowerPath = (url.pathname || '').toLowerCase().replace(/\/+$/, '');
      if (lowerPath === '/privacypolicy') {
        const privacyFallback = `<main style="max-width:760px;margin:40px auto;padding:0 20px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;"><h1>Briivu Privacy Policy</h1><p>This Privacy Policy explains how Briivu (<a href="https://briivu.com">https://briivu.com</a>) collects, uses, and protects information across its Point of Sale (POS), inventory, receipt &amp; invoice, QR hosting, and optional Google &amp; social media integrations.</p><h2>Google API Services User Data Policy</h2><p>Briivu's use and transfer to any other app of information received from Google APIs (including Gmail, YouTube, Google Drive, Sheets, Ads, Analytics, Maps, and Business Profile) adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</p><h2>Data Access, Storage &amp; Revocation</h2><p>We only request the permissions you explicitly authorize, store OAuth tokens securely over HTTPS/TLS, never sell user data, and let you disconnect or revoke access at any time from Briivu Integrations or <a href="https://security.google.com/settings/security/permissions">Google Security Settings</a>.</p><p>Contact &amp; Home: <a href="https://briivu.com">Briivu Home</a> &middot; <a href="https://briivu.com/stores">Business Directory</a> &middot; <a href="https://briivu.com/termsofuse">Terms of Use</a></p></main>`;
        html = injectSeoMetadataIntoHtml(html, {
          title: 'Privacy Policy | Briivu',
          description: 'Read the Briivu Privacy Policy explaining how merchant data, POS records, and Google API permissions are protected.',
          canonicalUrl: `https://${BRIIVU_ROOT_DOMAIN}/privacypolicy`,
          robots: 'index, follow',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: 'Privacy Policy | Briivu',
            url: `https://${BRIIVU_ROOT_DOMAIN}/privacypolicy`,
          },
          noscriptHtml: privacyFallback,
        });
      } else if (lowerPath === '/termsofuse') {
        const termsFallback = `<main style="max-width:760px;margin:40px auto;padding:0 20px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;"><h1>Briivu Terms of Use</h1><p>By accessing or using Briivu (<a href="https://briivu.com">https://briivu.com</a>), including POS, inventory management, invoicing, QR hosting, and optional Google/social integrations, you agree to these Terms of Use and our <a href="https://briivu.com/privacypolicy">Privacy Policy</a>.</p><h2>Authorized Use &amp; Third-Party Services</h2><p>Merchants are responsible for the content and communications they send through authorized integrations such as Gmail and YouTube, and must comply with each platform's applicable terms and policies.</p><p><a href="https://briivu.com">Briivu Home</a> &middot; <a href="https://briivu.com/stores">Business Directory</a> &middot; <a href="https://briivu.com/privacypolicy">Privacy Policy</a></p></main>`;
        html = injectSeoMetadataIntoHtml(html, {
          title: 'Terms of Use | Briivu',
          description: 'Read the Briivu Terms of Use governing POS, inventory, digital receipts, online storefronts, and integrations.',
          canonicalUrl: `https://${BRIIVU_ROOT_DOMAIN}/termsofuse`,
          robots: 'index, follow',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: 'Terms of Use | Briivu',
            url: `https://${BRIIVU_ROOT_DOMAIN}/termsofuse`,
          },
          noscriptHtml: termsFallback,
        });
      }

      // Inject Google Merchant Center / Search Console <meta name="google-site-verification" ... /> into <head>
      const verificationMetaTags: string[] = [];
      if (isQrRoute && workerDb) {
        const ownerForVerify = String(emailParam || preloadedPage?.userEmail || preloadedPage?.email || '')
          .toLowerCase()
          .trim();
        if (ownerForVerify) {
          const siteVerifyRow: any = await withSsrTimeout(
            workerDb
              .prepare(`SELECT meta_token FROM site_verifications WHERE user_email = ? LIMIT 1`)
              .bind(ownerForVerify)
              .first()
              .catch(() => null),
            900
          );
          const ownerToken = String(siteVerifyRow?.meta_token || '').trim();
          if (ownerToken) {
            verificationMetaTags.push(
              `<meta name="google-site-verification" content="${escapeHtmlText(ownerToken)}" />`
            );
          }
        }
      } else if (rootVerificationTokens.length > 0) {
        for (const tok of rootVerificationTokens) {
          verificationMetaTags.push(
            `<meta name="google-site-verification" content="${escapeHtmlText(tok)}" />`
          );
        }
      }

      if (verificationMetaTags.length > 0) {
        const metaBlock = verificationMetaTags.join('\n    ');
        if (html.includes('</head>')) {
          html = html.replace('</head>', `    ${metaBlock}\n  </head>`);
        } else {
          html = `${metaBlock}${html}`;
        }
      }

      if (hostSubdomain && subdomainInfo) {
        const subScript = `<script id="__SUBDOMAIN_CONTEXT__">window.__SUBDOMAIN_OWNER__=${safeScriptJson({
          subdomain: hostSubdomain,
          email: subdomainInfo.userEmail,
        })};</script>`;
        if (html.includes('</head>')) {
          html = html.replace('</head>', `${subScript}</head>`);
        } else {
          html = `${subScript}${html}`;
        }
      }

      if (
        isQrRoute &&
        preloadedPage &&
        (preloadedPage.qrExpired || preloadedPage.pageType === 'stock_catalog' || (!preloadedPage.isEmptyFallback && hasRealQrPageContent(preloadedPage)))
      ) {
        const resolvedEmail = emailParam || preloadedPage.userEmail || preloadedPage.email || '';
        const scriptTag = `<script id="__INITIAL_QR_DATA__">window.__INITIAL_QR_PAGE__=${safeScriptJson(preloadedPage)};window.__OWNER_EMAIL__=${safeScriptJson(resolvedEmail)};</script>`;
        if (html.includes('</head>')) {
          html = html.replace('</head>', `${scriptTag}</head>`);
        } else {
          html = `${scriptTag}${html}`;
        }

        let canonicalSub = hostSubdomain || '';
        const [domState, hiddenSearchKeys] = await Promise.all([
          !canonicalSub && workerDb && resolvedEmail
            ? withSsrTimeout(getUserDomainState(workerDb, resolvedEmail), 600).catch(() => null)
            : Promise.resolve(null),
          workerDb && resolvedEmail
            ? withSsrTimeout(getHiddenSearchPages(workerDb, resolvedEmail), 600).catch(() => [])
            : Promise.resolve([]),
        ]);
        if (domState?.subdomain) {
          canonicalSub = domState.subdomain;
        }
        const pageType = String(preloadedPage.pageType || '').toLowerCase();
        const isMenuImagesView = lowerPath === '/menu-images' || lowerPath === '/menu' || tabParam === 'menu-images';
        const canonicalOrigin = canonicalSub ? buildSubdomainOrigin(canonicalSub) : `https://${BRIIVU_ROOT_DOMAIN}`;
        let canonicalPath = lowerPath || '/';
        if (canonicalSub && (lowerPath.startsWith('/qr') || lowerPath === '' || lowerPath === '/')) {
          if (pageType === 'stock_catalog') canonicalPath = '/stock';
          else if (pageType === 'customer_orders') canonicalPath = '/orders';
          else if (pageType === 'events_hub') canonicalPath = '/events';
          else if (pageType === 'event' && preloadedPage.id) canonicalPath = `/events/${encodeURIComponent(String(preloadedPage.id))}`;
          else if (pageType === 'rooms_hub') canonicalPath = '/rooms';
          else if (pageType === 'room' && preloadedPage.id) canonicalPath = `/rooms/${encodeURIComponent(String(preloadedPage.id))}`;
          else if (pageType === 'websites_hub') canonicalPath = '/websites';
          else if (pageType === 'socials_hub') canonicalPath = '/socials';
          else if (isMenuImagesView) canonicalPath = '/menu-images';
          else canonicalPath = '/';
        } else if (!canonicalSub) {
          canonicalPath = url.pathname + (url.search || '');
        }
        const canonicalUrl = `${canonicalOrigin}${canonicalPath === '/' ? '/' : canonicalPath}`;

        const pageTitleBase = String(
          pageType === 'event' || pageType === 'room'
            ? (preloadedPage.title || preloadedPage.businessName || 'Business Page')
            : (preloadedPage.businessName || preloadedPage.title || 'Business Page')
        ).trim();
        const pageSubtitle =
          pageType === 'stock_catalog'
            ? 'Online Stock Store'
            : pageType === 'customer_orders'
            ? 'Order Online'
            : pageType === 'events_hub'
            ? 'Events & Passes'
            : pageType === 'rooms_hub'
            ? 'Rooms & Rates'
            : pageType === 'websites_hub'
            ? 'Official Websites'
            : pageType === 'socials_hub'
            ? 'Social Channels'
            : isMenuImagesView
            ? 'Menu & Images'
            : '';
        const seoTitle = pageSubtitle && !pageTitleBase.toLowerCase().includes(pageSubtitle.toLowerCase())
          ? `${pageTitleBase} – ${pageSubtitle} | Briivu`
          : `${pageTitleBase} | Briivu`;
        const seoDesc =
          String(preloadedPage.description || preloadedPage.tagline || '').trim() ||
          `Explore ${pageTitleBase} on Briivu — view products, menus, rooms, events, and contact details online.`;
        const seoImageRaw = preloadedPage.coverImage || preloadedPage.logo || `https://${BRIIVU_ROOT_DOMAIN}/icon-512.png`;
        const seoImage = String(seoImageRaw).startsWith('/')
          ? `https://${BRIIVU_ROOT_DOMAIN}${seoImageRaw}`
          : String(seoImageRaw);
        const isExpiredOrEmpty = Boolean(preloadedPage.qrExpired || preloadedPage.graceExpired);

        const seoJsonLd: Record<string, any> =
          pageType === 'event'
            ? {
                '@context': 'https://schema.org',
                '@type': 'Event',
                name: pageTitleBase,
                description: seoDesc,
                url: canonicalUrl,
                image: seoImage,
                ...(preloadedPage.address ? { location: { '@type': 'Place', name: preloadedPage.address } } : {}),
              }
            : {
                '@context': 'https://schema.org',
                '@type': pageType === 'stock_catalog' ? 'Store' : 'LocalBusiness',
                name: pageTitleBase,
                description: seoDesc,
                url: canonicalUrl,
                image: seoImage,
                ...(preloadedPage.address ? { address: preloadedPage.address } : {}),
                ...(preloadedPage.phone ? { telephone: preloadedPage.phone } : {}),
              };

        const itemNames: string[] = [];
        if (Array.isArray(preloadedPage.stockItems)) {
          for (const st of preloadedPage.stockItems.slice(0, 12)) {
            if (st?.name) itemNames.push(String(st.name));
          }
        } else if (Array.isArray(preloadedPage.menuItems)) {
          for (const mi of preloadedPage.menuItems.slice(0, 12)) {
            if (mi?.name) itemNames.push(String(mi.name));
          }
        }
        const subNavHtml = canonicalSub
          ? `<nav style="margin-top:16px;display:flex;gap:12px;flex-wrap:wrap;font-size:13px;">
              <a href="${escapeHtmlText(`${canonicalOrigin}/`)}">Home</a>
              <a href="${escapeHtmlText(`${canonicalOrigin}/stock`)}">Shop Stock</a>
              <a href="${escapeHtmlText(`${canonicalOrigin}/orders`)}">Order Online</a>
              <a href="${escapeHtmlText(`${canonicalOrigin}/events`)}">Events</a>
              <a href="${escapeHtmlText(`${canonicalOrigin}/rooms`)}">Rooms</a>
            </nav>`
          : '';
        const noscriptStoreHtml = `<main style="max-width:760px;margin:40px auto;padding:0 20px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;">
          <h1>${escapeHtmlText(pageTitleBase)}</h1>
          <p>${escapeHtmlText(seoDesc)}</p>
          ${preloadedPage.address ? `<p>Location: ${escapeHtmlText(preloadedPage.address)}</p>` : ''}
          ${itemNames.length > 0 ? `<ul>${itemNames.map((n) => `<li>${escapeHtmlText(n)}</li>`).join('')}</ul>` : ''}
          ${subNavHtml}
        </main>`;

        const isHiddenFromSearch = isPageHiddenFromSearch(
          new Set(hiddenSearchKeys || []),
          canonicalPath,
          pageType
        );
        const shouldBlockSearch = isExpiredOrEmpty || isMenuImagesView || isHiddenFromSearch;

        html = injectSeoMetadataIntoHtml(html, {
          title: seoTitle,
          description: seoDesc,
          canonicalUrl,
          ogImage: seoImage,
          robots: shouldBlockSearch ? 'noindex, nofollow' : 'index, follow',
          jsonLd: shouldBlockSearch ? undefined : seoJsonLd,
          noscriptHtml: isMenuImagesView || isHiddenFromSearch ? '' : noscriptStoreHtml,
        });
      }

      const newHeaders = new Headers();
      Object.entries(CORS_HEADERS).forEach(([k, v]) => newHeaders.set(k, v));
      newHeaders.set('Content-Type', 'text/html; charset=utf-8');
      newHeaders.set('Alt-Svc', 'clear');
      if (isQrRoute || rootVerificationTokens.length > 0) {
        newHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        newHeaders.set('Pragma', 'no-cache');
      } else {
        newHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
      }
      return new Response(html, {
        status: indexResponse.status,
        statusText: indexResponse.statusText,
        headers: newHeaders,
      });
    } catch {
      return new Response('Not Found', {
        status: 404,
        headers: CORS_HEADERS,
      });
    }
  },

  async scheduled(_event: any, env: Env, ctx?: { waitUntil?: (promise: Promise<any>) => void }): Promise<void> {
    const db = getD1Database(env);
    const task = Promise.all([
      runScheduledGracePurgeSweep(env, {
        treatLegacyCreatedAtAsTrialStart: false,
        limit: 300,
      }).catch((err) => {
        console.warn('Scheduled grace-period purge note:', err);
      }),
      db
        ? cleanupExpiredBrivuSessions(db).catch((err) => {
            console.warn('Scheduled session cleanup note:', err);
          })
        : Promise.resolve(0),
      db
        ? ensureHospitalityD1Tables(db, executeD1Batch)
            .then(() => cleanupMonthlyOrderNotifications(db))
            .catch((err) => {
              console.warn('Scheduled monthly notification cleanup note:', err);
            })
        : Promise.resolve(null),
      db
        ? ensureIntegrationsD1Tables(db, executeD1Batch)
            .then(() => runScheduledSocialPostsSweep(db, env.APP_URL, env))
            .catch((err) => {
              console.warn('Scheduled social posts sweep note:', err);
            })
        : Promise.resolve(0),
    ]);
    if (ctx?.waitUntil) {
      ctx.waitUntil(task);
    } else {
      await task;
    }
  },
};
