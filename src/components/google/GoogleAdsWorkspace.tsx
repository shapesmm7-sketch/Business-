import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  Loader2,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

interface AdsCustomerOption {
  id: string;
  descriptiveName: string;
  currencyCode?: string;
  manager?: boolean;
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

const DATE_RANGES: Array<{ id: 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH'; label: string }> = [
  { id: 'LAST_7_DAYS', label: 'Last 7 Days' },
  { id: 'LAST_30_DAYS', label: 'Last 30 Days' },
  { id: 'THIS_MONTH', label: 'This Month' },
];

export const GoogleAdsWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  configuredProviders,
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
  const [developerToken, setDeveloperToken] = useState('');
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
  const [searchTerm, setSearchTerm] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const hasDevToken = Boolean(
    connection?.config?.hasDeveloperToken || configuredProviders.googleAdsEnvDeveloperToken
  );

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

  const selectedCustomerObj = customers.find((c) => c.id === customerId);
  const adsCurrency = selectedCustomerObj?.currencyCode || business.currency || 'USD';

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    setErrorMsg('');
    const res = await IntegrationsService.saveGoogleConfig({
      serviceId: 'google-ads',
      customerId: customerId.trim() || undefined,
      loginCustomerId: loginCustomerId.trim() || undefined,
      developerToken: developerToken.trim() || undefined,
    });
    setBusy(null);
    if (res.ok) {
      setDeveloperToken('');
      await onRefreshStatus();
      onBanner('success', 'Google Ads settings saved.');
    } else {
      setErrorMsg(res.error || 'Could not save Google Ads settings.');
    }
  };

  const handleFindAccounts = async () => {
    setBusy('accounts');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-ads', 'list_customers', {
      loginCustomerId: loginCustomerId.trim() || undefined,
    });
    setBusy(null);
    if (res.ok && res.result) {
      const found: AdsCustomerOption[] = Array.isArray(res.result.customers)
        ? res.result.customers
        : Array.isArray(res.result.customerIds)
          ? res.result.customerIds.map((id: string) => ({ id, descriptiveName: `Ad Account ${id}` }))
          : [];
      setCustomers(found);
      if (found[0] && !customerId) setCustomerId(found[0].id);
      await onRefreshStatus();
      onBanner('success', `Found ${found.length} Google Ads account(s).`);
    } else {
      setErrorMsg(res.error || 'Could not list Google Ads accounts.');
    }
  };

  const handleLoadCampaigns = async (targetCustomerId?: string, rangeOverride?: 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH') => {
    const cid = (targetCustomerId ?? customerId).replace(/[^0-9]/g, '');
    if (!cid) {
      setErrorMsg('Select an Ad Account or enter your 10-digit Customer ID first.');
      return;
    }
    setBusy('campaigns');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-ads', 'campaigns', {
      customerId: cid,
      loginCustomerId: loginCustomerId.trim() || undefined,
      dateRange: rangeOverride || dateRange,
    });
    setBusy(null);
    if (res.ok && res.result) {
      setCampaigns(Array.isArray(res.result.campaigns) ? res.result.campaigns : []);
      await onRefreshStatus();
    } else {
      setErrorMsg(res.error || 'Could not load Google Ads campaigns.');
    }
  };

  const handleToggleCampaign = async (campaign: AdsCampaignRow) => {
    const nextStatus = campaign.status === 'ENABLED' ? 'PAUSED' : 'ENABLED';
    setBusy(`toggle:${campaign.id}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-ads', 'toggle_campaign', {
      customerId: customerId.replace(/[^0-9]/g, ''),
      loginCustomerId: loginCustomerId.trim() || undefined,
      campaignId: campaign.id,
      status: nextStatus,
    });
    setBusy(null);
    if (res.ok) {
      setCampaigns((prev) =>
        prev.map((c) => (c.id === campaign.id ? { ...c, status: nextStatus } : c))
      );
      onBanner('success', `Campaign "${campaign.name}" ${nextStatus === 'ENABLED' ? 'enabled' : 'paused'}.`);
    } else {
      setErrorMsg(res.error || 'Could not update campaign status.');
    }
  };

  const filteredCampaigns = campaigns.filter((c) =>
    c.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Ads"
        subtitle="Track campaign spend, clicks, conversions & pause or resume campaigns"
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

      {/* Account Setup & Controls */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Ad Account &amp; Credentials
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Find accessible Google Ads accounts, pick a Customer ID, and load campaign performance.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleFindAccounts}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busy === 'accounts' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Find Ad Accounts</span>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleLoadCampaigns()}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busy === 'campaigns' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Load Campaigns</span>
            </button>
          </div>
        </div>

        {customers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Your Accounts:
            </span>
            {customers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCustomerId(c.id);
                  void handleLoadCampaigns(c.id);
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  customerId === c.id
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {c.descriptiveName} ({c.id}){c.currencyCode ? ` · ${c.currencyCode}` : ''}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ad Account ID (10 digits)
            </label>
            <input
              type="text"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="1234567890"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Manager Account ID (optional)
            </label>
            <input
              type="text"
              value={loginCustomerId}
              onChange={(e) => setLoginCustomerId(e.target.value)}
              placeholder="Optional MCC ID"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Developer Token {hasDevToken ? `(${connection?.config?.developerTokenHint || 'Saved'})` : ''}
            </label>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="password"
                value={developerToken}
                onChange={(e) => setDeveloperToken(e.target.value)}
                placeholder={hasDevToken ? 'Saved (enter to replace)' : 'Google Ads Dev Token'}
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy !== null}
            className="py-2 px-4 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold h-[36px] cursor-pointer"
          >
            {busy === 'save' ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Campaigns Table */}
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

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter campaigns..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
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
                    No campaign rows loaded yet. Connect Google Ads and click Load Campaigns above.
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
                            onClick={() => handleToggleCampaign(camp)}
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
  );
};
