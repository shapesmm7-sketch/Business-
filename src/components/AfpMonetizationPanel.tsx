import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  LayoutTemplate,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AfpAdminDashboard,
  AfpCreatorDashboard,
  AfpSiteRecord,
  AfpSiteSetupKit,
  AfpSiteType,
  BusinessProfile,
  QRCodeHostedPage,
} from '../types';
import { AfpService } from '../services/afpService';
import { StorageService } from '../services/storage';

type AfpTab = 'onboarding' | 'sites' | 'earnings' | 'admin';

interface AfpMonetizationPanelProps {
  business: BusinessProfile;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const COUNTRY_OPTIONS = [
  { code: 'UG', label: 'Uganda (UG)' },
  { code: 'KE', label: 'Kenya (KE)' },
  { code: 'TZ', label: 'Tanzania (TZ)' },
  { code: 'RW', label: 'Rwanda (RW)' },
  { code: 'NG', label: 'Nigeria (NG)' },
  { code: 'GH', label: 'Ghana (GH)' },
  { code: 'ZA', label: 'South Africa (ZA)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'US', label: 'United States (US)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'IN', label: 'India (IN)' },
  { code: 'AE', label: 'United Arab Emirates (AE)' },
];

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  approved: {
    label: 'Approved',
    className: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300',
  },
  READY: {
    label: 'Ready',
    className: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300',
  },
  pending_platform_approval: {
    label: 'Pending Google AFP Approval',
    className: 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300',
  },
  PENDING_PLATFORM_APPROVAL: {
    label: 'Pending Platform Approval',
    className: 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300',
  },
  pending_review: {
    label: 'In Google Review',
    className: 'bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300',
  },
  GETTING_READY: {
    label: 'Getting Ready',
    className: 'bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300',
  },
  REQUIRES_REVIEW: {
    label: 'Requires Review',
    className: 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300',
  },
  needs_attention: {
    label: 'Needs Attention',
    className: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300',
  },
  NEEDS_ATTENTION: {
    label: 'Needs Attention',
    className: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300',
  },
  suspended: {
    label: 'Suspended',
    className: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300',
  },
  closed: {
    label: 'Closed',
    className: 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
  },
  DISABLED: {
    label: 'Disabled',
    className: 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
  },
};

function formatMoney(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(amount || 0);
  } catch {
    return `${currency} ${(amount || 0).toFixed(2)}`;
  }
}

export const AfpMonetizationPanel: React.FC<AfpMonetizationPanelProps> = ({
  business,
  onBanner,
}) => {
  const [activeTab, setActiveTab] = useState<AfpTab>('onboarding');
  const [range, setRange] = useState<'30d' | '90d' | '12m'>('30d');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<AfpCreatorDashboard | null>(null);
  const [adminData, setAdminData] = useState<AfpAdminDashboard | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  // Setup kit modal state (for Brivu live pages & external websites)
  const [setupKit, setSetupKit] = useState<AfpSiteSetupKit | null>(null);
  const [setupKitLoading, setSetupKitLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [verifyingSiteId, setVerifyingSiteId] = useState<string>('');

  const liveBrivuPages: QRCodeHostedPage[] = useMemo(() => {
    try {
      return StorageService.getAllHostedPagesForSync().filter((p) => p && p.id);
    } catch {
      return [];
    }
  }, []);

  const [regForm, setRegForm] = useState({
    displayName: business.name || '',
    countryCode: 'UG',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Kampala',
    siteType: (liveBrivuPages.length > 0 ? 'brivu_page' : 'external_website') as AfpSiteType,
    domain: liveBrivuPages.length > 0 ? 'brivu.shapesmm7.workers.dev' : '',
    publicPageId: liveBrivuPages[0]?.id || '',
    pageTitle: liveBrivuPages[0]?.title || '',
    policyAccepted: false,
  });

  const [newSite, setNewSite] = useState<{
    siteType: AfpSiteType;
    domain: string;
    publicPageId: string;
    pageTitle: string;
  }>({
    siteType: 'external_website',
    domain: '',
    publicPageId: liveBrivuPages[0]?.id || '',
    pageTitle: liveBrivuPages[0]?.title || '',
  });

  const [complianceDrafts, setComplianceDrafts] = useState<Record<string, string>>({});

  const loadStatus = useCallback(
    async (selectedRange: '30d' | '90d' | '12m' = range) => {
      setLoading(true);
      setLoadError('');
      try {
        const res = await AfpService.fetchStatus(selectedRange);
        setData(res);
        if (res.account) {
          const primarySite = res.sites[0];
          setRegForm((prev) => ({
            ...prev,
            displayName: res.account?.displayName || prev.displayName,
            countryCode: res.account?.countryCode || prev.countryCode,
            timeZone: res.account?.timeZone || prev.timeZone,
            siteType: primarySite?.siteType || prev.siteType,
            domain: primarySite?.domain || prev.domain,
            publicPageId: primarySite?.publicPageId || prev.publicPageId,
            pageTitle: primarySite?.pageTitle || prev.pageTitle,
          }));
        }
      } catch (err: any) {
        setLoadError(err?.message || 'Unable to load AFP monetization data.');
      } finally {
        setLoading(false);
      }
    },
    [range]
  );

  const loadAdmin = useCallback(async () => {
    setAdminLoading(true);
    try {
      const res = await AfpService.fetchAdminOverview();
      setAdminData(res);
    } catch (err: any) {
      onBanner('error', err?.message || 'Could not load admin commission dashboard.');
    } finally {
      setAdminLoading(false);
    }
  }, [onBanner]);

  useEffect(() => {
    loadStatus(range);
  }, [range, loadStatus]);

  useEffect(() => {
    if (activeTab === 'admin' && data?.isAdmin && !adminData && !adminLoading) {
      loadAdmin();
    }
  }, [activeTab, data?.isAdmin, adminData, adminLoading, loadAdmin]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      onBanner('error', 'Could not copy to clipboard.');
    }
  };

  const handleSelectRegBrivuPage = (pageId: string) => {
    const picked = liveBrivuPages.find((p) => p.id === pageId);
    setRegForm((p) => ({
      ...p,
      siteType: 'brivu_page',
      domain: 'brivu.shapesmm7.workers.dev',
      publicPageId: pageId,
      pageTitle: picked?.title || '',
    }));
  };

  const handleSelectNewBrivuPage = (pageId: string) => {
    const picked = liveBrivuPages.find((p) => p.id === pageId);
    setNewSite((p) => ({
      ...p,
      siteType: 'brivu_page',
      domain: 'brivu.shapesmm7.workers.dev',
      publicPageId: pageId,
      pageTitle: picked?.title || '',
    }));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const payload =
      regForm.siteType === 'brivu_page'
        ? {
            displayName: regForm.displayName,
            countryCode: regForm.countryCode,
            timeZone: regForm.timeZone,
            siteType: 'brivu_page' as AfpSiteType,
            domain: 'brivu.shapesmm7.workers.dev',
            publicPageId: regForm.publicPageId,
            pageTitle: regForm.pageTitle,
            policyAccepted: regForm.policyAccepted,
          }
        : {
            displayName: regForm.displayName,
            countryCode: regForm.countryCode,
            timeZone: regForm.timeZone,
            siteType: 'external_website' as AfpSiteType,
            domain: regForm.domain,
            publicPageId: '',
            pageTitle: '',
            policyAccepted: regForm.policyAccepted,
          };

    const res = await AfpService.register(payload);
    setBusy(false);
    if (res.ok) {
      onBanner('success', res.message || 'Monetization registration saved.');
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Could not submit registration.');
    }
  };

  const handleAddSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const payload =
      newSite.siteType === 'brivu_page'
        ? {
            siteType: 'brivu_page' as AfpSiteType,
            domain: 'brivu.shapesmm7.workers.dev',
            publicPageId: newSite.publicPageId,
            pageTitle: newSite.pageTitle,
          }
        : {
            siteType: 'external_website' as AfpSiteType,
            domain: newSite.domain,
            publicPageId: '',
            pageTitle: '',
          };
    const res = await AfpService.addSite(payload);
    setBusy(false);
    if (res.ok) {
      setNewSite((p) => ({ ...p, domain: '' }));
      onBanner(
        'success',
        newSite.siteType === 'brivu_page'
          ? 'Brivu live page added for monetization.'
          : 'External website added! Click "Setup Kit" to view ads.txt and embed instructions.'
      );
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Could not add site.');
    }
  };

  const handleOpenSetupKit = async (site: AfpSiteRecord) => {
    setSetupKitLoading(true);
    setSetupKit(null);
    try {
      const kit = await AfpService.fetchSetupKit(site.id);
      setSetupKit(kit);
    } catch (err: any) {
      onBanner('error', err?.message || 'Could not load embed kit.');
    } finally {
      setSetupKitLoading(false);
    }
  };

  const handleVerifyAdsTxt = async (siteId: string) => {
    setVerifyingSiteId(siteId);
    const res = await AfpService.verifyAdsTxt(siteId);
    setVerifyingSiteId('');
    if (res.ok) {
      onBanner(res.verified ? 'success' : 'info', res.message || 'ads.txt check completed.');
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Could not verify ads.txt.');
    }
  };

  const handleRequestReview = async (siteId: string) => {
    setBusy(true);
    const res = await AfpService.requestSiteReview(siteId);
    setBusy(false);
    if (res.ok) {
      onBanner('success', 'Site review requested from Google AFP.');
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Review request unavailable.');
    }
  };

  const handleToggleSiteAds = async (siteId: string, next: boolean) => {
    setBusy(true);
    const res = await AfpService.toggleSiteAds(siteId, next);
    setBusy(false);
    if (res.ok) {
      onBanner('success', next ? 'Ads enabled for this site/page.' : 'Ads paused for this site/page.');
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Could not toggle ad placement.');
    }
  };

  const handleToggleAccountAds = async (next: boolean) => {
    setBusy(true);
    const res = await AfpService.toggleAccountAds(next);
    setBusy(false);
    if (res.ok) {
      onBanner('success', next ? 'Monetization resumed.' : 'Monetization paused.');
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Could not update monetization state.');
    }
  };

  const handleCloseAccount = async () => {
    setBusy(true);
    const res = await AfpService.closeAccount();
    setBusy(false);
    setConfirmClose(false);
    if (res.ok) {
      onBanner('info', 'Publisher account closed and all ads disabled.');
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Could not close publisher account.');
    }
  };

  const handleSyncCreator = async () => {
    setBusy(true);
    const res = await AfpService.syncCreator();
    setBusy(false);
    if (res.ok) {
      onBanner('success', `Synced ${res.syncedRows ?? 0} daily earnings rows from Google.`);
      await loadStatus(range);
    } else {
      onBanner('error', res.error || 'Sync unavailable.');
    }
  };

  const handleAdminSync = async () => {
    setBusy(true);
    const res = await AfpService.syncAdminAll();
    setBusy(false);
    if (res.ok) {
      onBanner('success', `Synced ${res.syncedAccounts ?? 0} accounts (${res.syncedRows ?? 0} rows).`);
      await loadAdmin();
    } else {
      onBanner('error', res.error || 'Admin sync failed.');
    }
  };

  const handleAdminCompliance = async (accountId: string, action: 'note' | 'suspend' | 'restore') => {
    setBusy(true);
    const note = complianceDrafts[accountId] || '';
    const res = await AfpService.updateAdminCompliance(accountId, action, note);
    setBusy(false);
    if (res.ok) {
      onBanner('success', `Account updated (${action}).`);
      await loadAdmin();
    } else {
      onBanner('error', res.error || 'Compliance update failed.');
    }
  };

  const platform = data?.platform;
  const account = data?.account;
  const creatorPct = platform?.creatorSharePercent ?? 70;
  const platformPct = platform?.platformSharePercent ?? 30;
  const isLive = Boolean(platform?.liveAdsEnabled);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              AdSense for Platforms (AFP Transparent)
            </h3>
            <span
              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                isLive
                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
              }`}
            >
              {isLive ? 'Active' : 'Disabled — Pending Approval'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Monetize your <strong>Brivu live public pages</strong> or your own <strong>external websites</strong> through Brivu. Google automatically allocates{' '}
            <strong className="text-slate-700 dark:text-slate-200">{creatorPct}% to creators</strong> and{' '}
            <strong className="text-slate-700 dark:text-slate-200">{platformPct}% to Brivu</strong> under AFP Transparent.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (activeTab === 'admin' ? loadAdmin() : loadStatus(range))}
          disabled={loading || adminLoading}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 self-start shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading || adminLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Approval Gate Banner */}
      {!isLive && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            <div className="font-bold">Monetization &amp; Live Ad Serving Disabled</div>
            <p className="leading-relaxed">
              Both Brivu live page ads and external website AFP embed codes remain locked until Google approves Brivu for{' '}
              <strong>AdSense for Platforms (AFP Transparent)</strong> and your official AFP credentials are enabled on Cloudflare. Standard AdSense accounts are never used as a substitute.
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            { key: 'onboarding', label: 'Overview & Onboarding', icon: ShieldCheck },
            { key: 'sites', label: 'Brivu Pages & External Sites', icon: Globe },
            { key: 'earnings', label: `Creator Earnings (${creatorPct}%)`, icon: BarChart3 },
            ...(data?.isAdmin ? [{ key: 'admin', label: `Admin Commission (${platformPct}%)`, icon: Wallet }] : []),
          ] as Array<{ key: AfpTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === key
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading AFP monetization status...</span>
        </div>
      ) : loadError ? (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {loadError}
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW & ONBOARDING */}
          {activeTab === 'onboarding' && (
            <div className="space-y-4">
              {/* Split cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900">
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Creator Share</div>
                  <div className="text-2xl font-black text-emerald-800 dark:text-emerald-200 mt-0.5">{creatorPct}%</div>
                  <div className="text-[10.5px] text-emerald-700/80 dark:text-emerald-300/80 mt-1">
                    On Brivu pages &amp; external websites
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-900">
                  <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">Brivu Commission</div>
                  <div className="text-2xl font-black text-sky-800 dark:text-sky-200 mt-0.5">{platformPct}%</div>
                  <div className="text-[10.5px] text-sky-700/80 dark:text-sky-300/80 mt-1">
                    Settled automatically by Google AFP
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Your Account Status</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-1.5">
                    {account ? STATUS_BADGE[account.onboardingStatus]?.label || account.onboardingStatus : 'Not Registered'}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {account?.publisherId || 'Sub-account created after AFP approval'}
                  </div>
                </div>
              </div>

              {/* How Both Paths Work */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <LayoutTemplate className="w-4 h-4 text-emerald-600" />
                    <span>Option A: Brivu Live Public Pages</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Select any of your live QR menus, storefronts, hotels, or hubs. Brivu handles <span className="font-mono">/ads.txt</span> and ad tag embedding automatically once approved.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Globe className="w-4 h-4 text-sky-600" />
                    <span>Option B: Your External Websites</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Register your own domain (e.g. <span className="font-mono">yourdomain.com</span>), add the two required <span className="font-mono">ads.txt</span> lines, and paste Brivu&apos;s official AFP Transparent tag into your site. Google still pays you {creatorPct}% and Brivu {platformPct}% automatically.
                  </p>
                </div>
              </div>

              {/* Checklist */}
              {platform && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Google AFP Compliance &amp; Activation Checklist
                    </h4>
                    <a
                      href={platform.adsTxtUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      <span>View /ads.txt</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {platform.checklist.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-start gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                      >
                        {item.ready ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        <div className="text-[11px]">
                          <div className="font-bold text-slate-800 dark:text-slate-200">{item.label}</div>
                          <div className="text-slate-500 dark:text-slate-400">{item.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Registration / Publisher Account Form */}
              <form
                onSubmit={handleRegister}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    {account ? 'Update AFP Monetization Registration' : 'Register for Creator Monetization (AFP Transparent)'}
                  </h4>
                  {account && account.onboardingStatus === 'approved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleAccountAds(!account.adsEnabled)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1"
                    >
                      {account.adsEnabled ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                      <span>{account.adsEnabled ? 'Pause All Ads' : 'Enable Ads'}</span>
                    </button>
                  )}
                </div>

                {/* Primary target selector */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    What do you want to monetize first?
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRegForm((p) => ({
                          ...p,
                          siteType: 'brivu_page',
                          domain: 'brivu.shapesmm7.workers.dev',
                        }))
                      }
                      className={`px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                        regForm.siteType === 'brivu_page'
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <LayoutTemplate className="w-3.5 h-3.5" />
                      <span>Brivu Live Public Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRegForm((p) => ({
                          ...p,
                          siteType: 'external_website',
                          domain: p.domain === 'brivu.shapesmm7.workers.dev' ? '' : p.domain,
                        }))
                      }
                      className={`px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                        regForm.siteType === 'external_website'
                          ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>My External Website</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Publisher / Business Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={regForm.displayName}
                      onChange={(e) => setRegForm((p) => ({ ...p, displayName: e.target.value }))}
                      placeholder="Your Business Name"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Country / Payment Region
                    </label>
                    <select
                      value={regForm.countryCode}
                      onChange={(e) => setRegForm((p) => ({ ...p, countryCode: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    >
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {regForm.siteType === 'brivu_page' ? (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Choose Your Brivu Live Page
                      </label>
                      {liveBrivuPages.length > 0 ? (
                        <select
                          value={regForm.publicPageId}
                          onChange={(e) => handleSelectRegBrivuPage(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        >
                          {liveBrivuPages.map((pg) => (
                            <option key={pg.id} value={pg.id}>
                              {pg.title || pg.id} ({pg.pageType})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={regForm.publicPageId}
                          onChange={(e) =>
                            setRegForm((p) => ({
                              ...p,
                              publicPageId: e.target.value,
                              domain: 'brivu.shapesmm7.workers.dev',
                            }))
                          }
                          placeholder="Enter your QR page ID (create one in QR Hosting)"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        External Website Domain
                      </label>
                      <input
                        type="text"
                        required
                        value={regForm.domain}
                        onChange={(e) => setRegForm((p) => ({ ...p, domain: e.target.value }))}
                        placeholder="example.com (no https:// needed)"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Reporting Time Zone
                    </label>
                    <input
                      type="text"
                      required
                      value={regForm.timeZone}
                      onChange={(e) => setRegForm((p) => ({ ...p, timeZone: e.target.value }))}
                      placeholder="Africa/Kampala"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regForm.policyAccepted}
                    onChange={(e) => setRegForm((p) => ({ ...p, policyAccepted: e.target.checked }))}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    I confirm my Brivu pages and/or external websites comply with Google AdSense Program Policies and understand revenue is split{' '}
                    <strong>{creatorPct}% creator / {platformPct}% Brivu</strong> automatically by Google once approved.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isLive
                        ? account
                          ? 'Save & Sync AFP Account'
                          : 'Create Google AFP Sub-Account'
                        : account
                        ? 'Update Pre-Approval Application'
                        : 'Save Application (Pending AFP Approval)'}
                    </span>
                  </button>

                  {account && account.onboardingStatus !== 'closed' && (
                    <button
                      type="button"
                      onClick={() => setConfirmClose((v) => !v)}
                      className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Close Publisher Account</span>
                    </button>
                  )}
                </div>

                {confirmClose && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-red-800 dark:text-red-200">
                    <span>Confirm closing your AFP publisher account? All ad placements will stop immediately.</span>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmClose(false)}
                        className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleCloseAccount}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-bold"
                      >
                        Confirm Close
                      </button>
                    </div>
                  </div>
                )}
              </form>

              {platform?.disclosure && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {platform.disclosure}
                </p>
              )}
            </div>
          )}

          {/* TAB 2: BRIVU LIVE PAGES & EXTERNAL WEBSITES */}
          {activeTab === 'sites' && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddSite}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setNewSite((p) => ({
                        ...p,
                        siteType: 'brivu_page',
                        domain: 'brivu.shapesmm7.workers.dev',
                      }))
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
                      newSite.siteType === 'brivu_page'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" />
                    <span>Add Brivu Live Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewSite((p) => ({
                        ...p,
                        siteType: 'external_website',
                        domain: p.domain === 'brivu.shapesmm7.workers.dev' ? '' : p.domain,
                      }))
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
                      newSite.siteType === 'external_website'
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Add External Website</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  {newSite.siteType === 'brivu_page' ? (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Select Brivu Live Public Page
                      </label>
                      {liveBrivuPages.length > 0 ? (
                        <select
                          value={newSite.publicPageId}
                          onChange={(e) => handleSelectNewBrivuPage(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        >
                          {liveBrivuPages.map((pg) => (
                            <option key={pg.id} value={pg.id}>
                              {pg.title || pg.id} ({pg.pageType})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          required
                          value={newSite.publicPageId}
                          onChange={(e) => setNewSite((p) => ({ ...p, publicPageId: e.target.value }))}
                          placeholder="Enter your QR hosted page ID"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        External Website Domain
                      </label>
                      <input
                        type="text"
                        required
                        value={newSite.domain}
                        onChange={(e) => setNewSite((p) => ({ ...p, domain: e.target.value }))}
                        placeholder="yourdomain.com (e.g. myblog.com or shop.company.com)"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy || !account}
                    className="py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{newSite.siteType === 'brivu_page' ? 'Register Live Page' : 'Register Website'}</span>
                  </button>
                </div>
                {!account && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    Complete the Overview &amp; Onboarding form first before adding additional pages or websites.
                  </p>
                )}
              </form>

              {!data?.sites?.length ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
                  No Brivu live pages or external websites registered yet.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">Property</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Review State</th>
                        <th className="px-3 py-2">ads.txt</th>
                        <th className="px-3 py-2">Ads</th>
                        <th className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.sites.map((site) => {
                        const badge = STATUS_BADGE[site.reviewState] || {
                          label: site.reviewState,
                          className: 'bg-slate-100 text-slate-700',
                        };
                        const isExternal = site.siteType === 'external_website';
                        return (
                          <tr key={site.id}>
                            <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                              <div>{isExternal ? site.domain : site.pageTitle || site.publicPageId || site.domain}</div>
                              <div className="text-[10px] text-slate-400">
                                {isExternal
                                  ? `https://${site.domain}`
                                  : `Host: ${site.domain}${site.publicPageId ? ` • ID: ${site.publicPageId}` : ''}`}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded whitespace-nowrap ${
                                  isExternal
                                    ? 'bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300'
                                    : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {isExternal ? 'External Site' : 'Brivu Page'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded whitespace-nowrap ${badge.className}`}>
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {site.adsTxtVerified ? (
                                <span className="text-emerald-600 font-bold">Verified</span>
                              ) : isExternal ? (
                                <span>Pending</span>
                              ) : (
                                <span className="text-slate-400">Auto-hosted</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                disabled={busy || !isLive || site.reviewState !== 'READY'}
                                onClick={() => handleToggleSiteAds(site.id, !site.adsEnabled)}
                                className={`px-2.5 py-1 rounded text-[11px] font-bold disabled:opacity-40 ${
                                  site.adsEnabled
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {site.adsEnabled ? 'On' : 'Off'}
                              </button>
                            </td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenSetupKit(site)}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <Code2 className="w-3 h-3" />
                                <span>{isExternal ? 'Embed Kit' : 'Details'}</span>
                              </button>
                              {isExternal && (
                                <button
                                  type="button"
                                  disabled={verifyingSiteId === site.id || !isLive}
                                  onClick={() => handleVerifyAdsTxt(site.id)}
                                  className="px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 disabled:opacity-40 text-[11px] font-bold"
                                >
                                  {verifyingSiteId === site.id ? 'Checking...' : 'Verify ads.txt'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy || !isLive}
                                onClick={() => handleRequestReview(site.id)}
                                className="px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 disabled:opacity-40 text-[11px] font-bold"
                              >
                                Request Review
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CREATOR EARNINGS (70%) */}
          {activeTab === 'earnings' && data && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  {(['30d', '90d', '12m'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        range === r
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {r === '12m' ? '12 Months' : r === '90d' ? '90 Days' : '30 Days'}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy || !isLive}
                    onClick={handleSyncCreator}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>Sync Google Reports</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      AfpService.downloadCreatorCsv(range).catch((e) =>
                        onBanner('error', e?.message || 'Export failed.')
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900">
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Your Earnings ({creatorPct}%)
                  </div>
                  <div className="text-lg font-black text-emerald-900 dark:text-emerald-100 mt-0.5">
                    {formatMoney(data.earnings.summary.creatorShareEarnings, data.earnings.summary.currency)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-semibold text-slate-500">Gross Ad Revenue</div>
                  <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                    {formatMoney(data.earnings.summary.grossEarnings, data.earnings.summary.currency)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-semibold text-slate-500">Impressions / Clicks</div>
                  <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                    {data.earnings.summary.impressions.toLocaleString()} / {data.earnings.summary.clicks.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-semibold text-slate-500">Page Views / Avg RPM</div>
                  <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                    {data.earnings.summary.pageViews.toLocaleString()} /{' '}
                    {formatMoney(data.earnings.summary.averageRpm, data.earnings.summary.currency)}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                <div>
                  <strong>Payment Status:</strong> {data.earnings.summary.paymentStatus}
                </div>
                <p>{data.earnings.summary.paymentModelNote}</p>
              </div>

              {!data.earnings.rows.length ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
                  No verified earnings data yet. Real daily performance reports across your Brivu live pages and external websites appear automatically after Google approves Brivu and your sites begin serving ads.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Gross</th>
                        <th className="px-3 py-2">Your {creatorPct}%</th>
                        <th className="px-3 py-2">Impressions</th>
                        <th className="px-3 py-2">Clicks</th>
                        <th className="px-3 py-2">RPM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.earnings.rows.map((r) => (
                        <tr key={`${r.reportDate}_${r.currency}`}>
                          <td className="px-3 py-2 font-mono">{r.reportDate}</td>
                          <td className="px-3 py-2">{formatMoney(r.grossEarnings, r.currency)}</td>
                          <td className="px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300">
                            {formatMoney(r.creatorShareEarnings, r.currency)}
                          </td>
                          <td className="px-3 py-2">{r.impressions.toLocaleString()}</td>
                          <td className="px-3 py-2">{r.clicks.toLocaleString()}</td>
                          <td className="px-3 py-2">{formatMoney(r.pageViewsRpm, r.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: ADMIN COMMISSION (30%) */}
          {activeTab === 'admin' && data?.isAdmin && (
            <div className="space-y-4">
              {adminLoading && !adminData ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading Brivu platform commission dashboard...</span>
                </div>
              ) : adminData ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Brivu Platform Revenue &amp; Compliance Overview
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy || !isLive}
                        onClick={handleAdminSync}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                        <span>Sync All Accounts</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          AfpService.downloadAdminCsv().catch((e) =>
                            onBanner('error', e?.message || 'Admin export failed.')
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export Ledger CSV</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-900">
                      <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                        Brivu Commission ({platformPct}%)
                      </div>
                      <div className="text-lg font-black text-sky-900 dark:text-sky-100 mt-0.5">
                        {formatMoney(adminData.totals.platformCommissionTotal, adminData.totals.currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900">
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Creator Payouts ({creatorPct}%)
                      </div>
                      <div className="text-lg font-black text-emerald-900 dark:text-emerald-100 mt-0.5">
                        {formatMoney(adminData.totals.creatorShareTotal, adminData.totals.currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-semibold text-slate-500">Enrolled Creators</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                        {adminData.totals.totalCreators} ({adminData.totals.approvedAccountsCount} approved)
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-semibold text-slate-500">Pages &amp; External Sites</div>
                      <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                        {adminData.totals.totalSites} ({adminData.totals.readySitesCount} ready)
                      </div>
                    </div>
                  </div>

                  {/* Creator Accounts Compliance Table */}
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Creator</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Publisher ID</th>
                          <th className="px-3 py-2">Compliance Note</th>
                          <th className="px-3 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {adminData.accounts.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                              No creator monetization applications yet.
                            </td>
                          </tr>
                        ) : (
                          adminData.accounts.map((acc) => {
                            const badge = STATUS_BADGE[acc.onboardingStatus] || {
                              label: acc.onboardingStatus,
                              className: 'bg-slate-100 text-slate-700',
                            };
                            return (
                              <tr key={acc.id}>
                                <td className="px-3 py-2.5">
                                  <div className="font-bold text-slate-900 dark:text-white">{acc.displayName}</div>
                                  <div className="text-[10px] text-slate-400">{acc.userEmail}</div>
                                </td>
                                <td className="px-3 py-2.5">
                                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${badge.className}`}>
                                    {badge.label}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 font-mono text-[11px]">
                                  {acc.publisherId || 'Pending'}
                                </td>
                                <td className="px-3 py-2.5">
                                  <input
                                    type="text"
                                    value={complianceDrafts[acc.id] ?? acc.complianceNotes ?? ''}
                                    onChange={(e) =>
                                      setComplianceDrafts((p) => ({ ...p, [acc.id]: e.target.value }))
                                    }
                                    placeholder="Add compliance note..."
                                    className="w-44 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                                  />
                                </td>
                                <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleAdminCompliance(acc.id, 'note')}
                                    className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold"
                                  >
                                    Save Note
                                  </button>
                                  {acc.onboardingStatus === 'suspended' ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleAdminCompliance(acc.id, 'restore')}
                                      className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold"
                                    >
                                      Restore
                                    </button>
                                  ) : (
                                    acc.onboardingStatus !== 'closed' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleAdminCompliance(acc.id, 'suspend')}
                                        className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold"
                                      >
                                        Suspend
                                      </button>
                                    )
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {adminData.complianceNotes.map((note, idx) => (
                      <div key={idx}>• {note}</div>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          )}
        </>
      )}

      {/* Setup Kit Modal for Brivu Live Pages & External Websites */}
      {(setupKitLoading || setupKit) && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-xl my-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {setupKit?.siteType === 'brivu_page'
                    ? 'Brivu Live Page Monetization Details'
                    : 'External Website Embed Kit (AFP Transparent)'}
                </h3>
                {setupKit && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {setupKit.siteType === 'brivu_page'
                      ? setupKit.pageTitle || setupKit.domain
                      : setupKit.domain}{' '}
                    • {setupKit.creatorSharePercent}% creator / {setupKit.platformSharePercent}% Brivu
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSetupKit(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {setupKitLoading || !setupKit ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading official AFP setup details...</span>
              </div>
            ) : (
              <div className="space-y-4">
                {!setupKit.readyToDeploy && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <div className="font-bold">Live Embed Code Locked</div>
                      <p className="mt-0.5">
                        {setupKit.reason || 'Live code is generated only after Google approves Brivu, your sub-account, and this site.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {setupKit.instructions.map((step, i) => (
                    <div key={i}>{step}</div>
                  ))}
                </div>

                {setupKit.siteType === 'external_website' && (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          1. Required ads.txt Lines ({setupKit.adsTxtTargetUrl})
                        </span>
                        {setupKit.readyToDeploy && setupKit.adsTxtLines.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleCopy(setupKit.adsTxtLines.join('\n'), 'adstxt')}
                            className="text-[11px] font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1"
                          >
                            {copiedKey === 'adstxt' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedKey === 'adstxt' ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                      </div>
                      <pre className="p-3 rounded-xl bg-slate-950 text-emerald-300 text-[11px] overflow-x-auto font-mono">
                        {setupKit.readyToDeploy && setupKit.adsTxtLines.length > 0
                          ? setupKit.adsTxtLines.join('\n')
                          : '# Available automatically once Google AFP issues official ca-host-pub-... & ca-pub-... IDs'}
                      </pre>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          2. Official AFP Transparent HTML Ad Snippet
                        </span>
                        {setupKit.readyToDeploy && setupKit.adSnippet && (
                          <button
                            type="button"
                            onClick={() => handleCopy(setupKit.adSnippet, 'snippet')}
                            className="text-[11px] font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1"
                          >
                            {copiedKey === 'snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedKey === 'snippet' ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                      </div>
                      <pre className="p-3 rounded-xl bg-slate-950 text-sky-200 text-[11px] overflow-x-auto font-mono">
                        {setupKit.readyToDeploy && setupKit.adSnippet
                          ? setupKit.adSnippet
                          : '<!-- Locked until Google AFP approval & site READY status (no standard AdSense fallback) -->'}
                      </pre>
                    </div>
                  </>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {setupKit.siteType === 'external_website' && (
                    <button
                      type="button"
                      disabled={verifyingSiteId === setupKit.siteId || !isLive}
                      onClick={() => handleVerifyAdsTxt(setupKit.siteId)}
                      className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold"
                    >
                      {verifyingSiteId === setupKit.siteId ? 'Checking...' : 'Verify ads.txt Now'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSetupKit(null)}
                    className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
