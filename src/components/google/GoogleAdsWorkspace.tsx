import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  Megaphone,
  Package,
  Pause,
  Play,
  PlusCircle,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { InventoryProduct } from '../../types';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

interface AdsCustomerOption {
  id: string;
  descriptiveName: string;
  currencyCode?: string;
  manager?: boolean;
  managerId?: string;
}

interface AdsCampaignRow {
  id: string;
  name: string;
  status: string;
  channelType?: string;
  dailyBudget?: number;
  impressions: number;
  clicks: number;
  ctr?: number;
  averageCpc?: number;
  conversions?: number;
  cost: number;
}

interface BoostedProductRecord {
  campaignId: string;
  campaignName: string;
  source: 'briivu' | 'external';
  productId?: string;
  productName: string;
  price?: number;
  currency?: string;
  landingUrl: string;
  dailyBudget: number;
  durationDays?: number;
  status: string;
  createdAt: string;
  imageUrl?: string;
}

type WorkspaceTab = 'boost' | 'results' | 'accounts';

const DATE_RANGES: Array<{ id: 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH'; label: string }> = [
  { id: 'LAST_7_DAYS', label: 'Last 7 Days' },
  { id: 'LAST_30_DAYS', label: 'Last 30 Days' },
  { id: 'THIS_MONTH', label: 'This Month' },
];

const LOCAL_BOOST_IMAGES_KEY = 'briivu_google_ads_boost_images_v1';

function getScopedBoostImagesKey(): string {
  try {
    const raw = localStorage.getItem('brivu_active_branch_id_v1');
    const parsed = raw ? JSON.parse(raw) : 'main';
    const branchId = typeof parsed === 'string' && parsed.trim() ? parsed.trim() : 'main';
    return branchId === 'main' || branchId === 'all'
      ? LOCAL_BOOST_IMAGES_KEY
      : `${LOCAL_BOOST_IMAGES_KEY}__branch_${branchId}`;
  } catch {
    return LOCAL_BOOST_IMAGES_KEY;
  }
}

function loadBoostImages(): Record<string, string> {
  try {
    const raw = localStorage.getItem(getScopedBoostImagesKey());
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveBoostImage(campaignId: string, imageUrl?: string) {
  if (!campaignId || !imageUrl) return;
  try {
    const current = loadBoostImages();
    current[campaignId] = imageUrl;
    const keys = Object.keys(current);
    if (keys.length > 40) {
      for (const oldKey of keys.slice(0, keys.length - 40)) {
        delete current[oldKey];
      }
    }
    localStorage.setItem(getScopedBoostImagesKey(), JSON.stringify(current));
  } catch {
    // Ignore storage quota issues
  }
}

async function compressUploadedImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxSide = 600;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function isSafeHttpUrl(raw?: string): boolean {
  return Boolean(raw && /^https?:\/\/[^\s]+$/i.test(raw.trim()));
}

export const GoogleAdsWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
}) => {
  const initialSummary = connection?.lastSummary || {};
  const [customerId, setCustomerId] = useState(connection?.config?.customerId || '');
  const [loginCustomerId, setLoginCustomerId] = useState(connection?.config?.loginCustomerId || '');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    connection?.connected ? 'boost' : 'accounts'
  );
  const [dateRange, setDateRange] = useState<'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH'>(
    initialSummary.dateRange || 'LAST_30_DAYS'
  );
  const [customers, setCustomers] = useState<AdsCustomerOption[]>(
    Array.isArray(initialSummary.customers)
      ? initialSummary.customers
      : Array.isArray(initialSummary.customerIds)
        ? initialSummary.customerIds.map((id: string) => ({ id, descriptiveName: `Ad Account ${id}` }))
        : []
  );
  const [campaigns, setCampaigns] = useState<AdsCampaignRow[]>(
    Array.isArray(initialSummary.campaigns) ? initialSummary.campaigns : []
  );
  const [boostedProducts, setBoostedProducts] = useState<BoostedProductRecord[]>(
    Array.isArray(initialSummary.boostedProducts) ? initialSummary.boostedProducts : []
  );
  const [boostImages, setBoostImages] = useState<Record<string, string>>(() => loadBoostImages());
  const [searchTerm, setSearchTerm] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsgState] = useState('');
  const setErrorMsg = (msg: string) => {
    setErrorMsgState(msg);
    if (msg) onBanner('error', msg);
  };
  const autoDiscoveredRef = useRef(false);

  // Account creation form state (uses OAuth manager account automatically)
  const [newAcctName, setNewAcctName] = useState(`${business.name || 'Briivu'} Ads Account`);
  const [newAcctCurrency, setNewAcctCurrency] = useState(business.currency || 'UGX');
  const [newAcctTimezone, setNewAcctTimezone] = useState('Africa/Kampala');

  // Briivu catalog & default landing URL
  const inventoryProducts = useMemo(() => StorageService.getInventoryProducts(), []);
  const defaultStoreUrl = useMemo(() => {
    const rawSite = (business.website || '').trim();
    if (isSafeHttpUrl(rawSite)) return rawSite;
    if (rawSite && !rawSite.includes(' ')) return `https://${rawSite}`;
    const webItems = StorageService.getWebsitesQrItems();
    const firstWeb = webItems.find((w) => isSafeHttpUrl(w.url));
    if (firstWeb?.url) return firstWeb.url;
    return 'https://briivu.com';
  }, [business.website]);

  // Boost campaign builder state
  const [productSource, setProductSource] = useState<'briivu' | 'external'>(
    inventoryProducts.length > 0 ? 'briivu' : 'external'
  );
  const [productQuery, setProductQuery] = useState('');
  const [selectedBriivuProductId, setSelectedBriivuProductId] = useState<string>(
    inventoryProducts[0]?.id || ''
  );
  const [extProductName, setExtProductName] = useState('');
  const [extProductPrice, setExtProductPrice] = useState('');
  const [extProductDesc, setExtProductDesc] = useState('');
  const [extProductImage, setExtProductImage] = useState('');

  const [campaignName, setCampaignName] = useState('');
  const [landingUrl, setLandingUrl] = useState(defaultStoreUrl);
  const [headline1, setHeadline1] = useState('');
  const [headline2, setHeadline2] = useState('');
  const [headline3, setHeadline3] = useState('');
  const [description1, setDescription1] = useState('');
  const [description2, setDescription2] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [dailyBudget, setDailyBudget] = useState<number>(10);
  const [durationDays, setDurationDays] = useState<number>(7);
  const [launchStatus, setLaunchStatus] = useState<'PAUSED' | 'ENABLED'>('PAUSED');

  const selectedBriivuProduct = useMemo(
    () => inventoryProducts.find((p) => p.id === selectedBriivuProductId) || null,
    [inventoryProducts, selectedBriivuProductId]
  );

  const selectedCustomerObj = customers.find((c) => c.id === customerId);
  const adsCurrency = selectedCustomerObj?.currencyCode || business.currency || 'USD';
  const isConnected = Boolean(connection?.connected);
  const discoveredManagerAccount = useMemo(
    () => customers.find((c) => c.manager) || null,
    [customers]
  );

  // Sync local state when OAuth connection refreshes
  useEffect(() => {
    const nextCfgCid = connection?.config?.customerId || '';
    const nextCfgMgr = connection?.config?.loginCustomerId || '';
    const nextCustomers: AdsCustomerOption[] = Array.isArray(connection?.lastSummary?.customers)
      ? connection.lastSummary.customers
      : [];
    if (nextCustomers.length > 0) setCustomers(nextCustomers);
    if (nextCfgCid && !customerId) setCustomerId(nextCfgCid);
    if (nextCfgMgr && !loginCustomerId) setLoginCustomerId(nextCfgMgr);
    if (!connection?.connected) {
      autoDiscoveredRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection?.connected, connection?.config?.customerId, connection?.lastSummary?.customers]);

  // Sync smart defaults whenever user selects a Briivu product
  const applyProductDefaults = (prod: InventoryProduct) => {
    const cleanName = prod.name.trim();
    const cur = business.currency || 'UGX';
    const priceLabel = prod.sellingPrice
      ? `${Number(prod.sellingPrice).toLocaleString()} ${cur}`
      : 'Best Price';
    const bizName = (business.name || 'Our Shop').trim();
    setSelectedBriivuProductId(prod.id);
    setCampaignName(`Boost: ${cleanName}`.slice(0, 100));
    setHeadline1(cleanName.slice(0, 30));
    setHeadline2(`Only ${priceLabel}`.slice(0, 30));
    setHeadline3(`Shop ${bizName}`.slice(0, 30));
    setDescription1(
      (prod.description || `Order ${cleanName} today from ${bizName}. Fast, reliable service.`).slice(0, 90)
    );
    setDescription2(
      `${cleanName} available now at ${priceLabel}. Visit us or order online today.`.slice(0, 90)
    );
    setKeywordsText(`buy ${cleanName.toLowerCase()}, ${cleanName.toLowerCase()} price, ${bizName.toLowerCase()}`);
  };

  useEffect(() => {
    if (productSource === 'briivu' && selectedBriivuProduct && !campaignName) {
      applyProductDefaults(selectedBriivuProduct);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBriivuProductId, productSource]);

  const applyExternalDefaults = (name: string, price: string, desc: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const bizName = (business.name || 'Briivu Store').trim();
    const priceStr = price.trim() ? `${price.trim()} ${adsCurrency}` : 'Special Offer';
    setCampaignName(`Boost: ${cleanName}`.slice(0, 100));
    setHeadline1(cleanName.slice(0, 30));
    setHeadline2(`Get It · ${priceStr}`.slice(0, 30));
    setHeadline3(`Order Online Today`.slice(0, 30));
    setDescription1(
      (desc.trim() || `Shop ${cleanName} today from ${bizName}. Quality guaranteed & quick delivery.`).slice(0, 90)
    );
    setDescription2(
      `Discover ${cleanName} (${priceStr}). Click now to view details and order online.`.slice(0, 90)
    );
    setKeywordsText(`buy ${cleanName.toLowerCase()}, ${cleanName.toLowerCase()} online`);
  };

  const recentSalesRevenue = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return StorageService.getInventorySales()
      .filter((s) => {
        const ts = Date.parse(s.createdAt || s.date);
        return !Number.isNaN(ts) && ts >= cutoff;
      })
      .reduce((sum, s) => sum + Number(s.totalPrice || 0), 0);
  }, []);

  const totals = useMemo(() => {
    const sum = campaigns.reduce(
      (acc, c) => ({
        impressions: acc.impressions + Number(c.impressions || 0),
        clicks: acc.clicks + Number(c.clicks || 0),
        conversions: acc.conversions + Number(c.conversions || 0),
        cost: acc.cost + Number(c.cost || 0),
      }),
      { impressions: 0, clicks: 0, conversions: 0, cost: 0 }
    );
    const ctr = sum.impressions > 0 ? (sum.clicks / sum.impressions) * 100 : 0;
    return { ...sum, ctr };
  }, [campaigns]);

  const handleFindAccounts = async (silent = false) => {
    setBusy('accounts');
    if (!silent) setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-ads', 'list_customers', {});
    setBusy(null);
    if (res.ok && res.result) {
      const found: AdsCustomerOption[] = Array.isArray(res.result.customers)
        ? res.result.customers
        : Array.isArray(res.result.customerIds)
          ? res.result.customerIds.map((id: string) => ({ id, descriptiveName: `Ad Account ${id}` }))
          : [];
      setCustomers(found);
      const preferredCid =
        res.result.customerId ||
        found.find((c) => !c.manager)?.id ||
        found[0]?.id ||
        '';
      if (preferredCid) {
        const picked = found.find((c) => c.id === preferredCid);
        setCustomerId(preferredCid);
        if (picked?.managerId) setLoginCustomerId(picked.managerId);
        if (silent) {
          void handleLoadCampaigns(preferredCid, undefined, picked?.managerId || '');
        }
      }
      await onRefreshStatus();
      if (!silent) {
        onBanner(
          'success',
          found.length > 0
            ? `Found ${found.length} Google Ads account(s) via Google OAuth.`
            : 'Connected via Google OAuth, but no Google Ads accounts were found on this Google login yet.'
        );
      }
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load your Google Ads accounts from Google OAuth.');
    }
  };

  useEffect(() => {
    if (isConnected && customers.length === 0 && !autoDiscoveredRef.current) {
      autoDiscoveredRef.current = true;
      void handleFindAccounts(true);
    } else if (isConnected && customerId && campaigns.length === 0 && !autoDiscoveredRef.current) {
      autoDiscoveredRef.current = true;
      void handleLoadCampaigns(customerId, undefined, loginCustomerId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]);

  const handleSelectAccount = async (acct: AdsCustomerOption) => {
    setCustomerId(acct.id);
    const mgr = acct.managerId || '';
    setLoginCustomerId(mgr);
    await IntegrationsService.saveGoogleConfig({
      serviceId: 'google-ads',
      customerId: acct.id,
      loginCustomerId: mgr || undefined,
    });
    await handleLoadCampaigns(acct.id, undefined, mgr);
    onBanner('success', `Switched active Google Ads account to ${acct.descriptiveName}.`);
  };

  const handleCreateAdAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected) {
      onOAuthConnect();
      return;
    }
    if (!newAcctName.trim()) {
      setErrorMsg('Enter a name for the new Google Ads account.');
      return;
    }
    setBusy('create-account');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-ads', 'create_account', {
      descriptiveName: newAcctName.trim(),
      currencyCode: newAcctCurrency.trim().toUpperCase(),
      timeZone: newAcctTimezone.trim(),
      managerCustomerId: discoveredManagerAccount?.id || loginCustomerId || undefined,
    });
    setBusy(null);
    if (res.ok && res.result) {
      const nextCid = String(res.result.customerId || '');
      if (nextCid) setCustomerId(nextCid);
      if (Array.isArray(res.result.customers)) setCustomers(res.result.customers);
      if (res.result.managerCustomerId) setLoginCustomerId(res.result.managerCustomerId);
      await onRefreshStatus();
      onBanner('success', `Created Google Ads account ${newAcctName}.`);
      setActiveTab('boost');
    } else {
      setErrorMsg(res.error || 'Could not create Google Ads account.');
    }
  };

  const handleLoadCampaigns = async (
    targetCustomerId?: string,
    rangeOverride?: 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH',
    managerOverride?: string
  ) => {
    const cid = (targetCustomerId ?? customerId).replace(/[^0-9]/g, '');
    if (!cid) {
      setErrorMsg('Connect your Google Ads account with Google OAuth first.');
      return;
    }
    setBusy('campaigns');
    setErrorMsg('');
    const activeMgr = managerOverride ?? loginCustomerId;
    const res = await IntegrationsService.runGoogleAction('google-ads', 'campaigns', {
      customerId: cid,
      loginCustomerId: activeMgr ? activeMgr.trim() : undefined,
      dateRange: rangeOverride || dateRange,
    });
    setBusy(null);
    if (res.ok && res.result) {
      setCampaigns(Array.isArray(res.result.campaigns) ? res.result.campaigns : []);
      if (Array.isArray(res.result.boostedProducts)) {
        setBoostedProducts(res.result.boostedProducts);
      }
      await onRefreshStatus();
    } else {
      setErrorMsg(res.error || 'Could not load Google Ads campaigns.');
    }
  };

  const handleToggleCampaign = async (campaignId: string, name: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'ENABLED' ? 'PAUSED' : 'ENABLED';
    setBusy(`toggle:${campaignId}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-ads', 'toggle_campaign', {
      customerId: customerId.replace(/[^0-9]/g, ''),
      loginCustomerId: loginCustomerId.trim() || undefined,
      campaignId,
      status: nextStatus,
    });
    setBusy(null);
    if (res.ok) {
      setCampaigns((prev) =>
        prev.map((c) => (c.id === campaignId ? { ...c, status: nextStatus } : c))
      );
      setBoostedProducts((prev) =>
        prev.map((b) => (b.campaignId === campaignId ? { ...b, status: nextStatus } : b))
      );
      onBanner(
        'success',
        `Campaign "${name}" ${nextStatus === 'ENABLED' ? 'enabled' : 'paused'}.`
      );
    } else {
      setErrorMsg(res.error || 'Could not update campaign status.');
    }
  };

  const handleExternalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressUploadedImage(file);
      setExtProductImage(dataUrl);
    } catch (err: any) {
      setErrorMsg(String(err?.message || 'Could not process uploaded image.'));
    }
  };

  const handleLaunchBoost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected) {
      onOAuthConnect();
      return;
    }
    const cid = customerId.replace(/[^0-9]/g, '');
    if (!cid) {
      setErrorMsg('Select or create a Google Ads account under Ad Accounts first.');
      setActiveTab('accounts');
      return;
    }
    if (!isSafeHttpUrl(landingUrl)) {
      setErrorMsg('Enter a valid destination website or store link starting with https:// or http://');
      return;
    }
    const activeProductName =
      productSource === 'briivu'
        ? selectedBriivuProduct?.name || ''
        : extProductName.trim();
    if (!activeProductName) {
      setErrorMsg(
        productSource === 'briivu'
          ? 'Select a Briivu product to boost.'
          : 'Enter a name for your external product.'
      );
      return;
    }
    const headlines = [headline1, headline2, headline3].map((h) => h.trim()).filter(Boolean);
    const descriptions = [description1, description2].map((d) => d.trim()).filter(Boolean);
    if (headlines.length < 3 || descriptions.length < 2) {
      setErrorMsg('Fill in all 3 ad headlines and 2 descriptions.');
      return;
    }

    setBusy('boost');
    setErrorMsg('');
    const activePrice =
      productSource === 'briivu'
        ? Number(selectedBriivuProduct?.sellingPrice || 0)
        : extProductPrice
          ? Number(extProductPrice)
          : undefined;

    const keywords = keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 12);

    const res = await IntegrationsService.runGoogleAction('google-ads', 'create_boost_campaign', {
      customerId: cid,
      loginCustomerId: loginCustomerId.trim() || undefined,
      campaignName: campaignName.trim() || `Boost: ${activeProductName}`,
      dailyBudget: Number(dailyBudget),
      durationDays: Number(durationDays),
      status: launchStatus,
      landingUrl: landingUrl.trim(),
      headlines,
      descriptions,
      keywords,
      source: productSource,
      productId: productSource === 'briivu' ? selectedBriivuProduct?.id : undefined,
      productName: activeProductName,
      price: activePrice,
      currency: productSource === 'briivu' ? business.currency || 'UGX' : adsCurrency,
    });
    setBusy(null);

    if (res.ok && res.result) {
      const createdId = String(res.result.boost?.campaignId || res.result.campaign?.id || '');
      const previewImg =
        productSource === 'briivu' ? selectedBriivuProduct?.image : extProductImage;
      if (createdId && previewImg) {
        saveBoostImage(createdId, previewImg);
        setBoostImages((prev) => ({ ...prev, [createdId]: previewImg }));
      }
      if (Array.isArray(res.result.boostedProducts)) {
        setBoostedProducts(res.result.boostedProducts);
      }
      if (res.result.campaign) {
        setCampaigns((prev) => [
          res.result.campaign,
          ...prev.filter((c) => c.id !== res.result.campaign.id),
        ]);
      }
      await onRefreshStatus();
      onBanner(
        'success',
        `Boost campaign created for "${activeProductName}" on Google Ads.`
      );
      setActiveTab('results');
    } else {
      setErrorMsg(res.error || 'Could not create Google Ads boost campaign.');
    }
  };

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return inventoryProducts
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q))
      .slice(0, 24);
  }, [inventoryProducts, productQuery]);

  const filteredCampaigns = campaigns.filter((c) =>
    c.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const previewHeadlineList = [
    headline1 || 'Your Product Name',
    headline2 || 'Special Offer Today',
    headline3 || business.name || 'Shop Online',
  ].join(' | ');
  const previewDescText = `${description1 || 'Order directly from our store with fast delivery.'} ${description2 || ''}`.trim();
  const previewThumb =
    productSource === 'briivu' ? selectedBriivuProduct?.image : extProductImage;

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Ads"
        subtitle="Connect or create an Ad Account, boost Briivu or external products & view live results"
        icon={Megaphone}
        accentBg="bg-blue-600 text-white"
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={onOAuthConnect}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Quick OAuth Prompt if not yet connected */}
      {!isConnected && (
        <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>Connect your Google Ads account with Google OAuth</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sign in with Google to automatically connect your Google Ads accounts — no IDs or developer tokens needed.
            </p>
          </div>
          <button
            type="button"
            disabled={isConnecting}
            onClick={onOAuthConnect}
            className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {isConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>{isConnecting ? 'Connecting Google Ads...' : 'Connect with Google OAuth'}</span>
          </button>
        </div>
      )}

      {/* Quick Account Status Banner + Workspace Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('boost')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'boost'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Boost Product</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('results')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'results'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Results &amp; Campaigns ({campaigns.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'accounts'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Ad Accounts ({customers.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {customerId ? (
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              Active Account: <strong className="text-slate-900 dark:text-white">{selectedCustomerObj?.descriptiveName || 'Connected Ad Account'}</strong>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => (isConnected ? setActiveTab('accounts') : onOAuthConnect())}
              className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
            >
              {isConnected ? 'Choose or create Ad Account →' : 'Sign in with Google →'}
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: BOOST PRODUCT */}
      {activeTab === 'boost' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleLaunchBoost} className="lg:col-span-7 space-y-4">
            {/* Source Selection */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    1. Choose Product to Boost
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pick any product from your Briivu inventory or upload an external product.
                  </p>
                </div>
                <div className="flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setProductSource('briivu')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      productSource === 'briivu'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Briivu Products ({inventoryProducts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductSource('external')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      productSource === 'external'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Upload External Product
                  </button>
                </div>
              </div>

              {productSource === 'briivu' ? (
                <div className="space-y-3">
                  {inventoryProducts.length === 0 ? (
                    <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                      <p>No products in your Briivu inventory yet. Switch to Upload External Product to promote any item right now.</p>
                      <button
                        type="button"
                        onClick={() => setProductSource('external')}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                      >
                        Upload External Product
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={productQuery}
                          onChange={(e) => setProductQuery(e.target.value)}
                          placeholder="Search your Briivu products..."
                          className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                        {filteredProducts.map((prod) => {
                          const selected = prod.id === selectedBriivuProductId;
                          return (
                            <button
                              key={prod.id}
                              type="button"
                              onClick={() => applyProductDefaults(prod)}
                              className={`text-left p-2.5 rounded-lg border flex items-center gap-2.5 transition-colors cursor-pointer ${
                                selected
                                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                            >
                              {prod.image ? (
                                <img
                                  src={prod.image}
                                  alt={prod.name}
                                  className="w-10 h-10 rounded-md object-contain shrink-0 bg-slate-100 dark:bg-slate-800"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-400">
                                  <Package className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {prod.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {Number(prod.sellingPrice || 0).toLocaleString()} {business.currency || 'UGX'} · Stock: {prod.quantity ?? 0}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {extProductImage ? (
                      <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                        <img
                          src={extProductImage}
                          alt="Uploaded product"
                          className="w-full h-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setExtProductImage('')}
                          aria-label="Remove product image"
                          className="absolute top-1 right-1 p-1 rounded bg-slate-950/70 text-white cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="w-20 h-20 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-blue-500 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer shrink-0">
                        <ImagePlus className="w-4 h-4 text-blue-600" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleExternalImageUpload}
                          className="hidden"
                        />
                      </label>
                    )}

                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-[200px]">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          External Product Name
                        </label>
                        <input
                          type="text"
                          value={extProductName}
                          onChange={(e) => {
                            setExtProductName(e.target.value);
                            applyExternalDefaults(e.target.value, extProductPrice, extProductDesc);
                          }}
                          placeholder="e.g. Leather Backpack"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Price ({adsCurrency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={extProductPrice}
                          onChange={(e) => {
                            setExtProductPrice(e.target.value);
                            applyExternalDefaults(extProductName, e.target.value, extProductDesc);
                          }}
                          placeholder="e.g. 85000"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Product Short Summary
                    </label>
                    <input
                      type="text"
                      value={extProductDesc}
                      onChange={(e) => {
                        setExtProductDesc(e.target.value);
                        applyExternalDefaults(extProductName, extProductPrice, e.target.value);
                      }}
                      placeholder="Key benefit or offer (auto-fills ad copy)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product / Store Link (where ad clicks go)
                </label>
                <input
                  type="url"
                  required
                  value={landingUrl}
                  onChange={(e) => setLandingUrl(e.target.value)}
                  placeholder="https://yourstore.com/product"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Ad Copy & Budget */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                2. Ad Headlines, Keywords &amp; Daily Budget
              </h3>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Campaign Name
                </label>
                <input
                  type="text"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="Boost: Product Name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { label: 'Headline 1', val: headline1, set: setHeadline1, ph: 'Product Name' },
                  { label: 'Headline 2', val: headline2, set: setHeadline2, ph: 'Price / Offer' },
                  { label: 'Headline 3', val: headline3, set: setHeadline3, ph: 'Shop Name' },
                ].map((h) => (
                  <div key={h.label}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {h.label}
                      </label>
                      <span className="text-[10px] text-slate-400 tabular-nums">{h.val.length}/30</span>
                    </div>
                    <input
                      type="text"
                      maxLength={30}
                      required
                      value={h.val}
                      onChange={(e) => h.set(e.target.value)}
                      placeholder={h.ph}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { label: 'Description 1', val: description1, set: setDescription1 },
                  { label: 'Description 2', val: description2, set: setDescription2 },
                ].map((d) => (
                  <div key={d.label}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {d.label}
                      </label>
                      <span className="text-[10px] text-slate-400 tabular-nums">{d.val.length}/90</span>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={90}
                      required
                      value={d.val}
                      onChange={(e) => d.set(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Search Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="buy coffee maker, espresso machine price"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Daily Budget ({adsCurrency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    required
                    value={dailyBudget}
                    onChange={(e) => setDailyBudget(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Duration
                  </label>
                  <select
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value={7}>7 Days</option>
                    <option value={14}>14 Days</option>
                    <option value={30}>30 Days</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={launchStatus}
                    onChange={(e) => setLaunchStatus(e.target.value === 'ENABLED' ? 'ENABLED' : 'PAUSED')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="PAUSED">Paused (Review First)</option>
                    <option value="ENABLED">Active Immediately</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy === 'boost' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Rocket className="w-4 h-4" />
                )}
                <span>Boost Product on Google Ads</span>
              </button>
            </div>
          </form>

          {/* Right Column: Live Ad Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Google Ad Preview
                </h3>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Google Search
                </span>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-2">
                <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                  Sponsored
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      {landingUrl || 'https://yourstore.com'}
                    </div>
                    <div className="text-sm font-semibold text-blue-700 dark:text-blue-400 leading-snug">
                      {previewHeadlineList}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {previewDescText}
                    </p>
                  </div>
                  {previewThumb && (
                    <img
                      src={previewThumb}
                      alt="Ad product preview"
                      className="w-16 h-16 rounded-lg object-contain shrink-0 border border-slate-200 dark:border-slate-700"
                    />
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Daily Budget</span>
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {Number(dailyBudget || 0).toLocaleString()} {adsCurrency}/day
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Planned {durationDays}-Day Estimate</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {(Number(dailyBudget || 0) * durationDays).toLocaleString()} {adsCurrency}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Connected Ad Account</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {selectedCustomerObj?.descriptiveName || (customerId ? 'Google Ads Account' : 'Not selected')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RESULTS & CAMPAIGNS */}
      {activeTab === 'results' && (
        <div className="space-y-4">
          {/* KPI Metrics Row */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Ad Spend</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {totals.cost.toLocaleString(undefined, { maximumFractionDigits: 2 })} {adsCurrency}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Impressions</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {totals.impressions.toLocaleString()}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Clicks · CTR</div>
              <div className="text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums mt-1">
                {totals.clicks.toLocaleString()} · {totals.ctr.toFixed(2)}%
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Conversions</div>
              <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                {totals.conversions.toLocaleString(undefined, { maximumFractionDigits: 1 })}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Briivu 30d Sales</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {recentSalesRevenue.toLocaleString()} {business.currency || 'UGX'}
              </div>
            </div>
          </div>

          {/* Boosted Products Inside Briivu */}
          {boostedProducts.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Boosted Products ({boostedProducts.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Live Google Ads reach, clicks, and spend for products boosted from Briivu.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleLoadCampaigns()}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busy === 'campaigns' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Refresh Results</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {boostedProducts.map((item) => {
                  const liveCamp = campaigns.find((c) => c.id === item.campaignId);
                  const liveStatus = liveCamp?.status || item.status;
                  const invProd = item.productId
                    ? inventoryProducts.find((p) => p.id === item.productId)
                    : undefined;
                  const thumb = boostImages[item.campaignId] || invProd?.image || item.imageUrl;
                  return (
                    <div
                      key={item.campaignId}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={item.productName}
                              className="w-11 h-11 rounded-lg object-contain shrink-0 border border-slate-200 dark:border-slate-700"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-400">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.productName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.source === 'briivu' ? 'Briivu Catalog' : 'External Upload'} · {item.dailyBudget.toLocaleString()} {item.currency || adsCurrency}/day
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[11px] font-semibold ${
                              liveStatus === 'ENABLED'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {liveStatus}
                          </span>
                          {(liveStatus === 'ENABLED' || liveStatus === 'PAUSED') && (
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => handleToggleCampaign(item.campaignId, item.productName, liveStatus)}
                              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {liveStatus === 'ENABLED' ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              <span>{liveStatus === 'ENABLED' ? 'Pause' : 'Start'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Impressions</div>
                          <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {(liveCamp?.impressions ?? 0).toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Clicks</div>
                          <div className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                            {(liveCamp?.clicks ?? 0).toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Conv.</div>
                          <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {(liveCamp?.conversions ?? 0).toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Spend</div>
                          <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {(liveCamp?.cost ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Full Campaigns Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {DATE_RANGES.map((dr) => (
                  <button
                    key={dr.id}
                    type="button"
                    onClick={() => {
                      setDateRange(dr.id);
                      if (customerId.trim()) void handleLoadCampaigns(customerId, dr.id);
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                      dateRange === dr.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {dr.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter campaigns..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleLoadCampaigns()}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {busy === 'campaigns' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Sync</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Campaign</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Status</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">Impressions</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">Clicks</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">CTR</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">Spend ({adsCurrency})</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCampaigns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                        No campaigns loaded yet. Boost a product or click Sync to view live results from Google Ads.
                      </td>
                    </tr>
                  ) : (
                    filteredCampaigns.map((camp) => {
                      const isEnabled = camp.status === 'ENABLED';
                      return (
                        <tr key={camp.id} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/70">
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                            <div>{camp.name}</div>
                            {camp.channelType && (
                              <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                {camp.channelType.replace(/_/g, ' ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                isEnabled
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {camp.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {camp.impressions.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {camp.clicks.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {((camp.ctr || 0) * 100).toFixed(2)}%
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                            {camp.cost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {(camp.status === 'ENABLED' || camp.status === 'PAUSED') && (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => handleToggleCampaign(camp.id, camp.name, camp.status)}
                                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                {isEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                                <span>{isEnabled ? 'Pause' : 'Enable'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: OAUTH AD ACCOUNTS & CREATE NEW ACCOUNT */}
      {activeTab === 'accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* OAuth Ad Account Connection & Picker */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Google Ads via Google OAuth
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Sign in with your Google account to automatically detect and pick your Google Ads accounts.
                </p>
              </div>
              {isConnected && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleFindAccounts(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {busy === 'accounts' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Refresh Accounts</span>
                </button>
              )}
            </div>

            {!isConnected ? (
              <div className="p-4 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 space-y-3">
                <div className="text-xs text-sky-900 dark:text-sky-100 leading-relaxed">
                  Connect your Google account using secure Google OAuth. Briivu will automatically load your Google Ads accounts so you can boost products and view results right away.
                </div>
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={onOAuthConnect}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>{isConnecting ? 'Connecting Google OAuth...' : 'Connect Google Ads with OAuth'}</span>
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-emerald-900 dark:text-emerald-100">
                  Signed in as <strong>{connection?.accountEmail || connection?.accountName || 'Google User'}</strong>
                </div>
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={onOAuthConnect}
                  className="text-blue-700 dark:text-blue-300 font-semibold hover:underline cursor-pointer"
                >
                  Switch Google Account
                </button>
              </div>
            )}

            {isConnected && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Your Accessible Google Ads Accounts
                </div>
                {customers.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2">
                    {customers.map((c) => {
                      const active = customerId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectAccount(c)}
                          className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-400'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{c.descriptiveName}</div>
                            <div
                              className={`text-[11px] mt-0.5 ${
                                active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {c.currencyCode || 'USD'} · {c.manager ? 'Manager Account' : 'Ad Account'}
                            </div>
                          </div>
                          {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 text-center space-y-2">
                    <p>
                      {busy === 'accounts'
                        ? 'Checking your Google account for Google Ads accounts...'
                        : 'No Google Ads accounts found on this Google login yet. Create a new account using the panel on the right, then click Refresh Accounts.'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Create New Google Ads Account */}
          <div className="lg:col-span-6 space-y-4">
            {isConnected && discoveredManagerAccount && (
              <form
                onSubmit={handleCreateAdAccount}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Create New Google Ads Account
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Create a dedicated Ad Account directly under your connected manager ({discoveredManagerAccount.descriptiveName}).
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    New Account Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newAcctName}
                    onChange={(e) => setNewAcctName(e.target.value)}
                    placeholder="My Store Ads"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Billing Currency
                    </label>
                    <select
                      value={newAcctCurrency}
                      onChange={(e) => setNewAcctCurrency(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="UGX">UGX</option>
                      <option value="USD">USD</option>
                      <option value="KES">KES</option>
                      <option value="TZS">TZS</option>
                      <option value="RWF">RWF</option>
                      <option value="NGN">NGN</option>
                      <option value="ZAR">ZAR</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Time Zone
                    </label>
                    <input
                      type="text"
                      value={newAcctTimezone}
                      onChange={(e) => setNewAcctTimezone(e.target.value)}
                      placeholder="Africa/Kampala"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {busy === 'create-account' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlusCircle className="w-3.5 h-3.5" />}
                  <span>Create Ad Account</span>
                </button>
              </form>
            )}

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Create a Brand-New Google Ads Account
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  New to Google Ads? Create your Google Ads account in Google, then sign in with Google OAuth here and click Refresh Accounts to start boosting products in Briivu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="https://ads.google.com/um/GetStarted"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Create on Google Ads</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  disabled={isConnecting || busy !== null}
                  onClick={() => (isConnected ? handleFindAccounts(false) : onOAuthConnect())}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isConnected ? 'Refresh Ad Accounts' : 'Connect via Google OAuth'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
