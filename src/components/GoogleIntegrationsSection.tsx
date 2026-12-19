import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Cloud,
  DollarSign,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Hotel,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Unplug,
  Video,
  X,
} from 'lucide-react';
import {
  BusinessProfile,
  GoogleIntegrationConnection,
  GoogleIntegrationId,
  SocialConfiguredProviders,
} from '../types';
import { IntegrationsService } from '../services/integrationsService';
import { AfpMonetizationPanel } from './AfpMonetizationPanel';

interface GoogleServiceMeta {
  id: GoogleIntegrationId;
  name: string;
  category: string;
  group: 'ads' | 'cloud';
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  supportsOAuth: boolean;
  needsApiKeyHint?: string;
}

const GOOGLE_SERVICES: GoogleServiceMeta[] = [
  {
    id: 'google-ads',
    name: 'Google Ads API',
    category: 'Advertising',
    group: 'ads',
    description: 'Link Google Ads accounts, verify accessible customer IDs, and pull campaign impressions, clicks, and spend.',
    icon: Megaphone,
    accentBg: 'bg-blue-600 text-white',
    supportsOAuth: true,
    needsApiKeyHint: 'Add your Google Ads Developer Token below (or set GOOGLE_ADS_DEVELOPER_TOKEN in Cloudflare) to query live campaigns.',
  },
  {
    id: 'google-adsense',
    name: 'Google AdSense API',
    category: 'Monetization',
    group: 'ads',
    description: 'Connect your AdSense publisher account to view 30-day estimated earnings, page views, clicks, impressions, and RPM.',
    icon: DollarSign,
    accentBg: 'bg-emerald-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-hotels',
    name: 'Google Hotels API (Pricing & Bookings)',
    category: 'Hospitality & Hotels',
    group: 'cloud',
    description: 'Connect your lodging Business Profile & Hotel Center account ID for room rates, availability, and Google Travel listings.',
    icon: Hotel,
    accentBg: 'bg-amber-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-maps',
    name: 'Google Maps Platform API',
    category: 'Location & Navigation',
    group: 'cloud',
    description: 'Verify business addresses, coordinates (lat/lng), and Place IDs using your server-side Google Maps API key.',
    icon: MapPin,
    accentBg: 'bg-teal-600 text-white',
    supportsOAuth: true,
    needsApiKeyHint: 'Save a Google Maps API key (Geocoding API enabled) below or set GOOGLE_MAPS_API_KEY in Cloudflare.',
  },
  {
    id: 'google-analytics',
    name: 'Google Analytics Data API (GA4)',
    category: 'Analytics',
    group: 'cloud',
    description: 'List your GA4 properties and fetch live 30-day active users, sessions, page views, and event counts.',
    icon: BarChart3,
    accentBg: 'bg-orange-500 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-business-profile',
    name: 'Google Business Profile API',
    category: 'Local Storefront',
    group: 'cloud',
    description: 'Connect your Google Business Profile to pull storefront accounts, locations, store codes, and website links.',
    icon: Building2,
    accentBg: 'bg-sky-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-merchant',
    name: 'Google Merchant Center API (Shopping)',
    category: 'E-commerce',
    group: 'cloud',
    description: 'Verify linked Merchant Center accounts to prepare your Briivu inventory catalog for Google Shopping.',
    icon: ShoppingBag,
    accentBg: 'bg-indigo-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets API',
    category: 'Accounting & Exports',
    group: 'cloud',
    description: 'Create new spreadsheets in Google Drive or link an existing Sheet ID for ledger and stock exports.',
    icon: FileSpreadsheet,
    accentBg: 'bg-green-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'gmail-api',
    name: 'Gmail API',
    category: 'Customer Messaging',
    group: 'cloud',
    description: 'Connect your Gmail account to inspect mailbox stats and send real test messages, receipts, or invoices.',
    icon: Mail,
    accentBg: 'bg-rose-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-classroom',
    name: 'Google Classroom API',
    category: 'Education & Schools',
    group: 'cloud',
    description: 'List active Google Classroom courses and sections for school stores, fee billing, and book orders.',
    icon: GraduationCap,
    accentBg: 'bg-lime-600 text-white',
    supportsOAuth: true,
  },
];

interface GoogleIntegrationsSectionProps {
  business: BusinessProfile;
  googleConnections: GoogleIntegrationConnection[];
  configuredProviders: SocialConfiguredProviders;
  onOpenGoogleDriveSync: () => void;
  onOpenYouTube: () => void;
  onRefreshStatus: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const GoogleIntegrationsSection: React.FC<GoogleIntegrationsSectionProps> = ({
  business,
  googleConnections,
  configuredProviders,
  onOpenGoogleDriveSync,
  onOpenYouTube,
  onRefreshStatus,
  onBanner,
}) => {
  const [activeService, setActiveService] = useState<GoogleServiceMeta | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunningAction, setIsRunningAction] = useState(false);
  const [actionResult, setActionResult] = useState<any>(null);
  const [actionError, setActionError] = useState('');

  const [formState, setFormState] = useState({
    propertyId: '',
    measurementId: '',
    customerId: '',
    loginCustomerId: '',
    developerToken: '',
    hotelCenterAccountId: '',
    merchantId: '',
    spreadsheetId: '',
    defaultAddress: '',
    mapsApiKey: '',
    testEmailTo: '',
    testEmailSubject: 'Briivu Gmail Integration Test',
    sheetTitle: `${business.name || 'Briivu'} Export`,
  });

  const connByService = useMemo(() => {
    const map = new Map<GoogleIntegrationId, GoogleIntegrationConnection>();
    for (const c of googleConnections) map.set(c.serviceId, c);
    return map;
  }, [googleConnections]);

  const openServiceModal = (meta: GoogleServiceMeta) => {
    const conn = connByService.get(meta.id);
    setActiveService(meta);
    setActionError('');
    setActionResult(conn?.lastSummary || null);
    setFormState({
      propertyId: conn?.config?.propertyId || '',
      measurementId: conn?.config?.measurementId || '',
      customerId: conn?.config?.customerId || '',
      loginCustomerId: conn?.config?.loginCustomerId || '',
      developerToken: '',
      hotelCenterAccountId: conn?.config?.hotelCenterAccountId || '',
      merchantId: conn?.config?.merchantId || '',
      spreadsheetId: conn?.config?.spreadsheetId || '',
      defaultAddress: conn?.config?.defaultAddress || business.address || '',
      mapsApiKey: '',
      testEmailTo: conn?.accountEmail || business.email || '',
      testEmailSubject: 'Briivu Gmail Integration Test',
      sheetTitle: `${business.name || 'Briivu'} Business Export`,
    });
  };

  const handleOAuthConnect = async (meta: GoogleServiceMeta) => {
    setIsConnecting(true);
    setActionError('');
    const res = await IntegrationsService.startGoogleOAuthPopup(meta.id);
    setIsConnecting(false);
    if (res.ok) {
      await onRefreshStatus();
      onBanner('success', `${meta.name} connected to Briivu.`);
    } else {
      const msg = res.error || `Could not connect ${meta.name}.`;
      setActionError(msg);
      onBanner('error', msg);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeService) return;
    setIsSaving(true);
    setActionError('');
    const res = await IntegrationsService.saveGoogleConfig({
      serviceId: activeService.id,
      propertyId: formState.propertyId || undefined,
      measurementId: formState.measurementId || undefined,
      customerId: formState.customerId || undefined,
      loginCustomerId: formState.loginCustomerId || undefined,
      developerToken: formState.developerToken || undefined,
      hotelCenterAccountId: formState.hotelCenterAccountId || undefined,
      merchantId: formState.merchantId || undefined,
      spreadsheetId: formState.spreadsheetId || undefined,
      defaultAddress: formState.defaultAddress || undefined,
      mapsApiKey: formState.mapsApiKey || undefined,
    });
    setIsSaving(false);
    if (res.ok) {
      setFormState((p) => ({ ...p, developerToken: '', mapsApiKey: '' }));
      await onRefreshStatus();
      onBanner('success', `${activeService.name} settings saved securely.`);
    } else {
      setActionError(res.error || 'Failed to save settings.');
    }
  };

  const handleRunAction = async (action: string, payload?: Record<string, any>) => {
    if (!activeService) return;
    setIsRunningAction(true);
    setActionError('');
    const res = await IntegrationsService.runGoogleAction(activeService.id, action, payload);
    setIsRunningAction(false);
    if (res.ok) {
      setActionResult(res.result);
      await onRefreshStatus();
      onBanner('success', `${activeService.name} updated.`);
    } else {
      setActionError(res.error || 'Google API request failed.');
    }
  };

  const handleDisconnect = async (serviceId: GoogleIntegrationId) => {
    const ok = await IntegrationsService.disconnectGoogleService(serviceId);
    if (ok) {
      setActiveService(null);
      await onRefreshStatus();
      onBanner('info', 'Google service disconnected and token revoked.');
    } else {
      onBanner('error', 'Could not disconnect service.');
    }
  };

  const activeConn = activeService ? connByService.get(activeService.id) : undefined;
  const adsServices = GOOGLE_SERVICES.filter((s) => s.group === 'ads');
  const cloudServices = GOOGLE_SERVICES.filter((s) => s.group === 'cloud');
  const callbackUrl = configuredProviders.youtubeCallbackUrl || configuredProviders.callbackUrl || 'https://brivu.shapesmm7.workers.dev/callback';

  const renderServiceCard = (meta: GoogleServiceMeta) => {
    const Icon = meta.icon;
    const conn = connByService.get(meta.id);
    const isConnected = Boolean(conn?.connected);
    return (
      <button
        key={meta.id}
        type="button"
        onClick={() => openServiceModal(meta)}
        className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 dark:hover:border-sky-600 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
      >
        <div className="space-y-2 w-full">
          <div className="flex items-start justify-between gap-2">
            <div className={`w-9 h-9 rounded-lg ${meta.accentBg} flex items-center justify-center shrink-0`}>
              <Icon className="w-4 h-4" />
            </div>
            <span
              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                isConnected
                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isConnected ? 'Connected' : 'Configure'}
            </span>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">{meta.name}</div>
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase mt-0.5">
              {meta.category}
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {meta.description}
          </p>
        </div>

        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 w-full text-[11px] font-bold text-sky-600 dark:text-sky-400">
          <span className="truncate">
            {conn?.accountEmail || (isConnected ? 'Ready to sync' : 'Open & Connect')}
          </span>
          <span className="shrink-0 ml-2">&rarr;</span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Core Google Workspace & YouTube */}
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
              <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                {configuredProviders.youtubeOAuth ? 'OAuth Ready' : 'Configure'}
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
            onClick={onOpenYouTube}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors"
          >
            Manage YouTube in Social Media
          </button>
        </div>
      </div>

      {/* Dedicated Google Ads & AdSense Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Google Ads &amp; AdSense APIs
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Track paid advertising campaigns and publisher ad monetization directly inside Briivu using your Cloudflare Google OAuth credentials.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
              configuredProviders.googleOAuthConfigured
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {configuredProviders.googleOAuthConfigured ? 'Google Client Secret Connected' : 'Client Secret Required'}
            </span>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {adsServices.map(renderServiceCard)}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
          Note: The standard Google AdSense API card above is for viewing your own AdSense account only. Platform revenue sharing (70% creator / 30% Brivu) uses the official <strong>AFP Transparent</strong> system below.
        </p>
      </div>

      {/* Official Google AdSense for Platforms (AFP Transparent) Monetization */}
      <AfpMonetizationPanel business={business} onBanner={onBanner} />

      {/* All Google Cloud APIs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Google Cloud API Workspace
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Click any Google service below to connect via Google OAuth, configure account IDs, and pull live data from your enabled Google Cloud APIs.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cloudServices.map(renderServiceCard)}
        </div>
      </div>

      {/* Interactive Modal for Selected Google Service */}
      {activeService && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl ${activeService.accentBg} flex items-center justify-center shrink-0`}>
                  <activeService.icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {activeService.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeConn?.connected
                      ? `Connected${activeConn.accountEmail ? ` as ${activeConn.accountEmail}` : ''}`
                      : activeService.category}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveService(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">{activeService.description}</p>

            {/* OAuth Connect Box */}
            {activeService.supportsOAuth && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={() => handleOAuthConnect(activeService)}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2"
                >
                  {isConnecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  <span>
                    {activeConn?.hasOAuthToken
                      ? `Reconnect ${activeService.name}`
                      : `Connect ${activeService.name} with Google`}
                  </span>
                </button>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 text-center break-all">
                  Redirect URI: <span className="font-mono">{callbackUrl}</span>
                </p>
              </div>
            )}

            {activeService.needsApiKeyHint && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
                {activeService.needsApiKeyHint}
              </div>
            )}

            {/* Service-Specific Settings Form */}
            <form onSubmit={handleSaveConfig} className="space-y-3">
              {activeService.id === 'google-ads' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Customer ID (10 digits)
                    </label>
                    <input
                      type="text"
                      value={formState.customerId}
                      onChange={(e) => setFormState((p) => ({ ...p, customerId: e.target.value }))}
                      placeholder="1234567890"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Login Customer ID (MCC, optional)
                    </label>
                    <input
                      type="text"
                      value={formState.loginCustomerId}
                      onChange={(e) => setFormState((p) => ({ ...p, loginCustomerId: e.target.value }))}
                      placeholder="Optional manager ID"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Developer Token {activeConn?.config?.hasDeveloperToken ? `(saved: ${activeConn.config.developerTokenHint})` : configuredProviders.googleAdsEnvDeveloperToken ? '(configured in Cloudflare)' : ''}
                    </label>
                    <input
                      type="password"
                      value={formState.developerToken}
                      onChange={(e) => setFormState((p) => ({ ...p, developerToken: e.target.value }))}
                      placeholder="Leave blank to keep existing server token"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {activeService.id === 'google-analytics' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      GA4 Property ID
                    </label>
                    <input
                      type="text"
                      value={formState.propertyId}
                      onChange={(e) => setFormState((p) => ({ ...p, propertyId: e.target.value }))}
                      placeholder="e.g. 123456789"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Measurement ID (optional)
                    </label>
                    <input
                      type="text"
                      value={formState.measurementId}
                      onChange={(e) => setFormState((p) => ({ ...p, measurementId: e.target.value }))}
                      placeholder="G-XXXXXXXXXX"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {activeService.id === 'google-hotels' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Hotel Center Account ID (optional)
                  </label>
                  <input
                    type="text"
                    value={formState.hotelCenterAccountId}
                    onChange={(e) => setFormState((p) => ({ ...p, hotelCenterAccountId: e.target.value }))}
                    placeholder="e.g. 12345678"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {activeService.id === 'google-maps' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Google Maps API Key {activeConn?.config?.hasMapsApiKey ? `(saved: ${activeConn.config.mapsApiKeyHint})` : configuredProviders.googleMapsEnvKey ? '(configured in Cloudflare)' : ''}
                    </label>
                    <input
                      type="password"
                      value={formState.mapsApiKey}
                      onChange={(e) => setFormState((p) => ({ ...p, mapsApiKey: e.target.value }))}
                      placeholder="AIza..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Business Address to Verify
                    </label>
                    <input
                      type="text"
                      value={formState.defaultAddress}
                      onChange={(e) => setFormState((p) => ({ ...p, defaultAddress: e.target.value }))}
                      placeholder="Kampala, Uganda"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {activeService.id === 'google-sheets' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Existing Spreadsheet ID
                    </label>
                    <input
                      type="text"
                      value={formState.spreadsheetId}
                      onChange={(e) => setFormState((p) => ({ ...p, spreadsheetId: e.target.value }))}
                      placeholder="Optional Sheet ID"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      New Sheet Title
                    </label>
                    <input
                      type="text"
                      value={formState.sheetTitle}
                      onChange={(e) => setFormState((p) => ({ ...p, sheetTitle: e.target.value }))}
                      placeholder="Briivu Export"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {activeService.id === 'gmail-api' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Test Recipient Email
                    </label>
                    <input
                      type="email"
                      value={formState.testEmailTo}
                      onChange={(e) => setFormState((p) => ({ ...p, testEmailTo: e.target.value }))}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={formState.testEmailSubject}
                      onChange={(e) => setFormState((p) => ({ ...p, testEmailSubject: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {['google-ads', 'google-analytics', 'google-hotels', 'google-maps', 'google-sheets'].includes(activeService.id) && (
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Settings</span>
                </button>
              )}
            </form>

            {/* Live Action Buttons */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {activeService.id === 'google-ads' && (
                <>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('list_customers', { loginCustomerId: formState.loginCustomerId })}
                    className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRunningAction ? 'animate-spin' : ''}`} />
                    <span>List Customers</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('campaigns', { customerId: formState.customerId, loginCustomerId: formState.loginCustomerId })}
                    className="px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold"
                  >
                    Load Campaigns
                  </button>
                </>
              )}

              {activeService.id === 'google-adsense' && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() => handleRunAction('report')}
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningAction ? 'animate-spin' : ''}`} />
                  <span>Load Accounts &amp; 30-Day Earnings</span>
                </button>
              )}

              {activeService.id === 'google-analytics' && (
                <>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('list_properties')}
                    className="px-3 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRunningAction ? 'animate-spin' : ''}`} />
                    <span>List GA4 Properties</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('run_report', { propertyId: formState.propertyId })}
                    className="px-3 py-2 rounded-lg border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 text-xs font-bold"
                  >
                    Run 30-Day Report
                  </button>
                </>
              )}

              {activeService.id === 'google-maps' && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() => handleRunAction('geocode', { address: formState.defaultAddress })}
                  className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Verify Address</span>
                </button>
              )}

              {(activeService.id === 'google-business-profile' || activeService.id === 'google-hotels') && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() => handleRunAction('fetch')}
                  className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningAction ? 'animate-spin' : ''}`} />
                  <span>Load Locations</span>
                </button>
              )}

              {activeService.id === 'google-classroom' && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() => handleRunAction('fetch')}
                  className="px-3 py-2 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningAction ? 'animate-spin' : ''}`} />
                  <span>Load Courses</span>
                </button>
              )}

              {activeService.id === 'google-merchant' && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() => handleRunAction('fetch')}
                  className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningAction ? 'animate-spin' : ''}`} />
                  <span>Verify Merchant Accounts</span>
                </button>
              )}

              {activeService.id === 'google-sheets' && (
                <>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('create', { title: formState.sheetTitle })}
                    className="px-3 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold"
                  >
                    Create New Sheet
                  </button>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('fetch', { spreadsheetId: formState.spreadsheetId })}
                    className="px-3 py-2 rounded-lg border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 text-xs font-bold"
                  >
                    Verify Existing Sheet
                  </button>
                </>
              )}

              {activeService.id === 'gmail-api' && (
                <>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('fetch')}
                    className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                  >
                    Check Mailbox Profile
                  </button>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() =>
                      handleRunAction('send_test', {
                        to: formState.testEmailTo,
                        subject: formState.testEmailSubject,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold"
                  >
                    Send Test Email
                  </button>
                </>
              )}
            </div>

            {actionError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {actionError}
              </div>
            )}

            {actionResult && (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Live Response</span>
                </div>
                {actionResult.spreadsheetUrl && (
                  <a
                    href={actionResult.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    <span>Open {actionResult.title || 'Google Sheet'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <pre className="text-[11px] bg-white/80 dark:bg-slate-900/70 rounded-lg p-2.5 overflow-x-auto max-h-48 text-slate-800 dark:text-slate-200">
                  {JSON.stringify(actionResult, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              {activeConn ? (
                <button
                  type="button"
                  onClick={() => handleDisconnect(activeService.id)}
                  className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold flex items-center gap-1.5"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>Disconnect &amp; Revoke</span>
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => setActiveService(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
