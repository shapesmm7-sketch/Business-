import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Link2, Loader2, RefreshCw, Unplug } from 'lucide-react';
import {
  BusinessProfile,
  GoogleIntegrationConnection,
  GoogleIntegrationId,
  SocialConfiguredProviders,
} from '../../types';

export interface GoogleWorkspaceProps {
  business: BusinessProfile;
  connection?: GoogleIntegrationConnection;
  configuredProviders: SocialConfiguredProviders;
  onBack: () => void;
  onRefreshStatus: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
  onOAuthConnect: () => Promise<void>;
  onDisconnect: () => void;
  isConnecting: boolean;
  onOpenService?: (serviceId: GoogleIntegrationId) => void;
}

interface GoogleWorkspaceHeaderProps {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  connection?: GoogleIntegrationConnection;
  supportsOAuth?: boolean;
  isConnecting: boolean;
  onBack: () => void;
  onOAuthConnect: () => Promise<void>;
  onDisconnect: () => void;
}

export const GoogleWorkspaceHeader: React.FC<GoogleWorkspaceHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  accentBg,
  connection,
  supportsOAuth = true,
  isConnecting,
  onBack,
  onOAuthConnect,
  onDisconnect,
}) => {
  const [showManage, setShowManage] = useState(false);
  const isConnected = Boolean(connection?.connected);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className={`w-10 h-10 rounded-xl ${accentBg} flex items-center justify-center shrink-0`}>
            <Icon className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{subtitle}</span>
              {isConnected && connection?.accountEmail && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    {connection.accountEmail}
                  </span>
                </>
              )}
              {connection?.lastSyncedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Synced {new Date(connection.lastSyncedAt).toLocaleDateString()}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {supportsOAuth && (
          <div className="flex items-center gap-2 shrink-0">
            {isConnected ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowManage((p) => !p)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Connected</span>
                </button>
                {showManage && (
                  <>
                    <button
                      type="button"
                      disabled={isConnecting}
                      onClick={onOAuthConnect}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isConnecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>Reconnect</span>
                    </button>
                    <button
                      type="button"
                      onClick={onDisconnect}
                      className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={isConnecting}
                onClick={onOAuthConnect}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isConnecting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                <span>Connect with Google</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
