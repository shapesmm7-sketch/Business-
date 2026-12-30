import React, { useMemo, useState } from 'react';
import {
  Building2,
  Cloud,
  FileSpreadsheet,
  GraduationCap,
  Mail,
  MapPin,
  Megaphone,
  ShoppingBag,
} from 'lucide-react';
import {
  BusinessProfile,
  GoogleIntegrationConnection,
  GoogleIntegrationId,
  SocialConfiguredProviders,
} from '../types';
import {
  IntegrationsService,
  peekOAuthReturnContext,
  saveOAuthReturnContext,
} from '../services/integrationsService';
import { ConfirmActionModal } from './ConfirmActionModal';
import { GmailHubPanel } from './GmailHubPanel';
import { GoogleWorkspaceProps } from './google/GoogleWorkspaceHeader';
import { GoogleSheetsWorkspace } from './google/GoogleSheetsWorkspace';
import { GoogleMapsWorkspace } from './google/GoogleMapsWorkspace';
import { GoogleBusinessProfileWorkspace } from './google/GoogleBusinessProfileWorkspace';
import { GoogleAdsWorkspace } from './google/GoogleAdsWorkspace';
import { GoogleClassroomWorkspace } from './google/GoogleClassroomWorkspace';

interface GoogleServiceMeta {
  key: string;
  id: GoogleIntegrationId;
  workspaceMode?: 'shopping';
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
    key: 'gmail-api',
    id: 'gmail-api',
    name: 'Gmail',
    category: 'Email & Bulk Messages',
    group: 'cloud',
    description: 'Send receipts, invoices, product lists, and bulk updates to your customers straight from your Gmail account.',
    icon: Mail,
    accentBg: 'bg-rose-600 text-white',
    supportsOAuth: true,
  },
  {
    key: 'google-business-profile',
    id: 'google-business-profile',
    name: 'Google Business Profile',
    category: 'Google Search & Maps Listing',
    group: 'cloud',
    description: 'Keep your business name, hours, photos, posts, and offers up to date on Google Search and Maps, and reply to customer reviews.',
    icon: Building2,
    accentBg: 'bg-sky-600 text-white',
    supportsOAuth: true,
  },
  {
    key: 'google-shopping',
    id: 'google-business-profile',
    workspaceMode: 'shopping',
    name: 'Google Shopping',
    category: 'Online Product Listings',
    group: 'cloud',
    description: 'Show your business products on Google Shopping so potential customers can discover and find your products through Google Search.',
    icon: ShoppingBag,
    accentBg: 'bg-emerald-600 text-white',
    supportsOAuth: true,
  },
  {
    key: 'google-ads',
    id: 'google-ads',
    name: 'Google Ads',
    category: 'Paid Promotions',
    group: 'ads',
    description: 'Promote your business and products with Google ads to reach more buyers and track how your adverts perform.',
    icon: Megaphone,
    accentBg: 'bg-blue-600 text-white',
    supportsOAuth: true,
  },
  {
    key: 'google-maps',
    id: 'google-maps',
    name: 'Google Maps',
    category: 'Shop Pin & Directions',
    group: 'cloud',
    description: 'Pin your exact shop location on Google Maps so customers can easily get directions and check delivery routes.',
    icon: MapPin,
    accentBg: 'bg-teal-600 text-white',
    supportsOAuth: true,
  },
  {
    key: 'google-sheets',
    id: 'google-sheets',
    name: 'Google Sheets',
    category: 'Spreadsheets & Reports',
    group: 'cloud',
    description: 'Export your sales, stock, receipts, customers, and cashbook records into Google Sheets for easy tracking and reports.',
    icon: FileSpreadsheet,
    accentBg: 'bg-green-600 text-white',
    supportsOAuth: true,
  },
  {
    key: 'google-classroom',
    id: 'google-classroom',
    name: 'Google Classroom',
    category: 'Schools & Learning',
    group: 'cloud',
    description: 'Set up classes, post announcements and notes, share assignments and quizzes, and grade student work in one place.',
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
  onRefreshStatus: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const GoogleIntegrationsSection: React.FC<GoogleIntegrationsSectionProps> = ({
  business,
  googleConnections,
  configuredProviders,
  onOpenGoogleDriveSync,
  onRefreshStatus,
  onBanner,
}) => {
  const [activeWorkspaceKey, setActiveWorkspaceKey] = useState<string | null>(() => {
    const ctx = peekOAuthReturnContext();
    const gid =
      ctx?.googleServiceId ||
      (ctx?.provider?.startsWith('google:')
        ? (ctx.provider.slice(7) as GoogleIntegrationId)
        : undefined);
    if (gid === 'google-business-profile' && ctx?.gbpView === 'products') {
      return 'google-shopping';
    }
    if (gid && gid !== 'gmail-api' && GOOGLE_SERVICES.some((s) => s.key === gid)) {
      return gid;
    }
    return null;
  });
  const [showGmailHub, setShowGmailHub] = useState<boolean>(() => {
    const ctx = peekOAuthReturnContext();
    const gid =
      ctx?.googleServiceId ||
      (ctx?.provider?.startsWith('google:') ? ctx.provider.slice(7) : undefined);
    return gid === 'gmail-api';
  });
  const [isConnecting, setIsConnecting] = useState(false);
  const [pendingDisconnect, setPendingDisconnect] = useState<GoogleServiceMeta | null>(null);

  const connByService = useMemo(() => {
    const map = new Map<GoogleIntegrationId, GoogleIntegrationConnection>();
    for (const c of googleConnections) map.set(c.serviceId, c);
    return map;
  }, [googleConnections]);

  const openServiceWorkspace = (meta: GoogleServiceMeta) => {
    if (meta.id === 'gmail-api') {
      setActiveWorkspaceKey(null);
      setShowGmailHub(true);
      return;
    }
    setActiveWorkspaceKey(meta.key);
  };

  const handleOAuthConnect = async (meta: GoogleServiceMeta) => {
    setIsConnecting(true);
    const existingCtx = peekOAuthReturnContext();
    const targetGbpView = meta.workspaceMode === 'shopping' ? 'products' : existingCtx?.gbpView;
    saveOAuthReturnContext({
      section: 'google',
      provider: `google:${meta.id}`,
      googleServiceId: meta.id,
      ...(targetGbpView ? { gbpView: targetGbpView } : {}),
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

  const allServices = GOOGLE_SERVICES;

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

  const activeMeta = activeWorkspaceKey
    ? GOOGLE_SERVICES.find((s) => s.key === activeWorkspaceKey) || null
    : null;

  if (activeMeta && activeMeta.id !== 'gmail-api') {
    const workspaceProps: GoogleWorkspaceProps = {
      business,
      connection: connByService.get(activeMeta.id),
      configuredProviders,
      onBack: () => setActiveWorkspaceKey(null),
      onRefreshStatus,
      onBanner,
      onOAuthConnect: () => handleOAuthConnect(activeMeta),
      onDisconnect: () => setPendingDisconnect(activeMeta),
      isConnecting,
      onOpenService: (targetId) => {
        if (targetId === 'gmail-api') {
          setActiveWorkspaceKey(null);
          setShowGmailHub(true);
          return;
        }
        const matched = GOOGLE_SERVICES.find((s) => s.key === targetId || s.id === targetId);
        setActiveWorkspaceKey(matched?.key || targetId);
      },
    };

    return (
      <>
        {activeMeta.key === 'google-sheets' && <GoogleSheetsWorkspace {...workspaceProps} />}
        {activeMeta.key === 'google-maps' && <GoogleMapsWorkspace {...workspaceProps} />}
        {activeMeta.key === 'google-business-profile' && (
          <GoogleBusinessProfileWorkspace {...workspaceProps} mode="profile" />
        )}
        {activeMeta.key === 'google-shopping' && (
          <GoogleBusinessProfileWorkspace {...workspaceProps} mode="shopping" />
        )}
        {activeMeta.key === 'google-ads' && <GoogleAdsWorkspace {...workspaceProps} />}
        {activeMeta.key === 'google-classroom' && <GoogleClassroomWorkspace {...workspaceProps} />}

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
        key={meta.key}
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
      {/* Google Drive Backup & Sync */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Google Drive Backup &amp; Sync
                </h2>
                <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                  Active
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Safely save a copy of your receipts, invoices, stock, and business settings in your Google Drive and restore them anytime.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenGoogleDriveSync}
          className="sm:w-auto w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open Google Drive Backup
        </button>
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
          {allServices.map(renderServiceCard)}
        </div>
      </div>
    </div>
  );
};
