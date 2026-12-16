import React from 'react';
import { Home, QrCode } from 'lucide-react';
import { ActiveScreen } from '../types';
import { t } from '../utils/i18n';
import { BrivuAuthService } from '../services/brivuAuthService';
import { StorageService } from '../services/storage';
import { countEnabledWorkerPages } from '../utils/orderHelpers';

interface BottomNavProps {
  currentScreen: ActiveScreen;
  onNavigate: (screen: ActiveScreen) => void;
  inventoryCount?: number;
  lang?: string;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentScreen,
  onNavigate,
  lang,
}) => {
  const currentAuthUser = BrivuAuthService.getCurrentUser();
  const isWorkerSession = Boolean(currentAuthUser?.isWorkerSession && !currentAuthUser?.isAssignedAdmin);
  const actorCtx = StorageService.getActiveActorContext();
  const workerEnabledCount = countEnabledWorkerPages(actorCtx.allowedPages);
  const canWorkerSeeQr = Boolean(actorCtx.allowedPages.qrHosting);

  if (isWorkerSession && workerEnabledCount <= 1 && !canWorkerSeeQr) {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 transition-colors pb-safe">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1 flex items-center justify-around relative">
        {/* Home */}
        {(!isWorkerSession || workerEnabledCount > 1) && (
          <button
            id="nav-btn-home"
            onClick={() => onNavigate('home')}
            className={`flex flex-col items-center justify-center py-1.5 px-5 sm:px-8 rounded-xl transition cursor-pointer ${
              currentScreen === 'home' ||
              currentScreen === 'receipts-invoices' ||
              currentScreen === 'hotel-menu' ||
              currentScreen === 'sector-workspace' ||
              currentScreen === 'inventory'
                ? 'text-[#0E6A33] dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Home className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] sm:text-[11px] truncate max-w-[72px]">
              {t('home', lang)}
            </span>
          </button>
        )}

        {/* Host QR & Business Info */}
        {(!isWorkerSession || canWorkerSeeQr) && (
          <button
            id="nav-btn-qr-hosting"
            onClick={() => onNavigate('qr-hosting')}
            className={`relative flex flex-col items-center justify-center py-1.5 px-5 sm:px-8 rounded-xl transition cursor-pointer ${
              currentScreen === 'qr-hosting'
                ? 'text-[#0E6A33] dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <QrCode className="w-5 h-5 mb-0.5" />
            </div>
            <span className="text-[10px] sm:text-[11px] whitespace-nowrap truncate max-w-[72px]">
              {t('qr_code', lang)}
            </span>
          </button>
        )}
      </div>
    </nav>
  );
};
