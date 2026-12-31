import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { App as CapApp } from '@capacitor/app';
import {
  BlueskyFeedPost,
  EfrisAccountConfig,
  EfrisCommodityCategory,
  EfrisDictionaryData,
  EfrisFiscalLog,
  EfrisInvoiceItemInput,
  EfrisInvoiceRecord,
  EfrisPayWayOption,
  EfrisProductMapping,
  EfrisTaxCategory,
  EfrisTinLookupResult,
  EfrisUnitOption,
  GoogleIntegrationConnection,
  GoogleIntegrationId,
  InventoryProduct,
  InventorySale,
  SocialAccountAnalytics,
  SocialAccountConnection,
  SocialConfiguredProviders,
  SocialPlatformId,
  SocialScheduledPost,
  TikTokCreatorInfo,
  TikTokPostOptions,
  TikTokPublishStatus,
  VatSettings,
} from '../types';
import { StorageService } from './storage';
import { BrivuAuthService } from './brivuAuthService';
import {
  URA_CUSTOMS_PACKAGE_UNITS,
  URA_CUSTOMS_PACKAGE_UNIT_CODES,
  URA_CUSTOMS_SUPPLEMENTARY_UNITS,
  URA_CUSTOMS_SUPPLEMENTARY_UNIT_CODES,
  URA_CUSTOMS_UNITS,
  URA_CUSTOMS_UNIT_CODES,
  URA_DELIVERY_TERMS,
  getCustomsUnitCategory,
  getCustomsUnitName,
  type UraCustomsUnit,
  type UraCustomsUnitCategory,
  type UraDeliveryTerm,
} from '../data/uraCustomsUnits';

export interface UgandaVatLedgerSummary {
  periodLabel: string;
  currency: string;
  taxableSalesAmount: number;
  zeroRatedSalesAmount: number;
  exemptSalesAmount: number;
  outputVatAmount: number;
  taxablePurchasesAmount: number;
  inputVatAmount: number;
  netVatPayable: number;
  receiptCount: number;
  salesCount: number;
  purchaseCount: number;
}

export {
  URA_CUSTOMS_PACKAGE_UNITS,
  URA_CUSTOMS_PACKAGE_UNIT_CODES,
  URA_CUSTOMS_SUPPLEMENTARY_UNITS,
  URA_CUSTOMS_SUPPLEMENTARY_UNIT_CODES,
  URA_CUSTOMS_UNITS,
  URA_CUSTOMS_UNIT_CODES,
  URA_DELIVERY_TERMS,
  getCustomsUnitCategory,
  getCustomsUnitName,
};
export type { UraCustomsUnit, UraCustomsUnitCategory, UraDeliveryTerm };

export const EFRIS_SANDBOX_URL = 'https://efristest.ura.go.ug/efrisws/ws/taapp/getInformation';
export const EFRIS_PRODUCTION_URL = 'https://efrisws.ura.go.ug/ws/taapp/getInformation';
export const EFRIS_DEFAULT_QR_PREFIX = 'https://efris.ura.go.ug/site_mobile/#/invoiceValidation';
export const URA_CATALOG_EXPECTED_COUNT = 144375;

interface IndexedUraCatalogRow {
  code: string;
  name: string;
  nameLower: string;
  isService: boolean;
  segIdx: number;
  famIdx: number;
}

export interface UraGoodsCatalogIndex {
  total: number;
  segments: string[];
  families: string[];
  rows: IndexedUraCatalogRow[];
}

let catalogPromise: Promise<UraGoodsCatalogIndex> | null = null;
let catalogCache: UraGoodsCatalogIndex | null = null;

/**
 * Loads and caches the full official URA EFRIS Goods & Services catalog (144,375 UNSPSC codes)
 * from /data/ura-goods-services.tsv.gz using native browser DecompressionStream('gzip').
 */
export async function loadUraGoodsCatalog(): Promise<UraGoodsCatalogIndex> {
  if (catalogCache) return catalogCache;
  if (catalogPromise) return catalogPromise;

  catalogPromise = (async () => {
    try {
      const res = await fetch('/data/ura-goods-services.tsv.gz');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      let text: string;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const contentEncoding = (res.headers.get('content-encoding') || '').toLowerCase();
      if (contentEncoding.includes('gzip') || contentType.includes('tab-separated-values')) {
        // Server transparently decompressed the gzip stream
        text = await res.text();
      } else if (typeof DecompressionStream !== 'undefined' && res.body) {
        const ds = new DecompressionStream('gzip');
        const decompressedStream = res.body.pipeThrough(ds);
        text = await new Response(decompressedStream).text();
      } else {
        throw new Error('Browser does not support DecompressionStream');
      }

      const lines = text.split('\n');
      if (lines.length < 2) throw new Error('Catalog file is empty');
      const header = JSON.parse(lines[0]) as { segments?: string[]; families?: string[] };
      const segments = Array.isArray(header.segments) ? header.segments : [];
      const families = Array.isArray(header.families) ? header.families : [];

      const rows: IndexedUraCatalogRow[] = [];
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        const t1 = line.indexOf('\t');
        if (t1 < 1) continue;
        const t2 = line.indexOf('\t', t1 + 1);
        const t3 = line.indexOf('\t', t2 + 1);
        const t4 = line.indexOf('\t', t3 + 1);
        if (t2 < 0 || t3 < 0 || t4 < 0) continue;
        const code = line.slice(0, t1);
        const name = line.slice(t1 + 1, t2);
        const isService = line.charCodeAt(t2 + 1) === 49; // '1'
        const segIdx = Number(line.slice(t2 + 3, t4)) || 0;
        const famIdx = Number(line.slice(t4 + 1)) || 0;
        rows.push({ code, name, nameLower: name.toLowerCase(), isService, segIdx, famIdx });
      }

      const idx: UraGoodsCatalogIndex = { total: rows.length, segments, families, rows };
      catalogCache = idx;
      return idx;
    } catch (err) {
      catalogPromise = null;
      throw err;
    }
  })();

  return catalogPromise;
}

export function searchUraGoodsCatalogSync(
  idx: UraGoodsCatalogIndex,
  query: string,
  options?: { type?: 'all' | 'goods' | 'service'; segment?: string; limit?: number }
): { items: EfrisCommodityCategory[]; total: number } {
  const limit = Math.min(200, Math.max(10, options?.limit ?? 60));
  const type = options?.type || 'all';
  const segFilter = (options?.segment || '').trim();
  const segFilterIdx = segFilter ? idx.segments.indexOf(segFilter) : -1;
  const rawQ = String(query || '').trim().toLowerCase();
  const tokens = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];
  const isCodePrefix = tokens.length === 1 && /^\d+$/.test(tokens[0]);

  const items: EfrisCommodityCategory[] = [];
  let total = 0;

  for (let i = 0; i < idx.rows.length; i++) {
    const r = idx.rows[i];
    if (type === 'goods' && r.isService) continue;
    if (type === 'service' && !r.isService) continue;
    if (segFilter && segFilterIdx >= 0 && r.segIdx !== segFilterIdx) continue;

    if (tokens.length > 0) {
      if (isCodePrefix) {
        if (!r.code.startsWith(tokens[0])) continue;
      } else {
        let matched = true;
        for (let t = 0; t < tokens.length; t++) {
          const tok = tokens[t];
          if (!r.nameLower.includes(tok) && !r.code.includes(tok)) {
            matched = false;
            break;
          }
        }
        if (!matched) continue;
      }
    }

    total += 1;
    if (items.length < limit) {
      items.push({
        code: r.code,
        name: r.name,
        taxCategory: 'STANDARD',
        isLeafNode: true,
        isService: r.isService,
        enabled: true,
        segmentName: idx.segments[r.segIdx] || '',
        familyName: idx.families[r.famIdx] || '',
        source: 'ura_catalog',
      });
    }
  }

  return { items, total };
}

export const URA_MEASURE_UNITS: EfrisUnitOption[] = [
  { code: '101', label: '101 — Piece / Each (pcs)' },
  { code: '102', label: '102 — Kilogram (kg)' },
  { code: '103', label: '103 — Gram (g)' },
  { code: '104', label: '104 — Litre (L)' },
  { code: '105', label: '105 — Millilitre (ml)' },
  { code: '106', label: '106 — Box / Carton' },
  { code: '107', label: '107 — Pack / Packet' },
  { code: '108', label: '108 — Metre (m)' },
  { code: '109', label: '109 — Dozen' },
  { code: '110', label: '110 — Service / Unit' },
];

export const URA_PAY_WAYS: EfrisPayWayOption[] = [
  { code: '101', label: 'Credit' },
  { code: '102', label: 'Cash' },
  { code: '103', label: 'Cheque' },
  { code: '104', label: 'Demand draft' },
  { code: '105', label: 'Mobile money' },
  { code: '106', label: 'Visa / Master card' },
  { code: '107', label: 'EFT' },
  { code: '108', label: 'POS' },
  { code: '109', label: 'RTGS' },
  { code: '110', label: 'Swift transfer' },
];

export const UGA_EXCISE_DUTIES: Array<{ code: string; name: string; rateText: string }> = [
  { code: 'LED010100', name: 'Local Beer & Malt Beverages', rateText: '30% or UGX 650/L' },
  { code: 'LED020100', name: 'Soft Drinks / Carbonated', rateText: '12% or UGX 200/L' },
  { code: 'LED020200', name: 'Bottled Water', rateText: '10% or UGX 50/L' },
  { code: 'LED030100', name: 'Spirits & Distilled Liquors', rateText: '60% or UGX 2,000/L' },
  { code: 'LED040100', name: 'Wine', rateText: '20% or UGX 2,000/L' },
  { code: 'LED050100', name: 'Cigarettes & Tobacco', rateText: 'Specific per 1,000 sticks' },
  { code: 'LED060000', name: 'Telecom Airtime / Value-added', rateText: '12%' },
  { code: 'LED070100', name: 'Cement', rateText: 'UGX 500 per 50kg' },
  { code: 'LED080100', name: 'Sugar', rateText: 'UGX 100 per kg' },
];

export const UGA_COMMODITY_CODES: { code: string; name: string; label: string; isService: boolean }[] = [
  { code: '50202300', name: 'General Retail & Consumer Goods', label: '50202300 — General retail & drinks', isService: false },
  { code: '50202306', name: 'Soft Drinks & Bottled Water', label: '50202306 — Soft drinks & bottled water', isService: false },
  { code: '50192700', name: 'Groceries & Packaged Foods', label: '50192700 — Groceries & packaged foods', isService: false },
  { code: '50202200', name: 'Alcoholic Beverages & Beer', label: '50202200 — Alcoholic beverages & beer', isService: false },
  { code: '53101500', name: 'Clothing & Apparel', label: '53101500 — Clothing & apparel', isService: false },
  { code: '43211507', name: 'Electronics & IT Equipment', label: '43211507 — Electronics, phones & IT', isService: false },
  { code: '51101500', name: 'Pharmacy & Medical Supplies', label: '51101500 — Pharmacy & medical supplies', isService: false },
  { code: '53131600', name: 'Cosmetics & Personal Care', label: '53131600 — Cosmetics & personal care', isService: false },
  { code: '30111601', name: 'Cement & Building Materials', label: '30111601 — Cement & building materials', isService: false },
  { code: '90101501', name: 'Restaurant & Catering Meals', label: '90101501 — Restaurant & catering meals', isService: true },
  { code: '90111501', name: 'Hotel & Accommodation Services', label: '90111501 — Hotel & accommodation services', isService: true },
  { code: '80101500', name: 'Professional Services', label: '80101500 — Professional & consulting services', isService: true },
  { code: '78111800', name: 'Transport & Delivery Services', label: '78111800 — Transport & delivery services', isService: true },
  { code: '81111500', name: 'Software & IT Services', label: '81111500 — Software & IT services', isService: true },
];

function getWorkerBaseUrl(): string {
  const cfg = StorageService.getCloudflareConfig();
  let base = String(cfg?.workerUrl || 'https://briivu.com').trim().replace(/\/+$/, '');
  if (
    !base ||
    /localhost|127\.0\.0\.1|brivu\.shapesmm7\.workers\.dev|brivu\.shapesmm\.com/i.test(base)
  ) {
    base = 'https://briivu.com';
  }
  return base;
}

export function getActiveIntegrationBranchId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem('brivu_active_branch_id_v1');
    const parsed = raw ? JSON.parse(raw) : 'main';
    const branchId = typeof parsed === 'string' ? parsed.trim() : '';
    if (!branchId || branchId === 'main' || branchId === 'all') return '';
    return /^[a-zA-Z0-9_-]{1,64}$/.test(branchId) ? branchId : '';
  } catch {
    return '';
  }
}

export function getGoogleConnectionsCacheKey(): string {
  const branchId = getActiveIntegrationBranchId();
  return branchId
    ? `brivu_google_connections_cache_v1__branch_${branchId}`
    : 'brivu_google_connections_cache_v1';
}

function buildIntegrationsApiUrl(pathAndQuery: string): string {
  const base = getWorkerBaseUrl();
  const branchId = getActiveIntegrationBranchId();
  if (!branchId) return `${base}${pathAndQuery}`;
  const sep = pathAndQuery.includes('?') ? '&' : '?';
  return `${base}${pathAndQuery}${sep}branchId=${encodeURIComponent(branchId)}`;
}

async function launchAndAwaitOAuth(opts: {
  authUrl: string;
  windowName: string;
  expectedProvider: string;
  timeoutLabel: string;
  signal?: AbortSignal;
  preopenedPopup?: Window | null;
  isConnectedCheck: (startedAt: number) => Promise<boolean>;
}): Promise<{ ok: boolean; error?: string; cancelled?: boolean }> {
  const startedAt = Date.now();
  const isNative = Capacitor.isNativePlatform();
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  let popup: Window | null = opts.preopenedPopup || null;
  let browserFinishedHandle: { remove: () => Promise<void> } | null = null;
  let appStateHandle: { remove: () => Promise<void> } | null = null;

  return await new Promise((resolve) => {
    let settled = false;
    let checkInFlight = false;
    let closingCheckScheduled = false;
    let bc: BroadcastChannel | null = null;

    const allowedOrigins = new Set([
      window.location.origin,
      getWorkerBaseUrl(),
      'https://briivu.com',
      'https://www.briivu.com',
      'https://briivuapp.com',
      'https://www.briivuapp.com',
    ]);

    let statusPollTimer: ReturnType<typeof setInterval> | null = null;
    let closePollTimer: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      window.removeEventListener('message', onMsg);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (bc) {
        try {
          bc.close();
        } catch {}
        bc = null;
      }
      if (statusPollTimer) clearInterval(statusPollTimer);
      if (closePollTimer) clearInterval(closePollTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onAbort);
      }
      if (browserFinishedHandle) {
        void browserFinishedHandle.remove().catch(() => {});
        browserFinishedHandle = null;
      }
      if (appStateHandle) {
        void appStateHandle.remove().catch(() => {});
        appStateHandle = null;
      }
    };

    const closeOAuthSurface = () => {
      if (isNative) {
        void Browser.close().catch(() => {});
      }
      try {
        popup?.close();
      } catch {}
    };

    const finish = (result: { ok: boolean; error?: string; cancelled?: boolean }) => {
      if (settled) return;
      settled = true;
      clearOAuthReturnContext();
      cleanup();
      resolve(result);
    };

    const checkServerStatus = async (isClosingCheck: boolean) => {
      if (settled) return;
      if (isClosingCheck) {
        if (closingCheckScheduled) return;
        closingCheckScheduled = true;
        // Brief pause so /callback DB write completes before final check
        await new Promise((r) => setTimeout(r, 450));
        if (settled) return;
      }
      if (checkInFlight) {
        if (!isClosingCheck) return;
        await new Promise((r) => setTimeout(r, 500));
        if (settled) return;
      }
      checkInFlight = true;
      try {
        const connected = await opts.isConnectedCheck(startedAt);
        if (settled) return;
        if (connected) {
          closeOAuthSurface();
          finish({ ok: true });
          return;
        }
        if (isClosingCheck) {
          finish({
            ok: false,
            cancelled: true,
            error: 'Authorization window closed before completion.',
          });
        }
      } catch {
        if (isClosingCheck && !settled) {
          finish({
            ok: false,
            cancelled: true,
            error: 'Authorization window closed before completion.',
          });
        }
      } finally {
        checkInFlight = false;
      }
    };

    const handlePayload = async (d: any) => {
      if (!d || (d.type !== 'OAUTH_AUTH_SUCCESS' && d.type !== 'OAUTH_AUTH_ERROR')) return;
      if (d.provider && d.provider !== opts.expectedProvider) return;
      closeOAuthSurface();
      if (d.type === 'OAUTH_AUTH_SUCCESS') {
        await IntegrationsService.fetchIntegrationsStatus().catch(() => {});
        finish({ ok: true });
      } else {
        finish({ ok: false, error: String(d.error || 'Authorization failed.') });
      }
    };

    const onMsg = (event: MessageEvent) => {
      if (!allowedOrigins.has(event.origin)) return;
      void handlePayload(event.data);
    };

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkServerStatus(false);
      }
    };

    const onAbort = () => {
      closeOAuthSurface();
      finish({ ok: false, cancelled: true, error: 'Authorization cancelled.' });
    };

    if (opts.signal?.aborted) {
      onAbort();
      return;
    }
    if (opts.signal) {
      opts.signal.addEventListener('abort', onAbort, { once: true });
    }

    window.addEventListener('message', onMsg);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('briivu_oauth_channel');
        bc.onmessage = (ev) => {
          void handlePayload(ev.data);
        };
      } catch {}
    }

    statusPollTimer = setInterval(() => {
      void checkServerStatus(false);
    }, 1500);

    timeoutTimer = setTimeout(() => {
      finish({
        ok: false,
        error: `Timed out waiting for ${opts.timeoutLabel} authorization. If the login page stayed blank, check your app settings and try again.`,
      });
    }, 150000);

    if (isNative) {
      void Browser.addListener('browserFinished', () => {
        void checkServerStatus(true);
      })
        .then((h) => {
          if (settled) void h.remove().catch(() => {});
          else browserFinishedHandle = h;
        })
        .catch(() => {});

      void CapApp.addListener('appStateChange', (state) => {
        if (state.isActive) {
          void checkServerStatus(false);
        }
      })
        .then((h) => {
          if (settled) void h.remove().catch(() => {});
          else appStateHandle = h;
        })
        .catch(() => {});

      void Browser.open({ url: opts.authUrl }).catch(() => {
        popup = window.open(opts.authUrl, opts.windowName);
        if (!popup) {
          finish({ ok: false, error: 'Could not open authorization browser.' });
          return;
        }
        closePollTimer = setInterval(() => {
          try {
            if (popup?.closed) void checkServerStatus(true);
          } catch {}
        }, 600);
      });
      return;
    }

    if (popup && !popup.closed) {
      try {
        popup.location.href = opts.authUrl;
      } catch {
        popup = window.open(opts.authUrl, opts.windowName);
      }
    } else {
      popup = isMobile
        ? window.open(opts.authUrl, opts.windowName)
        : (() => {
            const w = 540;
            const h = 680;
            const left = Math.max(0, (window.screen.width - w) / 2);
            const top = Math.max(0, (window.screen.height - h) / 2);
            return window.open(
              opts.authUrl,
              opts.windowName,
              `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`
            );
          })();
    }

    if (!popup) {
      // Seamless fallback when browsers block popups after async fetch (e.g. mobile Chrome/Safari)
      try {
        markOAuthReturnRedirected();
        window.location.href = opts.authUrl;
        return;
      } catch {
        clearOAuthReturnContext();
        finish({ ok: false, error: 'Popup blocked by browser. Please allow popups and try again.' });
        return;
      }
    }

    closePollTimer = setInterval(() => {
      let isClosed = false;
      try {
        isClosed = Boolean(popup?.closed);
      } catch {
        isClosed = false;
      }
      if (isClosed) {
        void checkServerStatus(true);
      }
    }, 600);
  });
}

const OAUTH_RETURN_CTX_KEY = 'briivu_oauth_return_ctx_v1';
const OAUTH_FLASH_NOTICE_KEY = 'briivu_oauth_flash_notice_v1';
const OAUTH_RETURN_TTL_MS = 15 * 60 * 1000;

export interface OAuthReturnContext {
  section: 'hub' | 'tax' | 'google' | 'social';
  socialTab?: 'accounts' | 'composer' | 'queue' | 'analytics';
  googleServiceId?: GoogleIntegrationId;
  gbpView?: string;
  provider?: string;
  redirected?: boolean;
  savedAt: number;
}

export interface OAuthFlashNotice {
  type: 'success' | 'error' | 'info';
  text: string;
}

export function saveOAuthReturnContext(ctx: {
  section: 'hub' | 'tax' | 'google' | 'social';
  socialTab?: 'accounts' | 'composer' | 'queue' | 'analytics';
  googleServiceId?: GoogleIntegrationId;
  gbpView?: string;
  provider?: string;
}): void {
  try {
    const payload: OAuthReturnContext = {
      ...ctx,
      redirected: false,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(OAUTH_RETURN_CTX_KEY, JSON.stringify(payload));
  } catch {}
}

export function markOAuthReturnRedirected(): void {
  try {
    const raw = window.localStorage.getItem(OAUTH_RETURN_CTX_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<OAuthReturnContext>;
    if (!parsed || typeof parsed !== 'object') return;
    window.localStorage.setItem(
      OAUTH_RETURN_CTX_KEY,
      JSON.stringify({ ...parsed, redirected: true, savedAt: Date.now() })
    );
  } catch {}
}

export function peekOAuthReturnContext(providerHint?: string): OAuthReturnContext | null {
  try {
    const raw = window.localStorage.getItem(OAUTH_RETURN_CTX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OAuthReturnContext;
      if (
        parsed &&
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt <= OAUTH_RETURN_TTL_MS &&
        ['hub', 'tax', 'google', 'social'].includes(parsed.section)
      ) {
        return parsed;
      }
    }
  } catch {}
  if (providerHint) {
    return {
      section: providerHint.startsWith('google:') ? 'google' : 'social',
      socialTab: providerHint.startsWith('google:') ? undefined : 'accounts',
      provider: providerHint,
      savedAt: Date.now(),
    };
  }
  return null;
}

export function consumeOAuthReturnContext(providerHint?: string): OAuthReturnContext | null {
  const ctx = peekOAuthReturnContext(providerHint);
  clearOAuthReturnContext();
  return ctx;
}

export function clearOAuthReturnContext(): void {
  try {
    window.localStorage.removeItem(OAUTH_RETURN_CTX_KEY);
  } catch {}
}

export function saveOAuthFlashNotice(notice: OAuthFlashNotice): void {
  try {
    window.sessionStorage.setItem(OAUTH_FLASH_NOTICE_KEY, JSON.stringify(notice));
  } catch {}
}

export function consumeOAuthFlashNotice(): OAuthFlashNotice | null {
  try {
    const raw = window.sessionStorage.getItem(OAUTH_FLASH_NOTICE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(OAUTH_FLASH_NOTICE_KEY);
    const parsed = JSON.parse(raw) as OAuthFlashNotice;
    if (parsed && typeof parsed.text === 'string' && parsed.text.trim()) {
      return parsed;
    }
  } catch {}
  return null;
}

function getAuthHeaders(): { headers: Record<string, string>; email: string } {
  const session = StorageService.getAuthSession();
  const user = BrivuAuthService.getCurrentUser();
  const email = String(
    session?.businessOwnerEmail ||
      user?.businessOwnerEmail ||
      session?.userEmail ||
      user?.email ||
      StorageService.getProfile().email ||
      ''
  )
    .toLowerCase()
    .trim();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (session?.sessionToken) {
    headers.Authorization = `Bearer ${session.sessionToken}`;
    headers['X-Brivu-Session'] = session.sessionToken;
  }
  if (email) {
    headers['X-User-Email'] = email;
  }
  const branchId = getActiveIntegrationBranchId();
  if (branchId && typeof window !== 'undefined' && window.location.origin === getWorkerBaseUrl()) {
    headers['X-Brivu-Branch-Id'] = branchId;
  }
  return { headers, email };
}

function inferUraUnit(unitRaw?: string): { code: string; label: string } {
  const u = String(unitRaw || '').toLowerCase().trim();
  if (u === 'kg' || u.includes('kilo')) return { code: '102', label: 'Kilogram (kg)' };
  if (u === 'g' || u.includes('gram')) return { code: '103', label: 'Gram (g)' };
  if (u === 'l' || u.includes('litre') || u.includes('liter')) return { code: '104', label: 'Litre (L)' };
  if (u === 'ml') return { code: '105', label: 'Millilitre (ml)' };
  if (u.includes('box') || u.includes('carton') || u.includes('crate')) return { code: '106', label: 'Box / Carton' };
  if (u.includes('pack') || u.includes('pouch')) return { code: '107', label: 'Pack / Packet' };
  if (u === 'm' || u.includes('metre') || u.includes('meter')) return { code: '108', label: 'Metre (m)' };
  if (u.includes('dozen')) return { code: '109', label: 'Dozen' };
  return { code: '101', label: 'Piece / Each (pcs)' };
}

function inferEfrisTaxCategory(product: InventoryProduct, defaultVat: VatSettings): EfrisTaxCategory {
  if (typeof product.taxPercent === 'number') {
    if (product.taxPercent === 0) return 'ZERO_RATED';
    if (product.taxPercent > 0) return 'STANDARD';
  }
  return defaultVat.defaultTaxCategory || 'STANDARD';
}

function taxRateFromCategory(cat: EfrisTaxCategory, fallbackRate = 18): number {
  if (cat === 'ZERO_RATED' || cat === 'EXEMPT') return 0;
  return fallbackRate || 18;
}

function inferPaymentMode(methodRaw?: string): string {
  const m = String(methodRaw || '').toLowerCase();
  if (m.includes('mobile') || m.includes('momo') || m.includes('mtn') || m.includes('airtel')) return '105';
  if (m.includes('card') || m.includes('visa') || m.includes('master')) return '106';
  if (m.includes('bank') || m.includes('eft') || m.includes('transfer')) return '107';
  if (m.includes('cheque') || m.includes('check')) return '103';
  if (m.includes('credit') || m.includes('debt') || m.includes('unpaid')) return '101';
  if (m.includes('pos')) return '108';
  return '102';
}

let autoSyncInitialized = false;

export const IntegrationsService = {
  buildMappingsFromInventory(): EfrisProductMapping[] {
    const products = StorageService.getInventoryProducts();
    const existing = StorageService.getEfrisProductMappings();
    const vat = StorageService.getVatSettings();
    const byId = new Map(existing.map((m) => [m.productId, m]));

    return products.map((p) => {
      const prev = byId.get(p.id);
      const unitInfo = inferUraUnit(p.baseUnit || p.unit);
      const taxCat = prev?.taxCategory || inferEfrisTaxCategory(p, vat);
      return {
        productId: p.id,
        productName: p.name,
        sku: p.itemId || prev?.sku || p.id,
        commodityCode: prev?.commodityCode || '50202300',
        commodityName: prev?.commodityName || 'General Retail & Consumer Goods',
        measureUnitCode: prev?.measureUnitCode || unitInfo.code,
        measureUnitLabel: prev?.measureUnitLabel || unitInfo.label,
        taxCategory: taxCat,
        isService: prev?.isService ?? (unitInfo.code === '110'),
        haveExciseTax: prev?.haveExciseTax || '102',
        exciseDutyCode: prev?.exciseDutyCode,
        exciseDutyName: prev?.exciseDutyName,
        stockQty: prev?.stockQty !== undefined ? prev.stockQty : Number(p.quantity || 0),
        sellingPrice: Number(p.sellingPrice || 0),
        taxRate: typeof prev?.taxRate === 'number' ? prev.taxRate : taxRateFromCategory(taxCat, vat.defaultVatRate),
        syncStatus: prev?.syncStatus || 'pending',
        uraGoodsCode: prev?.uraGoodsCode,
        uraGoodsId: prev?.uraGoodsId,
        lastSyncedAt: prev?.lastSyncedAt,
        lastError: prev?.lastError,
      };
    });
  },

  computeUgandaVatLedger(period: 'month' | 'quarter' = 'month'): UgandaVatLedgerSummary {
    const profile = StorageService.getProfile();
    const vat = StorageService.getVatSettings();
    const receipts = StorageService.getReceipts();
    const sales = StorageService.getInventorySales();
    const purchases = StorageService.getStockPurchases();

    const now = new Date();
    const startDate = new Date(
      now.getFullYear(),
      period === 'month' ? now.getMonth() : Math.floor(now.getMonth() / 3) * 3,
      1
    );
    const startMs = startDate.getTime();
    const rate = Number(vat.defaultVatRate || 18) / 100;

    let taxableSales = 0;
    let zeroRatedSales = 0;
    let exemptSales = 0;
    let outputVat = 0;
    let receiptCount = 0;
    let salesCount = 0;

    for (const r of receipts) {
      if (r.documentType === 'quotation' || r.paymentStatus === 'unpaid') {
        if (r.documentType === 'quotation') continue;
      }
      const dt = Date.parse(r.createdAt || '');
      if (Number.isNaN(dt) || dt < startMs) continue;
      receiptCount += 1;
      const total = Number(r.total || 0);
      const explicitTax = Number(r.taxAmount || 0);
      if (explicitTax > 0) {
        taxableSales += Math.max(0, total - explicitTax);
        outputVat += explicitTax;
      } else if (vat.vatRegistered && vat.defaultTaxCategory === 'STANDARD') {
        if (vat.pricingMode === 'inclusive') {
          const exVat = total / (1 + rate);
          taxableSales += exVat;
          outputVat += total - exVat;
        } else {
          taxableSales += total;
          outputVat += total * rate;
        }
      } else if (vat.defaultTaxCategory === 'ZERO_RATED') {
        zeroRatedSales += total;
      } else {
        exemptSales += total;
      }
    }

    for (const s of sales) {
      const dt = Date.parse(s.createdAt || s.date || '');
      if (Number.isNaN(dt) || dt < startMs) continue;
      if (s.receiptId) continue;
      salesCount += 1;
      const amt = Number(s.totalPrice || 0);
      if (vat.vatRegistered && vat.defaultTaxCategory === 'STANDARD') {
        if (vat.pricingMode === 'inclusive') {
          const exVat = amt / (1 + rate);
          taxableSales += exVat;
          outputVat += amt - exVat;
        } else {
          taxableSales += amt;
          outputVat += amt * rate;
        }
      } else {
        exemptSales += amt;
      }
    }

    let taxablePurchases = 0;
    let inputVat = 0;
    let purchaseCount = 0;
    for (const p of purchases) {
      const dt = Date.parse(p.date || p.createdAt || '');
      if (Number.isNaN(dt) || dt < startMs) continue;
      purchaseCount += 1;
      const totalCost = Number(
        p.totalCost || Number(p.unitCost || 0) * Number(p.quantityInUnit || 0)
      );
      if (vat.vatRegistered && totalCost > 0) {
        const exVatCost = totalCost / (1 + rate);
        taxablePurchases += exVatCost;
        inputVat += totalCost - exVatCost;
      }
    }

    const periodLabel =
      period === 'month'
        ? now.toLocaleString('en-UG', { month: 'long', year: 'numeric' })
        : `Q${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`;

    return {
      periodLabel,
      currency: profile.currency || 'UGX',
      taxableSalesAmount: Math.round(taxableSales),
      zeroRatedSalesAmount: Math.round(zeroRatedSales),
      exemptSalesAmount: Math.round(exemptSales),
      outputVatAmount: Math.round(outputVat),
      taxablePurchasesAmount: Math.round(taxablePurchases),
      inputVatAmount: Math.round(inputVat),
      netVatPayable: Math.round(outputVat - inputVat),
      receiptCount,
      salesCount,
      purchaseCount,
    };
  },

  bulkApplyVatRateToProducts(vatRate: number): number {
    const products = StorageService.getInventoryProducts();
    let updated = 0;
    for (const p of products) {
      if (p.taxPercent !== vatRate) {
        StorageService.saveInventoryProduct({ ...p, taxPercent: vatRate });
        updated += 1;
      }
    }
    return updated;
  },

  async fetchIntegrationsStatus(): Promise<{
    ok: boolean;
    efrisConfig?: EfrisAccountConfig | null;
    efrisMappings?: EfrisProductMapping[];
    efrisInvoices?: EfrisInvoiceRecord[];
    efrisDictionaries?: EfrisDictionaryData | null;
    socialConnections?: SocialAccountConnection[];
    googleConnections?: GoogleIntegrationConnection[];
    socialPosts?: SocialScheduledPost[];
    configuredProviders?: SocialConfiguredProviders;
    error?: string;
  }> {
    const { headers, email } = getAuthHeaders();
    if (!email) return { ok: false, error: 'Sign in required' };
    try {
      const requestedBranchId = getActiveIntegrationBranchId();
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/status?email=${encodeURIComponent(email)}&_t=${Date.now()}`),
        { method: 'GET', headers, cache: 'no-store' }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }

      if (requestedBranchId && data.branchId !== requestedBranchId) {
        return {
          ok: true,
          efrisConfig: null,
          efrisMappings: [],
          efrisInvoices: [],
          efrisDictionaries: null,
          socialConnections: [],
          googleConnections: [],
          socialPosts: [],
          configuredProviders: data.configuredProviders,
        };
      }

      if (data.efrisConfig) {
        const local = StorageService.getEfrisConfig();
        StorageService.saveEfrisConfig({
          ...local,
          ...data.efrisConfig,
          hasApiSecret: Boolean(data.efrisConfig.hasApiSecret),
          secretHint: data.efrisConfig.secretHint || local.secretHint,
          hasRsaPrivateKey: Boolean(data.efrisConfig.hasRsaPrivateKey),
          rsaKeyHint: data.efrisConfig.rsaKeyHint || local.rsaKeyHint,
        });
      } else if ('efrisConfig' in data && data.efrisConfig === null) {
        const local = StorageService.getEfrisConfig();
        if (local.connected || local.hasApiSecret || local.hasRsaPrivateKey) {
          StorageService.saveEfrisConfig({
            ...local,
            connected: false,
            hasApiSecret: false,
            secretHint: undefined,
            hasRsaPrivateKey: false,
            rsaKeyHint: undefined,
          });
        }
      }
      if (Array.isArray(data.efrisMappings) && data.efrisMappings.length > 0) {
        const existingMap = new Map(
          StorageService.getEfrisProductMappings().map((m) => [m.productId, m])
        );
        for (const remote of data.efrisMappings) {
          existingMap.set(remote.productId, remote);
        }
        StorageService.saveEfrisProductMappings(Array.from(existingMap.values()));
      }
      if (Array.isArray(data.efrisInvoices)) {
        StorageService.saveEfrisInvoices(data.efrisInvoices);
      }
      if (data.efrisDictionaries && typeof data.efrisDictionaries === 'object') {
        StorageService.saveEfrisDictionaries(data.efrisDictionaries);
      }
      if (Array.isArray(data.socialConnections)) {
        StorageService.saveSocialConnections(data.socialConnections);
      }
      if (Array.isArray(data.socialPosts)) {
        const deletedIds = new Set(StorageService.getDeletedSocialPostIds());
        const serverPosts = (data.socialPosts as SocialScheduledPost[]).filter(
          (rp) => rp && rp.id && !deletedIds.has(rp.id)
        );
        const serverIdSet = new Set(serverPosts.map((rp) => rp.id));
        const nowMs = Date.now();
        // Keep only brand-new local-only posts created within the last 60s that haven't settled yet
        const pendingLocal = StorageService.getSocialPosts().filter((lp) => {
          if (!lp?.id || serverIdSet.has(lp.id) || deletedIds.has(lp.id)) return false;
          const createdMs = Date.parse(lp.createdAt || '');
          return !Number.isNaN(createdMs) && nowMs - createdMs < 60000;
        });
        StorageService.saveSocialPosts([...pendingLocal, ...serverPosts]);
      }

      const googleConns: GoogleIntegrationConnection[] = Array.isArray(data.googleConnections)
        ? data.googleConnections
        : [];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getGoogleConnectionsCacheKey(), JSON.stringify(googleConns));
        } catch {}
        window.dispatchEvent(
          new CustomEvent('brivu_google_connections_changed', {
            detail: { googleConnections: googleConns, configuredProviders: data.configuredProviders },
          })
        );
        window.dispatchEvent(new CustomEvent('brivu_integrations_changed'));
      }

      return {
        ok: true,
        efrisConfig: data.efrisConfig,
        efrisMappings: data.efrisMappings,
        efrisInvoices: data.efrisInvoices,
        efrisDictionaries: data.efrisDictionaries,
        socialConnections: data.socialConnections,
        googleConnections: googleConns,
        socialPosts: data.socialPosts,
        configuredProviders: data.configuredProviders,
      };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Offline') };
    }
  },

  async connectEfrisAccount(payload: {
    tin: string;
    deviceNo: string;
    ninBrn?: string;
    legalName: string;
    businessName?: string;
    branchId?: string;
    branchName?: string;
    branchCode?: string;
    emailAddress?: string;
    mobilePhone?: string;
    linePhone?: string;
    address?: string;
    placeOfBusiness?: string;
    vatRegistered?: boolean;
    operatorName?: string;
    longitude?: string;
    latitude?: string;
    environment: 'sandbox' | 'production';
    integrationMode: 'system_to_system' | 'efris_middleware';
    endpointUrl: string;
    apiSecret?: string;
    rsaPrivateKeyPem?: string;
    autoSyncProducts: boolean;
    autoFiscalizeReceipts: boolean;
    skipVerify?: boolean;
    syncDictionaries?: boolean;
  }): Promise<{
    ok: boolean;
    verified?: boolean;
    warnings?: string[];
    message?: string;
    error?: string;
  }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return {
        ok: false,
        error: 'Sign in to Briivu first so EFRIS credentials can be stored securely on the server.',
      };
    }

    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/connect'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          error: data?.error || `Server rejected configuration (HTTP ${res.status}).`,
        };
      }

      const localPrev = StorageService.getEfrisConfig();
      const serverCfg = data.config || {};
      StorageService.saveEfrisConfig({
        ...localPrev,
        ...serverCfg,
        connected: serverCfg.connected !== false,
        hasApiSecret: Boolean(serverCfg.hasApiSecret),
        hasRsaPrivateKey: Boolean(serverCfg.hasRsaPrivateKey),
        statusMessage: data.message || serverCfg.statusMessage || 'Connected to URA EFRIS',
      });
      if (data.dictionaries && typeof data.dictionaries === 'object') {
        StorageService.saveEfrisDictionaries(data.dictionaries);
      }
      StorageService.addEfrisFiscalLog({
        actionType: 'connect',
        status: 'success',
        message: data.message || `Connected URA TIN ${payload.tin} (${payload.environment})`,
      });
      return {
        ok: true,
        verified: Boolean(data.verified),
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        message: data.message,
      };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Unable to reach Briivu server.') };
    }
  },

  async testEfrisConnection(): Promise<{
    ok: boolean;
    message: string;
    serverTime?: string;
    returnCode?: string;
    keyRefreshed?: boolean;
  }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/test'), {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok);
      const msg = data?.message || data?.error || `HTTP ${res.status}`;
      const cfg = StorageService.getEfrisConfig();
      StorageService.saveEfrisConfig({
        ...cfg,
        ...(data?.config || {}),
        lastTestedAt: new Date().toISOString(),
        statusMessage: msg,
      });
      StorageService.addEfrisFiscalLog({
        actionType: 'test',
        status: ok ? 'success' : 'error',
        message: msg,
      });
      return {
        ok,
        message: msg,
        serverTime: data?.serverTime,
        returnCode: data?.returnCode,
        keyRefreshed: Boolean(data?.keyRefreshed),
      };
    } catch (err: any) {
      const msg = String(err?.message || 'Connection test failed.');
      StorageService.addEfrisFiscalLog({
        actionType: 'test',
        status: 'error',
        message: msg,
      });
      return { ok: false, message: msg };
    }
  },

  async syncProductsToEfris(
    mappings: EfrisProductMapping[]
  ): Promise<{ ok: boolean; mappings: EfrisProductMapping[]; message: string }> {
    const { headers } = getAuthHeaders();
    if (mappings.length === 0) {
      return { ok: false, mappings: [], message: 'No products selected to sync.' };
    }
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/sync-products'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ mappings }),
      });
      const data: any = await res.json().catch(() => null);
      const nextMappings: EfrisProductMapping[] = Array.isArray(data?.mappings)
        ? data.mappings
        : mappings.map((m) => ({
            ...m,
            syncStatus: res.ok && data?.ok ? 'synced' : 'error',
            lastError: res.ok && data?.ok ? undefined : data?.error || `HTTP ${res.status}`,
          }));

      for (const m of nextMappings) {
        StorageService.saveEfrisProductMapping(m);
      }

      const ok = Boolean(res.ok && data?.ok);
      const msg =
        data?.message || data?.error || (ok ? 'Synced to URA EFRIS.' : 'URA EFRIS sync failed.');
      if (ok) {
        const cfg = StorageService.getEfrisConfig();
        StorageService.saveEfrisConfig({
          ...cfg,
          lastSyncAt: new Date().toISOString(),
          statusMessage: msg,
        });
      }
      StorageService.addEfrisFiscalLog({
        actionType: 'product_sync',
        status: ok ? 'success' : 'error',
        message: msg,
      });
      return { ok, mappings: nextMappings, message: msg };
    } catch (err: any) {
      const msg = String(err?.message || 'Failed to contact Briivu URA EFRIS gateway.');
      const errored = mappings.map((m) => ({ ...m, syncStatus: 'error' as const, lastError: msg }));
      for (const m of errored) StorageService.saveEfrisProductMapping(m);
      StorageService.addEfrisFiscalLog({
        actionType: 'product_sync',
        status: 'error',
        message: msg,
      });
      return { ok: false, mappings: errored, message: msg };
    }
  },

  async syncEfrisDictionaries(): Promise<{
    ok: boolean;
    dictionaries?: EfrisDictionaryData;
    warnings?: string[];
    message: string;
  }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/sync-dictionaries'), {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok);
      const msg = data?.message || data?.error || `HTTP ${res.status}`;
      if (ok && data?.dictionaries) {
        StorageService.saveEfrisDictionaries(data.dictionaries);
      }
      StorageService.addEfrisFiscalLog({
        actionType: 'dictionary_sync',
        status: ok ? 'success' : 'error',
        message: msg,
      });
      return {
        ok,
        dictionaries: data?.dictionaries,
        warnings: Array.isArray(data?.warnings) ? data.warnings : [],
        message: msg,
      };
    } catch (err: any) {
      const msg = String(err?.message || 'Dictionary sync failed.');
      return { ok: false, message: msg };
    }
  },

  async searchEfrisCategories(
    q: string,
    leafOnly = true,
    limit = 60,
    options?: { type?: 'all' | 'goods' | 'service'; segment?: string }
  ): Promise<{
    ok: boolean;
    categories: EfrisCommodityCategory[];
    total: number;
    cachedTotal: number;
    catalogTotal: number;
  }> {
    const { headers } = getAuthHeaders();
    const type = options?.type || 'all';
    const segment = options?.segment || '';

    // Always try to search the full 144,375 official URA catalog locally first (fast & offline-capable)
    let localCatalog: UraGoodsCatalogIndex | null = catalogCache;
    if (!localCatalog) {
      try {
        localCatalog = await loadUraGoodsCatalog();
      } catch {
        localCatalog = null;
      }
    }

    const liveByCode = new Map<string, EfrisCommodityCategory>();
    let liveTotal = 0;
    try {
      const qs = new URLSearchParams({
        q: q || '',
        leafOnly: leafOnly ? '1' : '0',
        limit: String(limit),
      });
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/efris/categories?${qs.toString()}`),
        { method: 'GET', headers }
      );
      const data: any = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.categories)) {
        liveTotal = Number(data.cachedTotal || 0);
        for (const c of data.categories as EfrisCommodityCategory[]) {
          liveByCode.set(c.code, { ...c, source: 'ura_live' });
        }
      }
    } catch {}

    if (localCatalog) {
      const localRes = searchUraGoodsCatalogSync(localCatalog, q, { type, segment, limit });
      // Merge live T124 metadata (exempt/zero-rate/excisable/tax rate) on top of catalog entries
      const merged = localRes.items.map((item) => {
        const live = liveByCode.get(item.code);
        if (live) {
          return {
            ...item,
            ...live,
            segmentName: item.segmentName,
            familyName: item.familyName,
            source: 'ura_live' as const,
          };
        }
        return item;
      });
      return {
        ok: true,
        categories: merged,
        total: localRes.total,
        cachedTotal: liveTotal,
        catalogTotal: localCatalog.total,
      };
    }

    if (liveByCode.size > 0) {
      const liveArr = Array.from(liveByCode.values()).filter((c) => {
        if (type === 'goods' && c.isService) return false;
        if (type === 'service' && !c.isService) return false;
        return true;
      });
      return {
        ok: true,
        categories: liveArr.slice(0, limit),
        total: liveArr.length,
        cachedTotal: liveTotal,
        catalogTotal: 0,
      };
    }

    const needle = String(q || '').toLowerCase().trim();
    const fallback: EfrisCommodityCategory[] = UGA_COMMODITY_CODES.filter((c) => {
      if (type === 'goods' && c.isService) return false;
      if (type === 'service' && !c.isService) return false;
      if (!needle) return true;
      return c.code.toLowerCase().includes(needle) || c.name.toLowerCase().includes(needle);
    }).map((c) => ({
      code: c.code,
      name: c.name,
      taxCategory: 'STANDARD',
      isLeafNode: true,
      isService: c.isService,
      enabled: true,
      source: 'ura_catalog',
    }));
    return { ok: true, categories: fallback, total: fallback.length, cachedTotal: 0, catalogTotal: 0 };
  },

  async lookupEfrisTin(
    tin: string,
    ninBrn?: string,
    commodityCategoryCode?: string
  ): Promise<{ ok: boolean; taxpayer?: EfrisTinLookupResult; error?: string }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/lookup-tin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ tin, ninBrn, commodityCategoryCode }),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok && data?.taxpayer);
      StorageService.addEfrisFiscalLog({
        actionType: 'tin_lookup',
        referenceNumber: tin || ninBrn,
        status: ok ? 'success' : 'error',
        message: ok
          ? `Verified TIN ${data.taxpayer.tin}: ${data.taxpayer.legalName}`
          : data?.error || `TIN lookup failed (HTTP ${res.status})`,
      });
      if (!ok) return { ok: false, error: data?.error || `TIN lookup failed (HTTP ${res.status})` };
      return { ok: true, taxpayer: data.taxpayer };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'TIN lookup failed.') };
    }
  },

  async inquireEfrisGoods(params: {
    goodsCode?: string;
    goodsName?: string;
    keywords?: string;
    pageNo?: number;
    pageSize?: number;
    includeStock?: boolean;
  }): Promise<{
    ok: boolean;
    records: Array<{
      uraGoodsId: string;
      goodsCode: string;
      goodsName: string;
      commodityCategoryCode: string;
      commodityCategoryName: string;
      measureUnit: string;
      unitPrice: number;
      stock?: number;
      isService: boolean;
      haveExciseTax: '101' | '102';
      exciseDutyCode?: string;
      exciseDutyName?: string;
      taxCategory: EfrisTaxCategory;
      statusCode: string;
    }>;
    error?: string;
  }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/inquire-goods'), {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok);
      StorageService.addEfrisFiscalLog({
        actionType: 'goods_inquiry',
        status: ok ? 'success' : 'error',
        message: ok
          ? `Fetched ${(data.records || []).length} product(s) from URA EFRIS`
          : data?.error || `Goods inquiry failed (HTTP ${res.status})`,
      });
      if (!ok) return { ok: false, records: [], error: data?.error || `HTTP ${res.status}` };
      return { ok: true, records: Array.isArray(data.records) ? data.records : [] };
    } catch (err: any) {
      return { ok: false, records: [], error: String(err?.message || 'Goods inquiry failed.') };
    }
  },

  async maintainEfrisStock(payload: {
    operationType: '101' | '102';
    stockInType?: '101' | '102' | '103' | '104';
    adjustType?: string;
    supplierTin?: string;
    supplierName?: string;
    productionBatchNo?: string;
    productionDate?: string;
    stockInDate?: string;
    invoiceNo?: string;
    remarks?: string;
    items: Array<{
      productId?: string;
      uraGoodsId?: string;
      goodsCode: string;
      measureUnitCode: string;
      quantity: number;
      unitPrice: number;
      remarks?: string;
    }>;
  }): Promise<{ ok: boolean; message: string; failedItems?: any[] }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/stock-maintain'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok);
      const msg = data?.message || data?.error || `HTTP ${res.status}`;
      if (ok) {
        const mappings = StorageService.getEfrisProductMappings();
        const next = mappings.map((m) => {
          const hit = payload.items.find(
            (it) =>
              (it.productId && it.productId === m.productId) ||
              (it.goodsCode && (it.goodsCode === m.uraGoodsCode || it.goodsCode === m.sku))
          );
          if (!hit) return m;
          const delta = payload.operationType === '101' ? Math.abs(hit.quantity) : -Math.abs(hit.quantity);
          return { ...m, stockQty: Math.max(0, Number(m.stockQty || 0) + delta) };
        });
        StorageService.saveEfrisProductMappings(next);
      }
      StorageService.addEfrisFiscalLog({
        actionType: 'stock_maintain',
        status: ok ? 'success' : 'error',
        message: msg,
      });
      return { ok, message: msg, failedItems: Array.isArray(data?.failedItems) ? data.failedItems : [] };
    } catch (err: any) {
      const msg = String(err?.message || 'Stock maintenance failed.');
      return { ok: false, message: msg };
    }
  },

  async issueEfrisInvoice(payload: {
    referenceNo?: string;
    currency?: string;
    invoiceIndustryCode?: string;
    deliveryTermsCode?: string;
    buyerType: '0' | '1' | '2' | '3';
    buyerTin?: string;
    buyerNinBrn?: string;
    buyerPassportNum?: string;
    buyerLegalName?: string;
    buyerBusinessName?: string;
    buyerAddress?: string;
    buyerEmail?: string;
    buyerMobilePhone?: string;
    buyerCitizenship?: string;
    paymentMode: string;
    remarks?: string;
    operator?: string;
    items: EfrisInvoiceItemInput[];
  }): Promise<{ ok: boolean; invoice?: EfrisInvoiceRecord; duplicate?: boolean; message: string }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/issue-invoice'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok);
      const msg = data?.message || data?.error || `HTTP ${res.status}`;
      if (data?.invoice) {
        StorageService.saveEfrisInvoice(data.invoice);
      }
      if (ok && !data?.duplicate) {
        const mappings = StorageService.getEfrisProductMappings();
        const next = mappings.map((m) => {
          const hit = payload.items.find(
            (it) =>
              (it.productId && it.productId === m.productId) ||
              (it.itemCode && (it.itemCode === m.uraGoodsCode || it.itemCode === m.sku))
          );
          if (!hit || m.stockQty === undefined) return m;
          return { ...m, stockQty: Math.max(0, Number(m.stockQty) - Math.abs(Number(hit.qty || 0))) };
        });
        StorageService.saveEfrisProductMappings(next);
      }
      StorageService.addEfrisFiscalLog({
        actionType: 'fiscal_receipt',
        referenceNumber: data?.invoice?.referenceNo || payload.referenceNo,
        fdn: data?.invoice?.invoiceNo,
        verificationCode: data?.invoice?.antifakeCode,
        status: ok ? 'success' : 'error',
        message: msg,
      });
      return { ok, invoice: data?.invoice, duplicate: Boolean(data?.duplicate), message: msg };
    } catch (err: any) {
      const msg = String(err?.message || 'Invoice fiscalization failed.');
      StorageService.addEfrisFiscalLog({
        actionType: 'fiscal_receipt',
        referenceNumber: payload.referenceNo,
        status: 'error',
        message: msg,
      });
      return { ok: false, message: msg };
    }
  },

  async fetchEfrisInvoices(limit = 50): Promise<{ ok: boolean; invoices: EfrisInvoiceRecord[]; error?: string }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/efris/invoices?limit=${encodeURIComponent(String(limit))}`),
        { method: 'GET', headers }
      );
      const data: any = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.invoices)) {
        StorageService.saveEfrisInvoices(data.invoices);
        return { ok: true, invoices: data.invoices };
      }
      return { ok: false, invoices: StorageService.getEfrisInvoices(), error: data?.error };
    } catch (err: any) {
      return { ok: false, invoices: StorageService.getEfrisInvoices(), error: String(err?.message || 'Offline') };
    }
  },

  async queryUraInvoices(payload: {
    invoiceNo?: string;
    detail?: boolean;
    buyerTin?: string;
    buyerLegalName?: string;
    invoiceType?: string;
    startDate?: string;
    endDate?: string;
    pageNo?: number;
    pageSize?: number;
  }): Promise<{ ok: boolean; records?: any[]; detail?: any; page?: any; message: string }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/query-ura-invoices'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok);
      return {
        ok,
        records: Array.isArray(data?.records) ? data.records : undefined,
        detail: data?.detail,
        page: data?.page,
        message: data?.message || data?.error || `HTTP ${res.status}`,
      };
    } catch (err: any) {
      return { ok: false, message: String(err?.message || 'URA invoice query failed.') };
    }
  },

  async creditNoteAction(payload: {
    action: 'apply' | 'status' | 'cancel' | 'void';
    invoiceRecordId?: string;
    oriInvoiceNo?: string;
    reasonCode?: string;
    reason?: string;
    remarks?: string;
    referenceNo?: string;
  }): Promise<{
    ok: boolean;
    invoice?: EfrisInvoiceRecord;
    referenceNo?: string;
    creditNoteQrCode?: string;
    message: string;
  }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/efris/credit-note'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      const ok = Boolean(res.ok && data?.ok);
      const msg = data?.message || data?.error || `HTTP ${res.status}`;
      if (data?.invoice) {
        StorageService.saveEfrisInvoice(data.invoice);
      }
      StorageService.addEfrisFiscalLog({
        actionType: 'credit_note',
        referenceNumber: data?.referenceNo || data?.invoice?.creditNoteRefNo,
        fdn: data?.invoice?.creditNoteNo || data?.invoice?.invoiceNo,
        status: ok ? 'success' : 'error',
        message: msg,
      });
      return {
        ok,
        invoice: data?.invoice,
        referenceNo: data?.referenceNo,
        creditNoteQrCode: data?.creditNoteQrCode,
        message: msg,
      };
    } catch (err: any) {
      return { ok: false, message: String(err?.message || 'Credit note action failed.') };
    }
  },

  async disconnectEfrisAccount(): Promise<boolean> {
    const { headers } = getAuthHeaders();
    try {
      await fetch(buildIntegrationsApiUrl('/api/integrations/efris/disconnect'), {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
    } catch {}
    const cfg = StorageService.getEfrisConfig();
    StorageService.saveEfrisConfig({
      ...cfg,
      connected: false,
      hasApiSecret: false,
      secretHint: undefined,
      hasRsaPrivateKey: false,
      rsaKeyHint: undefined,
      statusMessage: 'Disconnected',
    });
    return true;
  },

  initAutoSyncListener(): () => void {
    if (typeof window === 'undefined' || autoSyncInitialized) {
      return () => {};
    }
    autoSyncInitialized = true;

    const productHandler = (evt: Event) => {
      const custom = evt as CustomEvent<{ product: InventoryProduct; mapping: EfrisProductMapping }>;
      const mapping = custom?.detail?.mapping;
      const cfg = StorageService.getEfrisConfig();
      if (!mapping || !cfg.connected || !cfg.autoSyncProducts) return;
      void IntegrationsService.syncProductsToEfris([mapping]);
    };

    const saleQueues = new Map<string, InventorySale[]>();
    const saleTimers = new Map<string, number>();

    const flushSaleGroup = (groupKey: string) => {
      const items = saleQueues.get(groupKey) || [];
      saleQueues.delete(groupKey);
      saleTimers.delete(groupKey);
      if (items.length === 0) return;

      const cfg = StorageService.getEfrisConfig();
      if (!cfg.connected || !cfg.autoFiscalizeReceipts) return;

      const mappings = StorageService.getEfrisProductMappings();
      const mapByProdId = new Map(mappings.map((m) => [m.productId, m]));
      const first = items[0];
      const refBase = first.receiptId || `AUTO-${groupKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28)}-${Date.now()}`;

      const invoiceItems: EfrisInvoiceItemInput[] = items.map((s) => {
        const mapped = s.productId ? mapByProdId.get(s.productId) : undefined;
        const unitQty = Math.max(0.0001, Number(s.quantity || 1));
        const unitPrice = Number(s.sellingPrice || (unitQty > 0 ? Number(s.totalPrice || 0) / unitQty : 0));
        return {
          productId: s.productId,
          item: s.productName || mapped?.productName || 'Item',
          itemCode: mapped?.uraGoodsCode || mapped?.sku || s.productId || 'ITEM',
          qty: unitQty,
          unitOfMeasure: mapped?.measureUnitCode || '101',
          unitOfMeasureLabel: mapped?.measureUnitLabel,
          unitPrice,
          taxCategory: mapped?.taxCategory || 'STANDARD',
          goodsCategoryId: mapped?.commodityCode || '50202300',
          goodsCategoryName: mapped?.commodityName || 'General Retail & Consumer Goods',
          exciseFlag: mapped?.haveExciseTax === '101' ? '1' : '2',
          exciseDutyCode: mapped?.exciseDutyCode,
          exciseDutyName: mapped?.exciseDutyName,
        };
      });

      const profile = StorageService.getProfile();
      void IntegrationsService.issueEfrisInvoice({
        referenceNo: String(refBase).slice(0, 50),
        currency: profile.currency || 'UGX',
        buyerType: '1',
        buyerLegalName: first.customerName || 'Walk-in Customer',
        paymentMode: inferPaymentMode(first.paymentMethod),
        remarks: first.receiptId ? `Receipt ${first.receiptId}` : 'Auto-fiscalized POS sale',
        items: invoiceItems,
      });
    };

    const saleHandler = (evt: Event) => {
      const sale = (evt as CustomEvent<InventorySale>).detail;
      if (!sale) return;
      if ((sale as { documentType?: string }).documentType === 'quotation') return;
      const cfg = StorageService.getEfrisConfig();
      if (!cfg.connected || !cfg.autoFiscalizeReceipts) return;

      const groupKey =
        sale.receiptId ||
        `${sale.customerName || 'Walk-in'}::${sale.date || ''}::${sale.paymentMethod || ''}`;
      const bucket = saleQueues.get(groupKey) || [];
      // Avoid duplicate pushes of the exact same sale ID
      if (!bucket.some((s) => s.id === sale.id)) {
        bucket.push(sale);
        saleQueues.set(groupKey, bucket);
      }
      const existingTimer = saleTimers.get(groupKey);
      if (existingTimer) window.clearTimeout(existingTimer);
      saleTimers.set(
        groupKey,
        window.setTimeout(() => flushSaleGroup(groupKey), 700)
      );
    };

    window.addEventListener('brivu_efris_product_queued', productHandler);
    window.addEventListener('brivu_efris_sale_completed', saleHandler);
    return () => {
      autoSyncInitialized = false;
      window.removeEventListener('brivu_efris_product_queued', productHandler);
      window.removeEventListener('brivu_efris_sale_completed', saleHandler);
      saleTimers.forEach((t) => window.clearTimeout(t));
      saleTimers.clear();
    };
  },

  async connectSocialAccount(payload: {
    platform: SocialPlatformId;
    accessToken?: string;
    appPassword?: string;
    accountId?: string;
    handle?: string;
    displayName?: string;
    chatId?: string;
    phoneNumberId?: string;
    defaultRecipient?: string;
    instanceUrl?: string;
    boardId?: string;
    blogName?: string;
  }): Promise<{ ok: boolean; connection?: SocialAccountConnection; error?: string }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return {
        ok: false,
        error: 'Sign in to Briivu first so channel tokens stay encrypted on the server.',
      };
    }
    try {
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/social/connect?email=${encodeURIComponent(email)}`),
        {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          credentials: 'include',
        }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.connection) {
        return { ok: false, error: data?.error || `Connection failed (HTTP ${res.status}).` };
      }
      StorageService.saveSocialConnection(data.connection);
      return { ok: true, connection: data.connection };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Unable to verify social account.') };
    }
  },

  async connectSocialWithEnv(payload: {
    platform: SocialPlatformId;
    boardId?: string;
    handle?: string;
    displayName?: string;
  }): Promise<{ ok: boolean; connection?: SocialAccountConnection; error?: string }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Sign in to Briivu first.' };
    }
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/social/connect-env'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.connection) {
        return { ok: false, error: data?.error || `Connection failed (HTTP ${res.status}).` };
      }
      StorageService.saveSocialConnection(data.connection);
      return { ok: true, connection: data.connection };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Unable to connect using saved server token.') };
    }
  },

  async startSocialOAuthPopup(
    platform: SocialPlatformId,
    identifier?: string,
    signal?: AbortSignal
  ): Promise<{ ok: boolean; error?: string; cancelled?: boolean }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Sign in to Briivu first.' };
    }
    const isNative = Capacitor.isNativePlatform();
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    let preopenedPopup: Window | null = null;
    if (!isNative && !isMobile) {
      try {
        const w = 540;
        const h = 680;
        const left = Math.max(0, (window.screen.width - w) / 2);
        const top = Math.max(0, (window.screen.height - h) / 2);
        preopenedPopup = window.open(
          'about:blank',
          `briivu_oauth_${platform}`,
          `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`
        );
        if (preopenedPopup) {
          preopenedPopup.document.title = `Connecting ${platform}...`;
          preopenedPopup.document.body.innerHTML =
            '<div style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:90vh;color:#0f172a;font-size:14px;">Opening authorization page...</div>';
        }
      } catch {
        preopenedPopup = null;
      }
    }
    try {
      const qs = new URLSearchParams({ platform, email });
      if (identifier && identifier.trim()) {
        qs.set('identifier', identifier.trim());
      }
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/social/oauth/url?${qs.toString()}`),
        { method: 'GET', headers, credentials: 'include', signal, cache: 'no-store' }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.authUrl) {
        try {
          preopenedPopup?.close();
        } catch {}
        return { ok: false, error: data?.error || 'Could not start OAuth flow.' };
      }

      return await launchAndAwaitOAuth({
        authUrl: String(data.authUrl),
        windowName: `briivu_oauth_${platform}`,
        expectedProvider: platform,
        timeoutLabel: platform,
        signal,
        preopenedPopup,
        isConnectedCheck: async (startedAt) => {
          const status = await IntegrationsService.fetchIntegrationsStatus();
          if (!status.ok || !Array.isArray(status.socialConnections)) return false;
          const conn = status.socialConnections.find((c) => c.platform === platform);
          if (!conn?.connected) return false;
          if (!conn.connectedAt) return true;
          const ts = Date.parse(conn.connectedAt);
          return Number.isNaN(ts) || ts >= startedAt - 15000;
        },
      });
    } catch (err: any) {
      try {
        preopenedPopup?.close();
      } catch {}
      if (err?.name === 'AbortError') {
        return { ok: false, cancelled: true, error: 'Authorization cancelled.' };
      }
      return { ok: false, error: String(err?.message || 'OAuth launch error.') };
    }
  },

  async disconnectSocialAccount(platform: SocialPlatformId): Promise<boolean> {
    const { headers } = getAuthHeaders();
    try {
      await fetch(buildIntegrationsApiUrl('/api/integrations/social/disconnect'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ platform }),
      });
    } catch {}
    StorageService.removeSocialConnection(platform);
    return true;
  },

  async uploadSocialMedia(file: File): Promise<{
    ok: boolean;
    mediaUrl?: string;
    mimeType?: string;
    size?: number;
    isVideo?: boolean;
    error?: string;
  }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Please sign in before uploading photos or videos.' };
    }
    const uploadHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() !== 'content-type') uploadHeaders[k] = v;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
      const formData = new FormData();
      formData.append('file', file, file.name || 'media');
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/social/upload-media?email=${encodeURIComponent(email)}`),
        {
          method: 'POST',
          headers: uploadHeaders,
          body: formData,
          credentials: 'include',
          signal: controller.signal,
        }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.mediaUrl) {
        return {
          ok: false,
          error: data?.error || `Media upload failed (HTTP ${res.status}).`,
        };
      }
      return {
        ok: true,
        mediaUrl: data.mediaUrl,
        mimeType: data.mimeType || file.type,
        size: Number(data.size || file.size),
        isVideo: Boolean(data.isVideo),
      };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { ok: false, error: 'Media upload timed out. Try a smaller file or stronger connection.' };
      }
      return { ok: false, error: String(err?.message || 'Unable to upload media file.') };
    } finally {
      clearTimeout(timer);
    }
  },

  async publishOrScheduleSocialPost(payload: {
    id?: string;
    platforms: SocialPlatformId[];
    content: string;
    mediaUrl?: string;
    mediaDataUrl?: string;
    mediaMimeType?: string;
    mediaAlt?: string;
    whatsappRecipient?: string;
    linkedProductId?: string;
    linkedProductName?: string;
    tiktokOptions?: TikTokPostOptions;
    mode: 'publish' | 'schedule' | 'draft';
    scheduledFor?: string;
  }): Promise<{ ok: boolean; post?: SocialScheduledPost; error?: string }> {
    const { headers, email } = getAuthHeaders();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const query = email ? `?email=${encodeURIComponent(email)}` : '';
      const res = await fetch(buildIntegrationsApiUrl(`/api/integrations/social/publish${query}`), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        credentials: 'include',
        signal: controller.signal,
      });
      const data: any = await res.json().catch(() => null);
      if (data?.post) {
        StorageService.unmarkSocialPostDeleted(data.post.id);
        StorageService.saveSocialPost(data.post);
      }
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          post: data?.post,
          error: data?.error || `Publish failed (HTTP ${res.status}).`,
        };
      }
      return { ok: true, post: data.post };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return {
          ok: false,
          error: 'Publishing timed out waiting on a social network. Check Queue to see which channels completed.',
        };
      }
      return { ok: false, error: String(err?.message || 'Unable to publish post.') };
    } finally {
      clearTimeout(timer);
    }
  },

  async getTikTokCreatorInfo(): Promise<{
    ok: boolean;
    creatorInfo?: TikTokCreatorInfo;
    error?: string;
  }> {
    const { headers, email } = getAuthHeaders();
    const query = email ? `?email=${encodeURIComponent(email)}` : '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(buildIntegrationsApiUrl(`/api/integrations/social/tiktok/creator-info${query}`), {
        method: 'GET',
        headers,
        credentials: 'include',
        signal: controller.signal,
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.creatorInfo) {
        return {
          ok: false,
          error: data?.error || `Could not load TikTok creator settings (HTTP ${res.status}).`,
        };
      }
      return { ok: true, creatorInfo: data.creatorInfo as TikTokCreatorInfo };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.name === 'AbortError'
          ? 'Timed out loading TikTok account settings. Tap Refresh to try again.'
          : String(err?.message || 'Unable to load TikTok account settings.'),
      };
    } finally {
      clearTimeout(timer);
    }
  },

  async getTikTokPublishStatus(publishId: string): Promise<{
    ok: boolean;
    publishStatus?: TikTokPublishStatus;
    error?: string;
  }> {
    const { headers, email } = getAuthHeaders();
    const params = new URLSearchParams({ publishId });
    if (email) params.set('email', email);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/social/tiktok/publish-status?${params.toString()}`),
        {
          method: 'GET',
          headers,
          credentials: 'include',
          signal: controller.signal,
        }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.publishStatus) {
        return {
          ok: false,
          error: data?.error || `Could not check TikTok publish status (HTTP ${res.status}).`,
        };
      }
      return { ok: true, publishStatus: data.publishStatus as TikTokPublishStatus };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Unable to check TikTok publish status.') };
    } finally {
      clearTimeout(timer);
    }
  },

  async deleteSocialPost(id: string): Promise<{ ok: boolean; error?: string }> {
    StorageService.deleteSocialPost(id);
    const { headers, email } = getAuthHeaders();
    const query = email ? `?email=${encodeURIComponent(email)}` : '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      let res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/social/posts/${encodeURIComponent(id)}${query}`),
        {
          method: 'DELETE',
          headers,
          credentials: 'include',
          signal: controller.signal,
        }
      );
      if (!res.ok) {
        res = await fetch(buildIntegrationsApiUrl(`/api/integrations/social/posts/delete${query}`), {
          method: 'POST',
          headers,
          body: JSON.stringify({ id }),
          credentials: 'include',
          signal: controller.signal,
        });
      }
      const data: any = await res.json().catch(() => null);
      if (!res.ok && res.status !== 404) {
        return { ok: false, error: data?.error || `Delete failed (HTTP ${res.status}).` };
      }
      return { ok: true };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { ok: false, error: 'Delete request timed out, removed from local view.' };
      }
      return { ok: false, error: String(err?.message || 'Could not reach server to delete post.') };
    } finally {
      clearTimeout(timer);
    }
  },

  async refreshSocialAnalytics(params?: {
    range?: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'this_year' | 'custom';
    startDate?: string;
    endDate?: string;
  }): Promise<{
    ok: boolean;
    error?: string;
    rows?: Array<{
      platform: SocialPlatformId;
      analytics: SocialAccountAnalytics;
      accountName?: string;
      handle?: string;
    }>;
    refreshedAt?: string;
    rangeApplied?: { startDate: string; endDate: string; label?: string } | null;
  }> {
    const { headers } = getAuthHeaders();
    try {
      const qs = new URLSearchParams();
      if (params?.range) qs.set('range', params.range);
      if (params?.startDate) qs.set('startDate', params.startDate);
      if (params?.endDate) qs.set('endDate', params.endDate);
      const query = qs.toString();
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/social/analytics${query ? `?${query}` : ''}`),
        {
          method: 'GET',
          headers,
        }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }
      const rows = Array.isArray(data.analytics) ? data.analytics : [];
      if (rows.length > 0 && !params?.range) {
        const current = StorageService.getSocialConnections();
        const byPlat = new Map(current.map((c) => [c.platform, c]));
        for (const row of rows) {
          const prev = byPlat.get(row.platform);
          if (prev) {
            byPlat.set(row.platform, {
              ...prev,
              accountName: row.accountName || prev.accountName,
              handle: row.handle || prev.handle,
              analytics: row.analytics,
              lastAnalyticsSyncAt: data.refreshedAt || new Date().toISOString(),
            });
          }
        }
        StorageService.saveSocialConnections(Array.from(byPlat.values()));
      }
      return {
        ok: true,
        rows,
        refreshedAt: data.refreshedAt,
        rangeApplied: data.rangeApplied || null,
      };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Analytics refresh failed.') };
    }
  },

  async fetchBlueskyPosts(limit = 20): Promise<{
    ok: boolean;
    posts: BlueskyFeedPost[];
    analytics?: SocialAccountAnalytics;
    displayName?: string;
    handle?: string;
    error?: string;
  }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/bluesky/posts?limit=${encodeURIComponent(String(limit))}`),
        { method: 'GET', headers }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          posts: [],
          error: data?.error || `Failed to load Bluesky posts (HTTP ${res.status}).`,
        };
      }
      if (data.analytics) {
        const current = StorageService.getSocialConnections();
        const next = current.map((c) =>
          c.platform === 'bluesky'
            ? {
                ...c,
                accountName: data.displayName || c.accountName,
                handle: data.handle || c.handle,
                analytics: data.analytics,
                lastAnalyticsSyncAt: new Date().toISOString(),
              }
            : c
        );
        StorageService.saveSocialConnections(next);
      }
      return {
        ok: true,
        posts: Array.isArray(data.posts) ? data.posts : [],
        analytics: data.analytics,
        displayName: data.displayName,
        handle: data.handle,
      };
    } catch (err: any) {
      return { ok: false, posts: [], error: String(err?.message || 'Could not load Bluesky posts.') };
    }
  },

  async startGoogleOAuthPopup(
    serviceId: GoogleIntegrationId,
    signal?: AbortSignal
  ): Promise<{ ok: boolean; error?: string; cancelled?: boolean }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Sign in to Briivu first.' };
    }
    const isNative = Capacitor.isNativePlatform();
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    let preopenedPopup: Window | null = null;
    if (!isNative && !isMobile) {
      try {
        const w = 540;
        const h = 680;
        const left = Math.max(0, (window.screen.width - w) / 2);
        const top = Math.max(0, (window.screen.height - h) / 2);
        preopenedPopup = window.open(
          'about:blank',
          `briivu_google_${serviceId}`,
          `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`
        );
        if (preopenedPopup) {
          preopenedPopup.document.title = `Connecting Google...`;
          preopenedPopup.document.body.innerHTML =
            '<div style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:90vh;color:#0f172a;font-size:14px;">Opening Google authorization...</div>';
        }
      } catch {
        preopenedPopup = null;
      }
    }
    try {
      const qs = new URLSearchParams({ service: serviceId, email });
      const res = await fetch(
        buildIntegrationsApiUrl(`/api/integrations/google/oauth/url?${qs.toString()}`),
        { method: 'GET', headers, credentials: 'include', signal, cache: 'no-store' }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.authUrl) {
        try {
          preopenedPopup?.close();
        } catch {}
        return { ok: false, error: data?.error || 'Could not start Google OAuth flow.' };
      }

      let prevOAuthMs = 0;
      let prevConnMs = 0;
      try {
        const rawCache = window.localStorage.getItem(getGoogleConnectionsCacheKey());
        if (rawCache) {
          const parsedCache = JSON.parse(rawCache) as GoogleIntegrationConnection[];
          const prevConn = Array.isArray(parsedCache)
            ? parsedCache.find((c) => c.serviceId === serviceId)
            : undefined;
          if (prevConn?.lastOAuthAt) {
            const p = Date.parse(prevConn.lastOAuthAt);
            if (!Number.isNaN(p)) prevOAuthMs = p;
          }
          if (prevConn?.connectedAt) {
            const p = Date.parse(prevConn.connectedAt);
            if (!Number.isNaN(p)) prevConnMs = p;
          }
        }
      } catch {}

      return await launchAndAwaitOAuth({
        authUrl: String(data.authUrl),
        windowName: `briivu_google_${serviceId}`,
        expectedProvider: `google:${serviceId}`,
        timeoutLabel: serviceId,
        signal,
        preopenedPopup,
        isConnectedCheck: async (startedAt) => {
          const status = await IntegrationsService.fetchIntegrationsStatus();
          if (!status.ok || !Array.isArray(status.googleConnections)) return false;
          const conn = status.googleConnections.find((c) => c.serviceId === serviceId);
          if (!conn?.connected) return false;
          if (conn.lastOAuthAt) {
            const oauthTs = Date.parse(conn.lastOAuthAt);
            if (Number.isNaN(oauthTs)) return false;
            if (prevOAuthMs > 0) {
              return oauthTs > prevOAuthMs;
            }
            return oauthTs >= startedAt - 30000;
          }
          if (!conn.connectedAt) return false;
          const ts = Date.parse(conn.connectedAt);
          if (Number.isNaN(ts)) return false;
          if (prevConnMs > 0 && ts <= prevConnMs) return false;
          return ts >= startedAt - 5000;
        },
      });
    } catch (err: any) {
      try {
        preopenedPopup?.close();
      } catch {}
      if (err?.name === 'AbortError') {
        return { ok: false, cancelled: true, error: 'Authorization cancelled.' };
      }
      return { ok: false, error: String(err?.message || 'Google OAuth launch error.') };
    }
  },

  async saveGoogleConfig(payload: {
    serviceId: GoogleIntegrationId;
    propertyId?: string;
    measurementId?: string;
    customerId?: string;
    loginCustomerId?: string;
    merchantId?: string;
    spreadsheetId?: string;
    publisherId?: string;
    defaultAddress?: string;
    developerToken?: string;
    mapsApiKey?: string;
  }): Promise<{ ok: boolean; connection?: GoogleIntegrationConnection; error?: string }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Sign in to Briivu first.' };
    }
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/google/save-config'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.error || `Save failed (HTTP ${res.status}).` };
      }
      return { ok: true, connection: data.connection };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Could not save Google integration settings.') };
    }
  },

  async disconnectGoogleService(serviceId: GoogleIntegrationId): Promise<boolean> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/google/disconnect'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ serviceId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async runGoogleAction(
    serviceId: GoogleIntegrationId,
    action = 'fetch',
    payload?: Record<string, any>
  ): Promise<{
    ok: boolean;
    result?: any;
    error?: string;
    needsMerchantReauth?: boolean;
    needsMerchantApiEnable?: boolean;
    needsMerchantId?: boolean;
    noMerchantAccount?: boolean;
    needsPickerGrant?: boolean;
    needsSheetsReauth?: boolean;
    merchantAccounts?: Array<{ merchantId: string; accountName: string }>;
  }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Sign in to Briivu first.' };
    }
    const controller = new AbortController();
    const recipientCount = Array.isArray(payload?.recipients) ? payload.recipients.length : 1;
    const timeoutMs =
      action === 'send_bulk'
        ? Math.min(60000, Math.max(25000, recipientCount * 10000))
        : 30000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(buildIntegrationsApiUrl('/api/integrations/google/action'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ serviceId, action, payload }),
        signal: controller.signal,
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        if (data?.error) {
          return {
            ok: false,
            error: String(data.error),
            ...(data.needsMerchantReauth ? { needsMerchantReauth: true } : {}),
            ...(data.needsMerchantApiEnable ? { needsMerchantApiEnable: true } : {}),
            ...(data.needsMerchantId ? { needsMerchantId: true } : {}),
            ...(data.noMerchantAccount ? { noMerchantAccount: true } : {}),
            ...(data.needsPickerGrant ? { needsPickerGrant: true } : {}),
            ...(data.needsSheetsReauth ? { needsSheetsReauth: true } : {}),
            ...(Array.isArray(data.merchantAccounts) ? { merchantAccounts: data.merchantAccounts } : {}),
          };
        }
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          return {
            ok: false,
            error:
              serviceId === 'gmail-api' && (action === 'send' || action === 'send_bulk' || action === 'send_test')
                ? `Temporary server gateway timeout (HTTP ${res.status}). Check your Gmail Sent folder before retrying so you don't send duplicates.`
                : `Temporary server gateway error (HTTP ${res.status}). Please wait a moment and try again.`,
          };
        }
        return { ok: false, error: `Request failed (HTTP ${res.status}).` };
      }
      return { ok: true, result: data.result };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return {
          ok: false,
          error:
            serviceId === 'gmail-api' && (action === 'send' || action === 'send_bulk' || action === 'send_test')
              ? 'Sending timed out after waiting for Gmail. Check your Gmail Sent folder before retrying.'
              : 'Request timed out. Please check your connection and try again.',
        };
      }
      return { ok: false, error: String(err?.message || 'Google API request failed.') };
    } finally {
      clearTimeout(timer);
    }
  },

  getRecentFiscalLogs(): EfrisFiscalLog[] {
    return StorageService.getEfrisFiscalLogs();
  },
};
