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
import { IntegrationsService, saveOAuthReturnContext } from '../services/integrationsService';
import { ConfirmActionModal } from './ConfirmActionModal';
import { GmailHubPanel } from './GmailHubPanel';

interface GoogleServiceMeta {
  id: GoogleIntegrationId;
  name: string;
  category: string;
  group: 'ads' | 'cloud';
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  supportsOAuth: boolean;
}

const GOOGLE_SERVICES: GoogleServiceMeta[] = [
  {
    id: 'google-ads',
    name: 'Google Ads',
    category: 'Advertising',
    group: 'ads',
    description: 'Track your ad campaigns, clicks, and spending so you can see how well your promotions bring in customers.',
    icon: Megaphone,
    accentBg: 'bg-blue-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-adsense',
    name: 'Google AdSense',
    category: 'Ad Earnings',
    group: 'ads',
    description: 'View your ad earnings, page views, and clicks from your AdSense account in one place.',
    icon: DollarSign,
    accentBg: 'bg-emerald-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-hotels',
    name: 'Google Hotels',
    category: 'Hospitality & Hotels',
    group: 'cloud',
    description: 'Keep your room prices and availability up to date so guests can find and book your hotel on Google.',
    icon: Hotel,
    accentBg: 'bg-amber-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-maps',
    name: 'Google Maps',
    category: 'Location & Directions',
    group: 'cloud',
    description: 'Confirm your business address and map pin so customers can easily find directions to your shop.',
    icon: MapPin,
    accentBg: 'bg-teal-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-analytics',
    name: 'Google Analytics',
    category: 'Visitor Insights',
    group: 'cloud',
    description: 'See how many people visit your page, view your products, and engage with your business each month.',
    icon: BarChart3,
    accentBg: 'bg-orange-500 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-business-profile',
    name: 'Google Business Profile',
    category: 'Google Listing',
    group: 'cloud',
    description: 'Link your Google listing so customers see accurate locations, contact info, and your website.',
    icon: Building2,
    accentBg: 'bg-sky-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-merchant',
    name: 'Google Merchant Center',
    category: 'Online Shopping',
    group: 'cloud',
    description: 'Connect your store account to showcase your products and prices on Google Shopping.',
    icon: ShoppingBag,
    accentBg: 'bg-indigo-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets',
    category: 'Spreadsheets & Reports',
    group: 'cloud',
    description: 'Create or link spreadsheets to easily export and organize your sales, stock, and business records.',
    icon: FileSpreadsheet,
    accentBg: 'bg-green-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'gmail-api',
    name: 'Gmail',
    category: 'Bulk Email & Docs',
    group: 'cloud',
    description: 'Manage email lists (paste or CSV), send bulk emails, products, receipts, invoices, quotations & posts from your Gmail.',
    icon: Mail,
    accentBg: 'bg-rose-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-classroom',
    name: 'Google Classroom',
    category: 'Schools & Education',
    group: 'cloud',
    description: 'View your school classes and sections to help manage school stores, fees, and book orders.',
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
  const [showGmailHub, setShowGmailHub] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunningAction, setIsRunningAction] = useState(false);
  const [actionResult, setActionResult] = useState<any>(null);
  const [actionError, setActionError] = useState('');
  const [showConnectedOptions, setShowConnectedOptions] = useState(false);
  const [pendingDisconnect, setPendingDisconnect] = useState<GoogleServiceMeta | null>(null);
  const [pendingSendEmail, setPendingSendEmail] = useState<{
    to: string;
    subject: string;
    body: string;
  } | null>(null);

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
    testEmailSubject: 'Receipt / Update from ' + (business.name || 'Briivu'),
    testEmailBody: `Hello,\n\nThank you for doing business with ${business.name || 'Briivu'}.`,
    sheetTitle: `${business.name || 'Briivu'} Export`,
  });

  const connByService = useMemo(() => {
    const map = new Map<GoogleIntegrationId, GoogleIntegrationConnection>();
    for (const c of googleConnections) map.set(c.serviceId, c);
    return map;
  }, [googleConnections]);

  const openServiceModal = (meta: GoogleServiceMeta) => {
    if (meta.id === 'gmail-api') {
      setActiveService(null);
      setShowGmailHub(true);
      return;
    }
    const conn = connByService.get(meta.id);
    setActiveService(meta);
    setActionError('');
    setShowConnectedOptions(false);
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
      testEmailSubject: `Receipt / Update from ${business.name || 'Briivu'}`,
      testEmailBody: `Hello,\n\nThank you for doing business with ${business.name || 'Briivu'}.`,
      sheetTitle: `${business.name || 'Briivu'} Business Export`,
    });
  };

  const handleOAuthConnect = async (meta: GoogleServiceMeta) => {
    setIsConnecting(true);
    setActionError('');
    saveOAuthReturnContext({
      section: 'google',
      provider: `google:${meta.id}`,
    });
    const res = await IntegrationsService.startGoogleOAuthPopup(meta.id);
    setIsConnecting(false);
    if (res.ok) {
      setShowConnectedOptions(false);
      await onRefreshStatus();
      onBanner('success', `${meta.name} connected to Briivu.`);
    } else if (!res.cancelled) {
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
      hotelCenterAccountId: formState.hotelCenterAccountId || undefined,
      merchantId: formState.merchantId || undefined,
      spreadsheetId: formState.spreadsheetId || undefined,
      defaultAddress: formState.defaultAddress || undefined,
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
      setActionError(res.error || 'Could not complete the request. Please try again.');
    }
  };

  const handleDisconnect = async (serviceId: GoogleIntegrationId) => {
    const ok = await IntegrationsService.disconnectGoogleService(serviceId);
    if (ok) {
      setActiveService(null);
      await onRefreshStatus();
      onBanner('info', 'Google service disconnected.');
    } else {
      onBanner('error', 'Could not disconnect service.');
    }
  };

  const activeConn = activeService ? connByService.get(activeService.id) : undefined;
  const adsServices = GOOGLE_SERVICES.filter((s) => s.group === 'ads');
  const cloudServices = GOOGLE_SERVICES.filter((s) => s.group === 'cloud');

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

  if (showGmailHub) {
    return (
      <GmailHubPanel
        business={business}
        connection={connByService.get('gmail-api')}
        onBack={() => setShowGmailHub(false)}
        onRefreshStatus={onRefreshStatus}
        onBanner={onBanner}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Core Google Drive & YouTube */}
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
              Google Drive Backup &amp; Sync
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Back up and restore your receipts, invoices, stock, and business settings safely to your own Google Drive.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenGoogleDriveSync}
            className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
          >
            Open Google Drive Backup
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center">
                <Video className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                {configuredProviders.youtubeOAuth ? 'Ready to Connect' : 'Setup Needed'}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              YouTube
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Connect your YouTube channel under Social Media to track your subscribers, views, and video performance.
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

      {/* Google Ads & AdSense Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Google Ads &amp; AdSense
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Monitor your paid ads and track earnings from your own AdSense account by signing in with Google.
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
              {configuredProviders.googleOAuthConfigured ? 'Google Sign-In Ready' : 'Setup Needed'}
            </span>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {adsServices.map(renderServiceCard)}
        </div>
      </div>

      {/* All Google Business Tools */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Google Business Tools
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tap any tool below to sign in with your Google account and connect it to your business.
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
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                {activeConn?.connected ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowConnectedOptions((prev) => !prev)}
                      className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Connected{activeConn.accountEmail ? ` (${activeConn.accountEmail})` : ''}</span>
                    </button>
                    {showConnectedOptions && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPendingDisconnect(activeService)}
                          className="flex-1 py-2 px-3 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Unplug className="w-3.5 h-3.5" />
                          <span>Disconnect</span>
                        </button>
                        <button
                          type="button"
                          disabled={isConnecting}
                          onClick={() => handleOAuthConnect(activeService)}
                          className="flex-1 py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {isConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                          <span>Reconnect</span>
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isConnecting}
                    onClick={() => handleOAuthConnect(activeService)}
                    className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isConnecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Link2 className="w-4 h-4" />
                    )}
                    <span>Connect {activeService.name} with Google</span>
                  </button>
                )}
              </div>
            )}

            {/* Service-Specific Settings Form */}
            <form onSubmit={handleSaveConfig} className="space-y-3">
              {activeService.id === 'google-ads' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Ad Account ID (10 digits)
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
                      Manager Account ID (optional)
                    </label>
                    <input
                      type="text"
                      value={formState.loginCustomerId}
                      onChange={(e) => setFormState((p) => ({ ...p, loginCustomerId: e.target.value }))}
                      placeholder="Optional manager ID"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {activeService.id === 'google-analytics' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Property ID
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
                      Tracking ID (optional)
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
                <div className="space-y-2.5">
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Send-only access: Briivu can send emails on your behalf and never reads your inbox or email analytics.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Recipient Email
                      </label>
                      <input
                        type="email"
                        value={formState.testEmailTo}
                        onChange={(e) => setFormState((p) => ({ ...p, testEmailTo: e.target.value }))}
                        placeholder="customer@example.com"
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
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Message
                    </label>
                    <textarea
                      rows={3}
                      value={formState.testEmailBody}
                      onChange={(e) => setFormState((p) => ({ ...p, testEmailBody: e.target.value }))}
                      placeholder="Write your receipt, invoice note, or customer update..."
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
                    <span>Find Ad Accounts</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('campaigns', { customerId: formState.customerId, loginCustomerId: formState.loginCustomerId })}
                    className="px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold"
                  >
                    View Campaigns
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
                  <span>View 30-Day Earnings</span>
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
                    <span>Find Properties</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRunningAction}
                    onClick={() => handleRunAction('run_report', { propertyId: formState.propertyId })}
                    className="px-3 py-2 rounded-lg border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 text-xs font-bold"
                  >
                    View 30-Day Report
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
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() =>
                    setPendingSendEmail({
                      to: formState.testEmailTo.trim(),
                      subject: formState.testEmailSubject.trim(),
                      body: formState.testEmailBody.trim(),
                    })
                  }
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                >
                  Send Email via Gmail
                </button>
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
                  <span>Account Details</span>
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

            <div className="flex items-center justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveService(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmActionModal
        open={Boolean(pendingDisconnect)}
        title={`Disconnect ${pendingDisconnect?.name || 'service'}?`}
        message="This will unlink this Google integration and stop syncing until you reconnect it. Are you sure you want to continue?"
        confirmLabel="Disconnect"
        onCancel={() => setPendingDisconnect(null)}
        onConfirm={() => {
          if (!pendingDisconnect) return;
          const targetId = pendingDisconnect.id;
          setPendingDisconnect(null);
          void handleDisconnect(targetId);
        }}
      />
      <ConfirmActionModal
        open={Boolean(pendingSendEmail)}
        title="Send email via Gmail?"
        message={`Send "${pendingSendEmail?.subject || 'Message from Briivu'}" to ${pendingSendEmail?.to || 'recipient'} from your connected Gmail account?`}
        confirmLabel="Send Email"
        onCancel={() => setPendingSendEmail(null)}
        onConfirm={() => {
          if (!pendingSendEmail) return;
          const emailPayload = pendingSendEmail;
          setPendingSendEmail(null);
          void handleRunAction('send', emailPayload);
        }}
      />
    </div>
  );
};
