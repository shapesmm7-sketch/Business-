import React, { useMemo, useState } from 'react';
import {
  Building2,
  Cloud,
  FileSpreadsheet,
  GraduationCap,
  Hotel,
  Mail,
  MapPin,
  Megaphone,
  ShieldCheck,
  Video,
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
import { GoogleWorkspaceProps } from './google/GoogleWorkspaceHeader';
import { GoogleSheetsWorkspace } from './google/GoogleSheetsWorkspace';
import { GoogleMapsWorkspace } from './google/GoogleMapsWorkspace';
import { GoogleBusinessProfileWorkspace } from './google/GoogleBusinessProfileWorkspace';
import { GoogleHotelsWorkspace } from './google/GoogleHotelsWorkspace';
import { GoogleAdsWorkspace } from './google/GoogleAdsWorkspace';
import { GoogleClassroomWorkspace } from './google/GoogleClassroomWorkspace';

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
    description: 'Connect or create a Google Ads account with Google OAuth, boost Briivu or uploaded products, and track live campaign results.',
    icon: Megaphone,
    accentBg: 'bg-blue-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-hotels',
    name: 'Google Hotels',
    category: 'Hospitality & Hotels',
    group: 'cloud',
    description: 'Manage room nightly rates and availability, export rate feeds, and sync your Google hotel listing.',
    icon: Hotel,
    accentBg: 'bg-amber-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-maps',
    name: 'Google Maps',
    category: 'Location & Directions',
    group: 'cloud',
    description: 'Verify your shop pin, preview the map, save coordinates to your profile, and check delivery routes.',
    icon: MapPin,
    accentBg: 'bg-teal-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-business-profile',
    name: 'Google Business Profile',
    category: 'Google Listing',
    group: 'cloud',
    description: 'Connect or create your Google Business Profile, publish posts & offers, edit hours, photos & info, and reply to reviews.',
    icon: Building2,
    accentBg: 'bg-sky-600 text-white',
    supportsOAuth: true,
  },
  {
    id: 'google-sheets',
    name: 'Google Sheets',
    category: 'Spreadsheets & Reports',
    group: 'cloud',
    description: 'Create spreadsheets and export your Briivu sales, stock, receipts, customers, and cashbook directly.',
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
    description: 'Connect or create classes, post Stream announcements, create assignments, quizzes & materials, manage People, grade work & bill fees.',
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
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<GoogleIntegrationId | null>(null);
  const [showGmailHub, setShowGmailHub] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [pendingDisconnect, setPendingDisconnect] = useState<GoogleServiceMeta | null>(null);

  const connByService = useMemo(() => {
    const map = new Map<GoogleIntegrationId, GoogleIntegrationConnection>();
    for (const c of googleConnections) map.set(c.serviceId, c);
    return map;
  }, [googleConnections]);

  const openServiceWorkspace = (meta: GoogleServiceMeta) => {
    if (meta.id === 'gmail-api') {
      setActiveWorkspaceId(null);
      setShowGmailHub(true);
      return;
    }
    setActiveWorkspaceId(meta.id);
  };

  const handleOAuthConnect = async (meta: GoogleServiceMeta) => {
    setIsConnecting(true);
    saveOAuthReturnContext({
      section: 'google',
      provider: `google:${meta.id}`,
    });
    const res = await IntegrationsService.startGoogleOAuthPopup(meta.id);
    setIsConnecting(false);
    if (res.ok) {
      await onRefreshStatus();
      onBanner('success', `${meta.name} connected to Briivu.`);
    } else if (!res.cancelled) {
      onBanner('error', res.error || `Could not connect ${meta.name}.`);
    }
  };

  const handleDisconnect = async (serviceId: GoogleIntegrationId) => {
    const ok = await IntegrationsService.disconnectGoogleService(serviceId);
    if (ok) {
      await onRefreshStatus();
      onBanner('info', 'Google service disconnected.');
    } else {
      onBanner('error', 'Could not disconnect service.');
    }
  };

  const adsServices = GOOGLE_SERVICES.filter((s) => s.group === 'ads');
  const cloudServices = GOOGLE_SERVICES.filter((s) => s.group === 'cloud');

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

  const activeMeta = activeWorkspaceId
    ? GOOGLE_SERVICES.find((s) => s.id === activeWorkspaceId) || null
    : null;

  if (activeMeta && activeMeta.id !== 'gmail-api') {
    const workspaceProps: GoogleWorkspaceProps = {
      business,
      connection: connByService.get(activeMeta.id),
      configuredProviders,
      onBack: () => setActiveWorkspaceId(null),
      onRefreshStatus,
      onBanner,
      onOAuthConnect: () => handleOAuthConnect(activeMeta),
      onDisconnect: () => setPendingDisconnect(activeMeta),
      isConnecting,
    };

    return (
      <>
        {activeMeta.id === 'google-sheets' && <GoogleSheetsWorkspace {...workspaceProps} />}
        {activeMeta.id === 'google-maps' && <GoogleMapsWorkspace {...workspaceProps} />}
        {activeMeta.id === 'google-business-profile' && (
          <GoogleBusinessProfileWorkspace {...workspaceProps} />
        )}
        {activeMeta.id === 'google-hotels' && <GoogleHotelsWorkspace {...workspaceProps} />}
        {activeMeta.id === 'google-ads' && <GoogleAdsWorkspace {...workspaceProps} />}
        {activeMeta.id === 'google-classroom' && <GoogleClassroomWorkspace {...workspaceProps} />}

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
      </>
    );
  }

  const renderServiceCard = (meta: GoogleServiceMeta) => {
    const Icon = meta.icon;
    const conn = connByService.get(meta.id);
    const isConnected = Boolean(conn?.connected);
    return (
      <button
        key={meta.id}
        type="button"
        onClick={() => openServiceWorkspace(meta)}
        className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 dark:hover:border-sky-600 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
      >
        <div className="space-y-2 w-full">
          <div className="flex items-start justify-between gap-2">
            <div className={`w-9 h-9 rounded-lg ${meta.accentBg} flex items-center justify-center shrink-0`}>
              <Icon className="w-4 h-4" />
            </div>
            <span
              className={`text-[11px] font-semibold shrink-0 ${
                isConnected
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isConnected ? 'Connected' : 'Open Workspace'}
            </span>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">{meta.name}</div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              {meta.category}
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {meta.description}
          </p>
        </div>

        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 w-full text-[11px] font-bold text-sky-600 dark:text-sky-400">
          <span className="truncate">
            {conn?.accountEmail || (isConnected ? 'Open Tools' : 'Open & Connect')}
          </span>
          <span className="shrink-0 ml-2">&rarr;</span>
        </div>
      </button>
    );
  };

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
            className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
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
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
          >
            Manage YouTube in Social Media
          </button>
        </div>
      </div>

      {/* Google Ads Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Google Ads
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Monitor your paid ad campaigns, clicks, conversions, and spend by signing in with Google.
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
        <div className="grid grid-cols-1 gap-3">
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
            Tap any tool below to open its workspace, connect your Google account, and manage your business data.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cloudServices.map(renderServiceCard)}
        </div>
      </div>
    </div>
  );
};
