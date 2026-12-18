import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CalendarClock,
  Check,
  Cloud,
  Landmark,
  Link2,
  Loader2,
  Lock,
  PackageCheck,
  Plug,
  Plus,
  Receipt as ReceiptIcon,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  Unplug,
  Video,
} from 'lucide-react';
import {
  BusinessProfile,
  EfrisAccountConfig,
  EfrisFiscalLog,
  EfrisProductMapping,
  EfrisTaxCategory,
  IntegrationsSectionKey,
  SocialAccountConnection,
  SocialPlatformId,
  SocialScheduledPost,
  VatSettings,
} from '../types';
import { StorageService } from '../services/storage';
import {
  IntegrationsService,
  UGA_COMMODITY_CODES,
  URA_MEASURE_UNITS,
} from '../services/integrationsService';
import { SetDefaultPageButton } from './SetDefaultPageButton';

interface IntegrationsScreenProps {
  business: BusinessProfile;
  initialSection?: IntegrationsSectionKey;
  onBack: () => void;
  onOpenGoogleDriveSync: () => void;
  onOpenInventoryStock: () => void;
}

interface SocialPlatformMeta {
  id: SocialPlatformId;
  name: string;
  subtitle: string;
  supportsOAuth: boolean;
  tokenHelp: string;
  accentBg: string;
}

const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    subtitle: 'WhatsApp Business Cloud API broadcasts & product updates',
    supportsOAuth: true,
    tokenHelp: 'Enter Meta Cloud API Permanent Token, Phone Number ID, and Recipient/Channel Phone.',
    accentBg: 'bg-emerald-600 text-white',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    subtitle: 'Publish product promos & posts to your Facebook Business Page',
    supportsOAuth: true,
    tokenHelp: 'Enter Facebook Page Access Token and Page ID (or use OAuth Sign-In).',
    accentBg: 'bg-blue-600 text-white',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    subtitle: 'Post catalog photos & captions to Instagram Business',
    supportsOAuth: true,
    tokenHelp: 'Enter Meta Graph Access Token and Instagram Business Account ID.',
    accentBg: 'bg-pink-600 text-white',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    subtitle: 'Sync Business profile stats & publish photo/product showcases',
    supportsOAuth: true,
    tokenHelp: 'Connect via TikTok OAuth or paste a TikTok Business API Access Token.',
    accentBg: 'bg-slate-900 dark:bg-slate-700 text-white',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: 'Track YouTube channel subscribers, views & video counts',
    supportsOAuth: true,
    tokenHelp: 'Authorize with Google/YouTube OAuth to link your YouTube channel analytics.',
    accentBg: 'bg-red-600 text-white',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    subtitle: 'Publish instant or scheduled catalog posts to Telegram Channels',
    supportsOAuth: false,
    tokenHelp: 'Paste your @BotFather Bot Token and target Channel @username or numeric Chat ID.',
    accentBg: 'bg-sky-600 text-white',
  },
  {
    id: 'threads',
    name: 'Threads',
    subtitle: 'Share announcements & product updates to Meta Threads',
    supportsOAuth: true,
    tokenHelp: 'Connect via Threads OAuth or paste a Threads User Access Token & Account ID.',
    accentBg: 'bg-zinc-900 dark:bg-zinc-700 text-white',
  },
];

const PENDING_GOOGLE_APIS = [
  {
    id: 'google-hotels',
    name: 'Google Hotels API (Pricing & Bookings)',
    category: 'Hospitality & Hotels',
    note: 'Publish real-time room rates, availability, and direct bookings to Google Travel & Maps.',
  },
  {
    id: 'google-maps',
    name: 'Google Maps Platform API',
    category: 'Location & Navigation',
    note: 'Integrate interactive maps, location autocomplete, and distance matrix for deliveries & guests.',
  },
  {
    id: 'google-classroom',
    name: 'Google Classroom API',
    category: 'Education & Schools',
    note: 'Sync student courses, book orders, and campus store fee billing.',
  },
  {
    id: 'google-merchant',
    name: 'Google Merchant Center API (Shopping)',
    category: 'E-commerce',
    note: 'Automatically publish Briivu stock inventory and prices to Google Shopping.',
  },
  {
    id: 'google-analytics',
    name: 'Google Analytics Data API (GA4)',
    category: 'Analytics',
    note: 'Ready for Measurement ID / Property ID once you provide your enabled API list.',
  },
  {
    id: 'google-business-profile',
    name: 'Google Business Profile API',
    category: 'Local Storefront',
    note: 'Ready for shop hours, reviews, and Google Maps storefront sync.',
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets API',
    category: 'Accounting & Exports',
    note: 'Ready for automated ledger, stock, and VAT spreadsheets.',
  },
  {
    id: 'gmail-api',
    name: 'Gmail API',
    category: 'Customer Messaging',
    note: 'Ready for sending branded receipts, invoices, and statements via your Gmail.',
  },
];

export const IntegrationsScreen: React.FC<IntegrationsScreenProps> = ({
  business,
  initialSection = 'hub',
  onBack,
  onOpenGoogleDriveSync,
  onOpenInventoryStock,
}) => {
  const [activeSection, setActiveSection] = useState<IntegrationsSectionKey>(initialSection);
  const [taxTab, setTaxTab] = useState<'vat' | 'efris'>('efris');
  const [socialTab, setSocialTab] = useState<'accounts' | 'composer' | 'queue' | 'analytics'>('accounts');

  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const showBanner = (type: 'success' | 'error' | 'info', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // Tax - VAT
  const [vatSettings, setVatSettings] = useState<VatSettings>(() => StorageService.getVatSettings());
  const [vatPeriod, setVatPeriod] = useState<'month' | 'quarter'>('month');
  const [confirmBulkVat, setConfirmBulkVat] = useState<boolean>(false);

  // Tax - URA EFRIS
  const [efrisConfig, setEfrisConfig] = useState<EfrisAccountConfig>(() => StorageService.getEfrisConfig());
  const [efrisApiSecretInput, setEfrisApiSecretInput] = useState<string>('');
  const [efrisMappings, setEfrisMappings] = useState<EfrisProductMapping[]>(() =>
    IntegrationsService.buildMappingsFromInventory()
  );
  const [efrisLogs, setEfrisLogs] = useState<EfrisFiscalLog[]>(() => StorageService.getEfrisFiscalLogs());
  const [efrisFilter, setEfrisFilter] = useState<'all' | 'pending' | 'synced' | 'error'>('all');
  const [efrisSearch, setEfrisSearch] = useState<string>('');
  const [isEfrisBusy, setIsEfrisBusy] = useState<boolean>(false);
  const [syncingProductId, setSyncingProductId] = useState<string | null>(null);

  // Social Media
  const [socialConnections, setSocialConnections] = useState<SocialAccountConnection[]>(() =>
    StorageService.getSocialConnections()
  );
  const [socialPosts, setSocialPosts] = useState<SocialScheduledPost[]>(() => StorageService.getSocialPosts());
  const [connectModalPlatform, setConnectModalPlatform] = useState<SocialPlatformMeta | null>(null);
  const [tokenForm, setTokenForm] = useState({
    accessToken: '',
    accountId: '',
    handle: '',
    displayName: '',
    chatId: '',
    phoneNumberId: '',
    defaultRecipient: '',
  });
  const [isSocialConnecting, setIsSocialConnecting] = useState<boolean>(false);
  const [isRefreshingAnalytics, setIsRefreshingAnalytics] = useState<boolean>(false);

  // Post Composer
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatformId[]>([]);
  const [postContent, setPostContent] = useState<string>('');
  const [postMediaUrl, setPostMediaUrl] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [postMode, setPostMode] = useState<'publish' | 'schedule' | 'draft'>('publish');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>('');
  const [isPublishingPost, setIsPublishingPost] = useState<boolean>(false);

  const inventoryProducts = useMemo(() => StorageService.getInventoryProducts(), [activeSection, efrisMappings]);

  const reloadLocalIntegrations = () => {
    setVatSettings(StorageService.getVatSettings());
    setEfrisConfig(StorageService.getEfrisConfig());
    setEfrisMappings(IntegrationsService.buildMappingsFromInventory());
    setEfrisLogs(StorageService.getEfrisFiscalLogs());
    setSocialConnections(StorageService.getSocialConnections());
    setSocialPosts(StorageService.getSocialPosts());
  };

  useEffect(() => {
    setActiveSection(initialSection || 'hub');
  }, [initialSection]);

  useEffect(() => {
    void IntegrationsService.fetchIntegrationsStatus().then(() => {
      reloadLocalIntegrations();
    });
    const onChange = () => reloadLocalIntegrations();
    window.addEventListener('brivu_integrations_changed', onChange);
    return () => window.removeEventListener('brivu_integrations_changed', onChange);
  }, []);

  const vatLedger = useMemo(
    () => IntegrationsService.computeUgandaVatLedger(vatPeriod),
    [vatPeriod, vatSettings]
  );

  const filteredEfrisMappings = useMemo(() => {
    const q = efrisSearch.trim().toLowerCase();
    return efrisMappings.filter((m) => {
      if (efrisFilter !== 'all' && m.syncStatus !== efrisFilter) return false;
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        (m.sku || '').toLowerCase().includes(q) ||
        (m.commodityCode || '').toLowerCase().includes(q)
      );
    });
  }, [efrisMappings, efrisFilter, efrisSearch]);

  const connectionByPlatform = useMemo(() => {
    const map = new Map<SocialPlatformId, SocialAccountConnection>();
    for (const c of socialConnections) {
      if (c.connected) map.set(c.platform, c);
    }
    return map;
  }, [socialConnections]);

  const analyticsTotals = useMemo(() => {
    let followers = 0;
    let reach = 0;
    let engagements = 0;
    let postsPublished = socialPosts.filter((p) => p.status === 'published').length;
    for (const c of socialConnections) {
      if (!c.connected || !c.analytics) continue;
      followers += Number(c.analytics.followers || 0);
      reach += Number(c.analytics.reach || 0);
      engagements += Number(c.analytics.engagements || 0);
      postsPublished = Math.max(postsPublished, Number(c.analytics.postsPublished || 0));
    }
    return {
      connectedCount: socialConnections.filter((c) => c.connected).length,
      followers,
      reach,
      engagements,
      postsPublished,
    };
  }, [socialConnections, socialPosts]);

  // Handlers: VAT
  const handleSaveVat = (e: React.FormEvent) => {
    e.preventDefault();
    StorageService.saveVatSettings(vatSettings);
    setVatSettings(StorageService.getVatSettings());
    showBanner('success', 'Uganda VAT settings saved and synced with your business profile.');
  };

  const handleBulkApplyVat = () => {
    const count = IntegrationsService.bulkApplyVatRateToProducts(vatSettings.defaultVatRate);
    setConfirmBulkVat(false);
    setEfrisMappings(IntegrationsService.buildMappingsFromInventory());
    showBanner('success', `Applied ${vatSettings.defaultVatRate}% VAT rate across ${count} stock product(s).`);
  };

  // Handlers: URA EFRIS
  const handleConnectEfris = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsEfrisBusy(true);
    const res = await IntegrationsService.connectEfrisAccount({
      tin: efrisConfig.tin,
      deviceNo: efrisConfig.deviceNo,
      legalName: efrisConfig.legalName,
      branchName: efrisConfig.branchName,
      environment: efrisConfig.environment,
      integrationMode: efrisConfig.integrationMode,
      endpointUrl:
        efrisConfig.endpointUrl || 'https://efristest.ura.go.ug/efrisws/ws/taapp/getInformation',
      apiSecret: efrisApiSecretInput || undefined,
      autoSyncProducts: efrisConfig.autoSyncProducts,
      autoFiscalizeReceipts: efrisConfig.autoFiscalizeReceipts,
    });
    setIsEfrisBusy(false);
    if (res.ok) {
      setEfrisApiSecretInput('');
      reloadLocalIntegrations();
      showBanner('success', `URA EFRIS account TIN ${efrisConfig.tin} saved and connected.`);
    } else {
      showBanner('error', res.error || 'Could not save URA EFRIS credentials.');
    }
  };

  const handleTestEfris = async () => {
    setIsEfrisBusy(true);
    const res = await IntegrationsService.testEfrisConnection();
    setIsEfrisBusy(false);
    reloadLocalIntegrations();
    showBanner(res.ok ? 'success' : 'error', res.message);
  };

  const handleDisconnectEfris = async () => {
    setIsEfrisBusy(true);
    await IntegrationsService.disconnectEfrisAccount();
    setIsEfrisBusy(false);
    reloadLocalIntegrations();
    showBanner('info', 'URA EFRIS account disconnected.');
  };

  const handleUpdateMappingField = (
    productId: string,
    patch: Partial<EfrisProductMapping>
  ) => {
    const next = efrisMappings.map((m) =>
      m.productId === productId ? { ...m, ...patch, syncStatus: 'pending' as const } : m
    );
    setEfrisMappings(next);
    const target = next.find((m) => m.productId === productId);
    if (target) StorageService.saveEfrisProductMapping(target);
  };

  const handleSyncSingleProduct = async (mapping: EfrisProductMapping) => {
    setSyncingProductId(mapping.productId);
    const res = await IntegrationsService.syncProductsToEfris([mapping]);
    setSyncingProductId(null);
    reloadLocalIntegrations();
    showBanner(res.ok ? 'success' : 'error', res.message);
  };

  const handleSyncAllPendingEfris = async () => {
    const targets = efrisMappings.filter((m) => m.syncStatus !== 'synced');
    const batch = targets.length > 0 ? targets : efrisMappings;
    if (batch.length === 0) {
      showBanner('info', 'Add products in Stock first before syncing to URA EFRIS.');
      return;
    }
    setIsEfrisBusy(true);
    const res = await IntegrationsService.syncProductsToEfris(batch);
    setIsEfrisBusy(false);
    reloadLocalIntegrations();
    showBanner(res.ok ? 'success' : 'error', res.message);
  };

  // Handlers: Social Media
  const openSocialConnectModal = (meta: SocialPlatformMeta) => {
    const existing = connectionByPlatform.get(meta.id);
    setTokenForm({
      accessToken: '',
      accountId: existing?.externalAccountId || '',
      handle: existing?.handle || '',
      displayName: existing?.accountName || '',
      chatId: existing?.pageOrChannelId || '',
      phoneNumberId: existing?.pageOrChannelId || '',
      defaultRecipient: '',
    });
    setConnectModalPlatform(meta);
  };

  const handleStartOAuth = async (meta: SocialPlatformMeta) => {
    setIsSocialConnecting(true);
    const res = await IntegrationsService.startSocialOAuthPopup(meta.id);
    setIsSocialConnecting(false);
    if (res.ok) {
      setConnectModalPlatform(null);
      reloadLocalIntegrations();
      showBanner('success', `${meta.name} connected to Briivu.`);
    } else {
      showBanner('error', res.error || `Could not complete ${meta.name} OAuth.`);
    }
  };

  const handleSaveTokenConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectModalPlatform) return;
    setIsSocialConnecting(true);
    const res = await IntegrationsService.connectSocialAccount({
      platform: connectModalPlatform.id,
      accessToken: tokenForm.accessToken,
      accountId: tokenForm.accountId || undefined,
      handle: tokenForm.handle || undefined,
      displayName: tokenForm.displayName || undefined,
      chatId: tokenForm.chatId || undefined,
      phoneNumberId: tokenForm.phoneNumberId || undefined,
      defaultRecipient: tokenForm.defaultRecipient || undefined,
    });
    setIsSocialConnecting(false);
    if (res.ok) {
      const name = connectModalPlatform.name;
      setConnectModalPlatform(null);
      reloadLocalIntegrations();
      showBanner('success', `${name} verified and connected securely.`);
    } else {
      showBanner('error', res.error || 'Could not verify credentials.');
    }
  };

  const handleDisconnectSocial = async (platform: SocialPlatformId) => {
    await IntegrationsService.disconnectSocialAccount(platform);
    setSelectedPlatforms((prev) => prev.filter((p) => p !== platform));
    reloadLocalIntegrations();
    showBanner('info', `Disconnected ${platform}.`);
  };

  const handleToggleComposerPlatform = (platform: SocialPlatformId) => {
    setSelectedPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]
    );
  };

  const handleAttachProduct = (productId: string) => {
    setSelectedProductId(productId);
    const prod = inventoryProducts.find((p) => p.id === productId);
    if (!prod) return;
    const currency = business.currency || 'UGX';
    const ownerEmail = (business.email || '').trim();
    const shopUrl = ownerEmail
      ? `https://briivu.com/qr?email=${encodeURIComponent(ownerEmail)}`
      : 'https://briivu.com';
    const snippet = `${prod.name} — Now available at ${business.name || 'our store'} for ${currency} ${Number(
      prod.sellingPrice || 0
    ).toLocaleString()}! Order directly: ${shopUrl}`;
    setPostContent(snippet);
    if (prod.image && /^https:\/\//i.test(prod.image)) {
      setPostMediaUrl(prod.image);
    }
  };

  const handleSubmitSocialPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = inventoryProducts.find((p) => p.id === selectedProductId);
    setIsPublishingPost(true);
    const res = await IntegrationsService.publishOrScheduleSocialPost({
      platforms: selectedPlatforms,
      content: postContent,
      mediaUrl: postMediaUrl.trim() || undefined,
      linkedProductId: prod?.id,
      linkedProductName: prod?.name,
      mode: postMode,
      scheduledFor:
        postMode === 'schedule' && scheduledDateTime
          ? new Date(scheduledDateTime).toISOString()
          : undefined,
    });
    setIsPublishingPost(false);
    reloadLocalIntegrations();

    if (res.ok) {
      setPostContent('');
      setPostMediaUrl('');
      setSelectedProductId('');
      showBanner(
        'success',
        postMode === 'schedule'
          ? 'Post scheduled! Briivu will auto-publish at the selected time.'
          : postMode === 'draft'
          ? 'Post saved to drafts.'
          : 'Post published to selected channels.'
      );
      setSocialTab('queue');
    } else {
      showBanner('error', res.error || 'Could not publish or schedule post.');
    }
  };

  const handlePublishQueuedNow = async (post: SocialScheduledPost) => {
    setIsPublishingPost(true);
    const res = await IntegrationsService.publishOrScheduleSocialPost({
      id: post.id,
      platforms: post.platforms,
      content: post.content,
      mediaUrl: post.mediaUrl,
      linkedProductId: post.linkedProductId,
      linkedProductName: post.linkedProductName,
      mode: 'publish',
    });
    setIsPublishingPost(false);
    reloadLocalIntegrations();
    showBanner(
      res.ok ? 'success' : 'error',
      res.ok ? 'Queued post published!' : res.error || 'Failed to publish.'
    );
  };

  const handleRefreshAnalytics = async () => {
    setIsRefreshingAnalytics(true);
    const res = await IntegrationsService.refreshSocialAnalytics();
    setIsRefreshingAnalytics(false);
    reloadLocalIntegrations();
    showBanner(
      res.ok ? 'success' : 'error',
      res.ok
        ? 'Live analytics updated from connected accounts.'
        : res.error || 'Could not refresh analytics.'
    );
  };

  const currency = business.currency || 'UGX';
  const defaultPageLabel =
    activeSection === 'tax'
      ? 'Integrations — Tax (VAT & URA EFRIS)'
      : activeSection === 'google'
      ? 'Integrations — Google'
      : activeSection === 'social'
      ? 'Integrations — Social Media'
      : 'Integrations Hub';

  return (
    <div className="space-y-5 pb-20">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={activeSection === 'hub' ? onBack : () => setActiveSection('hub')}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title={activeSection === 'hub' ? 'Back to Home' : 'Back to Integrations Hub'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Integrations
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Uganda Tax (VAT &amp; URA EFRIS), Google APIs, and Social Media Publishing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <SetDefaultPageButton
            config={{
              screen: 'integrations',
              label: defaultPageLabel,
              integrationsTab: activeSection,
            }}
            compact
          />
        </div>
      </div>

      {/* Status Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : banner.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
              : 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* HUB VIEW: 3 PRIMARY BUTTONS (Tax, Google, Social Media)             */}
      {/* =================================================================== */}
      {activeSection === 'hub' && (
        <div className="space-y-4 max-w-2xl mx-auto">
          <div className="space-y-3">
            {/* TAX CARD */}
            <button
              type="button"
              id="btn-integration-tax"
              onClick={() => {
                setActiveSection('tax');
                setTaxTab('efris');
              }}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-md ${
                      efrisConfig.connected
                        ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {efrisConfig.connected ? `URA TIN ${efrisConfig.tin}` : 'Setup Tax'}
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                    Tax
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Connect URA EFRIS to auto-sync Briivu products to URA, and manage Uganda VAT ledger returns.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSection('tax');
                    setTaxTab('vat');
                  }}
                  className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  VAT
                </span>
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSection('tax');
                    setTaxTab('efris');
                  }}
                  className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  EFRIS
                </span>
              </div>
            </button>

            {/* GOOGLE CARD */}
            <button
              type="button"
              id="btn-integration-google"
              onClick={() => setActiveSection('google')}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                    Drive + APIs
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                    Google
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Google Drive Data Sync, YouTube Channel OAuth, and workspace ready for your enabled Google APIs.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <span>Open Google Hub</span>
              </div>
            </button>

            {/* SOCIAL MEDIA CARD */}
            <button
              type="button"
              id="btn-integration-social"
              onClick={() => {
                setActiveSection('social');
                setSocialTab('accounts');
              }}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 tabular-nums">
                    {analyticsTotals.connectedCount}/7 Linked
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400">
                    Social Media
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Connect accounts, publish posts, schedule campaigns, and inspect analytics across all 7 networks.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 pt-3 border-t border-slate-100 dark:border-slate-800">
                {SOCIAL_PLATFORMS.map((p) => (
                  <span
                    key={p.id}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      connectionByPlatform.has(p.id)
                        ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAX SECTION: VAT & EFRIS                                            */}
      {/* =================================================================== */}
      {activeSection === 'tax' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
            <button
              type="button"
              id="btn-tax-vat"
              onClick={() => setTaxTab('vat')}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                taxTab === 'vat'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ReceiptIcon className="w-4 h-4" />
              <span>VAT</span>
            </button>
            <button
              type="button"
              id="btn-tax-efris"
              onClick={() => setTaxTab('efris')}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                taxTab === 'efris'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>EFRIS (URA Uganda)</span>
            </button>
          </div>

          {taxTab === 'vat' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <form
                onSubmit={handleSaveVat}
                className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Uganda VAT Profile &amp; Calculation Rules
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Configure URA VAT rate (18% standard, 0% zero-rated, or exempt) for receipts &amp; invoices.
                  </p>
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      VAT Registered Business
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Enable output/input VAT return tracking for URA monthly returns
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={vatSettings.vatRegistered}
                    onChange={(e) =>
                      setVatSettings((prev) => ({ ...prev, vatRegistered: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      URA TIN (10 digits)
                    </label>
                    <input
                      type="text"
                      value={vatSettings.tin || ''}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          tin: e.target.value.replace(/\D/g, '').slice(0, 10),
                        }))
                      }
                      placeholder="1000123456"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      VAT Registration Number
                    </label>
                    <input
                      type="text"
                      value={vatSettings.vatNumber || ''}
                      onChange={(e) =>
                        setVatSettings((prev) => ({ ...prev, vatNumber: e.target.value }))
                      }
                      placeholder="Optional VAT certificate ref"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Default VAT Rate (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={vatSettings.defaultVatRate}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          defaultVatRate: Number(e.target.value || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pricing Mode
                    </label>
                    <select
                      value={vatSettings.pricingMode}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          pricingMode: e.target.value === 'exclusive' ? 'exclusive' : 'inclusive',
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="inclusive">VAT Inclusive</option>
                      <option value="exclusive">VAT Exclusive (+18%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tax Category
                    </label>
                    <select
                      value={vatSettings.defaultTaxCategory}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          defaultTaxCategory: e.target.value as EfrisTaxCategory,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="STANDARD">Standard (18%)</option>
                      <option value="ZERO_RATED">Zero Rated (0%)</option>
                      <option value="EXEMPT">VAT Exempt</option>
                      <option value="DEEMED">Deemed VAT</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Auto-assign this VAT rate to newly created stock products
                  </span>
                  <input
                    type="checkbox"
                    checked={vatSettings.autoApplyToNewProducts}
                    onChange={(e) =>
                      setVatSettings((prev) => ({
                        ...prev,
                        autoApplyToNewProducts: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors"
                  >
                    Save VAT Settings
                  </button>
                  {!confirmBulkVat ? (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkVat(true)}
                      className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Apply {vatSettings.defaultVatRate}% to All Products
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-1.5 rounded-lg">
                      <span className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                        Update all stock tax rates?
                      </span>
                      <button
                        type="button"
                        onClick={handleBulkApplyVat}
                        className="text-xs font-bold text-emerald-700 dark:text-emerald-300 underline"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkVat(false)}
                        className="text-xs font-semibold text-slate-500"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </form>

              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      VAT Return Ledger ({vatLedger.periodLabel})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Computed from your Briivu receipts, invoices, POS sales &amp; restocks
                    </p>
                  </div>
                  <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setVatPeriod('month')}
                      className={`px-3 py-1.5 ${
                        vatPeriod === 'month'
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Month
                    </button>
                    <button
                      type="button"
                      onClick={() => setVatPeriod('quarter')}
                      className={`px-3 py-1.5 ${
                        vatPeriod === 'quarter'
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Quarter
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      Output VAT (Sales)
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                      {currency} {vatLedger.outputVatAmount.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      Input VAT (Purchases)
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                      {currency} {vatLedger.inputVatAmount.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Net VAT {vatLedger.netVatPayable >= 0 ? 'Payable to URA' : 'Credit Carried Forward'}
                    </div>
                    <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 tabular-nums mt-0.5">
                      {vatLedger.receiptCount} receipts · {vatLedger.salesCount} direct sales ·{' '}
                      {vatLedger.purchaseCount} stock purchases
                    </div>
                  </div>
                  <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {currency} {Math.abs(vatLedger.netVatPayable).toLocaleString()}
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Taxable Sales (Ex-VAT)</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.taxableSalesAmount.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Zero-Rated Supplies</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.zeroRatedSalesAmount.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Exempt Supplies</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.exemptSalesAmount.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Taxable Stock Purchases</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.taxablePurchasesAmount.toLocaleString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {taxTab === 'efris' && (
            <div className="space-y-4">
              <form
                onSubmit={handleConnectEfris}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        URA EFRIS Business Account (Uganda)
                      </h2>
                      <span
                        className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                          efrisConfig.connected
                            ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {efrisConfig.connected ? 'Connected' : 'Not Connected'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Link your URA TIN and EFRIS Device No. so Briivu automatically maps &amp; pushes your products (T130 Goods Sync) to URA.
                    </p>
                  </div>

                  {efrisConfig.connected && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTestEfris}
                        disabled={isEfrisBusy}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isEfrisBusy ? 'animate-spin' : ''}`} />
                        <span>Test URA (T101)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDisconnectEfris}
                        disabled={isEfrisBusy}
                        className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        Disconnect
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      URA TIN (10 digits) *
                    </label>
                    <input
                      type="text"
                      required
                      value={efrisConfig.tin}
                      onChange={(e) =>
                        setEfrisConfig((prev) => ({
                          ...prev,
                          tin: e.target.value.replace(/\D/g, '').slice(0, 10),
                        }))
                      }
                      placeholder="1000123456"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      EFRIS Device / System No. *
                    </label>
                    <input
                      type="text"
                      required
                      value={efrisConfig.deviceNo}
                      onChange={(e) =>
                        setEfrisConfig((prev) => ({ ...prev, deviceNo: e.target.value.trim() }))
                      }
                      placeholder="TCS1000123456001"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Taxpayer Legal Name
                    </label>
                    <input
                      type="text"
                      value={efrisConfig.legalName}
                      onChange={(e) =>
                        setEfrisConfig((prev) => ({ ...prev, legalName: e.target.value }))
                      }
                      placeholder={business.name || 'Registered business name'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Environment
                    </label>
                    <select
                      value={efrisConfig.environment}
                      onChange={(e) => {
                        const env = e.target.value === 'production' ? 'production' : 'sandbox';
                        setEfrisConfig((prev) => ({
                          ...prev,
                          environment: env,
                          endpointUrl:
                            env === 'production'
                              ? 'https://efris.ura.go.ug/efrisws/ws/taapp/getInformation'
                              : 'https://efristest.ura.go.ug/efrisws/ws/taapp/getInformation',
                        }));
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="sandbox">URA Sandbox (efristest.ura.go.ug)</option>
                      <option value="production">URA Live Production (efris.ura.go.ug)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      URA EFRIS Endpoint / Gateway URL (HTTPS)
                    </label>
                    <input
                      type="url"
                      value={efrisConfig.endpointUrl || ''}
                      onChange={(e) =>
                        setEfrisConfig((prev) => ({ ...prev, endpointUrl: e.target.value }))
                      }
                      placeholder="https://efristest.ura.go.ug/efrisws/ws/taapp/getInformation"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      EFRIS Private / Gateway API Secret{' '}
                      {efrisConfig.hasApiSecret && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                          (Saved {efrisConfig.secretHint || '••••'})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={efrisApiSecretInput}
                      onChange={(e) => setEfrisApiSecretInput(e.target.value)}
                      placeholder={
                        efrisConfig.hasApiSecret
                          ? 'Leave blank to keep existing server secret'
                          : 'Stored server-side only (never in browser)'
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Auto-Sync Briivu Products to URA
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Automatically register/update products in EFRIS whenever saved in Stock
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={efrisConfig.autoSyncProducts}
                      onChange={(e) =>
                        setEfrisConfig((prev) => ({ ...prev, autoSyncProducts: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-600"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Auto-Fiscalize POS Receipts &amp; Invoices
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Attach URA fiscal tax classification to completed receipts
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={efrisConfig.autoFiscalizeReceipts}
                      onChange={(e) =>
                        setEfrisConfig((prev) => ({
                          ...prev,
                          autoFiscalizeReceipts: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-emerald-600"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Secrets stay encrypted on Briivu server and never appear in client backups.</span>
                  </div>
                  <button
                    type="submit"
                    disabled={isEfrisBusy}
                    className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 transition-colors"
                  >
                    {isEfrisBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{efrisConfig.connected ? 'Update EFRIS Account' : 'Connect URA EFRIS'}</span>
                  </button>
                </div>
              </form>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Briivu Products → URA EFRIS Goods Sync (T130)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Assign URA UNSPSC commodity codes, measure units, and VAT categories, then sync automatically to URA.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncAllPendingEfris}
                    disabled={isEfrisBusy || efrisMappings.length === 0}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shrink-0 disabled:opacity-50"
                  >
                    <PackageCheck className="w-4 h-4" />
                    <span>Sync Products to URA</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={efrisSearch}
                      onChange={(e) => setEfrisSearch(e.target.value)}
                      placeholder="Search product name, SKU, or UNSPSC code..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-semibold">
                    {(['all', 'pending', 'synced', 'error'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setEfrisFilter(status)}
                        className={`px-2.5 py-1 rounded capitalize ${
                          efrisFilter === status
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {efrisMappings.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl space-y-2">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      No stock products in Briivu yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add products in Stock first and they will appear here ready for URA EFRIS auto-sync.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenInventoryStock}
                      className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                    >
                      Go to Stock Products
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                        <tr>
                          <th className="px-3 py-2.5">Product</th>
                          <th className="px-3 py-2.5">URA UNSPSC Code</th>
                          <th className="px-3 py-2.5">Unit</th>
                          <th className="px-3 py-2.5">Tax</th>
                          <th className="px-3 py-2.5 text-right">Price ({currency})</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {filteredEfrisMappings.map((m) => (
                          <tr key={m.productId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white min-w-[140px]">
                              <div>{m.productName}</div>
                              {m.sku && <div className="text-[10px] text-slate-400 font-mono">{m.sku}</div>}
                            </td>
                            <td className="px-3 py-2.5 min-w-[190px]">
                              <select
                                value={m.commodityCode}
                                onChange={(e) => {
                                  const picked = UGA_COMMODITY_CODES.find((c) => c.code === e.target.value);
                                  handleUpdateMappingField(m.productId, {
                                    commodityCode: e.target.value,
                                    commodityName: picked?.name || m.commodityName,
                                  });
                                }}
                                className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                              >
                                {UGA_COMMODITY_CODES.map((c) => (
                                  <option key={c.code} value={c.code}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2.5 min-w-[130px]">
                              <select
                                value={m.measureUnitCode}
                                onChange={(e) => {
                                  const picked = URA_MEASURE_UNITS.find((u) => u.code === e.target.value);
                                  handleUpdateMappingField(m.productId, {
                                    measureUnitCode: e.target.value,
                                    measureUnitLabel: picked?.label || m.measureUnitLabel,
                                  });
                                }}
                                className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                              >
                                {URA_MEASURE_UNITS.map((u) => (
                                  <option key={u.code} value={u.code}>
                                    {u.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2.5 min-w-[125px]">
                              <select
                                value={m.taxCategory}
                                onChange={(e) => {
                                  const cat = e.target.value as EfrisTaxCategory;
                                  handleUpdateMappingField(m.productId, {
                                    taxCategory: cat,
                                    taxRate: cat === 'ZERO_RATED' || cat === 'EXEMPT' ? 0 : 18,
                                  });
                                }}
                                className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                              >
                                <option value="STANDARD">Standard 18%</option>
                                <option value="ZERO_RATED">Zero 0%</option>
                                <option value="EXEMPT">Exempt</option>
                                <option value="DEEMED">Deemed 18%</option>
                              </select>
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                              {Number(m.sellingPrice || 0).toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  m.syncStatus === 'synced'
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                    : m.syncStatus === 'error'
                                    ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                                    : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {m.syncStatus}
                              </span>
                              {m.lastError && (
                                <div
                                  className="text-[10px] text-red-600 dark:text-red-400 max-w-[150px] truncate"
                                  title={m.lastError}
                                >
                                  {m.lastError}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                disabled={syncingProductId === m.productId}
                                onClick={() => handleSyncSingleProduct(m)}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] disabled:opacity-50"
                              >
                                {syncingProductId === m.productId ? 'Syncing...' : 'Sync'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {efrisLogs.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Recent URA EFRIS Activity Log
                    </div>
                    <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                      {efrisLogs.slice(0, 12).map((log) => (
                        <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-200 mr-2">
                              {log.actionType}
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">{log.message}</span>
                          </div>
                          <span
                            className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                              log.status === 'success'
                                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                : 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* GOOGLE SECTION                                                      */}
      {/* =================================================================== */}
      {activeSection === 'google' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                    Active
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Google Drive Data Backup &amp; Sync
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Back up and restore Briivu receipts, invoices, stock inventory, and settings to your optional Google Drive backup folder.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenGoogleDriveSync}
                className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
              >
                Open Google Drive Sync
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center">
                    <Video className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    OAuth Ready
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  YouTube Data API v3
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Connect your YouTube channel under Social Media to monitor subscriber counts, channel views, and video metrics inside Briivu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('social');
                  setSocialTab('accounts');
                }}
                className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors"
              >
                Manage YouTube in Social Media
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Google Cloud API Workspace (Ready for Your Enabled APIs)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Share the exact Google APIs you enabled in Google Cloud Console and we will wire live OAuth scopes and panels for each service right here:
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PENDING_GOOGLE_APIS.map((api) => (
                <div
                  key={api.id}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{api.name}</span>
                    <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                      {api.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{api.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SOCIAL MEDIA SECTION: 7 PLATFORMS, COMPOSER, QUEUE & ANALYTICS       */}
      {/* =================================================================== */}
      {activeSection === 'social' && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
            {(
              [
                { id: 'accounts', label: 'Accounts (7)', icon: Plug },
                { id: 'composer', label: 'Publish & Schedule', icon: Send },
                { id: 'queue', label: `Post Queue (${socialPosts.length})`, icon: CalendarClock },
                { id: 'analytics', label: 'Analytics', icon: BarChart3 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = socialTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSocialTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {socialTab === 'accounts' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {SOCIAL_PLATFORMS.map((meta) => {
                const conn = connectionByPlatform.get(meta.id);
                return (
                  <div
                    key={meta.id}
                    id={`social-card-${meta.id}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-10 h-10 rounded-xl ${meta.accentBg} flex items-center justify-center font-bold text-sm`}
                          >
                            {meta.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              {meta.name}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {conn ? conn.handle || conn.accountName || 'Connected' : 'Not connected'}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                            conn
                              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {conn ? 'Connected' : 'Offline'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400">{meta.subtitle}</p>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openSocialConnectModal(meta)}
                        className="flex-1 py-2 px-3 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold transition-colors"
                      >
                        {conn ? 'Reconnect / Settings' : `Connect ${meta.name}`}
                      </button>
                      {conn && (
                        <button
                          type="button"
                          onClick={() => handleDisconnectSocial(meta.id)}
                          className="p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          title={`Disconnect ${meta.name}`}
                        >
                          <Unplug className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {socialTab === 'composer' && (
            <form
              onSubmit={handleSubmitSocialPost}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Create, Publish &amp; Schedule Post
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Publish immediately or schedule posts across your connected channels. Attach any Briivu product to auto-fill price &amp; store link.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Select Target Channels
                </label>
                <div className="flex flex-wrap gap-2">
                  {SOCIAL_PLATFORMS.map((meta) => {
                    const isSelected = selectedPlatforms.includes(meta.id);
                    const isConnected = connectionByPlatform.has(meta.id);
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        onClick={() => handleToggleComposerPlatform(meta.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          isSelected
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                        <span>{meta.name}</span>
                        {!isConnected && <span className="text-[10px] opacity-75">(not linked)</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Promote a Briivu Stock Product (Optional)
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => handleAttachProduct(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">-- Write a custom post --</option>
                    {inventoryProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({currency} {Number(p.sellingPrice || 0).toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Public Image URL (HTTPS — required for Instagram/TikTok photo posts)
                  </label>
                  <input
                    type="url"
                    value={postMediaUrl}
                    onChange={(e) => setPostMediaUrl(e.target.value)}
                    placeholder="https://briivu.com/api/files/..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Post Caption / Message *
                </label>
                <textarea
                  rows={4}
                  required
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder="Write your announcement, new product drop, or promotion..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  {postContent.length} characters
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-bold">
                  {(
                    [
                      { id: 'publish', label: 'Publish Now' },
                      { id: 'schedule', label: 'Schedule' },
                      { id: 'draft', label: 'Save Draft' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPostMode(m.id)}
                      className={`flex-1 py-2 px-2 rounded-md transition-colors ${
                        postMode === m.id
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {postMode === 'schedule' && (
                  <input
                    type="datetime-local"
                    required
                    value={scheduledDateTime}
                    onChange={(e) => setScheduledDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPublishingPost}
                  className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
                >
                  {isPublishingPost ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : postMode === 'schedule' ? (
                    <CalendarClock className="w-4 h-4" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {postMode === 'schedule'
                      ? 'Schedule Post'
                      : postMode === 'draft'
                      ? 'Save Draft'
                      : 'Publish Now'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {socialTab === 'queue' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Scheduled, Draft &amp; Published Posts
                </h2>
                <button
                  type="button"
                  onClick={() => setSocialTab('composer')}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Post</span>
                </button>
              </div>

              {socialPosts.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-500 dark:text-slate-400">
                  No scheduled or published social posts yet. Switch to Publish &amp; Schedule to create one.
                </div>
              ) : (
                <div className="space-y-3">
                  {socialPosts.map((post) => {
                    const firstFailure = post.deliveryResults
                      ? Object.values(post.deliveryResults).find((r) => r && !r.ok)?.error
                      : undefined;
                    return (
                      <div
                        key={post.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {post.platforms.map((pl) => (
                              <span
                                key={pl}
                                className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold uppercase text-slate-800 dark:text-slate-100"
                              >
                                {pl}
                              </span>
                            ))}
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                post.status === 'published'
                                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                  : post.status === 'scheduled'
                                  ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
                                  : post.status === 'failed'
                                  ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                                  : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {post.status}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {post.status === 'scheduled' && post.scheduledFor
                              ? `Scheduled: ${new Date(post.scheduledFor).toLocaleString()}`
                              : post.publishedAt
                              ? `Published: ${new Date(post.publishedAt).toLocaleString()}`
                              : `Created: ${new Date(post.createdAt).toLocaleString()}`}
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                          {post.content}
                        </p>

                        {firstFailure && (
                          <div className="text-[11px] text-red-600 dark:text-red-400">{firstFailure}</div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          {(post.status === 'scheduled' ||
                            post.status === 'draft' ||
                            post.status === 'failed') && (
                            <button
                              type="button"
                              disabled={isPublishingPost}
                              onClick={() => handlePublishQueuedNow(post)}
                              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                            >
                              Publish Now
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await IntegrationsService.deleteSocialPost(post.id);
                              reloadLocalIntegrations();
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                            title="Delete post"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {socialTab === 'analytics' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Social Media Performance Analytics
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Followers, reach, engagements, and published campaign metrics pulled from connected channels
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRefreshAnalytics}
                  disabled={isRefreshingAnalytics}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-2 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAnalytics ? 'animate-spin' : ''}`} />
                  <span>Refresh Live Metrics</span>
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Connected Channels
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.connectedCount} / 7
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Followers / Subscribers
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.followers.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Reach / Views
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.reach.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Posts Published
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.postsPublished.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {SOCIAL_PLATFORMS.map((meta) => {
                  const conn = connectionByPlatform.get(meta.id);
                  const a = conn?.analytics;
                  return (
                    <div
                      key={meta.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-1 rounded text-[11px] font-bold ${meta.accentBg}`}>
                            {meta.name}
                          </span>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                            {conn?.handle || conn?.accountName || 'Not linked'}
                          </span>
                        </div>
                        {!conn && (
                          <button
                            type="button"
                            onClick={() => openSocialConnectModal(meta)}
                            className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
                          >
                            Connect
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5">
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase">Followers</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                            {a ? a.followers.toLocaleString() : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase">Reach</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                            {a ? a.reach.toLocaleString() : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase">Posts</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                            {a ? a.postsPublished.toLocaleString() : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SOCIAL ACCOUNT CONNECT MODAL                                        */}
      {/* =================================================================== */}
      {connectModalPlatform && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-lg ${connectModalPlatform.accentBg} flex items-center justify-center font-bold text-xs`}
                >
                  {connectModalPlatform.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Connect {connectModalPlatform.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Credentials verified live and stored server-side
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConnectModalPlatform(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Close
              </button>
            </div>

            {connectModalPlatform.supportsOAuth && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <button
                  type="button"
                  disabled={isSocialConnecting}
                  onClick={() => handleStartOAuth(connectModalPlatform)}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2"
                >
                  {isSocialConnecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  <span>Sign in with {connectModalPlatform.name} (OAuth Popup)</span>
                </button>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 text-center">
                  Or connect directly below using your {connectModalPlatform.name} Access Token.
                </p>
              </div>
            )}

            <form onSubmit={handleSaveTokenConnection} className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {connectModalPlatform.tokenHelp}
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {connectModalPlatform.id === 'telegram' ? 'Telegram Bot Token *' : 'Access Token *'}
                </label>
                <input
                  type="password"
                  required
                  value={tokenForm.accessToken}
                  onChange={(e) => setTokenForm((p) => ({ ...p, accessToken: e.target.value }))}
                  placeholder={
                    connectModalPlatform.id === 'telegram'
                      ? '123456789:AAH...'
                      : 'Paste permanent or user/page access token'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {connectModalPlatform.id === 'telegram' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Channel Username or Chat ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={tokenForm.chatId}
                    onChange={(e) => setTokenForm((p) => ({ ...p, chatId: e.target.value }))}
                    placeholder="@yourchannel or -1001234567890"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {connectModalPlatform.id === 'whatsapp' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Phone Number ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={tokenForm.phoneNumberId}
                      onChange={(e) => setTokenForm((p) => ({ ...p, phoneNumberId: e.target.value }))}
                      placeholder="Meta Phone Number ID"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Broadcast Recipient (+Code)
                    </label>
                    <input
                      type="text"
                      value={tokenForm.defaultRecipient}
                      onChange={(e) =>
                        setTokenForm((p) => ({ ...p, defaultRecipient: e.target.value }))
                      }
                      placeholder="+256700000000"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {connectModalPlatform.id !== 'telegram' && connectModalPlatform.id !== 'whatsapp' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Page / Account ID
                    </label>
                    <input
                      type="text"
                      value={tokenForm.accountId}
                      onChange={(e) => setTokenForm((p) => ({ ...p, accountId: e.target.value }))}
                      placeholder="Optional ID (or me)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Handle / Label
                    </label>
                    <input
                      type="text"
                      value={tokenForm.handle}
                      onChange={(e) => setTokenForm((p) => ({ ...p, handle: e.target.value }))}
                      placeholder="@mybusiness"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConnectModalPlatform(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSocialConnecting}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {isSocialConnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Verify &amp; Connect</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
