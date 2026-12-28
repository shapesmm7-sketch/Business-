import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Copy,
  Check,
  Download,
  Share2,
  Printer,
  Palette,
  Eye,
  Sparkles,
  Loader2,
  ExternalLink,
  RefreshCw,
  MessageCircle,
  AlertTriangle,
  X,
  CheckCircle2,
} from 'lucide-react';
import { BusinessProfile, InventoryProduct, QRCodeHostedPage } from '../types';
import { QRHostingService } from '../services/qrHostingService';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { saveFile, shareContent } from '../services/fileSaver';
import { formatCurrency } from '../utils/currencies';
import { QRCodeColorEditorScreen } from './QRCodeColorEditorScreen';
import { FlyerQrPosterModal } from './FlyerQrPosterModal';
import { t } from '../utils/i18n';

interface StockQrSectionProps {
  business: BusinessProfile;
  activePage?: QRCodeHostedPage;
  onUpdatePage: (updates: Partial<QRCodeHostedPage>) => void;
  showToast: (msg: string) => void;
  onOpenCustomerView: (page: QRCodeHostedPage) => void;
  onOpenBusinessProfile?: () => void;
}

const STOCK_QR_COLOR_STORAGE_KEY = 'brivu_stock_qr_colors_v1';

interface QrBoxColors {
  darkColor: string;
  eyeColor: string;
  lightColor: string;
  boxBgColor: string;
  boxBorderColor: string;
}

const DEFAULT_COLORS: QrBoxColors = {
  darkColor: '#0E6A33',
  eyeColor: '#0B592B',
  lightColor: '#ffffff',
  boxBgColor: '#ffffff',
  boxBorderColor: '#cbd5e1',
};

export const StockQrSection: React.FC<StockQrSectionProps> = ({
  business,
  activePage,
  onUpdatePage,
  showToast,
  onOpenCustomerView,
  onOpenBusinessProfile,
}) => {
  const [ownerEmail, setOwnerEmail] = useState<string>(
    () => StorageService.getAuthenticatedEmail() || business.email || activePage?.email || ''
  );
  const [inventoryProducts, setInventoryProducts] = useState<InventoryProduct[]>(
    () => StorageService.getInventoryProducts()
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
      const saved = localStorage.getItem(STOCK_QR_COLOR_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_COLORS, ...parsed };
      }
    } catch {}
    return {
      darkColor: DEFAULT_COLORS.darkColor,
      eyeColor: DEFAULT_COLORS.eyeColor,
      lightColor: DEFAULT_COLORS.lightColor,
      boxBgColor: DEFAULT_COLORS.boxBgColor,
      boxBorderColor: DEFAULT_COLORS.boxBorderColor,
    };
  });

  useEffect(() => {
    const syncLocal = () => {
      setOwnerEmail(StorageService.getAuthenticatedEmail() || business.email || activePage?.email || '');
      setCanEditQr(StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'));
      setInventoryProducts(StorageService.getInventoryProducts());
    };
    syncLocal();
    window.addEventListener('brivu_auth_changed', syncLocal);
    window.addEventListener('brivu_inventory_changed', syncLocal);
    window.addEventListener('brivu_data_refreshed', syncLocal);
    window.addEventListener('storage', syncLocal);
    return () => {
      window.removeEventListener('brivu_auth_changed', syncLocal);
      window.removeEventListener('brivu_inventory_changed', syncLocal);
      window.removeEventListener('brivu_data_refreshed', syncLocal);
      window.removeEventListener('storage', syncLocal);
    };
  }, [business.email, activePage?.email]);

  const stockQrUrl = useMemo(() => {
    return QRHostingService.getStockQrUrl(
      business.name || activePage?.title,
      ownerEmail || business.email
    );
  }, [business.name, business.email, activePage?.title, ownerEmail]);

  const stockPage = useMemo(() => {
    const built = QRHostingService.convertStockCatalogToHostedPage(
      business,
      activePage,
      inventoryProducts
    );
    return {
      ...built,
      qrDarkColor: colors.darkColor,
      qrLightColor: colors.lightColor,
      qrEyeColor: colors.eyeColor,
      qrBoxBgColor: colors.boxBgColor,
      qrBoxBorderColor: colors.boxBorderColor,
    };
  }, [business, activePage, inventoryProducts, colors]);

  const stockItems = stockPage.stockItems || [];
  const inStockCount = useMemo(
    () => stockItems.filter((p) => p.allowNegativeStock || Number(p.quantity || 0) > 0).length,
    [stockItems]
  );
  const whatsappNumber = (business.whatsapp || '').trim();
  const hasExplicitWhatsapp = Boolean(whatsappNumber.replace(/[^0-9]/g, ''));
  const fallbackWaNumber = (stockPage.whatsapp || '').trim();

  // Auto-sync the standalone stock_catalog QR page when opened by a signed-in owner (non-blocking)
  useEffect(() => {
    const resolvedEmail = StorageService.getAuthenticatedEmail() || business.email || activePage?.email;
    if (!resolvedEmail) return;
    QRHostingService.syncStockCatalogPage(business, stockPage).catch(() => {});
  }, [stockPage.id, stockItems.length, business.whatsapp]);

  useEffect(() => {
    QRHostingService.generateQrCodeDataUrl(stockQrUrl, {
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
  }, [stockQrUrl, colors]);

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(stockQrUrl);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
        showToast('Stock store link copied!');
      }
    } catch {
      showToast('Failed to copy link.');
    }
  };

  const handleShareLink = async () => {
    const bizTitle = business.name || activePage?.title || 'Briivu';
    await shareContent({
      title: `${bizTitle} — Online Stock Store`,
      text: `Browse products from ${bizTitle}, add to cart, and order on WhatsApp: ${stockQrUrl}`,
      url: stockQrUrl,
      dialogTitle: 'Share Stock QR Store Link',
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
    const safeName = (customName || bizName || 'Stock_Store').replace(/[^a-zA-Z0-9]/g, '_');
    await saveFile({
      data: finalPngUrl,
      filename: `${safeName}_Stock_QR.png`,
      mimeType: 'image/png',
      title: customName ? `${customName} — Stock QR` : 'Stock QR Code',
      destination: 'photos',
    });
    showToast('Stock QR code image saved!');
  };

  const handleDownloadPosterPdf = async () => {
    if (!qrDataUrl) return;
    setIsGeneratingPdf(true);
    try {
      const bizName = business.name || StorageService.getProfile().name || activePage?.title || '';
      const customName = qrCodeName.trim();
      const safeName = (customName || bizName || 'Stock_Store').replace(/[^a-zA-Z0-9]/g, '_');
      const res = await QRHostingService.downloadGenericTableStand({
        businessName: bizName,
        headline: 'Shop Our Stock Online',
        subline: 'Browse products, add to cart & order on WhatsApp',
        qrNameOrTableNumber: customName || undefined,
        qrDataUrl,
        calloutText: 'SCAN TO SHOP & ORDER',
        accentColor: colors.darkColor,
        filename: `${safeName}_Stock_QR_Poster.pdf`,
        documentTitle: `${bizName || 'Briivu'} — Stock QR Poster`,
      });
      if (res.success) {
        showToast('Stock QR Poster (PDF) downloaded!');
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
      const res = await QRHostingService.syncStockCatalogPage(business, stockPage);
      await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
      showToast(res.success ? 'Stock QR store synced & live online!' : res.message);
    } finally {
      setIsSyncing(false);
    }
  };

  if (isEditingQrColors) {
    return (
      <QRCodeColorEditorScreen
        title="Stock QR Code"
        url={stockQrUrl}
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
            localStorage.setItem(STOCK_QR_COLOR_STORAGE_KEY, JSON.stringify(next));
          } catch {}
          onUpdatePage({
            qrDarkColor: updates.qrDarkColor,
            qrEyeColor: updates.qrEyeColor,
            qrLightColor: updates.qrLightColor,
            qrBoxBgColor: updates.qrBoxBgColor,
            qrBoxBorderColor: updates.qrBoxBorderColor,
          });
          showToast('Stock QR colors saved!');
        }}
        onBack={() => setIsEditingQrColors(false)}
      />
    );
  }

  const currency = stockPage.currency || business.currency || 'UGX';

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-[#0E6A33] via-emerald-700 to-slate-900 p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/30 shadow-md">
              <Package className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">Stock QR Code</h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 font-medium mt-0.5 leading-snug">
                Share a dedicated online store for your stock items only. Customers browse, add products to cart, and send orders directly to your WhatsApp number.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              QRHostingService.syncStockCatalogPage(business, stockPage).catch(() => {});
              onOpenCustomerView(stockPage);
            }}
            className="px-4 py-2.5 rounded-xl bg-white text-[#0E6A33] hover:bg-emerald-50 font-black text-xs shadow-md active:scale-95 transition inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Live Store</span>
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-center">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center mx-auto mb-1">
            <Package className="w-4 h-4" />
          </div>
          <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{stockItems.length}</div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Stock Products</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-center">
          <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto mb-1">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{inStockCount}</div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">In Stock</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 text-center">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center mx-auto mb-1 ${
              hasExplicitWhatsapp || fallbackWaNumber
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-400'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
          </div>
          <div className="text-xs font-black text-slate-900 dark:text-white truncate tabular-nums">
            {hasExplicitWhatsapp ? whatsappNumber : fallbackWaNumber || 'Not set'}
          </div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">WhatsApp Orders</div>
        </div>
      </div>

      {/* Missing WhatsApp Number Warning */}
      {!hasExplicitWhatsapp && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900 dark:text-amber-100 leading-snug">
              {fallbackWaNumber
                ? `No separate WhatsApp number is set on your account yet. Orders will fall back to your phone number (${fallbackWaNumber}).`
                : 'Add your WhatsApp number in your business account profile so online customer orders are sent straight to you.'}
            </p>
          </div>
          {onOpenBusinessProfile && (
            <button
              type="button"
              onClick={onOpenBusinessProfile}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              Set WhatsApp Number
            </button>
          )}
        </div>
      )}

      {/* Main QR Code & Share Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5">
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
                  placeholder="e.g. Shop Counter, Flyer, Delivery Card"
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
                <span className="mb-2 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0E6A33] text-white shadow-2xs">
                  {qrCodeName.trim()}
                </span>
              )}
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={qrCodeName.trim() || 'Stock QR Code'}
                  className="w-48 h-48 sm:w-52 sm:h-52 rounded-xl object-contain"
                />
              ) : (
                <div className="w-48 h-48 sm:w-52 sm:h-52 rounded-xl bg-slate-100 flex items-center justify-center">
                  <Loader2 className="w-7 h-7 animate-spin text-[#0E6A33]" />
                </div>
              )}
            </div>

            {canEditQr && (
              <button
                type="button"
                onClick={() => setIsEditingQrColors(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5 text-[#0E6A33]" />
                <span>QR Box Color Editor</span>
              </button>
            )}
          </div>

          {/* Actions Column */}
          <div className="flex-1 w-full space-y-3">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Live Stock Store Link
                </div>
                <div className="text-xs font-mono text-slate-700 dark:text-slate-200 truncate">{stockQrUrl}</div>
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
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition cursor-pointer disabled:opacity-50"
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
                {isGeneratingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4 text-[#0E6A33]" />}
                <span>Table &amp; Wall Poster</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFlyerPosterModal(true)}
                disabled={!qrDataUrl}
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-[#0E6A33]" />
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
                onClick={() => onOpenCustomerView(stockPage)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Live Stock Store</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Included Stock Products Preview */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">Included Stock Products</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Cost prices and supplier info are automatically hidden from customers.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            {stockItems.length} total
          </span>
        </div>

        {stockItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No stock products yet. Add products in your Inventory &amp; Stock page and they will appear here automatically.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {stockItems.slice(0, 8).map((item) => {
              const inStock = item.allowNegativeStock || Number(item.quantity || 0) > 0;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 overflow-hidden"
                >
                  <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.name}</div>
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                        {formatCurrency(item.sellingPrice, currency)}
                      </span>
                      <span className={inStock ? 'text-slate-500 dark:text-slate-400' : 'text-rose-500'}>
                        {inStock ? `${item.quantity} left` : 'Out'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {stockItems.length > 8 && (
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => onOpenCustomerView(stockPage)}
              className="text-xs font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              +{stockItems.length - 8} more products — view full online store
            </button>
          </div>
        )}
      </div>

      <FlyerQrPosterModal
        isOpen={showFlyerPosterModal}
        onClose={() => setShowFlyerPosterModal(false)}
        qrValue={stockQrUrl}
        qrDataUrl={qrDataUrl}
        title={business.name || activePage?.title || 'Online Stock Store'}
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
