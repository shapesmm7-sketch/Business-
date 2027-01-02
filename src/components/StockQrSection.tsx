import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Package,
  Copy,
  Check,
  Download,
  Share2,
  Printer,
  Palette,
  Eye,
  EyeOff,
  Search,
  Tag,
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
import { resolveCloudMediaUrl } from '../utils/mediaUrl';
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
  const [productSearch, setProductSearch] = useState<string>('');
  const [offerDrafts, setOfferDrafts] = useState<Record<string, string>>({});
  const [sectorTick, setSectorTick] = useState<number>(0);
  const [pendingVisibilityToggle, setPendingVisibilityToggle] = useState<{
    itemId: string;
    name: string;
    isSchoolBook?: boolean;
    schoolBookId?: string;
    currentVisible: boolean;
  } | null>(null);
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
      setSectorTick((v) => v + 1);
    };
    syncLocal();
    window.addEventListener('brivu_auth_changed', syncLocal);
    window.addEventListener('brivu_inventory_changed', syncLocal);
    window.addEventListener('brivu_data_refreshed', syncLocal);
    window.addEventListener('brivu_more_features_changed', syncLocal);
    window.addEventListener('storage', syncLocal);
    return () => {
      window.removeEventListener('brivu_auth_changed', syncLocal);
      window.removeEventListener('brivu_inventory_changed', syncLocal);
      window.removeEventListener('brivu_data_refreshed', syncLocal);
      window.removeEventListener('brivu_more_features_changed', syncLocal);
      window.removeEventListener('storage', syncLocal);
    };
  }, [business.email, activePage?.email]);

  const stockQrUrl = useMemo(() => {
    return QRHostingService.getStockQrUrl(
      business.name || activePage?.title,
      ownerEmail || business.email
    );
  }, [business.name, business.email, business.subdomain, activePage?.title, ownerEmail]);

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
  }, [business, activePage, inventoryProducts, sectorTick, colors]);

  const allManageableItems = useMemo(() => {
    const built = QRHostingService.convertInventoryProductsToPublicStock(
      inventoryProducts,
      undefined,
      { includeHidden: true, includeSchoolBooks: true }
    );
    const q = productSearch.trim().toLowerCase();
    if (!q) return built;
    return built.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        (it.category || '').toLowerCase().includes(q)
    );
  }, [inventoryProducts, sectorTick, productSearch]);

  const stockItems = stockPage.stockItems || [];
  const inStockCount = useMemo(
    () => stockItems.filter((p) => p.allowNegativeStock || Number(p.quantity || 0) > 0).length,
    [stockItems]
  );
  const whatsappNumber = (business.whatsapp || '').trim();
  const hasExplicitWhatsapp = Boolean(whatsappNumber.replace(/[^0-9]/g, ''));
  const fallbackWaNumber = (stockPage.whatsapp || '').trim();

  const handleSaveOfferPercent = (
    itemId: string,
    isSchoolBook: boolean | undefined,
    schoolBookId: string | undefined,
    rawVal: string
  ) => {
    const parsed = rawVal.trim() === '' ? 0 : Number(rawVal);
    const clamped = Number.isFinite(parsed) && parsed > 0 ? Math.min(99, Math.round(parsed * 100) / 100) : 0;
    const nowIso = new Date().toISOString();
    let savedAny = false;
    let updatedProducts = false;
    let updatedBooks = false;

    const latestProducts = StorageService.getInventoryProducts();
    const prod = latestProducts.find((p) => String(p.id) === String(itemId));
    if (prod) {
      const ok = StorageService.saveInventoryProduct({
        ...prod,
        offerPercent: clamped > 0 ? clamped : undefined,
        updatedAt: nowIso,
      });
      if (ok) {
        savedAny = true;
        updatedProducts = true;
      }
    }

    if (isSchoolBook || schoolBookId || prod) {
      const books = StorageService.getSectorRecords('school', 'school_lib_books');
      const matchedBooks = books.filter((b) => {
        if (!b) return false;
        const bid = String(b.id);
        const linkedId = b.schoolMeta?.inventoryProductId ? String(b.schoolMeta.inventoryProductId) : '';
        return (
          (schoolBookId && bid === String(schoolBookId)) ||
          bid === String(itemId) ||
          (linkedId !== '' && linkedId === String(itemId))
        );
      });
      for (const targetBook of matchedBooks) {
        const ok = StorageService.saveSectorRecord({
          ...targetBook,
          schoolMeta: {
            ...(targetBook.schoolMeta || {}),
            offerPercent: clamped > 0 ? clamped : undefined,
          },
          updatedAt: nowIso,
        });
        if (ok) {
          savedAny = true;
          updatedBooks = true;
        }
      }
    }

    if (!savedAny) {
      showToast('Could not save offer on this product. Please refresh and try again.');
      return;
    }

    if (updatedProducts) {
      setInventoryProducts(StorageService.getInventoryProducts());
    }
    if (updatedBooks) {
      setSectorTick((v) => v + 1);
    }
    setOfferDrafts((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    QRHostingService.syncStockCatalogPage(business, stockPage).catch(() => {});
    showToast(clamped > 0 ? `Offer set to ${clamped}% OFF and syncing online.` : 'Offer removed.');
  };

  const handleToggleItemLiveVisibility = (
    itemId: string,
    isSchoolBook: boolean | undefined,
    schoolBookId: string | undefined,
    currentVisible: boolean
  ) => {
    const nextVisible = !currentVisible;
    const nowIso = new Date().toISOString();
    let savedAny = false;
    let updatedProducts = false;
    let updatedBooks = false;

    const latestProducts = StorageService.getInventoryProducts();
    const prod = latestProducts.find((p) => String(p.id) === String(itemId));
    if (prod) {
      const ok = StorageService.saveInventoryProduct({
        ...prod,
        showOnLivePage: nextVisible,
        updatedAt: nowIso,
      });
      if (ok) {
        savedAny = true;
        updatedProducts = true;
      }
    }

    if (isSchoolBook || schoolBookId || prod) {
      const books = StorageService.getSectorRecords('school', 'school_lib_books');
      const matchedBooks = books.filter((b) => {
        if (!b) return false;
        const bid = String(b.id);
        const linkedId = b.schoolMeta?.inventoryProductId ? String(b.schoolMeta.inventoryProductId) : '';
        return (
          (schoolBookId && bid === String(schoolBookId)) ||
          bid === String(itemId) ||
          (linkedId !== '' && linkedId === String(itemId))
        );
      });
      for (const targetBook of matchedBooks) {
        const ok = StorageService.saveSectorRecord({
          ...targetBook,
          schoolMeta: {
            ...(targetBook.schoolMeta || {}),
            showOnLivePage: nextVisible,
          },
          updatedAt: nowIso,
        });
        if (ok) {
          savedAny = true;
          updatedBooks = true;
        }
      }
    }

    if (!savedAny) {
      showToast('Could not update visibility for this product. Please refresh and try again.');
      return;
    }

    if (updatedProducts) {
      setInventoryProducts(StorageService.getInventoryProducts());
    }
    if (updatedBooks) {
      setSectorTick((v) => v + 1);
    }
    QRHostingService.syncStockCatalogPage(business, stockPage).catch(() => {});
    showToast(nextVisible ? 'Product enabled on live page.' : 'Product hidden from live page.');
  };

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

      {/* Included Stock Products & Offer Pricing Manager */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">Live Page Products &amp; Offers</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Set an offer % to show crossed-out full price and new discounted price on your live page. Cost prices, suppliers, and stock quantities stay hidden from customers.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            {stockItems.length} live
          </span>
        </div>

        <div className="relative max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Search products or books..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6A33]/30"
          />
        </div>

        {allManageableItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            {productSearch.trim()
              ? 'No matching products found.'
              : 'No stock products yet. Add products in your Inventory & Stock page (or mark school books For Sale) and they will appear here automatically.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {allManageableItems.map((item) => {
              const isVisible = item.showOnLivePage !== false;
              const currentPct = Number(item.offerPercent || 0);
              const draftValue = offerDrafts[item.id] !== undefined ? offerDrafts[item.id] : (currentPct > 0 ? String(currentPct) : '');
              const basePrice = Number(item.sellingPrice || 0);
              const hasOffer = currentPct > 0 && basePrice > 0;
              const discountedPrice = hasOffer ? Math.max(0, Math.round(basePrice * (1 - currentPct / 100))) : basePrice;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-2.5 flex flex-col gap-2 transition ${
                    isVisible
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                      : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-900/60 opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="w-14 h-14 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0 border border-slate-200/70 dark:border-slate-700">
                      {resolveCloudMediaUrl(item.image) ? (
                        <img
                          src={resolveCloudMediaUrl(item.image)}
                          alt={item.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-5 h-5 text-slate-400" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.name}</div>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingVisibilityToggle({
                              itemId: item.id,
                              name: item.name,
                              isSchoolBook: item.isSchoolBook,
                              schoolBookId: item.schoolBookId,
                              currentVisible: isVisible,
                            })
                          }
                          title={isVisible ? 'Hide from live page' : 'Show on live page'}
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer border transition ${
                            isVisible
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          <span>{isVisible ? 'Live' : 'Hidden'}</span>
                        </button>
                      </div>

                      <div className="flex items-baseline flex-wrap gap-1.5 text-[11px]">
                        {hasOffer && (
                          <span className="text-slate-400 line-through tabular-nums">
                            {formatCurrency(basePrice, currency)}
                          </span>
                        )}
                        <span className={`font-bold tabular-nums ${hasOffer ? 'text-rose-600 dark:text-rose-400' : 'text-[#0E6A33] dark:text-emerald-400'}`}>
                          {formatCurrency(discountedPrice, currency)}
                        </span>
                        {hasOffer && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[9.5px] font-bold tabular-nums">
                            -{currentPct}%
                          </span>
                        )}
                      </div>

                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {item.category || 'General'}
                        {item.isSchoolBook ? ' · Book' : ''}
                        {Array.isArray(item.variants) && item.variants.length > 0 ? ` · ${item.variants.length} variants` : ''}
                      </div>
                    </div>
                  </div>

                  {canEditQr && (
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                      <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Offer %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        step={1}
                        value={draftValue}
                        onChange={(e) => setOfferDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveOfferPercent(item.id, item.isSchoolBook, item.schoolBookId, draftValue);
                          }
                        }}
                        placeholder="0"
                        className="w-16 h-7 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-[#0E6A33]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveOfferPercent(item.id, item.isSchoolBook, item.schoolBookId, draftValue)}
                        className="h-7 px-2.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[10px] font-bold cursor-pointer ml-auto"
                      >
                        Apply
                      </button>
                      {hasOffer && (
                        <button
                          type="button"
                          onClick={() => handleSaveOfferPercent(item.id, item.isSchoolBook, item.schoolBookId, '0')}
                          title="Clear offer"
                          className="h-7 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 text-[10px] font-bold cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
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

      {pendingVisibilityToggle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[10050] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={() => setPendingVisibilityToggle(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl my-auto animate-scaleUp"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 text-center space-y-3">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto shadow-sm ${
                    pendingVisibilityToggle.currentVisible
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400'
                  }`}
                >
                  {pendingVisibilityToggle.currentVisible ? (
                    <EyeOff className="w-6 h-6" />
                  ) : (
                    <Eye className="w-6 h-6" />
                  )}
                </div>

                <h3 className="text-base font-black text-slate-900 dark:text-slate-100 leading-tight">
                  {pendingVisibilityToggle.currentVisible
                    ? `Hide "${pendingVisibilityToggle.name}"?`
                    : `Show "${pendingVisibilityToggle.name}" on live page?`}
                </h3>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pendingVisibilityToggle.currentVisible
                    ? 'Are you sure you want to hide this product from your live page? Customers will no longer see or order it from your online store.'
                    : 'Are you sure you want to show this product on your live page? Customers will be able to see and order it from your online store.'}
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingVisibilityToggle(null)}
                  className="py-2.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition active:scale-95 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = pendingVisibilityToggle;
                    setPendingVisibilityToggle(null);
                    handleToggleItemLiveVisibility(
                      target.itemId,
                      target.isSchoolBook,
                      target.schoolBookId,
                      target.currentVisible
                    );
                  }}
                  className={`py-2.5 px-3 rounded-xl text-white font-bold text-xs shadow-sm transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer ${
                    pendingVisibilityToggle.currentVisible
                      ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/20'
                      : 'bg-[#0E6A33] hover:bg-[#0B592B] shadow-emerald-700/20'
                  }`}
                >
                  {pendingVisibilityToggle.currentVisible ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  <span>{pendingVisibilityToggle.currentVisible ? 'Hide Product' : 'Show Product'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
