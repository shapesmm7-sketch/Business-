import {
  EfrisAccountConfig,
  EfrisEnvironment,
  EfrisProductMapping,
  SocialAccountAnalytics,
  SocialAccountConnection,
  SocialPlatformId,
  SocialPostStatus,
  SocialScheduledPost,
} from '../types';

export interface IntegrationsEnv {
  APP_URL?: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  TIKTOK_CLIENT_KEY?: string;
  TIKTOK_CLIENT_SECRET?: string;
}

const VALID_SOCIAL_PLATFORMS = new Set<SocialPlatformId>([
  'whatsapp',
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'telegram',
  'threads',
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
    accountId?: string;
    handle?: string;
    displayName?: string;
    chatId?: string;
    phoneNumberId?: string;
  }
): Promise<{
  ok: boolean;
  displayName: string;
  accountHandle: string;
  accountId: string;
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
  } catch (err: any) {
    return { ok: false, error: String(err?.message || `Failed to publish to ${params.platform}.`), at };
  }

  return { ok: false, error: 'Unsupported platform.', at };
}

export async function runScheduledSocialPostsSweep(db: any): Promise<number> {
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
        const res = await dispatchSocialPlatformPost({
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
    url.pathname === '/auth/social/callback' || url.pathname === '/auth/social/callback/';
  const isApiIntegrations = url.pathname.startsWith('/api/integrations/');
  if (!isOAuthCallback && !isApiIntegrations) return null;

  if (db) {
    await ensureIntegrationsD1Tables(db, executeD1Batch);
  }

  // 1. OAuth Popup Callback (/auth/social/callback)
  if (isOAuthCallback && request.method === 'GET') {
    const code = url.searchParams.get('code') || '';
    const state = url.searchParams.get('state') || '';
    const oauthErr = url.searchParams.get('error_description') || url.searchParams.get('error') || '';

    const renderCallbackHtml = (payload: Record<string, unknown>, message: string) => {
      const safeJson = JSON.stringify(payload)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026');
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Briivu Authorization</title></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;"><div style="text-align:center;padding:24px;max-width:380px;"><h2 style="margin:0 0 8px;font-size:18px;">${escapeHtml(
        message
      )}</h2><p style="margin:0;font-size:13px;color:#475569;">You can close this window now.</p></div><script>(function(){try{if(window.opener){window.opener.postMessage(${safeJson},window.location.origin);}}catch(e){}setTimeout(function(){window.close();},450);})();</script></body></html>`;
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    };

    if (oauthErr) {
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: oauthErr },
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

    if (!stateRow || Number(stateRow.expires_at) < Date.now()) {
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: 'OAuth state expired. Please try again.' },
        'Session expired'
      );
    }
    const expectedNonceHash = await sha256Hex(cookieNonce);
    if (!cookieNonce || expectedNonceHash !== stateRow.nonce_hash) {
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: 'OAuth CSRF validation failed.' },
        'Security validation failed'
      );
    }

    const provider = String(stateRow.provider) as SocialPlatformId;
    const redirectUri = String(stateRow.redirect_uri);
    let accessToken = '';
    let refreshToken = '';

    try {
      if (provider === 'facebook' || provider === 'instagram' || provider === 'whatsapp') {
        const clientId = String(env.META_APP_ID || '').trim();
        const clientSecret = String(env.META_APP_SECRET || '').trim();
        const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
        tokenUrl.searchParams.set('client_id', clientId);
        tokenUrl.searchParams.set('client_secret', clientSecret);
        tokenUrl.searchParams.set('redirect_uri', redirectUri);
        tokenUrl.searchParams.set('code', code);
        const tokenRes = await fetch(tokenUrl.toString());
        const tokenJson: any = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
          throw new Error(tokenJson?.error?.message || 'Meta OAuth token exchange failed.');
        }
        accessToken = tokenJson.access_token;
      } else if (provider === 'threads') {
        const clientId = String(env.META_APP_ID || '').trim();
        const clientSecret = String(env.META_APP_SECRET || '').trim();
        const form = new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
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
          throw new Error(tokenJson?.error_description || 'TikTok OAuth exchange failed.');
        }
        accessToken = tokenJson.access_token;
        refreshToken = tokenJson.refresh_token || '';
      } else if (provider === 'youtube') {
        const clientId = String(env.GOOGLE_WEB_CLIENT_ID || '').trim();
        const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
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
      }

      const verified = await verifyAndExtractSocialProfile(provider, { accessToken });
      const nowIso = new Date().toISOString();
      const rowId = `int_${stateRow.user_email}_${provider}`;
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
          JSON.stringify({ authMethod: 'oauth' }),
          JSON.stringify({ accessToken, refreshToken }),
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
        `${provider.toUpperCase()} connected to Briivu`
      );
    } catch (err: any) {
      return renderCallbackHtml(
        { type: 'OAUTH_AUTH_ERROR', error: String(err?.message || 'OAuth exchange failed') },
        'Could not complete connection'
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
          pageOrChannelId: cfg.chatId || cfg.phoneNumberId || row.account_id || undefined,
          hasSecret: Boolean(sec.accessToken),
          secretHint: maskSecret(sec.accessToken),
          connectedAt: row.updated_at,
          lastAnalyticsSyncAt: row.last_synced_at || undefined,
          analytics: safeJsonParse<SocialAccountAnalytics | undefined>(row.analytics_json, undefined),
        });
      }
    }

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

    return jsonResponse(
      { ok: true, efrisConfig, efrisMappings, socialConnections, socialPosts },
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
    if (!VALID_SOCIAL_PLATFORMS.has(platform) || platform === 'telegram') {
      return jsonResponse({ ok: false, error: 'OAuth is not applicable for this platform.' }, 400, corsHeaders);
    }

    const baseAppUrl = String(env.APP_URL || url.origin).replace(/\/+$/, '');
    const redirectUri = `${baseAppUrl}/auth/social/callback`;
    const state = generateSecureToken(24);
    const nonce = generateSecureToken(24);
    const nonceHash = await sha256Hex(nonce);

    let authUrl = '';
    if (platform === 'facebook' || platform === 'instagram' || platform === 'whatsapp') {
      const clientId = String(env.META_APP_ID || '').trim();
      if (!clientId) {
        return jsonResponse(
          { ok: false, error: 'META_APP_ID is not configured on the server. Use Direct Token connect or add META_APP_ID.' },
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
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', scopes);
      u.searchParams.set('response_type', 'code');
      authUrl = u.toString();
    } else if (platform === 'threads') {
      const clientId = String(env.META_APP_ID || '').trim();
      if (!clientId) {
        return jsonResponse(
          { ok: false, error: 'META_APP_ID is not configured on the server. Use Direct Token connect or add META_APP_ID.' },
          400,
          corsHeaders
        );
      }
      const u = new URL('https://threads.net/oauth/authorize');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', 'threads_basic,threads_content_publish,threads_manage_insights');
      u.searchParams.set('response_type', 'code');
      authUrl = u.toString();
    } else if (platform === 'tiktok') {
      const clientKey = String(env.TIKTOK_CLIENT_KEY || '').trim();
      if (!clientKey) {
        return jsonResponse(
          { ok: false, error: 'TIKTOK_CLIENT_KEY is not configured on the server. Use Direct Token connect or add TIKTOK_CLIENT_KEY.' },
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
      authUrl = u.toString();
    } else if (platform === 'youtube') {
      const clientId = String(env.GOOGLE_WEB_CLIENT_ID || '').trim();
      if (!clientId) {
        return jsonResponse({ ok: false, error: 'GOOGLE_WEB_CLIENT_ID is not configured on the server.' }, 400, corsHeaders);
      }
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      u.searchParams.set('client_id', clientId);
      u.searchParams.set('redirect_uri', redirectUri);
      u.searchParams.set('state', state);
      u.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload');
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('access_type', 'offline');
      u.searchParams.set('prompt', 'consent');
      authUrl = u.toString();
    }

    const nowMs = Date.now();
    await db
      .prepare(
        `INSERT INTO oauth_pending_states (state, nonce_hash, user_email, provider, redirect_uri, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(state, nonceHash, userEmail, platform, redirectUri, nowMs, nowMs + 10 * 60 * 1000)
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

  // 8. POST /api/integrations/social/connect
  if (url.pathname === '/api/integrations/social/connect' && request.method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const platform = String(body.platform || '').trim() as SocialPlatformId;
    if (!VALID_SOCIAL_PLATFORMS.has(platform)) {
      return jsonResponse({ ok: false, error: 'Unsupported social platform.' }, 400, corsHeaders);
    }
    const accessToken = String(body.accessToken || '').trim();
    if (!accessToken) {
      return jsonResponse({ ok: false, error: 'Access token / Bot token is required.' }, 400, corsHeaders);
    }

    const verified = await verifyAndExtractSocialProfile(platform, {
      accessToken,
      accountId: body.accountId,
      handle: body.handle,
      displayName: body.displayName,
      chatId: body.chatId,
      phoneNumberId: body.phoneNumberId,
    });
    if (!verified.ok) {
      return jsonResponse({ ok: false, error: verified.error || 'Verification failed.' }, 400, corsHeaders);
    }

    const nowIso = new Date().toISOString();
    const cfg = {
      authMethod: 'token',
      chatId: body.chatId ? String(body.chatId).trim() : undefined,
      phoneNumberId: body.phoneNumberId ? String(body.phoneNumberId).trim() : undefined,
      defaultRecipient: body.defaultRecipient ? String(body.defaultRecipient).trim() : undefined,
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
        JSON.stringify({ accessToken }),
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
      pageOrChannelId: cfg.chatId || cfg.phoneNumberId || verified.accountId,
      hasSecret: true,
      secretHint: maskSecret(accessToken),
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
      const sec = safeJsonParse<Record<string, any>>(conn.secret_json, {});
      const res = await dispatchSocialPlatformPost({
        platform,
        accountId: conn.account_id || '',
        config: cfg,
        secret: sec,
        content,
        mediaUrl: body.mediaUrl || undefined,
      });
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
      const sec = safeJsonParse<Record<string, any>>(row.secret_json, {});
      const live = sec.accessToken
        ? await verifyAndExtractSocialProfile(platform, {
            accessToken: sec.accessToken,
            accountId: row.account_id,
            handle: row.account_handle,
            displayName: row.display_name,
            chatId: cfg.chatId,
            phoneNumberId: cfg.phoneNumberId,
          })
        : null;

      const prevAnalytics = safeJsonParse<SocialAccountAnalytics>(row.analytics_json, {
        followers: 0,
        reach: 0,
        impressions: 0,
        engagements: 0,
        clicks: 0,
        postsPublished: 0,
      });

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

  return jsonResponse({ ok: false, error: 'Integration endpoint not found.' }, 404, corsHeaders);
}
