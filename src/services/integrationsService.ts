import {
  BlueskyFeedPost,
  EfrisAccountConfig,
  EfrisFiscalLog,
  EfrisProductMapping,
  EfrisTaxCategory,
  GoogleIntegrationConnection,
  GoogleIntegrationId,
  InventoryProduct,
  SocialAccountAnalytics,
  SocialAccountConnection,
  SocialConfiguredProviders,
  SocialPlatformId,
  SocialScheduledPost,
  VatSettings,
} from '../types';
import { StorageService } from './storage';
import { BrivuAuthService } from './brivuAuthService';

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

export const URA_MEASURE_UNITS: { code: string; label: string }[] = [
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

export const UGA_COMMODITY_CODES: { code: string; name: string; label: string }[] = [
  { code: '50202300', name: 'General Retail & Consumer Goods', label: '50202300 — General retail & drinks' },
  { code: '50202306', name: 'Soft Drinks & Bottled Water', label: '50202306 — Soft drinks & bottled water' },
  { code: '50192700', name: 'Groceries & Packaged Foods', label: '50192700 — Groceries & packaged foods' },
  { code: '50202200', name: 'Alcoholic Beverages & Beer', label: '50202200 — Alcoholic beverages & beer' },
  { code: '53100000', name: 'Clothing & Apparel', label: '53100000 — Clothing & apparel' },
  { code: '43211500', name: 'Electronics & IT Equipment', label: '43211500 — Electronics, phones & IT' },
  { code: '51100000', name: 'Pharmacy & Medical Supplies', label: '51100000 — Pharmacy & medical supplies' },
  { code: '53131600', name: 'Cosmetics & Personal Care', label: '53131600 — Cosmetics & personal care' },
  { code: '30100000', name: 'Hardware & Building Materials', label: '30100000 — Hardware & building materials' },
  { code: '90101501', name: 'Restaurant & Catering Meals', label: '90101501 — Restaurant & catering meals' },
  { code: '90111501', name: 'Hotel & Accommodation Services', label: '90111501 — Hotel & accommodation services' },
  { code: '80101500', name: 'Professional Services', label: '80101500 — Professional & consulting services' },
];

function getWorkerBaseUrl(): string {
  const cfg = StorageService.getCloudflareConfig();
  let base = String(cfg?.workerUrl || 'https://briivu.com').trim().replace(/\/+$/, '');
  if (!base || /localhost|127\.0\.0\.1/i.test(base)) {
    base = 'https://briivu.com';
  }
  return base;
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
        exciseDutyCode: prev?.exciseDutyCode,
        sellingPrice: Number(p.sellingPrice || 0),
        taxRate: typeof prev?.taxRate === 'number' ? prev.taxRate : taxRateFromCategory(taxCat, vat.defaultVatRate),
        syncStatus: prev?.syncStatus || 'pending',
        uraGoodsCode: prev?.uraGoodsCode,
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
    socialConnections?: SocialAccountConnection[];
    googleConnections?: GoogleIntegrationConnection[];
    socialPosts?: SocialScheduledPost[];
    configuredProviders?: SocialConfiguredProviders;
    error?: string;
  }> {
    const { headers, email } = getAuthHeaders();
    if (!email) return { ok: false, error: 'Sign in required' };
    try {
      const res = await fetch(
        `${getWorkerBaseUrl()}/api/integrations/status?email=${encodeURIComponent(email)}`,
        { method: 'GET', headers }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }

      if (data.efrisConfig) {
        const local = StorageService.getEfrisConfig();
        StorageService.saveEfrisConfig({
          ...local,
          ...data.efrisConfig,
          hasApiSecret: Boolean(data.efrisConfig.hasApiSecret),
          secretHint: data.efrisConfig.secretHint || local.secretHint,
        });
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
      if (Array.isArray(data.socialConnections)) {
        StorageService.saveSocialConnections(data.socialConnections);
      }
      if (Array.isArray(data.socialPosts)) {
        const mergedPosts = new Map<string, SocialScheduledPost>();
        for (const lp of StorageService.getSocialPosts()) mergedPosts.set(lp.id, lp);
        for (const rp of data.socialPosts) mergedPosts.set(rp.id, rp);
        mergedPosts.forEach((p) => StorageService.saveSocialPost(p));
      }

      return {
        ok: true,
        efrisConfig: data.efrisConfig,
        efrisMappings: data.efrisMappings,
        socialConnections: data.socialConnections,
        googleConnections: Array.isArray(data.googleConnections) ? data.googleConnections : [],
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
    legalName: string;
    branchName?: string;
    environment: 'sandbox' | 'production';
    integrationMode: 'system_to_system' | 'efris_middleware';
    endpointUrl: string;
    apiSecret?: string;
    autoSyncProducts: boolean;
    autoFiscalizeReceipts: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    const { headers, email } = getAuthHeaders();
    const localPrev = StorageService.getEfrisConfig();
    const localNext: EfrisAccountConfig = {
      ...localPrev,
      connected: true,
      tin: payload.tin,
      deviceNo: payload.deviceNo,
      legalName: payload.legalName,
      branchName: payload.branchName || 'Main Branch',
      environment: payload.environment,
      integrationMode: payload.integrationMode,
      endpointUrl: payload.endpointUrl,
      autoSyncProducts: payload.autoSyncProducts,
      autoFiscalizeReceipts: payload.autoFiscalizeReceipts,
      hasApiSecret: Boolean(payload.apiSecret || localPrev.hasApiSecret),
      updatedAt: new Date().toISOString(),
    };

    if (!email) {
      return {
        ok: false,
        error: 'Sign in to Briivu first so EFRIS credentials can be stored securely on the server.',
      };
    }

    try {
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/efris/connect`, {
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

      StorageService.saveEfrisConfig({
        ...localNext,
        hasApiSecret: Boolean(data.config?.hasApiSecret),
        secretHint: data.config?.secretHint || localNext.secretHint,
        statusMessage: 'Connected to URA EFRIS',
      });
      StorageService.addEfrisFiscalLog({
        actionType: 'connect',
        status: 'success',
        message: `Connected URA TIN ${payload.tin} (${payload.environment})`,
      });
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Unable to reach Briivu server.') };
    }
  },

  async testEfrisConnection(): Promise<{ ok: boolean; message: string }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/efris/test`, {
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
        lastTestedAt: new Date().toISOString(),
        statusMessage: msg,
      });
      StorageService.addEfrisFiscalLog({
        actionType: 'test',
        status: ok ? 'success' : 'error',
        message: msg,
      });
      return { ok, message: msg };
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
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/efris/sync-products`, {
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

  async disconnectEfrisAccount(): Promise<boolean> {
    const { headers } = getAuthHeaders();
    try {
      await fetch(`${getWorkerBaseUrl()}/api/integrations/efris/disconnect`, {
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
      statusMessage: 'Disconnected',
    });
    return true;
  },

  initAutoSyncListener(): () => void {
    if (typeof window === 'undefined' || autoSyncInitialized) {
      return () => {};
    }
    autoSyncInitialized = true;
    const handler = (evt: Event) => {
      const custom = evt as CustomEvent<{ product: InventoryProduct; mapping: EfrisProductMapping }>;
      const mapping = custom?.detail?.mapping;
      const cfg = StorageService.getEfrisConfig();
      if (!mapping || !cfg.connected || !cfg.autoSyncProducts) return;
      void IntegrationsService.syncProductsToEfris([mapping]);
    };
    window.addEventListener('brivu_efris_product_queued', handler);
    return () => {
      autoSyncInitialized = false;
      window.removeEventListener('brivu_efris_product_queued', handler);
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
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/social/connect`, {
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
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/social/connect-env`, {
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
    try {
      const qs = new URLSearchParams({ platform, email });
      if (identifier && identifier.trim()) {
        qs.set('identifier', identifier.trim());
      }
      const res = await fetch(
        `${getWorkerBaseUrl()}/api/integrations/social/oauth/url?${qs.toString()}`,
        { method: 'GET', headers, credentials: 'include', signal }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.authUrl) {
        return { ok: false, error: data?.error || 'Could not start OAuth flow.' };
      }

      const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
      const popup = isMobile
        ? window.open(data.authUrl, `briivu_oauth_${platform}`)
        : (() => {
            const w = 540;
            const h = 680;
            const left = Math.max(0, (window.screen.width - w) / 2);
            const top = Math.max(0, (window.screen.height - h) / 2);
            return window.open(
              data.authUrl,
              `briivu_oauth_${platform}`,
              `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`
            );
          })();
      if (!popup) {
        return { ok: false, error: 'Popup blocked by browser. Please allow popups and try again.' };
      }

      return await new Promise((resolve) => {
        let settled = false;
        const allowedOrigins = new Set([window.location.origin, getWorkerBaseUrl()]);

        const cleanup = () => {
          window.removeEventListener('message', onMsg);
          clearInterval(pollTimer);
          clearTimeout(timeoutTimer);
          if (signal) {
            signal.removeEventListener('abort', onAbort);
          }
        };

        const finish = (result: { ok: boolean; error?: string; cancelled?: boolean }) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(result);
        };

        const onAbort = () => {
          try {
            popup.close();
          } catch {}
          finish({ ok: false, cancelled: true, error: 'Authorization cancelled.' });
        };

        const onMsg = async (event: MessageEvent) => {
          if (!allowedOrigins.has(event.origin)) return;
          const d = event.data;
          if (!d || (d.type !== 'OAUTH_AUTH_SUCCESS' && d.type !== 'OAUTH_AUTH_ERROR')) return;
          try {
            popup.close();
          } catch {}
          if (d.type === 'OAUTH_AUTH_SUCCESS') {
            await IntegrationsService.fetchIntegrationsStatus();
            finish({ ok: true });
          } else {
            finish({ ok: false, error: String(d.error || 'Authorization failed.') });
          }
        };

        const pollTimer = setInterval(() => {
          let isClosed = false;
          try {
            isClosed = Boolean(popup.closed);
          } catch {
            // Cross-origin access errors must not stall forever
            isClosed = false;
          }
          if (isClosed) {
            void IntegrationsService.fetchIntegrationsStatus();
            finish({ ok: false, cancelled: true, error: 'Authorization window closed before completion.' });
          }
        }, 600);

        const timeoutTimer = setTimeout(() => {
          finish({
            ok: false,
            error: `Timed out waiting for ${platform} authorization. If the login page stayed blank, check your app settings and try again.`,
          });
        }, 120000);

        if (signal?.aborted) {
          onAbort();
          return;
        }
        if (signal) {
          signal.addEventListener('abort', onAbort, { once: true });
        }
        window.addEventListener('message', onMsg);
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { ok: false, cancelled: true, error: 'Authorization cancelled.' };
      }
      return { ok: false, error: String(err?.message || 'OAuth launch error.') };
    }
  },

  async disconnectSocialAccount(platform: SocialPlatformId): Promise<boolean> {
    const { headers } = getAuthHeaders();
    try {
      await fetch(`${getWorkerBaseUrl()}/api/integrations/social/disconnect`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ platform }),
      });
    } catch {}
    StorageService.removeSocialConnection(platform);
    return true;
  },

  async publishOrScheduleSocialPost(payload: {
    id?: string;
    platforms: SocialPlatformId[];
    content: string;
    mediaUrl?: string;
    mediaDataUrl?: string;
    mediaMimeType?: string;
    mediaAlt?: string;
    linkedProductId?: string;
    linkedProductName?: string;
    mode: 'publish' | 'schedule' | 'draft';
    scheduledFor?: string;
  }): Promise<{ ok: boolean; post?: SocialScheduledPost; error?: string }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/social/publish`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data: any = await res.json().catch(() => null);
      if (data?.post) {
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
      return { ok: false, error: String(err?.message || 'Unable to publish post.') };
    }
  },

  async deleteSocialPost(id: string): Promise<boolean> {
    const { headers } = getAuthHeaders();
    try {
      await fetch(`${getWorkerBaseUrl()}/api/integrations/social/posts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
    } catch {}
    return StorageService.deleteSocialPost(id);
  },

  async refreshSocialAnalytics(): Promise<{ ok: boolean; error?: string }> {
    const { headers } = getAuthHeaders();
    try {
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/social/analytics`, {
        method: 'GET',
        headers,
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }
      if (Array.isArray(data.analytics)) {
        const current = StorageService.getSocialConnections();
        const byPlat = new Map(current.map((c) => [c.platform, c]));
        for (const row of data.analytics) {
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
      return { ok: true };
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
        `${getWorkerBaseUrl()}/api/integrations/bluesky/posts?limit=${encodeURIComponent(String(limit))}`,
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
    serviceId: GoogleIntegrationId
  ): Promise<{ ok: boolean; error?: string }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Sign in to Briivu first.' };
    }
    try {
      const qs = new URLSearchParams({ service: serviceId, email });
      const res = await fetch(
        `${getWorkerBaseUrl()}/api/integrations/google/oauth/url?${qs.toString()}`,
        { method: 'GET', headers, credentials: 'include' }
      );
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.authUrl) {
        return { ok: false, error: data?.error || 'Could not start Google OAuth flow.' };
      }
      const w = 540;
      const h = 680;
      const left = Math.max(0, (window.screen.width - w) / 2);
      const top = Math.max(0, (window.screen.height - h) / 2);
      const popup = window.open(
        data.authUrl,
        `briivu_google_${serviceId}`,
        `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`
      );
      if (!popup) {
        return { ok: false, error: 'Popup blocked by browser. Please allow popups and try again.' };
      }
      return await new Promise((resolve) => {
        let settled = false;
        const allowedOrigins = new Set([window.location.origin, getWorkerBaseUrl()]);
        const cleanup = () => {
          window.removeEventListener('message', onMsg);
          clearInterval(pollTimer);
        };
        const onMsg = async (event: MessageEvent) => {
          if (!allowedOrigins.has(event.origin)) return;
          const d = event.data;
          if (!d || (d.type !== 'OAUTH_AUTH_SUCCESS' && d.type !== 'OAUTH_AUTH_ERROR')) return;
          settled = true;
          cleanup();
          try {
            popup.close();
          } catch {}
          if (d.type === 'OAUTH_AUTH_SUCCESS') {
            resolve({ ok: true });
          } else {
            resolve({ ok: false, error: String(d.error || 'Google authorization failed.') });
          }
        };
        const pollTimer = setInterval(() => {
          if (popup.closed && !settled) {
            settled = true;
            cleanup();
            resolve({ ok: false, error: 'Authorization window closed before completion.' });
          }
        }, 500);
        window.addEventListener('message', onMsg);
      });
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Google OAuth launch error.') };
    }
  },

  async saveGoogleConfig(payload: {
    serviceId: GoogleIntegrationId;
    propertyId?: string;
    measurementId?: string;
    customerId?: string;
    loginCustomerId?: string;
    hotelCenterAccountId?: string;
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
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/google/save-config`, {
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
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/google/disconnect`, {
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
  ): Promise<{ ok: boolean; result?: any; error?: string }> {
    const { headers, email } = getAuthHeaders();
    if (!email) {
      return { ok: false, error: 'Sign in to Briivu first.' };
    }
    try {
      const res = await fetch(`${getWorkerBaseUrl()}/api/integrations/google/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ serviceId, action, payload }),
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return { ok: false, error: data?.error || `Request failed (HTTP ${res.status}).` };
      }
      return { ok: true, result: data.result };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || 'Google API request failed.') };
    }
  },

  getRecentFiscalLogs(): EfrisFiscalLog[] {
    return StorageService.getEfrisFiscalLogs();
  },
};
