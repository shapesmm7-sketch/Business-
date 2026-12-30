import type { SubscriptionPlanId, SubscriptionTierId } from '../types';

export interface PesapalEnv {
  APP_URL?: string;
  PESAPAL_CONSUMER_KEY?: string;
  PESAPAL_CONSUMER_SECRET?: string;
  PESAPAL_IPN_ID?: string;
  PESAPAL_ENV?: string;
  PESAPAL_API_BASE?: string;
}

interface PesapalPlanConfig {
  tierId: SubscriptionTierId;
  planId: SubscriptionPlanId;
  planName: string;
  usdPrice: number;
  monthsCount: number;
  durationDays: number;
  description: string;
}

const PESAPAL_PLAN_CATALOG: Record<string, PesapalPlanConfig> = {
  'basic:1-month': {
    tierId: 'basic',
    planId: '1-month',
    planName: 'Basic - 1 Month',
    usdPrice: 5.6,
    monthsCount: 1,
    durationDays: 31,
    description: 'Briivu Basic 1 Month Subscription',
  },
  'basic:6-months': {
    tierId: 'basic',
    planId: '6-months',
    planName: 'Basic - 6 Months',
    usdPrice: 30.0,
    monthsCount: 6,
    durationDays: 184,
    description: 'Briivu Basic 6 Months Subscription',
  },
  'basic:1-year': {
    tierId: 'basic',
    planId: '1-year',
    planName: 'Basic - 1 Year',
    usdPrice: 55.9,
    monthsCount: 12,
    durationDays: 366,
    description: 'Briivu Basic 1 Year Subscription',
  },
  'growth:1-month': {
    tierId: 'growth',
    planId: '1-month',
    planName: 'Growth - 1 Month',
    usdPrice: 15.99,
    monthsCount: 1,
    durationDays: 31,
    description: 'Briivu Growth 1 Month Subscription',
  },
  'growth:6-months': {
    tierId: 'growth',
    planId: '6-months',
    planName: 'Growth - 6 Months',
    usdPrice: 91.14,
    monthsCount: 6,
    durationDays: 184,
    description: 'Briivu Growth 6 Months Subscription',
  },
  'growth:1-year': {
    tierId: 'growth',
    planId: '1-year',
    planName: 'Growth - 1 Year',
    usdPrice: 172.69,
    monthsCount: 12,
    durationDays: 366,
    description: 'Briivu Growth 1 Year Subscription',
  },
  'enterprise:1-month': {
    tierId: 'enterprise',
    planId: '1-month',
    planName: 'Enterprise - 1 Month',
    usdPrice: 120.0,
    monthsCount: 1,
    durationDays: 31,
    description: 'Briivu Enterprise 1 Month Subscription',
  },
  'enterprise:6-months': {
    tierId: 'enterprise',
    planId: '6-months',
    planName: 'Enterprise - 6 Months',
    usdPrice: 684.0,
    monthsCount: 6,
    durationDays: 184,
    description: 'Briivu Enterprise 6 Months Subscription',
  },
  'enterprise:1-year': {
    tierId: 'enterprise',
    planId: '1-year',
    planName: 'Enterprise - 1 Year',
    usdPrice: 1296.0,
    monthsCount: 12,
    durationDays: 366,
    description: 'Briivu Enterprise 1 Year Subscription',
  },
};

const PESAPAL_SUPPORTED_CURRENCIES = new Set([
  'UGX',
  'KES',
  'TZS',
  'RWF',
  'ZMW',
  'MWK',
  'GBP',
  'EUR',
  'USD',
]);

const ZERO_DECIMAL_CURRENCIES = new Set(['UGX', 'RWF', 'TZS']);

const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  UGX: 4300,
  KES: 129,
  TZS: 2650,
  RWF: 1380,
  ZMW: 27.5,
  MWK: 1735,
  EUR: 0.92,
  GBP: 0.79,
};

interface CachedPesapalToken {
  cacheKey: string;
  token: string;
  expiresAtMs: number;
}

let cachedPesapalToken: CachedPesapalToken | null = null;

function cleanSecret(val?: string): string {
  return String(val || '').trim().replace(/^['"]|['"]$/g, '');
}

function resolvePesapalApiBase(env: PesapalEnv): string {
  const explicitBase = cleanSecret(env.PESAPAL_API_BASE).replace(/\/+$/, '');
  if (explicitBase) {
    try {
      const parsed = new URL(explicitBase);
      if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.pesapal.com')) {
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
      }
    } catch {}
  }
  const envMode = cleanSecret(env.PESAPAL_ENV).toLowerCase();
  if (envMode === 'sandbox' || envMode === 'test' || envMode === 'cybqa') {
    return 'https://cybqa.pesapal.com/pesapalv3';
  }
  return 'https://pay.pesapal.com/v3';
}

export function isAllowedPesapalRedirectUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'pay.pesapal.com' ||
        parsed.hostname === 'cybqa.pesapal.com' ||
        parsed.hostname.endsWith('.pesapal.com'))
    );
  } catch {
    return false;
  }
}

function resolvePublicAppOrigin(requestUrl: URL, env: PesapalEnv): string {
  const appUrl = cleanSecret(env.APP_URL).replace(/\/+$/, '');
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return parsed.origin;
      }
    } catch {}
  }
  if (/^https:\/\/(briivu\.com|www\.briivu\.com)$/i.test(requestUrl.origin)) {
    return 'https://briivu.com';
  }
  return requestUrl.origin;
}

function resolvePlanConfig(rawTier: unknown, rawPlan: unknown): PesapalPlanConfig | null {
  const tier = String(rawTier || 'basic').toLowerCase().trim();
  const plan = String(rawPlan || '1-month').toLowerCase().trim();
  return PESAPAL_PLAN_CATALOG[`${tier}:${plan}`] || null;
}

function roundChargeAmount(amount: number, currency: string): number {
  if (ZERO_DECIMAL_CURRENCIES.has(currency)) {
    return Math.max(1, Math.round(amount));
  }
  return Math.max(0.01, Math.round(amount * 100) / 100);
}

async function fetchLiveUsdRate(currency: string): Promise<number> {
  const code = currency.toUpperCase();
  if (code === 'USD') return 1;

  const sources = [
    'https://latest.currency-api.pages.dev/v1/currencies/usd.json',
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
    'https://open.er-api.com/v6/latest/USD',
  ];

  for (const url of sources) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      try {
        const res = await fetch(url, {
          signal: ctrl.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) continue;
        const json: any = await res.json().catch(() => null);
        const rateMap = json?.usd || json?.rates;
        if (rateMap && typeof rateMap === 'object') {
          const val = Number(rateMap[code.toLowerCase()] ?? rateMap[code]);
          if (Number.isFinite(val) && val > 0) {
            return val;
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {}
  }

  return FALLBACK_USD_RATES[code] || 1;
}

async function requestPesapalToken(env: PesapalEnv): Promise<{ token: string; apiBase: string }> {
  const consumerKey = cleanSecret(env.PESAPAL_CONSUMER_KEY);
  const consumerSecret = cleanSecret(env.PESAPAL_CONSUMER_SECRET);
  if (!consumerKey || !consumerSecret) {
    throw new Error('Pesapal credentials are not configured on the server yet.');
  }

  const apiBase = resolvePesapalApiBase(env);
  const cacheKey = `${apiBase}:${consumerKey.slice(0, 8)}`;
  if (cachedPesapalToken && cachedPesapalToken.cacheKey === cacheKey && Date.now() < cachedPesapalToken.expiresAtMs - 60_000) {
    return { token: cachedPesapalToken.token, apiBase };
  }

  const res = await fetch(`${apiBase}/api/Auth/RequestToken`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      consumer_key: consumerKey,
      consumer_secret: consumerSecret,
    }),
  });

  const data: any = await res.json().catch(() => null);
  const token = cleanSecret(data?.token);
  if (!res.ok || !token || data?.error) {
    const errMsg = data?.error?.message || data?.message || `Pesapal authentication failed (HTTP ${res.status}).`;
    throw new Error(errMsg);
  }

  const parsedExp = data?.expiryDate ? Date.parse(String(data.expiryDate)) : NaN;
  const expiresAtMs = Number.isFinite(parsedExp) && parsedExp > Date.now() ? parsedExp : Date.now() + 4 * 60_000;
  cachedPesapalToken = { cacheKey, token, expiresAtMs };

  return { token, apiBase };
}

async function resolveNotificationId(
  env: PesapalEnv,
  apiBase: string,
  token: string,
  ipnUrl: string
): Promise<string> {
  const configuredIpnId = cleanSecret(env.PESAPAL_IPN_ID);
  if (configuredIpnId) {
    return configuredIpnId;
  }

  const res = await fetch(`${apiBase}/api/URLSetup/RegisterIPN`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      url: ipnUrl,
      ipn_notification_type: 'GET',
    }),
  });
  const data: any = await res.json().catch(() => null);
  const ipnId = cleanSecret(data?.ipn_id);
  if (!res.ok || !ipnId || data?.error) {
    const errMsg = data?.error?.message || data?.message || 'Pesapal IPN ID is missing and auto-registration failed.';
    throw new Error(errMsg);
  }
  return ipnId;
}

async function getPesapalTransactionStatus(
  apiBase: string,
  token: string,
  orderTrackingId: string
): Promise<any> {
  const url = `${apiBase}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error?.message || data?.message || `Failed to verify Pesapal transaction (HTTP ${res.status}).`);
  }
  return data;
}

export async function ensurePesapalD1Tables(
  db: any,
  executeD1Batch?: (db: any, statements: any[], chunkSize?: number) => Promise<void>
): Promise<void> {
  if (!db) return;
  const statements = [
    db.prepare(`
      CREATE TABLE IF NOT EXISTS pesapal_transactions (
        merchant_reference TEXT PRIMARY KEY,
        order_tracking_id TEXT,
        user_email TEXT NOT NULL,
        tier_id TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        plan_name TEXT NOT NULL,
        usd_amount REAL NOT NULL,
        charge_currency TEXT NOT NULL,
        charge_amount REAL NOT NULL,
        months_count INTEGER NOT NULL,
        duration_days INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        status_code INTEGER DEFAULT 0,
        payment_method TEXT,
        confirmation_code TEXT,
        redirect_url TEXT,
        applied_at TEXT,
        raw_status_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_pesapal_tx_email ON pesapal_transactions(user_email, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_pesapal_tx_tracking ON pesapal_transactions(order_tracking_id)`),
  ];

  if (executeD1Batch) {
    await executeD1Batch(db, statements, 10);
  } else {
    for (const stmt of statements) {
      await stmt.run();
    }
  }
  await db
    .prepare(`ALTER TABLE pesapal_transactions ADD COLUMN expires_at TEXT`)
    .run()
    .catch(() => {});
}

const MAX_REAL_EXPIRY_MS = Date.UTC(2050, 0, 1);

function isRealSubscriptionExpiryMs(ms: number): boolean {
  return Number.isFinite(ms) && ms > 0 && ms < MAX_REAL_EXPIRY_MS;
}

function addMonthsIso(baseMs: number, monthsCount: number, fallbackDays: number): string {
  const dt = new Date(baseMs);
  if (Number.isNaN(dt.getTime())) {
    return new Date(Date.now() + fallbackDays * 24 * 60 * 60 * 1000).toISOString();
  }
  const origDay = dt.getUTCDate();
  dt.setUTCMonth(dt.getUTCMonth() + monthsCount);
  if (dt.getUTCDate() !== origDay) {
    dt.setUTCDate(0);
  }
  return dt.toISOString();
}

async function applyVerifiedPesapalTransactionToUser(params: {
  db: any;
  txRow: any;
  statusPayload: any;
  orderTrackingId: string;
  computeUserTrialState: (row: any, nowMs?: number) => any;
  invalidateCachePattern: (pattern: string) => void;
}): Promise<{
  appliedNow: boolean;
  isCompleted: boolean;
  isFailed: boolean;
  statusDescription: string;
  subscription?: any;
  trialInfo?: any;
}> {
  const {
    db,
    txRow,
    statusPayload,
    orderTrackingId,
    computeUserTrialState,
    invalidateCachePattern,
  } = params;

  const statusCode = Number(statusPayload?.status_code ?? statusPayload?.statusCode ?? -1);
  const statusDesc = String(
    statusPayload?.payment_status_description ||
      statusPayload?.status ||
      ''
  ).trim();
  const normalizedDesc = statusDesc.toUpperCase();
  const isCompleted = statusCode === 1 || normalizedDesc === 'COMPLETED';
  const isFailed = statusCode === 2 || statusCode === 3 || normalizedDesc === 'FAILED' || normalizedDesc === 'REVERSED' || normalizedDesc === 'INVALID';
  const nowIso = new Date().toISOString();

  if (!isCompleted) {
    const nextTxStatus = isFailed ? (normalizedDesc || 'FAILED') : (normalizedDesc || 'PENDING');
    await db
      .prepare(`
        UPDATE pesapal_transactions
        SET order_tracking_id = COALESCE(NULLIF(?, ''), order_tracking_id),
            status = CASE WHEN applied_at IS NOT NULL THEN 'COMPLETED' ELSE ? END,
            status_code = ?,
            payment_method = COALESCE(?, payment_method),
            raw_status_json = ?,
            updated_at = ?
        WHERE merchant_reference = ?
      `)
      .bind(
        orderTrackingId,
        nextTxStatus,
        Number.isFinite(statusCode) ? statusCode : 0,
        statusPayload?.payment_method ? String(statusPayload.payment_method) : null,
        JSON.stringify(statusPayload).slice(0, 4000),
        nowIso,
        txRow.merchant_reference
      )
      .run();

    return {
      appliedNow: false,
      isCompleted: false,
      isFailed,
      statusDescription: statusDesc || nextTxStatus,
    };
  }

  // Verify currency and amount paid match expected server-calculated checkout
  const expectedCurrency = String(txRow.charge_currency || 'USD').toUpperCase();
  const paidCurrency = String(statusPayload?.currency || expectedCurrency).toUpperCase();
  const expectedAmount = Number(txRow.charge_amount || 0);
  const paidAmount = Number(statusPayload?.amount ?? expectedAmount);

  if (paidCurrency !== expectedCurrency || !Number.isFinite(paidAmount) || paidAmount < expectedAmount * 0.98) {
    await db
      .prepare(`
        UPDATE pesapal_transactions
        SET status = 'AMOUNT_MISMATCH',
            status_code = ?,
            raw_status_json = ?,
            updated_at = ?
        WHERE merchant_reference = ? AND applied_at IS NULL
      `)
      .bind(
        statusCode,
        JSON.stringify(statusPayload).slice(0, 4000),
        nowIso,
        txRow.merchant_reference
      )
      .run();
    throw new Error('Payment amount or currency mismatch detected during verification.');
  }

  // Atomically claim application of this transaction so duplicate IPN/callback calls never double-extend
  const claimRes = await db
    .prepare(`
      UPDATE pesapal_transactions
      SET order_tracking_id = COALESCE(NULLIF(?, ''), order_tracking_id),
          status = 'COMPLETED',
          status_code = ?,
          payment_method = COALESCE(?, payment_method),
          confirmation_code = COALESCE(?, confirmation_code),
          applied_at = ?,
          raw_status_json = ?,
          updated_at = ?
      WHERE merchant_reference = ? AND applied_at IS NULL
    `)
    .bind(
      orderTrackingId,
      statusCode,
      statusPayload?.payment_method ? String(statusPayload.payment_method) : null,
      statusPayload?.confirmation_code ? String(statusPayload.confirmation_code) : null,
      nowIso,
      JSON.stringify(statusPayload).slice(0, 4000),
      nowIso,
      txRow.merchant_reference
    )
    .run();

  const appliedNow = Number(claimRes?.meta?.changes ?? 0) > 0 || !txRow.applied_at;

  const userEmail = String(txRow.user_email || '').toLowerCase().trim();
  const existingUser: any = await db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
    .bind(userEmail, userEmail)
    .first()
    .catch(() => null);

  const nowMs = Date.now();
  const txBaseMs = txRow.applied_at
    ? Date.parse(String(txRow.applied_at))
    : txRow.created_at
    ? Date.parse(String(txRow.created_at))
    : nowMs;
  const storedTxExpMs = txRow.expires_at ? Date.parse(String(txRow.expires_at)) : NaN;
  const existingExpMs = existingUser?.subscription_expires_at
    ? Date.parse(String(existingUser.subscription_expires_at))
    : NaN;

  const isSameTierRenewal =
    String(existingUser?.subscription_status || '').toLowerCase() === 'active' &&
    String(existingUser?.subscription_tier || '').toLowerCase() === String(txRow.tier_id).toLowerCase() &&
    isRealSubscriptionExpiryMs(existingExpMs) &&
    existingExpMs > nowMs;

  const anchorMs = isSameTierRenewal ? existingExpMs : nowMs;
  let nextExpiresAt = isRealSubscriptionExpiryMs(storedTxExpMs)
    ? new Date(storedTxExpMs).toISOString()
    : addMonthsIso(
        appliedNow ? anchorMs : Number.isFinite(txBaseMs) ? txBaseMs : nowMs,
        Number(txRow.months_count) || 1,
        Number(txRow.duration_days) || 31
      );

  if (appliedNow) {
    await db
      .prepare(`UPDATE pesapal_transactions SET expires_at = ? WHERE merchant_reference = ?`)
      .bind(nextExpiresAt, txRow.merchant_reference)
      .run()
      .catch(() => {});

    if (existingUser) {
      await db
        .prepare(`
          UPDATE users
          SET trial_started_at = COALESCE(trial_started_at, ?),
              subscription_status = 'active',
              subscription_tier = ?,
              subscription_expires_at = ?,
              grace_purged_at = NULL,
              updated_at = ?
          WHERE id = ?
        `)
        .bind(nowIso, txRow.tier_id, nextExpiresAt, nowIso, existingUser.id)
        .run();
    } else {
      await db
        .prepare(`
          INSERT INTO users (id, email, name, provider, trial_started_at, subscription_status, subscription_tier, subscription_expires_at, grace_purged_at, created_at, updated_at, last_login)
          VALUES (?, ?, ?, 'google', ?, 'active', ?, ?, NULL, ?, ?, ?)
        `)
        .bind(
          userEmail,
          userEmail,
          userEmail.split('@')[0],
          nowIso,
          txRow.tier_id,
          nextExpiresAt,
          nowIso,
          nowIso,
          nowIso
        )
        .run();
    }

    invalidateCachePattern('qrCache:');
  } else {
    if (!isRealSubscriptionExpiryMs(storedTxExpMs)) {
      await db
        .prepare(`UPDATE pesapal_transactions SET expires_at = ? WHERE merchant_reference = ?`)
        .bind(nextExpiresAt, txRow.merchant_reference)
        .run()
        .catch(() => {});
    }
    if (existingUser && (!isRealSubscriptionExpiryMs(existingExpMs) || existingExpMs < Date.parse(nextExpiresAt))) {
      await db
        .prepare(`
          UPDATE users
          SET subscription_status = 'active',
              subscription_tier = ?,
              subscription_expires_at = ?,
              updated_at = ?
          WHERE id = ?
        `)
        .bind(txRow.tier_id, nextExpiresAt, nowIso, existingUser.id)
        .run()
        .catch(() => {});
      invalidateCachePattern('qrCache:');
    }
  }

  const refreshedUser: any = await db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
    .bind(userEmail, userEmail)
    .first()
    .catch(() => ({
      id: userEmail,
      email: userEmail,
      trial_started_at: existingUser?.trial_started_at || nowIso,
      subscription_status: 'active',
      subscription_tier: txRow.tier_id,
      subscription_expires_at: nextExpiresAt,
      grace_purged_at: null,
    }));

  const trialInfo = computeUserTrialState(refreshedUser, Date.now());
  const refreshedExpMs = refreshedUser?.subscription_expires_at
    ? Date.parse(String(refreshedUser.subscription_expires_at))
    : NaN;
  const finalExpiresAt = isRealSubscriptionExpiryMs(refreshedExpMs)
    ? new Date(refreshedExpMs).toISOString()
    : nextExpiresAt;
  const startedAtIso = String(txRow.applied_at || txRow.created_at || nowIso);

  const subscription = {
    tierId: txRow.tier_id,
    planId: txRow.plan_id,
    planName: txRow.plan_name,
    status: 'active',
    price: Number(txRow.charge_amount || txRow.usd_amount || 0),
    formattedPrice: `${txRow.charge_currency} ${Number(txRow.charge_amount || 0).toLocaleString()}`,
    startDate: startedAtIso,
    expiresAt: finalExpiresAt,
    paymentMethod: statusPayload?.payment_method ? `pesapal:${String(statusPayload.payment_method)}` : 'pesapal',
    orderId: orderTrackingId || txRow.order_tracking_id || txRow.merchant_reference,
    purchaseToken: txRow.merchant_reference,
    isGooglePlay: false,
    autoRenewing: false,
    acknowledged: true,
  };

  return {
    appliedNow,
    isCompleted: true,
    isFailed: false,
    statusDescription: statusDesc || 'COMPLETED',
    subscription,
    trialInfo,
  };
}

export interface PesapalRouteContext {
  request: Request;
  url: URL;
  env: PesapalEnv;
  db: any;
  ctx?: any;
  corsHeaders: Record<string, string>;
  executeD1Batch?: (db: any, statements: any[], chunkSize?: number) => Promise<void>;
  resolveAuthenticatedSession: (request: Request, db: any, ctx?: any) => Promise<any>;
  computeUserTrialState: (row: any, nowMs?: number) => any;
  invalidateCachePattern: (pattern: string) => void;
}

export async function handlePesapalRoutes(params: PesapalRouteContext): Promise<Response | null> {
  const {
    request,
    url,
    env,
    db,
    ctx,
    corsHeaders,
    executeD1Batch,
    resolveAuthenticatedSession,
    computeUserTrialState,
    invalidateCachePattern,
  } = params;

  const jsonResponse = (body: unknown, status = 200, extraHeaders?: Record<string, string>) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        ...(extraHeaders || {}),
      },
    });

  // 1. Public Pesapal IPN Listener (GET or POST) -> /api/pesapal/ipn
  if ((url.pathname === '/api/pesapal/ipn' || url.pathname === '/api/pesapal/ipn/') && (request.method === 'GET' || request.method === 'POST')) {
    let bodyJson: any = {};
    if (request.method === 'POST') {
      bodyJson = await request.json().catch(() => ({}));
    }

    const orderTrackingId = cleanSecret(
      url.searchParams.get('OrderTrackingId') ||
        url.searchParams.get('orderTrackingId') ||
        bodyJson?.OrderTrackingId ||
        bodyJson?.orderTrackingId
    );
    const merchantReference = cleanSecret(
      url.searchParams.get('OrderMerchantReference') ||
        url.searchParams.get('orderMerchantReference') ||
        bodyJson?.OrderMerchantReference ||
        bodyJson?.orderMerchantReference
    );
    const notificationType = cleanSecret(
      url.searchParams.get('OrderNotificationType') ||
        url.searchParams.get('orderNotificationType') ||
        bodyJson?.OrderNotificationType ||
        bodyJson?.orderNotificationType
    ) || 'IPNCHANGE';

    if (!db) {
      return jsonResponse(
        {
          orderNotificationType: notificationType,
          orderTrackingId,
          orderMerchantReference: merchantReference,
          status: 500,
        },
        503
      );
    }

    await ensurePesapalD1Tables(db, executeD1Batch);

    if (!orderTrackingId) {
      return jsonResponse(
        {
          orderNotificationType: notificationType,
          orderTrackingId: '',
          orderMerchantReference: merchantReference,
          status: 200,
        },
        200
      );
    }

    try {
      const { token, apiBase } = await requestPesapalToken(env);
      const txStatus = await getPesapalTransactionStatus(apiBase, token, orderTrackingId);
      const resolvedMerchantRef = cleanSecret(txStatus?.merchant_reference) || merchantReference;

      const txRow: any = await db
        .prepare(
          `SELECT * FROM pesapal_transactions
           WHERE order_tracking_id = ? OR merchant_reference = ?
           LIMIT 1`
        )
        .bind(orderTrackingId, resolvedMerchantRef)
        .first()
        .catch(() => null);

      if (txRow) {
        await applyVerifiedPesapalTransactionToUser({
          db,
          txRow,
          statusPayload: txStatus,
          orderTrackingId,
          computeUserTrialState,
          invalidateCachePattern,
        });
      }

      return jsonResponse(
        {
          orderNotificationType: notificationType,
          orderTrackingId,
          orderMerchantReference: resolvedMerchantRef || merchantReference,
          status: 200,
        },
        200
      );
    } catch {
      return jsonResponse(
        {
          orderNotificationType: notificationType,
          orderTrackingId,
          orderMerchantReference: merchantReference,
          status: 500,
        },
        500
      );
    }
  }

  // 2. Create Pesapal Checkout Order -> POST /api/pesapal/create-order
  if (url.pathname === '/api/pesapal/create-order' && request.method === 'POST') {
    if (!db) {
      return jsonResponse({ ok: false, error: 'Database not bound on server.' }, 503);
    }
    await ensurePesapalD1Tables(db, executeD1Batch);

    const session = await resolveAuthenticatedSession(request, db, ctx);
    if (!session) {
      return jsonResponse(
        { ok: false, authRequired: true, error: 'Please sign in to your Briivu account before subscribing.' },
        401
      );
    }
    if (session.isWorkerSession) {
      return jsonResponse(
        { ok: false, error: 'Only the business owner account can purchase or manage a subscription.' },
        403
      );
    }

    const body: any = await request.json().catch(() => ({}));
    const planConfig = resolvePlanConfig(body?.tierId, body?.planId);
    if (!planConfig) {
      return jsonResponse({ ok: false, error: 'Invalid subscription tier or billing cycle selected.' }, 400);
    }

    const requestedCurrency = String(body?.currency || 'USD').toUpperCase().trim();
    const chargeCurrency = PESAPAL_SUPPORTED_CURRENCIES.has(requestedCurrency) ? requestedCurrency : 'USD';

    try {
      const fxRate = await fetchLiveUsdRate(chargeCurrency);
      const chargeAmount = roundChargeAmount(planConfig.usdPrice * fxRate, chargeCurrency);

      const { token, apiBase } = await requestPesapalToken(env);
      const appOrigin = resolvePublicAppOrigin(url, env);
      const ipnUrl = `${appOrigin}/api/pesapal/ipn`;
      const notificationId = await resolveNotificationId(env, apiBase, token, ipnUrl);

      const merchantReference = `BRIVU-${planConfig.tierId.toUpperCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const callbackUrl = `${appOrigin}/?pesapal_return=1`;
      const cancellationUrl = `${appOrigin}/?pesapal_cancelled=1`;

      const userRow: any = await db
        .prepare('SELECT name, email FROM users WHERE LOWER(email) = ? OR id = ? LIMIT 1')
        .bind(session.userEmail, session.userEmail)
        .first()
        .catch(() => null);

      const rawName = String(userRow?.name || session.userEmail.split('@')[0] || 'Briivu User').trim();
      const nameParts = rawName.split(/\s+/).filter(Boolean);
      const firstName = nameParts[0] || 'Briivu';
      const lastName = nameParts.slice(1).join(' ') || 'Subscriber';

      const submitRes = await fetch(`${apiBase}/api/Transactions/SubmitOrderRequest`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: merchantReference,
          currency: chargeCurrency,
          amount: chargeAmount,
          description: planConfig.description,
          callback_url: callbackUrl,
          cancellation_url: cancellationUrl,
          notification_id: notificationId,
          billing_address: {
            email_address: session.userEmail,
            first_name: firstName,
            last_name: lastName,
          },
        }),
      });

      const submitJson: any = await submitRes.json().catch(() => null);
      const orderTrackingId = cleanSecret(submitJson?.order_tracking_id);
      const redirectUrl = cleanSecret(submitJson?.redirect_url);

      if (!submitRes.ok || !orderTrackingId || !redirectUrl || submitJson?.error) {
        const msg =
          submitJson?.error?.message ||
          submitJson?.message ||
          `Pesapal rejected the payment request (HTTP ${submitRes.status}).`;
        return jsonResponse({ ok: false, error: msg }, 502);
      }

      if (!isAllowedPesapalRedirectUrl(redirectUrl)) {
        return jsonResponse(
          { ok: false, error: 'Received an unexpected checkout URL from payment provider.' },
          502
        );
      }

      const nowIso = new Date().toISOString();
      await db
        .prepare(`
          INSERT INTO pesapal_transactions (
            merchant_reference, order_tracking_id, user_email, tier_id, plan_id, plan_name,
            usd_amount, charge_currency, charge_amount, months_count, duration_days,
            status, status_code, redirect_url, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?, ?)
        `)
        .bind(
          merchantReference,
          orderTrackingId,
          session.userEmail,
          planConfig.tierId,
          planConfig.planId,
          planConfig.planName,
          planConfig.usdPrice,
          chargeCurrency,
          chargeAmount,
          planConfig.monthsCount,
          planConfig.durationDays,
          redirectUrl,
          nowIso,
          nowIso
        )
        .run();

      return jsonResponse({
        ok: true,
        orderTrackingId,
        merchantReference,
        redirectUrl,
        currency: chargeCurrency,
        amount: chargeAmount,
        tierId: planConfig.tierId,
        planId: planConfig.planId,
        planName: planConfig.planName,
      });
    } catch (err: any) {
      return jsonResponse(
        { ok: false, error: String(err?.message || 'Unable to start Pesapal checkout.') },
        500
      );
    }
  }

  // 3. Verify Pesapal Order Status (called on return or Restore/Verify button) -> POST /api/pesapal/verify-order
  if (url.pathname === '/api/pesapal/verify-order' && request.method === 'POST') {
    if (!db) {
      return jsonResponse({ ok: false, error: 'Database not bound on server.' }, 503);
    }
    await ensurePesapalD1Tables(db, executeD1Batch);

    const session = await resolveAuthenticatedSession(request, db, ctx);
    if (!session) {
      return jsonResponse(
        { ok: false, authRequired: true, error: 'Please sign in to verify your Pesapal subscription.' },
        401
      );
    }

    const ownerEmail =
      (session.isWorkerSession || session.isAssignedAdmin) && session.businessOwnerEmail
        ? String(session.businessOwnerEmail).toLowerCase().trim()
        : session.userEmail;

    const body: any = await request.json().catch(() => ({}));
    const orderTrackingId = cleanSecret(
      body?.orderTrackingId || body?.OrderTrackingId || body?.order_tracking_id
    );
    const merchantReference = cleanSecret(
      body?.merchantReference || body?.OrderMerchantReference || body?.order_merchant_reference
    );

    let txRow: any = null;
    if (orderTrackingId || merchantReference) {
      txRow = await db
        .prepare(
          `SELECT * FROM pesapal_transactions
           WHERE LOWER(user_email) = ?
             AND ((? != '' AND order_tracking_id = ?) OR (? != '' AND merchant_reference = ?))
           ORDER BY created_at DESC
           LIMIT 1`
        )
        .bind(ownerEmail, orderTrackingId, orderTrackingId, merchantReference, merchantReference)
        .first()
        .catch(() => null);
    } else {
      txRow = await db
        .prepare(
          `SELECT * FROM pesapal_transactions
           WHERE LOWER(user_email) = ? AND order_tracking_id IS NOT NULL
           ORDER BY created_at DESC
           LIMIT 1`
        )
        .bind(ownerEmail)
        .first()
        .catch(() => null);
    }

    if (!txRow) {
      return jsonResponse({
        ok: true,
        verified: false,
        status: 'NOT_FOUND',
        message: 'No Pesapal subscription checkout was found for this account yet.',
      });
    }

    const trackingId = cleanSecret(txRow.order_tracking_id) || orderTrackingId;
    if (!trackingId) {
      return jsonResponse({
        ok: true,
        verified: false,
        status: 'PENDING',
        message: 'Checkout was not completed yet.',
      });
    }

    try {
      const { token, apiBase } = await requestPesapalToken(env);
      const txStatus = await getPesapalTransactionStatus(apiBase, token, trackingId);
      const verification = await applyVerifiedPesapalTransactionToUser({
        db,
        txRow,
        statusPayload: txStatus,
        orderTrackingId: trackingId,
        computeUserTrialState,
        invalidateCachePattern,
      });

      return jsonResponse({
        ok: true,
        verified: verification.isCompleted,
        failed: verification.isFailed,
        status: verification.statusDescription,
        subscription: verification.subscription || null,
        trialInfo: verification.trialInfo || null,
        message: verification.isCompleted
          ? `Subscription activated via Pesapal (${txRow.plan_name}).`
          : verification.isFailed
          ? `Payment status: ${verification.statusDescription}. No charge was applied.`
          : `Payment is currently ${verification.statusDescription || 'pending'}. Please check again once Pesapal confirms.`,
      });
    } catch (err: any) {
      return jsonResponse(
        { ok: false, verified: false, error: String(err?.message || 'Unable to verify Pesapal payment right now.') },
        500
      );
    }
  }

  return null;
}
