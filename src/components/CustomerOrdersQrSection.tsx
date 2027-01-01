import React, { useEffect, useMemo, useState } from 'react';
import {
  ShoppingBag,
  Copy,
  Check,
  Download,
  Share2,
  Printer,
  Palette,
  Eye,
  Sparkles,
  Loader2,
  Utensils,
  BedDouble,
  ConciergeBell,
  ExternalLink,
  RefreshCw,
  X,
} from 'lucide-react';
import { BusinessProfile, QRCodeHostedPage } from '../types';
import { QRHostingService } from '../services/qrHostingService';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { saveFile, shareContent } from '../services/fileSaver';
import { QRCodeColorEditorScreen } from './QRCodeColorEditorScreen';
import { FlyerQrPosterModal } from './FlyerQrPosterModal';
import { t } from '../utils/i18n';

interface CustomerOrdersQrSectionProps {
  business: BusinessProfile;
  activePage?: QRCodeHostedPage;
  onUpdatePage: (updates: Partial<QRCodeHostedPage>) => void;
  showToast: (msg: string) => void;
  onOpenCustomerView: (page: QRCodeHostedPage, initialTab?: 'menu' | 'photos' | 'about' | 'menu-images') => void;
}

const CUSTOMER_ORDERS_COLOR_STORAGE_KEY = 'brivu_customer_orders_qr_colors_v1';

interface QrBoxColors {
  darkColor: string;
  eyeColor: string;
  lightColor: string;
  boxBgColor: string;
  boxBorderColor: string;
}

const DEFAULT_COLORS: QrBoxColors = {
  darkColor: '#059669',
  eyeColor: '#047857',
  lightColor: '#ffffff',
  boxBgColor: '#ffffff',
  boxBorderColor: '#cbd5e1',
};

export const CustomerOrdersQrSection: React.FC<CustomerOrdersQrSectionProps> = ({
  business,
  activePage,
  onUpdatePage,
  showToast,
  onOpenCustomerView,
}) => {
  const [ownerEmail, setOwnerEmail] = useState<string>(
    () => StorageService.getAuthenticatedEmail() || business.email || activePage?.email || ''
  );
  const [qrCodeName, setQrCodeName] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isEditingQrColors, setIsEditingQrColors] = useState<boolean>(false);
  const [showFlyerPosterModal, setShowFlyerPosterModal] = useState<boolean>(false);
  const [canEditQr, setCanEditQr] = useState<boolean>(() =>
    StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems')
  );

  const [colors, setColors] = useState<QrBoxColors>(() => {
    try {
      const saved = localStorage.getItem(CUSTOMER_ORDERS_COLOR_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_COLORS, ...parsed };
      }
    } catch {}
    return {
      darkColor: activePage?.qrDarkColor || DEFAULT_COLORS.darkColor,
      eyeColor: activePage?.qrEyeColor || DEFAULT_COLORS.eyeColor,
      lightColor: activePage?.qrLightColor || DEFAULT_COLORS.lightColor,
      boxBgColor: activePage?.qrBoxBgColor || DEFAULT_COLORS.boxBgColor,
      boxBorderColor: activePage?.qrBoxBorderColor || DEFAULT_COLORS.boxBorderColor,
    };
  });

  const [catalogCounts, setCatalogCounts] = useState(() => ({
    menuItems:
      StorageService.getMenuItems().filter((m) => m && m.isAvailable !== false).length +
      (activePage?.menuItems || []).filter((q) => q && q.isAvailable !== false && !String(q.id || '').startsWith('prod-')).length,
    rooms: Math.max(
      StorageService.getBusinessRooms().filter((r) => r && r.isAvailable !== false).length,
      StorageService.getRoomsQrItems().filter((r) => r && r.isAvailable !== false).length
    ),
    services: StorageService.getHotelFacilities().filter((f) => f && f.isAvailable !== false).length,
  }));

  useEffect(() => {
    const syncLocal = () => {
      setOwnerEmail(StorageService.getAuthenticatedEmail() || business.email || activePage?.email || '');
      setCanEditQr(StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'));
      const officialMenu = StorageService.getMenuItems().filter((m) => m && m.isAvailable !== false);
      const qrMenu = (activePage?.menuItems || []).filter(
        (q) => q && q.isAvailable !== false && !String(q.id || '').startsWith('prod-') && !officialMenu.some((m) => m.id === q.id)
      );
      const businessRooms = StorageService.getBusinessRooms().filter((r) => r && r.isAvailable !== false);
      const qrRooms = StorageService.getRoomsQrItems().filter((r) => r && r.isAvailable !== false);
      const uniqueRoomNames = new Set([
        ...businessRooms.map((r) => r.name.trim().toLowerCase()),
        ...qrRooms.map((r) => r.name.trim().toLowerCase()),
      ]);
      const facilities = StorageService.getHotelFacilities().filter((f) => f && f.isAvailable !== false);
      setCatalogCounts({
        menuItems: officialMenu.length + qrMenu.length,
        rooms: uniqueRoomNames.size,
        services: facilities.length,
      });
    };
    syncLocal();
    window.addEventListener('brivu_auth_changed', syncLocal);
    window.addEventListener('brivu_orders_changed', syncLocal);
    window.addEventListener('brivu_facilities_changed', syncLocal);
    window.addEventListener('brivu_data_refreshed', syncLocal);
    window.addEventListener('storage', syncLocal);
    return () => {
      window.removeEventListener('brivu_auth_changed', syncLocal);
      window.removeEventListener('brivu_orders_changed', syncLocal);
      window.removeEventListener('brivu_facilities_changed', syncLocal);
      window.removeEventListener('brivu_data_refreshed', syncLocal);
      window.removeEventListener('storage', syncLocal);
    };
  }, [business.email, activePage]);

  const customerOrdersUrl = useMemo(() => {
    return QRHostingService.getCustomerOrdersUrl(
      business.name || activePage?.title,
      ownerEmail || business.email
    );
  }, [business.name, business.email, business.subdomain, activePage?.title, ownerEmail]);

  const customerOrdersPage = useMemo(() => {
    const built = QRHostingService.convertCustomerOrdersToHostedPage(business, activePage);
    return {
      ...built,
      qrDarkColor: colors.darkColor,
      qrLightColor: colors.lightColor,
      qrEyeColor: colors.eyeColor,
      qrBoxBgColor: colors.boxBgColor,
      qrBoxBorderColor: colors.boxBorderColor,
    };
  }, [business, activePage, colors]);

  // Auto-sync standalone customer_orders page when opened on Enterprise plan
  useEffect(() => {
    const resolvedEmail = StorageService.getAuthenticatedEmail() || business.email || activePage?.email;
    if (!resolvedEmail) return;
    CloudflareService.saveSingleQrPage(customerOrdersPage, resolvedEmail).catch(() => {});
  }, [customerOrdersPage.id, customerOrdersPage.allowCustomerOrdering, customerOrdersPage.roomsQrItems?.length]);

  useEffect(() => {
    QRHostingService.generateQrCodeDataUrl(customerOrdersUrl, {
      width: 600,
      margin: 1.5,
      color: {
        dark: colors.darkColor,
        light: colors.lightColor,
        eyeColor: colors.eyeColor,
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error(err));
  }, [customerOrdersUrl, colors]);

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(customerOrdersUrl);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
        showToast('Customer Orders link copied!');
      }
    } catch {
      showToast('Failed to copy link.');
    }
  };

  const handleShareLink = async () => {
    const bizTitle = business.name || activePage?.title || 'Briivu';
    await shareContent({
      title: `${bizTitle} — Customer Orders`,
      text: `Order food, book rooms & request services at ${bizTitle}: ${customerOrdersUrl}`,
      url: customerOrdersUrl,
      dialogTitle: 'Share Customer Orders QR Link',
    });
  };

  const handleDownloadPng = async () => {
    if (!qrDataUrl) return;
    const customName = qrCodeName.trim();
    const bizName = (business.name || activePage?.title || '').trim();
    const finalPngUrl = await QRHostingService.generateNamedQrPng({
      qrDataUrl,
      name: customName,
      businessName: customName && bizName && bizName !== customName ? bizName : undefined,
      boxBgColor: colors.boxBgColor,
      boxBorderColor: colors.boxBorderColor,
      darkColor: colors.darkColor,
      lightColor: colors.lightColor,
      accentColor: colors.darkColor,
    });
    const safeName = (customName || bizName || 'Customer_Orders').replace(/[^a-zA-Z0-9]/g, '_');
    await saveFile({
      data: finalPngUrl,
      filename: `${safeName}_Customer_Orders_QR.png`,
      mimeType: 'image/png',
      title: customName ? `${customName} — Customer Orders QR` : 'Customer Orders QR Code',
      destination: 'photos',
    });
    showToast('Customer Orders QR code image saved!');
  };

  const handleDownloadPosterPdf = async () => {
    if (!qrDataUrl) return;
    setIsGeneratingPdf(true);
    try {
      const bizName = business.name || StorageService.getProfile().name || activePage?.title || '';
      const customName = qrCodeName.trim();
      const safeName = (customName || bizName || 'Customer_Orders').replace(/[^a-zA-Z0-9]/g, '_');
      const res = await QRHostingService.downloadGenericTableStand({
        businessName: bizName,
        headline: 'Customer Orders',
        subline: 'Menu items, rooms & hotel services',
        qrNameOrTableNumber: customName || undefined,
        qrDataUrl,
        calloutText: 'SCAN TO ORDER & BOOK',
        accentColor: colors.darkColor,
        filename: `${safeName}_Customer_Orders_Poster.pdf`,
        documentTitle: `${bizName || 'Briivu'} — Customer Orders QR Poster`,
      });
      if (res.success) {
        showToast('Customer Orders Poster (PDF) downloaded!');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to generate poster PDF.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      const res = await QRHostingService.syncCustomerOrdersPage(business, customerOrdersPage);
      await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
      showToast(res.success ? 'Customer Orders QR synced & live online!' : res.message);
    } finally {
      setIsSyncing(false);
    }
  };

  if (isEditingQrColors) {
    return (
      <QRCodeColorEditorScreen
        title="Customer Orders QR"
        url={customerOrdersUrl}
        initialDarkColor={colors.darkColor}
        initialEyeColor={colors.eyeColor}
        initialLightColor={colors.lightColor}
        initialBoxBgColor={colors.boxBgColor}
        initialBoxBorderColor={colors.boxBorderColor}
        accentColor={colors.darkColor}
        language={business?.language}
        onSave={(updates) => {
          const next: QrBoxColors = {
            darkColor: updates.qrDarkColor,
            eyeColor: updates.qrEyeColor,
            lightColor: updates.qrLightColor,
            boxBgColor: updates.qrBoxBgColor,
            boxBorderColor: updates.qrBoxBorderColor,
          };
          setColors(next);
          try {
            localStorage.setItem(CUSTOMER_ORDERS_COLOR_STORAGE_KEY, JSON.stringify(next));
          } catch {}
          onUpdatePage({
            qrDarkColor: updates.qrDarkColor,
            qrEyeColor: updates.qrEyeColor,
            qrLightColor: updates.qrLightColor,
            qrBoxBgColor: updates.qrBoxBgColor,
            qrBoxBorderColor: updates.qrBoxBorderColor,
          });
          showToast('Customer Orders QR colors saved!');
        }}
        onBack={() => setIsEditingQrColors(false)}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/30 shadow-md">
              <ShoppingBag className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">Customer Orders QR</h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 font-medium mt-0.5 leading-snug">
                Download or print your standalone Customer Self-Ordering QR code. Customers scan it to order menu items, book rooms, and request services live.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              CloudflareService.saveSingleQrPage(customerOrdersPage, ownerEmail, { immediate: true }).catch(() => {});
              onOpenCustomerView(customerOrdersPage, 'menu');
            }}
            className="px-4 py-2.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 font-black text-xs shadow-md active:scale-95 transition inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Live Page</span>
          </button>
        </div>
      </div>

      {/* Live Connected Catalog Summary */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-center">
          <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-1">
            <Utensils className="w-4 h-4" />
          </div>
          <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{catalogCounts.menuItems}</div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Menu Items</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-center">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-1">
            <BedDouble className="w-4 h-4" />
          </div>
          <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{catalogCounts.rooms}</div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Rooms Live</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-center">
          <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto mb-1">
            <ConciergeBell className="w-4 h-4" />
          </div>
          <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{catalogCounts.services}</div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Services</div>
        </div>
      </div>

      {/* Main QR Code & Download Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5">
        {/* Enable/Pause toggle */}
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
          <div>
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
              Enable Customer Self-Ordering (Live Link)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Customers scanning this QR can order Menu items, book Rooms, and request Facilities & Services directly into Briivu Orders.
            </p>
          </div>
          <input
            type="checkbox"
            disabled={!canEditQr}
            checked={activePage?.allowCustomerOrdering !== false}
            onChange={(e) => {
              onUpdatePage({ allowCustomerOrdering: e.target.checked });
              showToast(e.target.checked ? 'Customer self-ordering enabled!' : 'Customer self-ordering paused.');
            }}
            className="w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed shrink-0 cursor-pointer"
          />
        </div>

        <div className="flex flex-col md:flex-row items-center gap-6">
          {/* QR Box Preview */}
          <div className="flex flex-col items-center gap-2.5 shrink-0 w-full md:w-auto">
            <div className="w-full max-w-[240px] sm:max-w-[260px] text-left mb-1">
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span>{t('qr_code_name', business?.language) || 'QR Code Name'}</span>
                {qrCodeName.trim() && (
                  <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-medium">
                    {t('included_on_downloads', business?.language) || 'Included on downloads'}
                  </span>
                )}
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder="e.g. Table 5, Room 201, Reception"
                  value={qrCodeName}
                  onChange={(e) => setQrCodeName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                />
                {qrCodeName && (
                  <button
                    type="button"
                    onClick={() => setQrCodeName('')}
                    className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    title={t('close', business?.language) || 'Clear'}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div
              className="p-4 rounded-3xl border-2 shadow-sm flex flex-col items-center justify-center transition-colors"
              style={{
                backgroundColor: colors.boxBgColor,
                borderColor: colors.boxBorderColor,
              }}
            >
              {qrCodeName.trim() && (
                <span className="mb-2 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-600 text-white shadow-2xs">
                  {qrCodeName.trim()}
                </span>
              )}
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={qrCodeName.trim() || 'Customer Orders QR Code'}
                  className="w-48 h-48 sm:w-52 sm:h-52 rounded-xl object-contain"
                />
              ) : (
                <div className="w-48 h-48 sm:w-52 sm:h-52 rounded-xl bg-slate-100 flex items-center justify-center">
                  <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
                </div>
              )}
            </div>

            {canEditQr && (
              <button
                type="button"
                onClick={() => setIsEditingQrColors(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5 text-emerald-600" />
                <span>QR Box Color Editor</span>
              </button>
            )}
          </div>

          {/* Actions Column */}
          <div className="flex-1 w-full space-y-3">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Live Customer Orders Link</div>
                <div className="text-xs font-mono text-slate-700 dark:text-slate-200 truncate">{customerOrdersUrl}</div>
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-100 transition cursor-pointer"
              >
                {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{isCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={!qrDataUrl}
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>Download QR</span>
              </button>

              <button
                type="button"
                onClick={handleShareLink}
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-900 text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Link</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPosterPdf}
                disabled={isGeneratingPdf || !qrDataUrl}
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                {isGeneratingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4 text-emerald-600" />}
                <span>Table & Wall Poster</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFlyerPosterModal(true)}
                disabled={!qrDataUrl}
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Add QR to Flyer</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : t('cloud_sync', business?.language) || 'Sync & Publish Online'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenCustomerView(customerOrdersPage, 'menu')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Live Customer Page</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <FlyerQrPosterModal
        isOpen={showFlyerPosterModal}
        onClose={() => setShowFlyerPosterModal(false)}
        qrValue={customerOrdersUrl}
        qrDataUrl={qrDataUrl}
        title={business.name || activePage?.title || 'Customer Orders'}
        defaultLabel={qrCodeName.trim()}
        accentColor={colors.darkColor}
        qrColor={{
          dark: colors.darkColor,
          light: colors.lightColor,
          eyeColor: colors.eyeColor,
        }}
        onToast={showToast}
      />
    </div>
  );
};
