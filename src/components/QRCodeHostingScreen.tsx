import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { saveFile, shareContent } from '../services/fileSaver';
import { t, formatNumber } from '../utils/i18n';
import {
  QrCode,
  ArrowLeft,
  Plus,
  Trash2,
  Edit3,
  Download,
  Share2,
  ExternalLink,
  Eye,
  Camera,
  Utensils,
  Building2,
  Wifi,
  Copy,
  Check,
  Printer,
  Sparkles,
  Phone,
  MessageCircle,
  Clock,
  MapPin,
  Image as ImageIcon,
  Save,
  CheckCircle2,
  Pencil,
  Tag,
  X,
  Layers,
  Calendar,
  BadgePercent,
  Upload,
  FolderPlus,
  Palette,
  RotateCcw,
  Cloud,
  Loader2,
  Scan,
  RefreshCw,
  Mail,
  AlertTriangle,
  Crown,
  LogIn,
  Lock,
  FileText,
  Users,
} from 'lucide-react';
import { QRCodeHostedPage, QRMenuItem, QRBusinessPhoto, QRBusinessSocialLink, BusinessProfile, QrCategoryId } from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { QRHostingService } from '../services/qrHostingService';
import { PlayBillingService } from '../services/playBillingService';
import { AdMobService, ADMOB_UNITS } from '../services/admobService';
import { AdMobNativeAd } from './AdMobNativeAd';
import { countMenuImagePhotos } from '../utils/menuPhotoUtils';
import { compressImageFile } from '../utils/imageCompressor';
import { QRCodeColorEditorScreen } from './QRCodeColorEditorScreen';
import { PhoneInputField } from './PhoneInputField';
import { WebsitesAppsQrSection } from './WebsitesAppsQrSection';
import { SocialsQrSection } from './SocialsQrSection';
import { EventsQrSection } from './EventsQrSection';
import { RoomsQrSection } from './RoomsQrSection';
import { CustomerOrdersQrSection } from './CustomerOrdersQrSection';
import { BusinessPagesAndStaffEditor } from './BusinessPagesAndStaffEditor';
import { StockQrSection } from './StockQrSection';
import { QrQuickSections } from './QrQuickSections';
import { QrDeleteConfirmModal } from './QrDeleteConfirmModal';
import { FlyerQrPosterModal } from './FlyerQrPosterModal';
import { SetDefaultPageButton } from './SetDefaultPageButton';
import { CategoryPhotoIcon } from './CategoryPhotoIcon';
import { getBusinessTypeConfig } from '../utils/businessTypeConfig';
import { SchoolTermBar, useSchoolTerms } from './SchoolTermBar';

interface QRCodeHostingScreenProps {
  business: BusinessProfile;
  initialCategory?: QrCategoryId | null;
  onNavigateHome: () => void;
  onBackFromInitialCategory?: () => void;
  backLabel?: string;
  onNavigateUpgrade?: () => void;
  onOpenCustomerView: (
    page: QRCodeHostedPage,
    initialTab?: 'menu' | 'photos' | 'about' | 'menu-images',
    initialItemId?: string,
    initialPhotoId?: string
  ) => void;
  onOpenQrScanner?: () => void;
  onOpenBusinessProfile?: () => void;
}

export type QRScope = 'all' | 'menu' | 'about' | 'photos';

interface ScopeOption {
  id: QRScope;
  label: string;
  badge: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  accentColor: string;
  targetTabName?: 'menu' | 'photos' | 'about';
}

const SCOPE_OPTIONS: ScopeOption[] = [
  {
    id: 'all',
    label: 'All Pages (Full Hub)',
    badge: 'All-in-One Experience',
    desc: 'Customer opens the full hub with items showcase, photos, WiFi, and contact channels.',
    icon: Layers,
    accentColor: 'emerald',
    targetTabName: undefined,
  },
  {
    id: 'menu',
    label: 'Items',
    badge: 'Items',
    desc: 'Customer opens directly into the digital items showcase with category filters and ordering.',
    icon: Utensils,
    accentColor: 'amber',
    targetTabName: 'menu',
  },
  {
    id: 'about',
    label: 'Business Info',
    badge: 'Business Info',
    desc: 'Customer opens directly to venue address, phone, WhatsApp, opening hours & WiFi.',
    icon: Building2,
    accentColor: 'indigo',
    targetTabName: 'about',
  },
  {
    id: 'photos',
    label: 'Photos',
    badge: 'Photos',
    desc: 'Customer opens directly to the business photos & details.',
    icon: Camera,
    accentColor: 'rose',
    targetTabName: 'photos',
  },
];

const QR_COLOR_PRESETS = [
  { name: 'Slate / Black', value: '#0f172a' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Teal', value: '#0d9488' },
  { name: 'Royal Blue', value: '#2563eb' },
  { name: 'Indigo', value: '#4338ca' },
  { name: 'Purple', value: '#7c3aed' },
  { name: 'Crimson', value: '#b91c1c' },
  { name: 'Amber Gold', value: '#d97706' },
  { name: 'White', value: '#ffffff' },
];

const QR_LIGHT_PRESETS = [
  { name: 'Pure White', value: '#ffffff' },
  { name: 'Slate Light', value: '#f8fafc' },
  { name: 'Warm Ivory', value: '#fffbeb' },
  { name: 'Mint Tint', value: '#f0fdf4' },
  { name: 'Ice Cyan', value: '#f0fdfa' },
  { name: 'Dark Onyx', value: '#0f172a' },
];

const BOX_BG_PRESETS = [
  { name: 'Pure White', value: '#ffffff' },
  { name: 'Soft Slate', value: '#f8fafc' },
  { name: 'Warm Cream', value: '#fffbeb' },
  { name: 'Mint Wash', value: '#f0fdf4' },
  { name: 'Soft Indigo', value: '#eef2ff' },
  { name: 'Soft Rose', value: '#fff1f2' },
  { name: 'Dark Slate', value: '#0f172a' },
  { name: 'Midnight', value: '#1e1b4b' },
];

const BOX_BORDER_PRESETS = [
  { name: 'Subtle Slate', value: '#e2e8f0' },
  { name: 'Medium Gray', value: '#cbd5e1' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Teal', value: '#14b8a6' },
  { name: 'Indigo', value: '#6366f1' },
  { name: 'Luxury Gold', value: '#f59e0b' },
  { name: 'Rose Red', value: '#f43f5e' },
  { name: 'Dark Slate', value: '#334155' },
  { name: 'Borderless', value: 'transparent' },
];

export const QRCodeHostingScreen: React.FC<QRCodeHostingScreenProps> = ({
  business,
  initialCategory = null,
  onNavigateHome,
  onBackFromInitialCategory,
  backLabel,
  onNavigateUpgrade,
  onOpenCustomerView,
  onOpenQrScanner,
  onOpenBusinessProfile,
}) => {
  const typeConfig = getBusinessTypeConfig(business?.businessType);
  const isSchoolMode = business?.businessType === 'school';
  const { terms: schoolTerms, activeTerm: activeSchoolTerm, setActiveTerm: setActiveSchoolTerm } = useSchoolTerms();
  const sanitizeQrCategory = (cat: QrCategoryId | null | undefined): QrCategoryId | null => {
    if (!cat) return null;
    if (!typeConfig.showHotelMenu && cat === 'rooms') {
      return null;
    }
    return cat;
  };

  // Main Category Selector: 'business' | 'websites' | 'socials' | 'events' | 'rooms' | 'menu' | 'wifi' | 'contacts' | 'location' | null
  const [qrCategory, setQrCategory] = useState<QrCategoryId | null>(() =>
    sanitizeQrCategory(initialCategory)
  );

  useEffect(() => {
    setQrCategory(sanitizeQrCategory(initialCategory));
  }, [initialCategory, typeConfig.showHotelMenu]);
  const [roomsCount, setRoomsCount] = useState<number>(() => StorageService.getRoomsQrItems().length);
  const [stockCount, setStockCount] = useState<number>(() => StorageService.getInventoryProducts().length);

  const [pages, setPages] = useState<QRCodeHostedPage[]>(() => StorageService.getHostedQRPages());
  const [activePageId, setActivePageId] = useState<string>(() => {
    const list = StorageService.getHostedQRPages();
    return list[0]?.id || '';
  });

  const [activeTab, setActiveTab] = useState<'qr' | 'info' | 'menu' | 'photos' | 'pages' | 'staff' | 'socials'>('qr');
  const [qrScope, setQrScope] = useState<QRScope>('all');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [copiedLiveLinkKey, setCopiedLiveLinkKey] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [isUploadingToCloudflare, setIsUploadingToCloudflare] = useState<boolean>(false);
  const [isQrCloudSyncing, setIsQrCloudSyncing] = useState<boolean>(false);
  const [uploadProgressText, setUploadProgressText] = useState<string>('Uploading...');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() =>
    Boolean(StorageService.getAuthUser()?.email)
  );
  const [trialStatus, setTrialStatus] = useState(() => StorageService.getTrialStatus());
  const [entitlements, setEntitlements] = useState(() => StorageService.getEntitlements());
  const [qrPerms, setQrPerms] = useState(() => ({
    upload: StorageService.hasCurrentActorQrPermission('uploadQrPhotosAndItems'),
    edit: StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'),
    del: StorageService.hasCurrentActorQrPermission('deleteQrPhotosAndItems'),
  }));
  const canUploadQr = qrPerms.upload;
  const canEditQr = qrPerms.edit;
  const canDeleteQr = qrPerms.del;
  useEffect(() => {
    setRoomsCount(StorageService.getRoomsQrItems().length);
    setStockCount(StorageService.getInventoryProducts().length);
  }, [qrCategory]);

  useEffect(() => {
    const syncAuthAndSub = () => {
      setIsLoggedIn(Boolean(StorageService.getAuthUser()?.email));
      setTrialStatus(StorageService.getTrialStatus());
      setEntitlements(StorageService.getEntitlements());
      setQrPerms({
        upload: StorageService.hasCurrentActorQrPermission('uploadQrPhotosAndItems'),
        edit: StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'),
        del: StorageService.hasCurrentActorQrPermission('deleteQrPhotosAndItems'),
      });
      setRoomsCount(StorageService.getRoomsQrItems().length);
      setStockCount(StorageService.getInventoryProducts().length);
    };
    syncAuthAndSub();
    if (StorageService.getTrialStatus().isExpired && !StorageService.isSubscribed() && PlayBillingService.isAndroid()) {
      PlayBillingService.syncActiveSubscriptionSilently(true)
        .then((synced) => {
          if (synced) syncAuthAndSub();
        })
        .catch(() => {});
    }
    window.addEventListener('brivu_auth_changed', syncAuthAndSub);
    window.addEventListener('brivu_subscription_changed', syncAuthAndSub);
    window.addEventListener('brivu_data_refreshed', syncAuthAndSub);
    window.addEventListener('brivu_inventory_changed', syncAuthAndSub);
    window.addEventListener('brivu_grace_expired_purged', syncAuthAndSub);
    window.addEventListener('storage', syncAuthAndSub);
    return () => {
      window.removeEventListener('brivu_auth_changed', syncAuthAndSub);
      window.removeEventListener('brivu_subscription_changed', syncAuthAndSub);
      window.removeEventListener('brivu_data_refreshed', syncAuthAndSub);
      window.removeEventListener('brivu_inventory_changed', syncAuthAndSub);
      window.removeEventListener('brivu_grace_expired_purged', syncAuthAndSub);
      window.removeEventListener('storage', syncAuthAndSub);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 3800);
  };

  const [tableNumberForPrint, setTableNumberForPrint] = useState<string>('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [flyerPosterTarget, setFlyerPosterTarget] = useState<{
    qrValue: string;
    qrDataUrl: string;
    title: string;
    defaultLabel?: string;
  } | null>(null);

  // Quick QR Modal state for per-page generation
  const [showQuickQrModal, setShowQuickQrModal] = useState<boolean>(false);
  const [quickQrScope, setQuickQrScope] = useState<QRScope>('menu');
  const [quickQrDataUrl, setQuickQrDataUrl] = useState<string>('');
  const [quickQrCopied, setQuickQrCopied] = useState<boolean>(false);
  const [quickQrTableNumber, setQuickQrTableNumber] = useState<string>('');
  const [quickQrPdfLoading, setQuickQrPdfLoading] = useState<boolean>(false);

  // New menu item form state
  const [showAddItemModal, setShowAddItemModal] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<QRMenuItem | null>(null);
  const [itemName, setItemName] = useState<string>('');
  const [itemCategory, setItemCategory] = useState<string>('');
  const [itemPrice, setItemPrice] = useState<string>('');
  const [itemSize, setItemSize] = useState<string>('');
  const [itemDescription, setItemDescription] = useState<string>('');
  const [itemPhotoUrl, setItemPhotoUrl] = useState<string>('');
  const [itemTagsInput, setItemTagsInput] = useState<string>('');
  const [itemHasPromo, setItemHasPromo] = useState<boolean>(false);
  const [itemPromoPrice, setItemPromoPrice] = useState<string>('');
  const [itemPromoPercent, setItemPromoPercent] = useState<string>('');
  const [itemPromoDescription, setItemPromoDescription] = useState<string>('');
  const [itemPromoStartDate, setItemPromoStartDate] = useState<string>('');
  const [itemPromoEndDate, setItemPromoEndDate] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('All');
  const [categoryFeedback, setCategoryFeedback] = useState<string>('');
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);
  const [categoryModalInput, setCategoryModalInput] = useState<string>('');
  const [categoryModalError, setCategoryModalError] = useState<string>('');

  // Business photo modal state (titles, categories, badges, captions)
  const [showPhotoModal, setShowPhotoModal] = useState<boolean>(false);
  const [editingPhoto, setEditingPhoto] = useState<QRBusinessPhoto | null>(null);
  const [photoTitle, setPhotoTitle] = useState<string>('');
  const [photoCategory, setPhotoCategory] = useState<string>('');
  const [photoBadge, setPhotoBadge] = useState<string>('');
  const [photoDescription, setPhotoDescription] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');

  // Item-specific QR Code Modal state
  const [itemQrModalItem, setItemQrModalItem] = useState<QRMenuItem | null>(null);
  const [itemQrDataUrl, setItemQrDataUrl] = useState<string>('');
  const [itemQrTableNumber, setItemQrTableNumber] = useState<string>('');
  const [itemQrPdfLoading, setItemQrPdfLoading] = useState<boolean>(false);
  const [itemQrCopied, setItemQrCopied] = useState<boolean>(false);

  // Photo-specific QR Code Modal state
  const [photoQrModalPhoto, setPhotoQrModalPhoto] = useState<QRBusinessPhoto | null>(null);
  const [photoQrDataUrl, setPhotoQrDataUrl] = useState<string>('');
  const [photoQrTableNumber, setPhotoQrTableNumber] = useState<string>('');
  const [photoQrPdfLoading, setPhotoQrPdfLoading] = useState<boolean>(false);
  const [photoQrCopied, setPhotoQrCopied] = useState<boolean>(false);

  // QR Page deletion state (for custom in-app confirmation modal)
  const [pageToDelete, setPageToDelete] = useState<QRCodeHostedPage | null>(null);
  const [pendingAssetDelete, setPendingAssetDelete] = useState<
    | { type: 'logo' }
    | { type: 'cover' }
    | { type: 'photo'; id: string; title?: string }
    | { type: 'item'; id: string; name?: string }
    | { type: 'item_photo' }
    | { type: 'social'; id: string; name?: string }
    | { type: 'category'; name: string }
    | null
  >(null);

  // Business Socials Modal state
  const [showSocialModal, setShowSocialModal] = useState<boolean>(false);
  const [editingSocial, setEditingSocial] = useState<QRBusinessSocialLink | null>(null);
  const [socialName, setSocialName] = useState<string>('');
  const [socialUrl, setSocialUrl] = useState<string>('');

  // Dedicated QR Code Colors Editor screen state
  const [isEditingQrColors, setIsEditingQrColors] = useState<boolean>(false);

  // Photo upload ref
  const photoInputRef = useRef<HTMLInputElement>(null);
  const itemPhotoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const fallbackPage = useMemo<QRCodeHostedPage>(() => {
    const cleanBizName = (business.name || 'briivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    return {
      id: `business-hub-${cleanBizName}`,
      title: business.name || 'Briivu Business',
      tagline: business.description || '',
      description: '',
    pageType: 'menu',
    accentColor: '#059669',
    theme: 'emerald',
    phone: business.phone || '',
    whatsapp: business.whatsapp || business.phone || '',
    email: business.email || '',
    address: business.address || '',
    googleMapsUrl: '',
    wifiName: '',
    wifiPassword: '',
    openingHours: '',
    currency: business.currency || 'UGX',
    announcement: '',
    allowWhatsAppOrdering: true,
    allowCustomerOrdering: true,
    socialLinks: { instagram: '', facebook: '', website: business.website || '' },
    photos: [],
    menuCategories: ['All'],
    menuItems: [],
    qrDarkColor: '#000000',
    qrEyeColor: '#000000',
    qrLightColor: '#ffffff',
    qrBoxBgColor: '#ffffff',
    qrBoxBorderColor: '#e2e8f0',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}, [business]);

  const rawActivePage: QRCodeHostedPage = (pages.find((p) => p.id === activePageId) || pages[0]) || fallbackPage;
  const activeCurrency = business.currency || rawActivePage.currency || 'UGX';
  const activePage: QRCodeHostedPage = useMemo(() => {
    const withCurrency = rawActivePage.currency === activeCurrency ? rawActivePage : { ...rawActivePage, currency: activeCurrency };
    if (!isLoggedIn) {
      return {
        ...withCurrency,
        logo: undefined,
        coverImage: undefined,
        photos: [],
        menuItems: [],
        customSocialLinks: [],
        description: '',
        openingHours: '',
        announcement: '',
      };
    }
    return withCurrency;
  }, [rawActivePage, activeCurrency, isLoggedIn]);

  // Keep pages fresh when user logs in or out
  useEffect(() => {
    const handleRefresh = () => {
      const freshPages = StorageService.getHostedQRPages();
      setPages(freshPages);
      if (freshPages.length > 0) {
        const matched = freshPages.find((p) => p.id === activePageId);
        const firstPopulated = freshPages.find(
          (p) =>
            (p.menuItems && p.menuItems.length > 0) ||
            (p.photos && p.photos.length > 0) ||
            (p.customSocialLinks && p.customSocialLinks.length > 0) ||
            Boolean(p.description || p.openingHours || p.wifiName)
        );
        if (!matched || (firstPopulated && matched.id !== firstPopulated.id && !matched.menuItems?.length && !matched.photos?.length && !matched.description)) {
          setActivePageId((firstPopulated || freshPages[0]).id);
        }
      }
    };
    window.addEventListener('brivu_data_refreshed', handleRefresh);
    window.addEventListener('brivu_auth_changed', handleRefresh);
    window.addEventListener('storage', handleRefresh);
    return () => {
      window.removeEventListener('brivu_data_refreshed', handleRefresh);
      window.removeEventListener('brivu_auth_changed', handleRefresh);
      window.removeEventListener('storage', handleRefresh);
    };
  }, [activePageId]);

  const activeDarkColor = activePage.qrDarkColor || '#000000';
  const activeEyeColor = activePage.qrEyeColor || activePage.qrDarkColor || '#000000';
  const activeLightColor = activePage.qrLightColor || '#ffffff';
  const activeBoxBgColor = activePage.qrBoxBgColor || '#ffffff';
  const activeBoxBorderColor = activePage.qrBoxBorderColor || '#e2e8f0';

  const ownerEmail = useMemo(() => {
    return QRHostingService.resolveOwnerEmail(activePage?.userEmail || activePage?.email || business.email);
  }, [activePage?.email, activePage?.userEmail, business.email]);

  // Scoped URLs
  const customerPageUrl = useMemo(() => {
    if (!activePage) return '';
    const cleanBizName = (business.name || activePage.title || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const cleanId = activePage.id?.startsWith('business-') ? activePage.id : `business-hub-${cleanBizName}`;
    const tableCtx = tableNumberForPrint.trim() ? { table: tableNumberForPrint.trim() } : undefined;
    return QRHostingService.getCustomerPageUrl(cleanId, qrScope, ownerEmail, tableCtx);
  }, [activePage, qrScope, ownerEmail, business.name, business.subdomain, tableNumberForPrint]);

  const quickQrCustomerUrl = useMemo(() => {
    if (!activePage) return '';
    const cleanBizName = (business.name || activePage.title || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const cleanId = activePage.id?.startsWith('business-') ? activePage.id : `business-hub-${cleanBizName}`;
    const tableCtx = quickQrTableNumber.trim() ? { table: quickQrTableNumber.trim() } : undefined;
    return QRHostingService.getCustomerPageUrl(cleanId, quickQrScope, ownerEmail, tableCtx);
  }, [activePage, quickQrScope, ownerEmail, business.name, business.subdomain, quickQrTableNumber]);

  const itemQrCustomerUrl = useMemo(() => {
    if (!activePage || !itemQrModalItem) return '';
    return QRHostingService.getCustomerItemUrl(activePage.id, itemQrModalItem.id, ownerEmail);
  }, [activePage, itemQrModalItem, ownerEmail, business.subdomain]);

  const photoQrCustomerUrl = useMemo(() => {
    if (!activePage || !photoQrModalPhoto) return '';
    return QRHostingService.getCustomerPhotoUrl(activePage.id, photoQrModalPhoto.id, ownerEmail);
  }, [activePage, photoQrModalPhoto, ownerEmail, business.subdomain]);

  const [isRecoveringCloudPhotos, setIsRecoveringCloudPhotos] = useState<boolean>(false);

  const handleRecoverCloudPhotos = async (forceMerge = false, silent = false) => {
    if (!ownerEmail) {
      if (!silent) showToast('Sign in to restore photos from Cloud');
      return;
    }
    if (!silent) setIsRecoveringCloudPhotos(true);
    try {
      const res = await CloudflareService.recoverQrPhotosFromCloud(ownerEmail, forceMerge);
      if (res.updated) {
        const freshPages = StorageService.getHostedQRPages();
        setPages(freshPages);
        if (!silent) {
          showToast(
            res.recoveredCount > 0
              ? `Restored ${res.recoveredCount} QR photo${res.recoveredCount === 1 ? '' : 's'} from Cloud!`
              : 'Synced cloud assets!'
          );
        }
      } else if (!silent) {
        showToast('All QR photos from Cloud are already shown.');
      }
    } catch {
      if (!silent) showToast('Could not reach Cloud right now. Try again shortly.');
    } finally {
      if (!silent) setIsRecoveringCloudPhotos(false);
    }
  };

  // Auto-restore QR text/menus/socials/items + photos from Cloudflare on mount if local QR page appears unpopulated
  useEffect(() => {
    const activeBr = StorageService.getActiveBranchId();
    if (!ownerEmail || (activeBr && activeBr !== 'main' && activeBr !== 'all')) return;
    let cancelled = false;
    const isPageEmpty =
      !activePage ||
      ((!activePage.menuItems || activePage.menuItems.length === 0) &&
        (!activePage.photos || activePage.photos.length === 0) &&
        (!activePage.menuImages || activePage.menuImages.length === 0) &&
        (!activePage.customSocialLinks || activePage.customSocialLinks.length === 0) &&
        !activePage.description &&
        !activePage.openingHours &&
        !activePage.wifiName);

    const restoreMissingQrData = async () => {
      let didPullBizPage = false;
      if (isPageEmpty) {
        const pullRes = await CloudflareService.pullFromCloudflare(ownerEmail).catch(() => null);
        if (!cancelled && pullRes?.success) {
          const freshPages = StorageService.getHostedQRPages();
          setPages(freshPages);
          if (freshPages.length > 0) {
            setActivePageId(freshPages[0].id);
          }
          didPullBizPage = Boolean(
            pullRes.data?.qrHostedPages?.some(
              (p: any) =>
                p &&
                !String(p.id || '').startsWith('event-') &&
                !String(p.id || '').startsWith('events-hub') &&
                !String(p.id || '').startsWith('room-') &&
                !String(p.id || '').startsWith('rooms-hub') &&
                !String(p.id || '').startsWith('websites-hub') &&
                !String(p.id || '').startsWith('socials-hub')
            )
          );
          window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
        }
      }
      if (!cancelled && (!didPullBizPage || isPageEmpty)) {
        const latestPages = StorageService.getHostedQRPages();
        const latestActive = latestPages.find((p) => p.id === activePageId) || latestPages[0];
        const missingPhotos = !latestActive || !Array.isArray(latestActive.photos) || latestActive.photos.length === 0;
        const missingMenuImgs = !latestActive || !Array.isArray(latestActive.menuImages) || latestActive.menuImages.length === 0;
        if (!latestActive || (!latestActive.updatedAt && missingPhotos) || missingMenuImgs) {
          await handleRecoverCloudPhotos(false, true).catch(() => {});
        }
      }
    };

    // Verify existing Business QR /api/files/ photos, menu images, cover, logo, and item photos are still live
    // on Cloudflare R2 so deleted files never remain as broken image shadows after refresh.
    const pruneDeadCloudAssets = async () => {
      if (cancelled) return;
      const currentPages = StorageService.getHostedQRPages();
      const targetPage = currentPages.find((p) => p.id === activePageId) || currentPages[0];
      if (!targetPage) return;

      const isManagedCloudFile = (u?: string) =>
        typeof u === 'string' && (u.includes('/api/files/users/') || u.includes('/api/files/menu-public/'));

      const deletedSet = new Set(StorageService.getDeletedQrAssetKeys().map((k) => k.toLowerCase()));
      const isTombstoned = (u?: string): boolean => {
        if (!u || typeof u !== 'string') return false;
        let clean = u.trim();
        if (clean.includes('/api/files/')) {
          clean = (clean.split('/api/files/')[1] || '').split('?')[0].split('#')[0];
        }
        try {
          clean = decodeURIComponent(clean);
        } catch {}
        const normalized = clean.replace(/%40/gi, '@').toLowerCase().trim();
        return Boolean(normalized && deletedSet.has(normalized));
      };

      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      const checkDead = async (u?: string): Promise<boolean> => {
        if (!u || typeof u !== 'string') return false;
        if (isOnline && isManagedCloudFile(u)) {
          try {
            const controller = new AbortController();
            const tId = setTimeout(() => controller.abort(), 5000);
            try {
              const res = await fetch(u, {
                method: 'HEAD',
                cache: 'no-store',
                signal: controller.signal,
              });
              if (res.ok) {
                StorageService.unmarkQrAssetDeleted(u);
                return false;
              }
              return res.status === 404 || res.status === 410;
            } finally {
              clearTimeout(tId);
            }
          } catch {
            return false;
          }
        }
        return isTombstoned(u);
      };

      const photos = Array.isArray(targetPage.photos) ? targetPage.photos : [];
      const menuImgs = Array.isArray(targetPage.menuImages) ? targetPage.menuImages : [];
      const menuItemsList = Array.isArray(targetPage.menuItems) ? targetPage.menuItems : [];
      const hasAnyCloudAsset =
        isManagedCloudFile(targetPage.coverImage) ||
        isManagedCloudFile(targetPage.logo) ||
        isTombstoned(targetPage.coverImage) ||
        isTombstoned(targetPage.logo) ||
        photos.some((ph) => isManagedCloudFile(ph?.url) || isTombstoned(ph?.url)) ||
        menuImgs.some((mi) => isManagedCloudFile(mi?.url) || isTombstoned(mi?.url)) ||
        menuItemsList.some((it) => isManagedCloudFile(it?.photoUrl) || isTombstoned(it?.photoUrl));
      if (!hasAnyCloudAsset) return;

      let changed = false;
      const deadPhotoUrls = new Set<string>();
      for (const ph of photos) {
        if (ph?.url && (await checkDead(ph.url))) {
          StorageService.markQrAssetDeleted(ph.url);
          deadPhotoUrls.add(ph.url);
          changed = true;
        }
      }

      const deadMenuImageUrls = new Set<string>();
      for (const mi of menuImgs) {
        if (mi?.url && (await checkDead(mi.url))) {
          StorageService.markQrAssetDeleted(mi.url);
          deadMenuImageUrls.add(mi.url);
          changed = true;
        }
      }

      const deadItemPhotoUrls = new Set<string>();
      for (const it of menuItemsList) {
        if (it?.photoUrl && (await checkDead(it.photoUrl))) {
          StorageService.markQrAssetDeleted(it.photoUrl);
          deadItemPhotoUrls.add(it.photoUrl);
          changed = true;
        }
      }

      let nextCover = targetPage.coverImage;
      if (targetPage.coverImage && (await checkDead(targetPage.coverImage))) {
        StorageService.markQrAssetDeleted(targetPage.coverImage);
        nextCover = undefined;
        changed = true;
      }

      let nextLogo = targetPage.logo;
      if (targetPage.logo && (await checkDead(targetPage.logo))) {
        StorageService.markQrAssetDeleted(targetPage.logo);
        nextLogo = undefined;
        changed = true;
      }

      if (changed && !cancelled) {
        const latestPages = StorageService.getHostedQRPages();
        const latestTarget = latestPages.find((p) => p.id === targetPage.id);
        if (!latestTarget) return;
        const nextMenuImgs = Array.isArray(latestTarget.menuImages)
          ? latestTarget.menuImages
              .filter((mi) => !deadMenuImageUrls.has(mi.url))
              .map((mi, idx) => ({
                ...mi,
                badge: idx === 0 ? 'active' : mi.badge === 'active' ? undefined : mi.badge,
              }))
          : latestTarget.menuImages;
        const nextMenuItems = Array.isArray(latestTarget.menuItems)
          ? latestTarget.menuItems.map((it) =>
              it.photoUrl && deadItemPhotoUrls.has(it.photoUrl) ? { ...it, photoUrl: undefined } : it
            )
          : latestTarget.menuItems;

        const cleanedPage: QRCodeHostedPage = {
          ...latestTarget,
          photos: (latestTarget.photos || []).filter((ph) => !deadPhotoUrls.has(ph.url)),
          menuImages: nextMenuImgs,
          menuItems: nextMenuItems,
          coverImage: nextCover === undefined && latestTarget.coverImage === targetPage.coverImage ? undefined : latestTarget.coverImage,
          logo: nextLogo === undefined && latestTarget.logo === targetPage.logo ? undefined : latestTarget.logo,
          updatedAt: new Date().toISOString(),
        };
        const updatedList = latestPages.map((p) => (p.id === cleanedPage.id ? cleanedPage : p));
        setPages(updatedList);
        StorageService.saveHostedQRPagesLocalOnly(updatedList);
        await Promise.allSettled([
          CloudflareService.saveSingleQrPage(cleanedPage, ownerEmail, { immediate: true }),
          CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
        ]);
      }
    };

    (async () => {
      await restoreMissingQrData();
      await pruneDeadCloudAssets();
    })().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [ownerEmail]);

  // Refresh Main QR Code when active page, scope, or table label changes
  useEffect(() => {
    if (!activePage) return;
    const tableCtx = tableNumberForPrint.trim() ? { table: tableNumberForPrint.trim() } : undefined;
    const url = QRHostingService.getCustomerPageUrl(activePage.id, qrScope, ownerEmail, tableCtx);
    QRHostingService.generateQrCodeDataUrl(url, {
      width: 600,
      margin: 1.5,
      color: {
        dark: activePage.qrDarkColor || '#000000',
        light: activePage.qrLightColor || '#ffffff',
        eyeColor: activePage.qrEyeColor || activePage.qrDarkColor || '#000000',
      },
    })
      .then((data) => setQrDataUrl(data))
      .catch((err) => console.error(err));
  }, [activePage?.id, activePage?.qrDarkColor, activePage?.qrLightColor, activePage?.qrEyeColor, qrScope, ownerEmail, tableNumberForPrint]);

  // Refresh Quick QR Modal QR Code
  useEffect(() => {
    if (!activePage || !showQuickQrModal) return;
    const tableCtx = quickQrTableNumber.trim() ? { table: quickQrTableNumber.trim() } : undefined;
    const url = QRHostingService.getCustomerPageUrl(activePage.id, quickQrScope, ownerEmail, tableCtx);
    QRHostingService.generateQrCodeDataUrl(url, {
      width: 600,
      margin: 1.5,
      color: {
        dark: activePage.qrDarkColor || '#000000',
        light: activePage.qrLightColor || '#ffffff',
        eyeColor: activePage.qrEyeColor || activePage.qrDarkColor || '#000000',
      },
    })
      .then((data) => setQuickQrDataUrl(data))
      .catch((err) => console.error(err));
  }, [activePage?.id, activePage?.qrDarkColor, activePage?.qrLightColor, activePage?.qrEyeColor, quickQrScope, showQuickQrModal, ownerEmail, quickQrTableNumber]);

  // Refresh Item QR Code when item modal is open
  useEffect(() => {
    if (!activePage || !itemQrModalItem) return;
    const url = QRHostingService.getCustomerItemUrl(activePage.id, itemQrModalItem.id, ownerEmail);
    QRHostingService.generateQrCodeDataUrl(url, {
      width: 600,
      margin: 1.5,
    })
      .then((data) => setItemQrDataUrl(data))
      .catch((err) => console.error(err));
  }, [activePage, itemQrModalItem, ownerEmail]);

  // Refresh Photo QR Code when photo modal is open
  useEffect(() => {
    if (!activePage || !photoQrModalPhoto) return;
    const url = QRHostingService.getCustomerPhotoUrl(activePage.id, photoQrModalPhoto.id, ownerEmail);
    QRHostingService.generateQrCodeDataUrl(url, {
      width: 600,
      margin: 1.5,
    })
      .then((data) => setPhotoQrDataUrl(data))
      .catch((err) => console.error(err));
  }, [activePage, photoQrModalPhoto, ownerEmail]);

  const handleOpenQuickQr = (scope: QRScope) => {
    setQuickQrScope(scope);
    setQuickQrCopied(false);
    setShowQuickQrModal(true);
  };

  const handleUpdateActivePage = (updates: Partial<QRCodeHostedPage>, immediate = false, localOnly = false) => {
    if (!activePage) return;
    const resolvedEmail = ownerEmail || activePage.email || activePage.userEmail || business.email;
    const updated = {
      ...activePage,
      ...updates,
      email: resolvedEmail || activePage.email,
      userEmail: resolvedEmail || activePage.userEmail,
      updatedAt: new Date().toISOString(),
    };
    const newPages = pages.map((p) => (p.id === activePage.id ? updated : p));
    setPages(newPages);
    if (localOnly) {
      StorageService.saveHostedQRPagesLocalOnly(newPages);
    } else {
      StorageService.saveHostedQRPage(updated, immediate ? { immediate: true } : undefined);
    }
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleCreateNewPage = () => {
    if (!canUploadQr) {
      showToast('You do not have permission to add QR pages.');
      return;
    }
    const newId = `business-${Date.now().toString(36)}`;
    const resolvedEmail = ownerEmail || activePage?.email || activePage?.userEmail || business.email;
    const newPage: QRCodeHostedPage = {
      id: newId,
      title: business.name || '',
      tagline: business.description || '',
      description: '',
      pageType: 'menu',
      accentColor: '#059669',
      theme: 'emerald',
      phone: business.phone || '',
      whatsapp: business.whatsapp || business.phone || '',
      email: resolvedEmail || business.email || '',
      userEmail: resolvedEmail || business.email || '',
      address: business.address || '',
      openingHours: '',
      currency: business.currency || 'UGX',
      allowWhatsAppOrdering: true,
      allowCustomerOrdering: true,
      photos: [],
      menuCategories: ['All'],
      menuItems: [],
      qrDarkColor: '#000000',
      qrEyeColor: '#000000',
      qrLightColor: '#ffffff',
      qrBoxBgColor: '#ffffff',
      qrBoxBorderColor: '#e2e8f0',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const newPages = [newPage, ...pages];
    setPages(newPages);
    setActivePageId(newPage.id);
    StorageService.saveHostedQRPage(newPage, { immediate: true });
  };

  const handleDeletePage = (id: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR pages.');
      return;
    }
    const page = pages.find((p) => p.id === id);
    if (page) {
      setPageToDelete(page);
    }
  };

  const handleConfirmDeletePage = () => {
    if (!canDeleteQr) {
      setPageToDelete(null);
      showToast('You do not have permission to delete QR pages.');
      return;
    }
    if (!pageToDelete) return;
    if (pages.length <= 1) {
      setPageToDelete(null);
      return;
    }
    const filtered = pages.filter((p) => p.id !== pageToDelete.id);
    setPages(filtered);
    StorageService.deleteHostedQRPage(pageToDelete.id);
    CloudflareService.syncAllToCloudflare().catch(() => {});
    if (activePageId === pageToDelete.id) {
      setActivePageId(filtered[0]?.id || '');
    }
    setPageToDelete(null);
  };

  const requireLoggedInForBusinessQr = (): boolean => {
    if (isLoggedIn && StorageService.getAuthenticatedEmail()) {
      return true;
    }
    showToast('Please log in first before adding Business QR items or uploading photos.');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_open_auth_modal'));
    }
    return false;
  };

  const handleRemoveLogo = () => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR assets.');
      return;
    }
    if (!activePage) return;
    setPendingAssetDelete({ type: 'logo' });
  };

  const confirmRemoveLogo = async () => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR assets.');
      return;
    }
    if (!activePage) return;
    const oldLogo = activePage.logo;
    const resolvedEmail = ownerEmail || activePage.email || activePage.userEmail || business.email;
    if (oldLogo) {
      StorageService.markQrAssetDeleted(oldLogo);
    }
    const updated: QRCodeHostedPage = {
      ...activePage,
      logo: undefined,
      email: resolvedEmail || activePage.email,
      userEmail: resolvedEmail || activePage.userEmail,
      updatedAt: new Date().toISOString(),
    };
    const newPages = pages.map((p) => (p.id === activePage.id ? updated : p));
    setPages(newPages);
    StorageService.saveHostedQRPagesLocalOnly(newPages);
    if (oldLogo && oldLogo.includes('/api/files/')) {
      await CloudflareService.deleteFile(oldLogo).catch(() => {});
      if (oldLogo.toLowerCase().includes('logo.webp') && resolvedEmail) {
        await CloudflareService.deleteFile(`users/${encodeURIComponent(resolvedEmail)}/logo.webp`).catch(() => {});
      }
    }
    await Promise.allSettled([
      CloudflareService.saveSingleQrPage(updated, resolvedEmail, { immediate: true }),
      CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
    ]);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
    showToast('Business logo deleted');
  };

  const handleRemoveCoverImage = () => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR assets.');
      return;
    }
    if (!activePage) return;
    setPendingAssetDelete({ type: 'cover' });
  };

  const confirmRemoveCoverImage = async () => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR assets.');
      return;
    }
    if (!activePage) return;
    const oldCover = activePage.coverImage;
    if (oldCover) {
      StorageService.markQrAssetDeleted(oldCover);
    }
    const resolvedEmail = ownerEmail || activePage.email || activePage.userEmail || business.email;
    const updated: QRCodeHostedPage = {
      ...activePage,
      coverImage: undefined,
      email: resolvedEmail || activePage.email,
      userEmail: resolvedEmail || activePage.userEmail,
      updatedAt: new Date().toISOString(),
    };
    const newPages = pages.map((p) => (p.id === activePage.id ? updated : p));
    setPages(newPages);
    StorageService.saveHostedQRPagesLocalOnly(newPages);
    if (oldCover && oldCover.includes('/api/files/')) {
      await CloudflareService.deleteFile(oldCover).catch(() => {});
    }
    await Promise.allSettled([
      CloudflareService.saveSingleQrPage(updated, resolvedEmail, { immediate: true }),
      CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
    ]);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
    showToast('Cover banner deleted');
  };

  const handleCopySpecificUrl = async (key: string, url: string) => {
    if (!url) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedLiveLinkKey(key);
      showToast('QR link copied');
      setTimeout(() => {
        setCopiedLiveLinkKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      showToast('Could not copy link');
    }
  };

  const handleCopyLink = async () => {
    if (!activePage) return;
    CloudflareService.saveSingleQrPage(activePage, ownerEmail, { immediate: true }).catch(() => {});
    const tableCtx = tableNumberForPrint.trim() ? { table: tableNumberForPrint.trim() } : undefined;
    const success = await QRHostingService.copyCustomerUrl(activePage.id, qrScope, ownerEmail, tableCtx);
    if (success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleCopyQuickQrLink = async () => {
    if (!activePage) return;
    CloudflareService.saveSingleQrPage(activePage, ownerEmail, { immediate: true }).catch(() => {});
    const tableCtx = quickQrTableNumber.trim() ? { table: quickQrTableNumber.trim() } : undefined;
    const success = await QRHostingService.copyCustomerUrl(activePage.id, quickQrScope, ownerEmail, tableCtx);
    if (success) {
      setQuickQrCopied(true);
      setTimeout(() => setQuickQrCopied(false), 2000);
    }
  };

  const handleDownloadPng = async () => {
    if (!qrDataUrl || !activePage) return;
    CloudflareService.saveSingleQrPage(activePage, ownerEmail, { immediate: true }).catch(() => {});
    const customQrName = tableNumberForPrint.trim();
    const bizName = (business.name || activePage.title || '').trim();

    const finalPngUrl = await QRHostingService.generateNamedQrPng({
      qrDataUrl,
      name: customQrName,
      businessName: customQrName && bizName && bizName !== customQrName ? bizName : undefined,
      boxBgColor: activePage.qrBoxBgColor,
      boxBorderColor: activePage.qrBoxBorderColor,
      darkColor: activePage.qrDarkColor,
      lightColor: activePage.qrLightColor,
      accentColor: activePage.accentColor || '#059669',
    });

    const fileLabel = customQrName || activePage.title || 'QR';
    const filename = `${fileLabel.replace(/[^a-zA-Z0-9]/g, '_')}_QRCode.png`;
    const res = await saveFile({
      data: finalPngUrl,
      filename,
      mimeType: 'image/png',
      title: customQrName ? `${customQrName} QR Code` : 'QR Code',
      destination: 'photos',
    });
    if (res.success) {
      showToast(res.message);
    }
  };

  const handleDownloadQuickQrPng = async () => {
    if (!quickQrDataUrl || !activePage) return;
    const customQrName = quickQrTableNumber.trim();
    const bizName = (business.name || activePage.title || '').trim();
    const finalPngUrl = await QRHostingService.generateNamedQrPng({
      qrDataUrl: quickQrDataUrl,
      name: customQrName,
      businessName: customQrName && bizName && bizName !== customQrName ? bizName : undefined,
      boxBgColor: activePage.qrBoxBgColor,
      boxBorderColor: activePage.qrBoxBorderColor,
      darkColor: activePage.qrDarkColor,
      lightColor: activePage.qrLightColor,
      accentColor: activePage.accentColor || '#059669',
    });

    const fileLabel = customQrName || activePage.title || 'QR';
    const filename = `${fileLabel.replace(/[^a-zA-Z0-9]/g, '_')}_QRCode.png`;
    const res = await saveFile({
      data: finalPngUrl,
      filename,
      mimeType: 'image/png',
      title: customQrName ? `${customQrName} Quick QR Code` : 'Quick QR Code',
      destination: 'photos',
    });
    if (res.success) {
      showToast(res.message);
    }
  };

  const handleDownloadTableStandPdf = async () => {
    if (!activePage) return;
    setIsGeneratingPdf(true);
    try {
      const currentScopeObj = SCOPE_OPTIONS.find((s) => s.id === qrScope);
      const res = await QRHostingService.downloadPrintableTableStand(activePage, {
        tableNumber: tableNumberForPrint || undefined,
        targetTab: qrScope,
        tabLabel: currentScopeObj?.badge,
      });
      if (res.success) {
        showToast(res.message);
      }
    } catch (err) {
      console.error('Failed to generate PDF table stand:', err);
      showToast('Failed to generate PDF. Please try again.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadQuickQrPdf = async () => {
    if (!activePage) return;
    setQuickQrPdfLoading(true);
    try {
      const currentScopeObj = SCOPE_OPTIONS.find((s) => s.id === quickQrScope);
      const res = await QRHostingService.downloadPrintableTableStand(activePage, {
        tableNumber: quickQrTableNumber || undefined,
        targetTab: quickQrScope,
        tabLabel: currentScopeObj?.badge,
      });
      if (res.success) {
        showToast(res.message);
      }
    } catch (err) {
      console.error('Failed to generate PDF stand:', err);
      showToast('Failed to generate PDF. Please try again.');
    } finally {
      setQuickQrPdfLoading(false);
    }
  };

  const handleShareLink = async (scope: QRScope) => {
    if (!activePage) return;
    CloudflareService.saveSingleQrPage(activePage, ownerEmail, { immediate: true }).catch(() => {});
    const activeLabel = scope === quickQrScope ? quickQrTableNumber.trim() : tableNumberForPrint.trim();
    const tableCtx = activeLabel ? { table: activeLabel } : undefined;
    const url = QRHostingService.getCustomerPageUrl(activePage.id, scope, ownerEmail, tableCtx);
    const scopeObj = SCOPE_OPTIONS.find((s) => s.id === scope);
    const title = `${activePage.title} - ${scopeObj?.label || 'QR Menu'}`;
    const text = `Scan or visit ${activePage.title} digital page:`;

    const res = await shareContent({
      title,
      text,
      url,
      dialogTitle: 'Share QR Menu Link',
    });

    if (res.method === 'clipboard_copy') {
      if (scope === quickQrScope) {
        setQuickQrCopied(true);
        setTimeout(() => setQuickQrCopied(false), 2000);
      } else {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      }
    }
  };

  const handleOpenItemQrModal = (item: QRMenuItem) => {
    setItemQrModalItem(item);
    setItemQrCopied(false);
    setItemQrTableNumber('');
  };

  const handleOpenPhotoQrModal = (photo: QRBusinessPhoto) => {
    setPhotoQrModalPhoto(photo);
    setPhotoQrCopied(false);
    setPhotoQrTableNumber('');
  };

  const handleCopyItemLink = async () => {
    if (!activePage || !itemQrModalItem) return;
    const success = await QRHostingService.copyItemUrl(activePage.id, itemQrModalItem.id, ownerEmail);
    if (success) {
      setItemQrCopied(true);
      setTimeout(() => setItemQrCopied(false), 2000);
    }
  };

  const handleDownloadItemPng = async () => {
    if (!itemQrDataUrl || !itemQrModalItem || !activePage) return;
    const customQrName = itemQrTableNumber.trim();
    const finalPngUrl = await QRHostingService.generateNamedQrPng({
      qrDataUrl: itemQrDataUrl,
      name: customQrName,
      boxBgColor: activePage.qrBoxBgColor,
      boxBorderColor: activePage.qrBoxBorderColor,
      darkColor: activePage.qrDarkColor,
      lightColor: activePage.qrLightColor,
      accentColor: activePage.accentColor || '#059669',
    });

    const fileLabel = customQrName || itemQrModalItem.name || 'Item';
    const safeName = fileLabel.replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `${safeName}_Item_QRCode.png`;
    const res = await saveFile({
      data: finalPngUrl,
      filename,
      mimeType: 'image/png',
      title: customQrName ? `${customQrName} QR Code` : `${itemQrModalItem.name} QR Code`,
      destination: 'photos',
    });
    if (res.success) {
      showToast(res.message);
    }
  };

  const handleDownloadItemPdf = async () => {
    if (!activePage || !itemQrModalItem) return;
    setItemQrPdfLoading(true);
    try {
      const res = await QRHostingService.downloadPrintableItemStand(
        activePage,
        itemQrModalItem,
        itemQrTableNumber || undefined
      );
      if (res.success) {
        showToast(res.message);
      }
    } catch (err) {
      console.error('Failed to generate item PDF:', err);
      showToast('Failed to generate PDF. Please try again.');
    } finally {
      setItemQrPdfLoading(false);
    }
  };

  const handleShareItemLink = async () => {
    if (!activePage || !itemQrModalItem) return;
    const url = QRHostingService.getCustomerItemUrl(activePage.id, itemQrModalItem.id, ownerEmail);
    const title = `${itemQrModalItem.name} - ${activePage.title}`;
    const text = `Check out ${itemQrModalItem.name} (${activeCurrency} ${itemQrModalItem.price}) at ${activePage.title}:`;

    const res = await shareContent({
      title,
      text,
      url,
      dialogTitle: 'Share Item Link',
    });

    if (res.method === 'clipboard_copy') {
      await handleCopyItemLink();
    }
  };

  const handleCopyPhotoLink = async () => {
    if (!activePage || !photoQrModalPhoto) return;
    const success = await QRHostingService.copyPhotoUrl(activePage.id, photoQrModalPhoto.id, ownerEmail);
    if (success) {
      setPhotoQrCopied(true);
      setTimeout(() => setPhotoQrCopied(false), 2000);
    }
  };

  const handleDownloadPhotoPng = async () => {
    if (!photoQrDataUrl || !photoQrModalPhoto || !activePage) return;
    const photoTitle = photoQrModalPhoto.caption || photoQrModalPhoto.title || 'Photo';
    const customQrName = photoQrTableNumber.trim();
    const finalPngUrl = await QRHostingService.generateNamedQrPng({
      qrDataUrl: photoQrDataUrl,
      name: customQrName,
      boxBgColor: activePage.qrBoxBgColor,
      boxBorderColor: activePage.qrBoxBorderColor,
      darkColor: activePage.qrDarkColor,
      lightColor: activePage.qrLightColor,
      accentColor: activePage.accentColor || '#059669',
    });

    const fileLabel = customQrName || photoTitle;
    const safeName = fileLabel.replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `${safeName}_Photo_QRCode.png`;
    const res = await saveFile({
      data: finalPngUrl,
      filename,
      mimeType: 'image/png',
      title: customQrName ? `${customQrName} QR Code` : 'Photo QR Code',
      destination: 'photos',
    });
    if (res.success) {
      showToast(res.message);
    }
  };

  const handleDownloadPhotoPdf = async () => {
    if (!activePage || !photoQrModalPhoto) return;
    setPhotoQrPdfLoading(true);
    try {
      const res = await QRHostingService.downloadPrintablePhotoStand(
        activePage,
        photoQrModalPhoto,
        photoQrTableNumber || undefined
      );
      if (res.success) {
        showToast(res.message);
      }
    } catch (err) {
      console.error('Failed to generate photo PDF:', err);
      showToast('Failed to generate PDF. Please try again.');
    } finally {
      setPhotoQrPdfLoading(false);
    }
  };

  const handleSharePhotoLink = async () => {
    if (!activePage || !photoQrModalPhoto) return;
    const url = QRHostingService.getCustomerPhotoUrl(activePage.id, photoQrModalPhoto.id, ownerEmail);
    const title = `${photoQrModalPhoto.caption || 'Photo Details'} - ${activePage.title}`;
    const text = `Check out this photo from ${activePage.title}:`;

    const res = await shareContent({
      title,
      text,
      url,
      dialogTitle: 'Share Photo Link',
    });

    if (res.method === 'clipboard_copy') {
      await handleCopyPhotoLink();
    }
  };

  // Upload file helper with direct Cloudflare R2 save and auto-compression
  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    callback: (dataUrl: string) => void,
    options: { maxDimension?: number; quality?: number; maxBytes?: number; fileTypeLabel?: string } = { maxDimension: 800, quality: 0.85 }
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!requireLoggedInForBusinessQr()) {
      e.target.value = '';
      return;
    }

    const label = options.fileTypeLabel || 'Image';
    const lowerLabel = label.toLowerCase();
    const pageTag = activePage?.id || 'page';
    const filePrefix = lowerLabel.includes('logo')
      ? `qr_logo_${pageTag}`
      : lowerLabel.includes('cover')
      ? `qr_cover_${pageTag}`
      : lowerLabel.includes('item')
      ? `qr_item_${pageTag}`
      : `qr_photo_${pageTag}`;
    const ext = (file.type.split('/')[1] || 'webp').replace(/[^a-z0-9]/gi, '') || 'webp';

    setIsUploadingToCloudflare(true);
    setUploadProgressText('Saving photo to Cloud...');

    try {
      // CloudflareService.uploadFile automatically runs optimizeImageForR2 on device before network upload
      const uploadRes = await CloudflareService.uploadFile({
        data: file,
        filename: `${filePrefix}_${Date.now()}.${ext}`,
        mimeType: file.type || 'image/jpeg',
        folder: 'photos',
      });

      if (uploadRes.success && uploadRes.url) {
        callback(uploadRes.url);
        showToast('Saved to Cloud');
        return;
      }

      if (uploadRes.requiresSubscription || uploadRes.storageLimitExceeded) {
        showToast(uploadRes.message || 'Subscribe to Basic to upload QR photos.');
        return;
      }

      // Fallback with compressed WebP data URL so saveHostedQRPage retries cloud upload once online
      const compressed = await compressImageFile(file, {
        maxDimension: 1200,
        mimeType: 'image/webp',
        maxBytes: lowerLabel.includes('logo') ? 100 * 1024 : 250 * 1024,
      });
      callback(compressed);
      showToast(uploadRes.message || 'Saved locally — will sync to Cloud');
    } catch (err) {
      console.warn('Image compression failed, trying lightweight fallback:', err);
      try {
        const compressedFallback = await compressImageFile(file, {
          maxDimension: 1000,
          mimeType: 'image/webp',
          maxBytes: 200 * 1024,
        });
        if (compressedFallback) {
          const uploadRes = await CloudflareService.uploadFile({
            data: compressedFallback,
            filename: `${filePrefix}_${Date.now()}.webp`,
            mimeType: 'image/webp',
            folder: 'photos',
          });
          if (uploadRes.success && uploadRes.url) {
            callback(uploadRes.url);
            showToast('Saved to Cloud');
            return;
          }
          callback(compressedFallback);
        }
      } catch {}
    } finally {
      setIsUploadingToCloudflare(false);
      e.target.value = '';
    }
  };

  const MAX_PHOTOS = entitlements.maxWebsitePhotos || 30;
  const MAX_ITEMS = entitlements.maxWebsiteItems || 50;

  const handlePhotoUploadClick = () => {
    if (!canUploadQr) {
      showToast('You do not have permission to upload QR photos.');
      return;
    }
    if (!requireLoggedInForBusinessQr()) return;
    if (activePage && activePage.photos.length >= MAX_PHOTOS) {
      setToastMessage(`Limit reached: Maximum ${MAX_PHOTOS} photos allowed. Please delete a photo to upload a new one.`);
      setTimeout(() => setToastMessage(null), 4000);
      return;
    }
    photoInputRef.current?.click();
  };

  const handlePhotoFileUploaded = (url: string) => {
    if (editingPhoto ? !canEditQr : !canUploadQr) {
      showToast(editingPhoto ? 'You do not have permission to edit QR photos.' : 'You do not have permission to upload QR photos.');
      return;
    }
    if (!editingPhoto && activePage && activePage.photos.length >= MAX_PHOTOS) {
      setToastMessage(`Limit reached: Maximum ${MAX_PHOTOS} photos allowed. Please delete an existing photo.`);
      setTimeout(() => setToastMessage(null), 4000);
      return;
    }
    if (photoUrl && photoUrl !== url && photoUrl.includes('/api/files/') && (!editingPhoto || editingPhoto.url !== photoUrl)) {
      CloudflareService.deleteFile(photoUrl).catch(() => {});
    }
    setPhotoUrl(url);
    if (!showPhotoModal) {
      setEditingPhoto(null);
      setPhotoTitle('');
      setPhotoCategory('');
      setPhotoBadge('');
      setPhotoDescription('');
      setShowPhotoModal(true);
    }
  };

  const handleEditPhoto = (photo: QRBusinessPhoto) => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR photos.');
      return;
    }
    setEditingPhoto(photo);
    setPhotoUrl(photo.url);
    setPhotoTitle(photo.title || '');
    setPhotoCategory(photo.category || '');
    setPhotoBadge(photo.badge || '');
    setPhotoDescription(photo.description || photo.caption || '');
    setShowPhotoModal(true);
  };

  const handleSavePhotoModal = () => {
    if (editingPhoto ? !canEditQr : !canUploadQr) {
      showToast(editingPhoto ? 'You do not have permission to edit QR photos.' : 'You do not have permission to upload QR photos.');
      return;
    }
    if (!activePage || !photoUrl.trim()) return;

    if (!editingPhoto && activePage.photos.length >= MAX_PHOTOS) {
      setToastMessage(`Limit reached: Maximum ${MAX_PHOTOS} photos allowed. Please remove a photo.`);
      setTimeout(() => setToastMessage(null), 4000);
      return;
    }

    const finalCategory = photoCategory.trim();
    const finalBadge = photoBadge.trim() || undefined;
    const finalTitle = photoTitle.trim();
    const finalDesc = photoDescription.trim() || undefined;

    if (editingPhoto) {
      if (editingPhoto.url && editingPhoto.url !== photoUrl && editingPhoto.url.includes('/api/files/')) {
        CloudflareService.deleteFile(editingPhoto.url).catch(() => {});
      }
      const updatedPhotos = activePage.photos.map((p) =>
        p.id === editingPhoto.id
          ? {
              ...p,
              url: photoUrl,
              title: finalTitle,
              category: finalCategory,
              badge: finalBadge,
              description: finalDesc,
              caption: finalDesc,
            }
          : p
      );
      handleUpdateActivePage({ photos: updatedPhotos }, true);
    } else {
      const newPhoto: QRBusinessPhoto = {
        id: `photo-${Date.now()}`,
        url: photoUrl,
        title: finalTitle,
        category: finalCategory,
        badge: finalBadge,
        description: finalDesc,
        caption: finalDesc,
      };
      handleUpdateActivePage({ photos: [newPhoto, ...activePage.photos] }, true);
    }

    setShowPhotoModal(false);
    showToast(editingPhoto ? 'Photo updated & saved!' : 'Photo added & saved!');
    AdMobService.showInterstitial('qr_photo_saved');
    setEditingPhoto(null);
  };

  const handleDeletePhoto = (photoId: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR photos.');
      return;
    }
    if (!activePage) return;
    const photoToDelete = activePage.photos.find((p) => p.id === photoId);
    if (!photoToDelete) return;
    setPendingAssetDelete({ type: 'photo', id: photoId, title: photoToDelete.title });
  };

  const confirmDeletePhoto = async (photoId: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR photos.');
      return;
    }
    if (!activePage) return;
    const photoToDelete = activePage.photos.find((p) => p.id === photoId);
    const remainingPhotos = activePage.photos.filter((p) => p.id !== photoId);
    const resolvedEmail = ownerEmail || activePage.email || activePage.userEmail || business.email;
    if (photoToDelete?.url) {
      const stillUsed = remainingPhotos.some((p) => p.url === photoToDelete.url);
      if (!stillUsed) {
        StorageService.markQrAssetDeleted(photoToDelete.url);
      }
    }
    const updated: QRCodeHostedPage = {
      ...activePage,
      photos: remainingPhotos,
      email: resolvedEmail || activePage.email,
      userEmail: resolvedEmail || activePage.userEmail,
      updatedAt: new Date().toISOString(),
    };
    const newPages = pages.map((p) => (p.id === activePage.id ? updated : p));
    setPages(newPages);
    StorageService.saveHostedQRPagesLocalOnly(newPages);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
    if (photoToDelete?.url && photoToDelete.url.includes('/api/files/')) {
      const stillUsed = remainingPhotos.some((p) => p.url === photoToDelete.url);
      if (!stillUsed) {
        await CloudflareService.deleteFile(photoToDelete.url).catch(() => {});
      }
    }
    await Promise.allSettled([
      CloudflareService.saveSingleQrPage(updated, resolvedEmail, { immediate: true }),
      CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
    ]);
    showToast('Photo deleted');
  };

  // Menu Item Management
  const handlePriceChange = (val: string) => {
    setItemPrice(val);
    const regular = parseFloat(val);
    const pct = parseFloat(itemPromoPercent);
    const promo = parseFloat(itemPromoPrice);

    if (!isNaN(regular) && regular > 0) {
      if (!isNaN(pct) && pct > 0 && pct <= 100) {
        const calculated = Math.round(regular * (1 - pct / 100));
        setItemPromoPrice(calculated.toString());
      } else if (!isNaN(promo) && promo > 0 && promo < regular) {
        const calculatedPct = Math.round(((regular - promo) / regular) * 100);
        setItemPromoPercent(calculatedPct > 0 ? calculatedPct.toString() : '');
      }
    }
  };

  const handlePromoPercentChange = (val: string) => {
    setItemPromoPercent(val);
    const pct = parseFloat(val);
    const regular = parseFloat(itemPrice);
    if (!isNaN(pct) && pct >= 0 && pct <= 100 && !isNaN(regular) && regular > 0) {
      const calculated = Math.round(regular * (1 - pct / 100));
      setItemPromoPrice(calculated.toString());
    } else if (val === '') {
      setItemPromoPrice('');
    }
  };

  const handlePromoPriceChange = (val: string) => {
    setItemPromoPrice(val);
    const promo = parseFloat(val);
    const regular = parseFloat(itemPrice);
    if (!isNaN(promo) && !isNaN(regular) && regular > 0) {
      if (promo > 0 && promo < regular) {
        const pct = Math.round(((regular - promo) / regular) * 100);
        setItemPromoPercent(pct > 0 ? pct.toString() : '');
      } else if (promo === 0) {
        setItemPromoPercent('100');
      } else {
        setItemPromoPercent('');
      }
    } else {
      setItemPromoPercent('');
    }
  };

  const handleOpenItemModal = (item?: QRMenuItem) => {
    if (item ? !canEditQr : !canUploadQr) {
      showToast(item ? 'You do not have permission to edit QR items.' : 'You do not have permission to add QR items.');
      return;
    }
    if (!item && !requireLoggedInForBusinessQr()) return;
    if (!item && activePage && activePage.menuItems.length >= MAX_ITEMS) {
      setToastMessage(`Limit reached: Maximum ${MAX_ITEMS} items allowed. Please delete an item to add a new one.`);
      setTimeout(() => setToastMessage(null), 4000);
      return;
    }
    if (item) {
      setEditingItem(item);
      setItemName(item.name);
      setItemCategory(item.category || '');
      setItemPrice(item.price ? item.price.toString() : '');
      setItemSize(item.size || '');
      setItemDescription(item.description || '');
      setItemPhotoUrl(item.photoUrl || '');
      setItemTagsInput(item.tags && item.tags.length > 0 ? item.tags.join(', ') : '');
      setItemHasPromo(Boolean(item.hasPromo));
      setItemPromoPrice(item.promoPrice ? item.promoPrice.toString() : '');
      if (item.promoPrice && item.price && item.price > item.promoPrice) {
        const pct = Math.round(((item.price - item.promoPrice) / item.price) * 100);
        setItemPromoPercent(pct > 0 ? pct.toString() : '');
      } else {
        setItemPromoPercent('');
      }
      setItemPromoDescription(item.promoDescription || '');
      setItemPromoStartDate(item.promoStartDate || '');
      setItemPromoEndDate(item.promoEndDate || '');
    } else {
      setEditingItem(null);
      setItemName('');
      setItemCategory(selectedCategoryFilter !== 'All' ? selectedCategoryFilter : '');
      setItemPrice('');
      setItemSize('');
      setItemDescription('');
      setItemPhotoUrl('');
      setItemTagsInput('');
      setItemHasPromo(false);
      setItemPromoPrice('');
      setItemPromoPercent('');
      setItemPromoDescription('');
      setItemPromoStartDate(new Date().toISOString().split('T')[0]);
      setItemPromoEndDate('');
    }
    setShowAddItemModal(true);
  };

  const handleSaveMenuItem = () => {
    if (editingItem ? !canEditQr : !canUploadQr) {
      showToast(editingItem ? 'You do not have permission to edit QR items.' : 'You do not have permission to add QR items.');
      return;
    }
    if (!requireLoggedInForBusinessQr()) return;
    if (!itemName.trim() || !activePage) return;
    if (!editingItem && activePage.menuItems.length >= MAX_ITEMS) {
      setToastMessage(`Limit reached: Maximum ${MAX_ITEMS} items allowed. Please remove an item.`);
      setTimeout(() => setToastMessage(null), 4000);
      return;
    }
    const priceNum = parseFloat(itemPrice) || 0;
    const finalCategory = itemCategory.trim();
    const finalTags = itemTagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const promoPriceNum = parseFloat(itemPromoPrice) || undefined;

    if (
      editingItem &&
      editingItem.photoUrl &&
      editingItem.photoUrl !== itemPhotoUrl &&
      editingItem.photoUrl.includes('/api/files/')
    ) {
      StorageService.markQrAssetDeleted(editingItem.photoUrl);
      CloudflareService.deleteFile(editingItem.photoUrl).catch(() => {});
    }

    const newItem: QRMenuItem = {
      id: editingItem ? editingItem.id : `item-${Date.now()}`,
      name: itemName.trim(),
      category: finalCategory,
      price: priceNum,
      size: itemSize.trim() || undefined,
      hasPromo: itemHasPromo,
      promoPrice: itemHasPromo && promoPriceNum ? promoPriceNum : undefined,
      promoDescription: itemHasPromo && itemPromoDescription.trim() ? itemPromoDescription.trim() : undefined,
      promoStartDate: itemHasPromo && itemPromoStartDate ? itemPromoStartDate : undefined,
      promoEndDate: itemHasPromo && itemPromoEndDate ? itemPromoEndDate : undefined,
      description: itemDescription.trim(),
      photoUrl: itemPhotoUrl,
      tags: finalTags.length > 0 ? finalTags : undefined,
      isAvailable: editingItem ? editingItem.isAvailable !== false : true,
    };

    let updatedList: QRMenuItem[];
    if (editingItem) {
      updatedList = activePage.menuItems.map((i) => (i.id === editingItem.id ? newItem : i));
    } else {
      updatedList = [newItem, ...activePage.menuItems];
    }

    // Keep categories dynamically updated with user's chosen categories
    const cats = new Set<string>(['All']);
    (activePage.menuCategories || []).forEach((c) => {
      if (c && c !== 'All') cats.add(c.trim());
    });
    updatedList.forEach((i) => {
      if (i.category && i.category.trim()) cats.add(i.category.trim());
    });

    handleUpdateActivePage({
      menuItems: updatedList,
      menuCategories: Array.from(cats),
    }, true);

    setShowAddItemModal(false);
    showToast(editingItem ? 'Item updated & saved!' : 'Item added & saved!');
    AdMobService.showInterstitial('qr_item_saved');
  };

  const handleDeleteMenuItem = (id: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR items.');
      return;
    }
    if (!activePage) return;
    const targetItem = activePage.menuItems.find((i) => i.id === id);
    if (!targetItem) return;
    setPendingAssetDelete({ type: 'item', id, name: targetItem.name });
  };

  const confirmDeleteMenuItem = async (id: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR items.');
      return;
    }
    if (!activePage) return;
    const targetItem = activePage.menuItems.find((i) => i.id === id);
    const remainingItems = activePage.menuItems.filter((i) => i.id !== id);
    const resolvedEmail = ownerEmail || activePage.email || activePage.userEmail || business.email;
    const stillUsedPhoto =
      Boolean(targetItem?.photoUrl) &&
      (remainingItems.some((i) => i.photoUrl === targetItem!.photoUrl) ||
        (activePage.photos || []).some((p) => p.url === targetItem!.photoUrl));
    if (targetItem?.photoUrl && !stillUsedPhoto) {
      StorageService.markQrAssetDeleted(targetItem.photoUrl);
    }
    const updated: QRCodeHostedPage = {
      ...activePage,
      menuItems: remainingItems,
      email: resolvedEmail || activePage.email,
      userEmail: resolvedEmail || activePage.userEmail,
      updatedAt: new Date().toISOString(),
    };
    const newPages = pages.map((p) => (p.id === activePage.id ? updated : p));
    setPages(newPages);
    StorageService.saveHostedQRPagesLocalOnly(newPages);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
    if (targetItem?.photoUrl && targetItem.photoUrl.includes('/api/files/') && !stillUsedPhoto) {
      await CloudflareService.deleteFile(targetItem.photoUrl).catch(() => {});
    }
    await Promise.allSettled([
      CloudflareService.saveSingleQrPage(updated, resolvedEmail, { immediate: true }),
      CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
    ]);
    showToast('Item deleted');
  };

  const confirmRemoveItemPhoto = async () => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR photos.');
      return;
    }
    const removedUrl = itemPhotoUrl;
    setItemPhotoUrl('');
    const stillUsedByOther =
      Boolean(removedUrl && activePage) &&
      (activePage.menuItems.some((i) => (!editingItem || i.id !== editingItem.id) && i.photoUrl === removedUrl) ||
        (activePage.photos || []).some((p) => p.url === removedUrl));
    if (removedUrl && !stillUsedByOther) {
      StorageService.markQrAssetDeleted(removedUrl);
    }
    let updatedPage: QRCodeHostedPage | null = null;
    const resolvedEmail = ownerEmail || activePage?.email || activePage?.userEmail || business.email;
    if (editingItem && activePage) {
      const updatedEditingItem: QRMenuItem = { ...editingItem, photoUrl: '' };
      setEditingItem(updatedEditingItem);
      const updatedList = activePage.menuItems.map((i) => (i.id === editingItem.id ? updatedEditingItem : i));
      updatedPage = {
        ...activePage,
        menuItems: updatedList,
        email: resolvedEmail || activePage.email,
        userEmail: resolvedEmail || activePage.userEmail,
        updatedAt: new Date().toISOString(),
      };
      const newPages = pages.map((p) => (p.id === activePage.id ? updatedPage! : p));
      setPages(newPages);
      StorageService.saveHostedQRPagesLocalOnly(newPages);
    }
    if (removedUrl && removedUrl.includes('/api/files/') && !stillUsedByOther) {
      await CloudflareService.deleteFile(removedUrl).catch(() => {});
    }
    if (updatedPage) {
      await Promise.allSettled([
        CloudflareService.saveSingleQrPage(updatedPage, resolvedEmail, { immediate: true }),
        CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
      ]);
    }
    showToast('Item photo removed');
  };

  const handleToggleItemAvailability = (id: string) => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR items.');
      return;
    }
    if (!activePage) return;
    handleUpdateActivePage({
      menuItems: activePage.menuItems.map((i) => (i.id === id ? { ...i, isAvailable: !i.isAvailable } : i)),
    }, true);
  };

  const handleOpenAddSocial = () => {
    if (!canUploadQr) {
      showToast('You do not have permission to add QR social links.');
      return;
    }
    setEditingSocial(null);
    setSocialName('');
    setSocialUrl('');
    setShowSocialModal(true);
  };

  const handleOpenEditSocial = (soc: QRBusinessSocialLink) => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR social links.');
      return;
    }
    setEditingSocial(soc);
    setSocialName(soc.name);
    setSocialUrl(soc.url);
    setShowSocialModal(true);
  };

  const handleSaveSocial = () => {
    if (editingSocial ? !canEditQr : !canUploadQr) {
      showToast(editingSocial ? 'You do not have permission to edit QR social links.' : 'You do not have permission to add QR social links.');
      return;
    }
    if (!socialName.trim()) {
      showToast('Please enter social name (e.g. Instagram, WhatsApp)');
      return;
    }
    if (!socialUrl.trim()) {
      showToast('Please enter social link / URL');
      return;
    }

    let formattedUrl = socialUrl.trim();
    if (
      !/^https?:\/\//i.test(formattedUrl) &&
      !/^mailto:/i.test(formattedUrl) &&
      !/^tel:/i.test(formattedUrl)
    ) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const existingSocials = activePage.customSocialLinks || [];
    let updatedSocials: QRBusinessSocialLink[];

    if (editingSocial) {
      updatedSocials = existingSocials.map((s) =>
        s.id === editingSocial.id ? { ...s, name: socialName.trim(), url: formattedUrl } : s
      );
    } else {
      const newSocial: QRBusinessSocialLink = {
        id: `soc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: socialName.trim(),
        url: formattedUrl,
      };
      updatedSocials = [...existingSocials, newSocial];
    }

    handleUpdateActivePage({ customSocialLinks: updatedSocials }, true);
    setShowSocialModal(false);
    showToast(editingSocial ? 'Social link updated!' : 'Social link added!');
  };

  const handleDeleteSocial = (id: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR social links.');
      return;
    }
    const existingSocials = activePage.customSocialLinks || [];
    const target = existingSocials.find((s) => s.id === id);
    if (!target) return;
    setPendingAssetDelete({ type: 'social', id, name: target.name });
  };

  const confirmDeleteSocial = (id: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR social links.');
      return;
    }
    const existingSocials = activePage.customSocialLinks || [];
    const updatedSocials = existingSocials.filter((s) => s.id !== id);
    handleUpdateActivePage({ customSocialLinks: updatedSocials }, true);
    showToast('Social link removed');
  };

  const handleOpenCategoryModal = () => {
    if (!canUploadQr) {
      showToast('You do not have permission to add QR categories.');
      return;
    }
    setCategoryModalInput('');
    setCategoryModalError('');
    setShowCategoryModal(true);
  };

  const handleSaveCategoryModal = () => {
    if (!canUploadQr) {
      showToast('You do not have permission to add QR categories.');
      return;
    }
    const trimmed = categoryModalInput.trim();
    if (!trimmed) {
      setCategoryModalError('Please enter a category name');
      return;
    }
    if (!activePage) return;

    const existingCats = activePage.menuCategories || [];
    const exists = existingCats.some((c) => c.toLowerCase() === trimmed.toLowerCase());

    if (!exists) {
      const updatedCats = [...existingCats.filter((c) => c !== 'All'), trimmed];
      handleUpdateActivePage({
        menuCategories: updatedCats,
      }, true);
      setCategoryFeedback(`Category "${trimmed}" added!`);
    } else {
      setCategoryFeedback(`Category "${trimmed}" selected.`);
    }

    setSelectedCategoryFilter(trimmed);
    if (showAddItemModal) {
      setItemCategory(trimmed);
    }
    setShowCategoryModal(false);
    setTimeout(() => setCategoryFeedback(''), 3500);
  };

  const handleDeleteCategory = (categoryToDelete: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR categories.');
      return;
    }
    if (!activePage) return;
    setPendingAssetDelete({ type: 'category', name: categoryToDelete });
  };

  const confirmDeleteCategory = (categoryToDelete: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR categories.');
      return;
    }
    if (!activePage) return;
    const updatedCats = (activePage.menuCategories || []).filter((c) => c !== categoryToDelete);
    handleUpdateActivePage({
      menuCategories: updatedCats,
    }, true);
    if (selectedCategoryFilter.toLowerCase() === categoryToDelete.toLowerCase()) {
      setSelectedCategoryFilter('All');
    }
    setCategoryFeedback(`Category "${categoryToDelete}" removed.`);
    setTimeout(() => setCategoryFeedback(''), 3500);
  };

  // Categories dynamically derived from active items & user created categories
  const userCategories = useMemo(() => {
    if (!activePage) return [];
    const set = new Set<string>();
    (activePage.menuCategories || []).forEach((c) => {
      if (c && c.trim() && c.trim() !== 'All') {
        set.add(c.trim());
      }
    });
    (activePage.menuItems || []).forEach((i) => {
      if (i.category && i.category.trim()) {
        set.add(i.category.trim());
      }
    });
    return Array.from(set);
  }, [activePage]);

  // Items filtered by category selection
  const filteredMenuItems = useMemo(() => {
    if (!activePage) return [];
    if (selectedCategoryFilter === 'All') return activePage.menuItems;
    return activePage.menuItems.filter(
      (i) => (i.category || 'General').toLowerCase() === selectedCategoryFilter.toLowerCase()
    );
  }, [activePage, selectedCategoryFilter]);

  if (!activePage) {
    return null;
  }

  if (isEditingQrColors) {
    return (
      <QRCodeColorEditorScreen
        page={activePage}
        language={business?.language}
        onSave={(updates) => handleUpdateActivePage(updates, true)}
        onBack={() => setIsEditingQrColors(false)}
      />
    );
  }

  return (
    <div className="space-y-5 pt-2 pb-36 sm:pb-40 animate-fadeIn max-w-2xl mx-auto">
      {/* Hidden file inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileUpload(e, handlePhotoFileUploaded, { maxDimension: 1200, fileTypeLabel: 'Photo' })}
      />
      <input
        ref={itemPhotoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) =>
          handleFileUpload(
            e,
            (data) => {
              if (
                itemPhotoUrl &&
                itemPhotoUrl !== data &&
                itemPhotoUrl.includes('/api/files/') &&
                (!editingItem || editingItem.photoUrl !== itemPhotoUrl)
              ) {
                CloudflareService.deleteFile(itemPhotoUrl).catch(() => {});
              }
              setItemPhotoUrl(data);
            },
            { maxDimension: 1200, fileTypeLabel: 'Item Photo' }
          )
        }
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) =>
          handleFileUpload(
            e,
            (url) => {
              const oldCover = activePage?.coverImage;
              if (oldCover && oldCover !== url && oldCover.includes('/api/files/')) {
                CloudflareService.deleteFile(oldCover).catch(() => {});
              }
              handleUpdateActivePage({ coverImage: url }, true);
            },
            { maxDimension: 1200, fileTypeLabel: 'Cover Banner' }
          )
        }
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) =>
          handleFileUpload(
            e,
            (url) => {
              const oldLogo = activePage?.logo;
              if (oldLogo && oldLogo !== url && oldLogo.includes('/api/files/') && !oldLogo.toLowerCase().endsWith('logo.webp')) {
                CloudflareService.deleteFile(oldLogo).catch(() => {});
              }
              handleUpdateActivePage({ logo: url }, true);
            },
            { maxDimension: 1200, fileTypeLabel: 'Business Logo' }
          )
        }
      />

      {/* Uploading Overlay */}
      {isUploadingToCloudflare && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col items-center gap-3 max-w-xs text-center">
            <Loader2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 animate-spin" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-800 dark:text-white">{uploadProgressText}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Saving...</p>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Toast Notification (Centered prominently so user sees it without scrolling) */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 pointer-events-none z-[99999] flex items-center justify-center p-4">
          <div className="pointer-events-auto max-w-sm sm:max-w-md w-auto px-5 py-3.5 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 text-white text-xs sm:text-sm font-bold shadow-2xl border border-emerald-500/40 flex items-center gap-3 backdrop-blur-md animate-bounce">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <span className="leading-snug">{toastMessage}</span>
          </div>
        </div>,
        document.body
      )}

      {/* Top Header Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => {
            if (qrCategory && onBackFromInitialCategory && qrCategory === initialCategory) {
              onBackFromInitialCategory();
            } else if (qrCategory) {
              setQrCategory(null);
            } else {
              onNavigateHome();
            }
          }}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>
            {qrCategory && onBackFromInitialCategory && qrCategory === initialCategory
              ? (backLabel || 'Back')
              : t('home', business?.language)}
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          <SetDefaultPageButton
            compact
            onFeedback={showToast}
            config={{
              screen: 'qr-hosting',
              qrCategory,
              label: qrCategory
                ? `QR Code · ${
                    qrCategory === 'business'
                      ? 'Website'
                      : qrCategory === 'websites'
                      ? 'Links / URL'
                      : qrCategory === 'socials'
                      ? 'Socials'
                      : qrCategory === 'events'
                      ? 'Events'
                      : qrCategory === 'rooms'
                      ? 'Rooms'
                      : qrCategory === 'customer-orders'
                      ? 'Customer Orders'
                      : qrCategory === 'stock'
                      ? 'Stock QR'
                      : qrCategory === 'menu'
                      ? (typeConfig.showHotelMenu ? 'Menu' : 'Image')
                      : qrCategory === 'wifi'
                      ? 'Wi-Fi'
                      : qrCategory === 'contacts'
                      ? 'Contacts'
                      : 'Location'
                  }`
                : 'QR Code',
            }}
          />

          {onOpenQrScanner && qrCategory === null && (
            <button
              id="btn-qr-screen-scanner"
              type="button"
              onClick={onOpenQrScanner}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800/80 text-teal-700 dark:text-teal-300 text-xs font-bold transition active:scale-95 cursor-pointer shadow-2xs"
              title="Scan QR Code"
            >
              <Scan className="w-3.5 h-3.5" />
              <span>
                {t('scan_qr', business?.language)}
              </span>
            </button>
          )}

          {(isLoggedIn || trialStatus.subscribed || qrCategory !== null) && (
            <button
              type="button"
              disabled={isQrCloudSyncing}
              onClick={async () => {
                if (isQrCloudSyncing) return;
                setIsQrCloudSyncing(true);
                try {
                  let latestTrial = StorageService.getTrialStatus();
                  if (latestTrial.isExpired && !latestTrial.subscribed && PlayBillingService.isAndroid()) {
                    await PlayBillingService.syncActiveSubscriptionSilently(true);
                    latestTrial = StorageService.getTrialStatus();
                  }
                  setTrialStatus(latestTrial);

                  if (latestTrial.isExpired && !latestTrial.subscribed) {
                    showToast('Your 7-day free trial has ended. Subscribe to Basic to use QR Cloud Sync.');
                    return;
                  }

                  const resolvedSyncEmail = ownerEmail || StorageService.getAuthenticatedEmail();
                  if (!resolvedSyncEmail) {
                    showToast('Please sign in with your account (Account icon at top) or add your business email to sync QR data to Cloud.');
                    return;
                  }

                  const freshPages = StorageService.getHostedQRPages();
                  setPages(freshPages);
                  const latestPage = freshPages.find((p) => p.id === activePage?.id) || activePage;

                  let pageRes: { success: boolean; message: string } = { success: true, message: '' };
                  if (qrCategory === 'websites') {
                    await QRHostingService.syncAllWebsitesPages(StorageService.getWebsitesQrItems(), business);
                  } else if (qrCategory === 'socials') {
                    await QRHostingService.syncAllSocialsPages(StorageService.getSocialsQrItems(), business);
                  } else if (qrCategory === 'events') {
                    await QRHostingService.syncAllEventsPages(StorageService.getEventsQrItems(), business);
                  } else if (qrCategory === 'rooms') {
                    await QRHostingService.syncAllRoomsPages(StorageService.getRoomsQrItems(), business);
                  } else if (qrCategory === 'customer-orders') {
                    pageRes = await QRHostingService.syncCustomerOrdersPage(business, latestPage);
                  } else if (qrCategory === 'stock') {
                    pageRes = await QRHostingService.syncStockCatalogPage(business, latestPage);
                  } else if (latestPage) {
                    pageRes = await CloudflareService.saveSingleQrPage(latestPage, resolvedSyncEmail, { immediate: true });
                  }

                  const syncRes = await CloudflareService.syncAllToCloudflare(undefined, { immediate: true });
                  if (pageRes.success || syncRes.success) {
                    showToast('QR Code data synced & saved to Cloud!');
                  } else {
                    showToast(pageRes.message || syncRes.message || 'Cloud sync failed. Please check your connection.');
                  }
                } catch (err: any) {
                  showToast(err?.message || 'Cloud sync failed. Please try again.');
                } finally {
                  setIsQrCloudSyncing(false);
                }
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition active:scale-95 disabled:opacity-60 cursor-pointer"
              title="Save and sync all QR code files, stand PDFs, photos, and items"
            >
              <Cloud className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${isQrCloudSyncing ? 'animate-pulse' : ''}`} />
              <span>{isQrCloudSyncing ? 'Syncing...' : t('cloud_sync', business?.language)}</span>
            </button>
          )}

          {qrCategory === 'business' && entitlements.canUseWebsite && (
            <>
              {isSaved && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saved!
                </span>
              )}

              <button
                onClick={() => {
                  if (activePage) {
                    CloudflareService.saveSingleQrPage(activePage, ownerEmail, { immediate: true }).catch(() => {});
                  }
                  onOpenCustomerView(activePage);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-xs hover:opacity-90 active:scale-95 transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{t('preview', business?.language)}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isSchoolMode && (
        <SchoolTermBar
          terms={schoolTerms}
          activeTerm={activeSchoolTerm}
          onSelectTerm={setActiveSchoolTerm}
          compact
        />
      )}

      {!trialStatus.subscribed && trialStatus.isGracePeriod && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <p className="font-bold">
                Grace Period: {trialStatus.remainingGraceDays} day{trialStatus.remainingGraceDays === 1 ? '' : 's'} remaining
              </p>
              <p className="text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                Subscribe before your grace period ends to keep your QR code pages and cloud photos active. If you do not subscribe, all QR code info and photos will be automatically deleted from the app and from cloud.
              </p>
            </div>
          </div>
          {onNavigateUpgrade && (
            <button
              type="button"
              onClick={onNavigateUpgrade}
              className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade</span>
            </button>
          )}
        </div>
      )}

      {!trialStatus.subscribed && trialStatus.isGracePeriodExpired && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
              <p className="font-bold">Trial Ended</p>
              <p className="text-rose-800/90 dark:text-rose-300/90 mt-0.5">
                Your trial ended. Please you are advised to upgrade to a Basic plan to continue hosting your QR codes info. Thank you.
              </p>
            </div>
          </div>
          {onNavigateUpgrade && (
            <button
              type="button"
              onClick={onNavigateUpgrade}
              className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Upgrade</span>
            </button>
          )}
        </div>
      )}

      {!isLoggedIn && (
        <div
          id="qr-login-required-warning"
          className="rounded-2xl border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/50 p-3.5 flex items-start justify-between gap-3 shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
              <p className="font-bold">Login Required Before Creating QR Codes</p>
              <p className="text-amber-900/90 dark:text-amber-200/90 mt-0.5">
                Please log in first before creating QR codes. QR codes, files, and images will not work if you create them before logging in. You can still use the Scan QR scanner anytime without logging in.
              </p>
            </div>
          </div>
          <button
            id="btn-qr-login-warning"
            type="button"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('brivu_open_auth_modal'));
            }}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Log In</span>
          </button>
        </div>
      )}

      {/* OVERVIEW SCREEN: When qrCategory is null, show Home-matched Quick Actions layout */}
      {qrCategory === null && (
        <div className="space-y-3 pt-1 animate-fadeIn">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-[17px] sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t('quick_actions', business?.language) || 'Quick actions'}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {t('select_option', business?.language) || 'Select an option below'}
            </span>
          </div>

          {/* TWO FEATURED PRIMARY CARDS MATCHING HOME RECEIPTS & INVENTORY */}
          <div className="grid grid-cols-2 gap-3">
            {/* 1. WEBSITE (MATCHING HOME RECEIPTS & INVOICES CARD) */}
            <button
              id="btn-main-qr-business"
              type="button"
              onClick={() => setQrCategory('business')}
              className="group relative flex flex-col justify-between p-4 rounded-2xl bg-[#0B2817] hover:bg-[#10341F] dark:bg-[#0D2E1B] dark:hover:bg-[#133C24] border border-[#174128] text-white active:scale-[0.985] transition-all text-left min-h-[126px] shadow-xs cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <CategoryPhotoIcon
                  kind="qr-host"
                  className="w-11 h-11 rounded-xl bg-white/10 border-white/15 group-hover:scale-105 transition-transform"
                  alt="Website"
                />
                {!entitlements.canUseWebsite && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[10px] font-black uppercase tracking-wide shrink-0">
                    <Lock className="w-2.5 h-2.5" />
                    Enterprise
                  </span>
                )}
              </div>

              <div className="mt-2.5">
                <div className="text-[15px] sm:text-base font-extrabold tracking-tight text-white leading-tight">
                  Website
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300/90 font-normal mt-1 leading-snug">
                  {business?.businessType
                    ? typeConfig.qrWebsiteDesc
                    : 'Create items or add photos & files to launch a live website via link or QR code'}
                </p>
              </div>
            </button>

            {/* 2. EVENTS (MATCHING HOME INVENTORY CARD) */}
            <button
              id="btn-main-qr-events"
              type="button"
              onClick={() => setQrCategory('events')}
              className="group relative flex flex-col justify-between p-4 rounded-2xl bg-[#E4F3E7] hover:bg-[#D7EDDC] dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 border border-[#CBE7D1] dark:border-emerald-800/70 active:scale-[0.985] transition-all text-left min-h-[126px] shadow-xs cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <CategoryPhotoIcon
                  kind="events"
                  className="w-14 h-11 rounded-xl border-[#BCE0C4] dark:border-emerald-700/70 group-hover:scale-105 transition-transform"
                  alt={t('host_events', business?.language)}
                />
                {!entitlements.canUseEvents && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-[10px] font-black uppercase tracking-wide shrink-0">
                    <Lock className="w-2.5 h-2.5" />
                    Growth+
                  </span>
                )}
              </div>

              <div className="mt-2.5">
                <div className="text-[15px] sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {t('host_events', business?.language)}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-emerald-100/80 font-normal mt-1 leading-snug">
                  {business?.businessType
                    ? typeConfig.qrEventsDesc
                    : t('host_events_desc', business?.language)}
                </p>
              </div>
            </button>
          </div>

          {/* SMALL COMPACT BUTTONS MATCHING HOME STOCK & SALES CARDS */}
          <div
            className={`grid gap-2.5 sm:gap-3 pt-0.5 ${
              typeConfig.showHotelMenu ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-2 sm:grid-cols-5'
            }`}
          >
            <button
              id="btn-main-qr-websites"
              type="button"
              onClick={() => setQrCategory('websites')}
              className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
            >
              <CategoryPhotoIcon
                kind="websites"
                className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                alt="Links / URL"
              />
              <span className="text-[12px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 text-center leading-tight truncate max-w-full px-0.5">
                Links / URL
              </span>
            </button>

            <button
              id="btn-main-qr-socials"
              type="button"
              onClick={() => setQrCategory('socials')}
              className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
            >
              <CategoryPhotoIcon
                kind="socials"
                className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                alt="Socials"
              />
              <span className="text-[12px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 text-center leading-tight truncate max-w-full px-0.5">
                {t('socials', business?.language) || 'Socials'}
              </span>
            </button>

            <button
              id="btn-main-qr-stock"
              type="button"
              onClick={() => setQrCategory('stock')}
              className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
            >
              <CategoryPhotoIcon
                kind="stock"
                className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                alt="Stock QR"
              />
              <span className="text-[12px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 text-center leading-tight truncate max-w-full px-0.5">
                Stock QR{stockCount > 0 ? ` (${stockCount})` : ''}
              </span>
            </button>

            {typeConfig.showHotelMenu && (
              <button
                id="btn-text-qr-rooms"
                type="button"
                onClick={() => setQrCategory('rooms')}
                className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
              >
                <CategoryPhotoIcon
                  kind="hotel-rooms"
                  className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                  alt="Rooms"
                />
                <span className="text-[12px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 text-center leading-tight truncate max-w-full px-0.5">
                  Rooms{roomsCount > 0 ? ` (${roomsCount})` : ''}
                </span>
              </button>
            )}

            <button
              id={typeConfig.showHotelMenu ? 'btn-text-qr-menu' : 'btn-text-qr-image'}
              type="button"
              onClick={() => setQrCategory('menu')}
              className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
            >
              <CategoryPhotoIcon
                kind={typeConfig.showHotelMenu ? 'menu-photos' : 'image-qr'}
                className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                alt={typeConfig.showHotelMenu ? 'Menu' : 'Menu / Images'}
              />
              <span className="text-[12px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 text-center leading-tight truncate max-w-full px-0.5">
                {typeConfig.showHotelMenu ? 'Menu' : 'Menu / Images'}
                {countMenuImagePhotos(activePage?.menuImages) > 0 ? ` (${countMenuImagePhotos(activePage?.menuImages)})` : ''}
              </span>
            </button>

            <button
              id="btn-text-qr-customer-orders-shortcut"
              type="button"
              onClick={() => setQrCategory('customer-orders')}
              className="relative group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
            >
              {!entitlements.canUseCustomerOrders && (
                <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300/70 text-amber-800 dark:text-amber-300 text-[9px] font-black uppercase">
                  <Lock className="w-2.5 h-2.5" />
                  Enterprise
                </span>
              )}
              <CategoryPhotoIcon
                kind="orders"
                className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                alt="Customer Orders"
              />
              <span className="text-[12px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 text-center leading-tight truncate max-w-full px-0.5">
                Customer Orders
              </span>
            </button>
          </div>

          {/* BOTTOM TEXT-ICON LINKS: WIFI, EMAIL & CONTACTS, LOCATION */}
          <div className="pt-2 px-1 flex items-center flex-wrap gap-5">
            <button
              id="btn-text-qr-wifi"
              type="button"
              onClick={() => setQrCategory('wifi')}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-200 hover:text-[#0E6A33] dark:hover:text-emerald-400 whitespace-nowrap shrink-0 cursor-pointer active:opacity-70 transition"
            >
              <Wifi className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
              <span>WiFi</span>
            </button>

            <button
              id="btn-text-qr-contacts"
              type="button"
              onClick={() => setQrCategory('contacts')}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 whitespace-nowrap shrink-0 cursor-pointer active:opacity-70 transition"
            >
              <Mail className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Email and contacts</span>
            </button>

            <button
              id="btn-text-qr-location"
              type="button"
              onClick={() => setQrCategory('location')}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 whitespace-nowrap shrink-0 cursor-pointer active:opacity-70 transition"
            >
              <MapPin className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>Location</span>
            </button>
          </div>

          {/* CATEGORY-SPECIFIC LIVE QR LINKS */}
          {(business.subdomain || ownerEmail) && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Live QR Page Links
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Copy a specific live page link instead of a generic customer link.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { key: 'biz', label: 'Business Website Page', url: QRHostingService.getCustomerBusinessHubUrl(business.name, ownerEmail) },
                  { key: 'events', label: 'Live Events Page', url: QRHostingService.getCustomerEventsHubUrl(business.name, ownerEmail) },
                  { key: 'orders', label: 'Customer Online Orders', url: QRHostingService.getCustomerOrdersUrl(business.name, ownerEmail) },
                  { key: 'stock', label: 'Stock Live Page', url: QRHostingService.getStockQrUrl(business.name, ownerEmail) },
                  { key: 'menu-images', label: 'Hotel Menu / Images QR', url: QRHostingService.getCustomerMenuImagesUrl(business.name, ownerEmail) },
                  ...(typeConfig.showHotelMenu || roomsCount > 0
                    ? [{ key: 'rooms', label: 'Rooms & Prices', url: QRHostingService.getCustomerRoomsHubUrl(business.name, ownerEmail) }]
                    : []),
                  { key: 'websites', label: 'Links/URLs Page', url: QRHostingService.getCustomerWebsitesHubUrl(business.name, ownerEmail) },
                  { key: 'socials', label: 'Socials Page', url: QRHostingService.getCustomerSocialsHubUrl(business.name, ownerEmail) },
                ].map((linkItem) => (
                  <div
                    key={linkItem.key}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                        {linkItem.label}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {linkItem.url}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={linkItem.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 transition"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopySpecificUrl(linkItem.key, linkItem.url)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedLiveLinkKey === linkItem.key ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* QUICK TEXT SECTIONS: MENU IMAGE | WIFI | EMAIL & CONTACTS | LOCATION */}
      {(qrCategory === 'menu' || qrCategory === 'wifi' || qrCategory === 'contacts' || qrCategory === 'location') && activePage && (
        <QrQuickSections
          mode={qrCategory}
          activePage={activePage}
          business={business}
          ownerEmail={ownerEmail}
          onUpdatePage={handleUpdateActivePage}
          showToast={showToast}
        />
      )}



      {/* WEBSITES / APPS QR SECTION */}
      {qrCategory === 'websites' && (
        <WebsitesAppsQrSection
          business={business}
          hostedPageId={activePageId || activePage?.id}
          showToast={showToast}
          onOpenCustomerView={(page) => onOpenCustomerView(page)}
        />
      )}

      {/* SOCIALS QR SECTION */}
      {qrCategory === 'socials' && (
        <SocialsQrSection
          business={business}
          hostedPageId={activePageId || activePage?.id}
          showToast={showToast}
          onOpenCustomerView={(page) => onOpenCustomerView(page)}
        />
      )}

      {/* EVENTS QR SECTION */}
      {qrCategory === 'events' && (
        <EventsQrSection
          business={business}
          hostedPageId={activePageId || activePage?.id}
          showToast={showToast}
          onOpenCustomerView={(page) => onOpenCustomerView(page)}
          onNavigateUpgrade={onNavigateUpgrade}
        />
      )}

      {/* ROOMS & PRICES QR SECTION */}
      {qrCategory === 'rooms' && (
        <RoomsQrSection
          business={business}
          hostedPageId={activePageId || activePage?.id}
          showToast={showToast}
          onOpenCustomerView={(page) => onOpenCustomerView(page)}
        />
      )}

      {/* STOCK QR STORE SECTION (AVAILABLE TO ALL BUSINESSES) */}
      {qrCategory === 'stock' && (
        <StockQrSection
          business={business}
          activePage={activePage}
          onUpdatePage={handleUpdateActivePage}
          showToast={showToast}
          onOpenCustomerView={(page) => onOpenCustomerView(page)}
          onOpenBusinessProfile={onOpenBusinessProfile}
        />
      )}

      {/* CUSTOMER ORDERS QR SECTION (ENTERPRISE ONLY) */}
      {qrCategory === 'customer-orders' && (
        !entitlements.canUseCustomerOrders ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-violet-200 dark:border-violet-800/70 shadow-sm text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-300 text-[10px] font-black uppercase tracking-wider">
                Enterprise Plan Exclusive
              </span>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Customer Orders QR Requires Enterprise
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Upgrade to Enterprise to generate and download your standalone Customer Orders QR code so guests can order menu items, book rooms, and request facilities &amp; services straight into Hotel Orders.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setQrCategory(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                Back to QR Tools
              </button>
              {onNavigateUpgrade && (
                <button
                  type="button"
                  onClick={onNavigateUpgrade}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black shadow-md shadow-violet-600/20 active:scale-95 transition cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>Upgrade to Enterprise</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <CustomerOrdersQrSection
            business={business}
            activePage={activePage}
            onUpdatePage={handleUpdateActivePage}
            showToast={showToast}
            onOpenCustomerView={onOpenCustomerView}
          />
        )
      )}

      {/* BUSINESS QR SECTIONS (ENTERPRISE ONLY WEBSITE BUILDER) */}
      {qrCategory === 'business' && (
        !entitlements.canUseWebsite ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-violet-200 dark:border-violet-800/70 shadow-sm text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-300 text-[10px] font-black uppercase tracking-wider">
                Enterprise Plan Exclusive
              </span>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Business Website Requires Enterprise
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Free, Basic, and Growth plans do not include the live Business Website builder. Upgrade to Enterprise to get your free business website, upload up to 30 website photos and 50 item photos, plus 30 GB automatic cloud storage, 50 menu/image photos, and 100 room photos.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setQrCategory(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                Back to QR Tools
              </button>
              {onNavigateUpgrade && (
                <button
                  type="button"
                  onClick={onNavigateUpgrade}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black shadow-md shadow-violet-600/20 active:scale-95 transition cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>Upgrade to Enterprise</span>
                </button>
              )}
            </div>
          </div>
        ) : (
        <>
      {/* Hero Banner Section */}
      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-5 sm:p-6 text-white shadow-md">
        {activePage.coverImage && (
          <img
            src={activePage.coverImage}
            alt=""
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none mix-blend-overlay"
          />
        )}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            {activePage.logo ? (
              <img
                src={activePage.logo}
                alt="Business Logo"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-contain bg-white/20 border-2 border-white/40 shadow-md shrink-0"
              />
            ) : null}
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center">
                  <QrCode className="w-4 h-4 text-white" />
                </div>
                <span className="text-[11px] font-bold tracking-wider uppercase text-emerald-200">
                  {t('host_qr_business_info', business?.language)}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">{activePage.title}</h1>
              <p className="text-xs sm:text-sm text-emerald-100/90 font-medium mt-1 leading-snug">
                {t('host_photos_menu_links', business?.language)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Screen Navigation Tabs: QR Code | Business Info | Items | Photos | Pages | Staff */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 sm:gap-1.5 bg-slate-200 dark:bg-slate-800/80 p-1 rounded-2xl">
        <button
          onClick={() => setActiveTab('qr')}
          className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
            activeTab === 'qr'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="truncate">{t('qr_stand', business?.language)}</span>
        </button>

        <button
          onClick={() => setActiveTab('info')}
          className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
            activeTab === 'info'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="truncate">{t('info', business?.language)}</span>
        </button>

        <button
          onClick={() => setActiveTab('menu')}
          className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
            activeTab === 'menu'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Utensils className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="truncate">{t('items', business?.language)} ({formatNumber(activePage.menuItems.length, business?.language)})</span>
        </button>

        <button
          onClick={() => setActiveTab('photos')}
          className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
            activeTab === 'photos'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Camera className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
          <span className="truncate">{t('photos', business?.language)} ({formatNumber(activePage.photos.length, business?.language)})</span>
        </button>

        <button
          onClick={() => setActiveTab('pages')}
          className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
            activeTab === 'pages'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="truncate">Pages ({formatNumber((activePage.customPages || []).length, business?.language)})</span>
        </button>

        <button
          onClick={() => setActiveTab('staff')}
          className={`py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
            activeTab === 'staff'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="truncate">Staff ({formatNumber((activePage.staffMembers || []).length, business?.language)})</span>
        </button>
      </div>

      {/* TAB 1: QR CODE & PRINTABLE TABLE STAND */}
      {activeTab === 'qr' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold mb-2">
              <QrCode className="w-3.5 h-3.5" />
              <span>Business Website QR</span>
            </div>
            <h2 className="text-base font-black text-slate-900 dark:text-slate-100 tracking-tight">
              Business Website QR Code
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('point_camera_sub', business?.language)}
            </p>

            {/* QR Code Name Input Field On Top of QR Code Box */}
            <div className="max-w-xs sm:max-w-sm mx-auto mt-4 mb-3 text-left">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1 flex items-center justify-between">
                <span>{t('qr_code_name', business?.language)}</span>
                {tableNumberForPrint && (
                  <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                    {t('included_on_downloads', business?.language) || 'Included on Downloads'}
                  </span>
                )}
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder={t('qr_name_placeholder', business?.language) || 'e.g. Main Office, Reception, Entrance, Display Poster'}
                  value={tableNumberForPrint}
                  onChange={(e) => setTableNumberForPrint(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                />
                {tableNumberForPrint && (
                  <button
                    type="button"
                    onClick={() => setTableNumberForPrint('')}
                    className="absolute right-2.5 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    title={t('close', business?.language) || 'Clear'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* QR Code Container with Custom Box & Border Colors */}
            <div
              className="inline-block p-4 sm:p-5 rounded-3xl shadow-xl transition-all duration-300 relative"
              style={{
                backgroundColor: activeBoxBgColor,
                borderColor: activeBoxBorderColor === 'transparent' ? 'transparent' : activeBoxBorderColor,
                borderWidth: activeBoxBorderColor === 'transparent' ? '0px' : '4px',
                borderStyle: 'solid',
              }}
            >
              {tableNumberForPrint && (
                <div className="mb-2.5 text-center">
                  <span className="inline-block px-3 py-1 rounded-full bg-slate-900/90 dark:bg-white/90 text-white dark:text-slate-900 text-xs font-black uppercase tracking-wider shadow-xs">
                    {tableNumberForPrint}
                  </span>
                </div>
              )}
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Hosted QR Code"
                  className="w-48 h-48 sm:w-56 sm:h-56 mx-auto object-contain transition-transform"
                  style={{
                    backgroundColor: activeLightColor,
                    borderRadius: '16px',
                    padding: '8px',
                  }}
                />
              ) : (
                <div className="w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center text-slate-400 text-xs">
                  {t('generating_qr', business?.language) || 'Generating QR Code...'}
                </div>
              )}
            </div>

            {/* Dedicated QR Code & Box Editor */}
            <div className="mt-3.5 flex items-center justify-center gap-2 flex-wrap">
              {canEditQr && (
                <button
                  type="button"
                  onClick={() => setIsEditingQrColors(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-xs font-bold transition active:scale-95 shadow-xs cursor-pointer"
                >
                  <Palette className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('qr_box_editor', business?.language) || 'QR Code & Box Editor'}</span>
                </button>
              )}
            </div>

            {/* Category-Specific Live QR Links */}
            <div className="mt-4 space-y-2 text-left max-w-md mx-auto">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 px-0.5">
                Copy Specific Live QR Link
              </div>
              <div className="space-y-1.5">
                {[
                  { key: 'tab-biz', label: 'Business Website Page', url: QRHostingService.getCustomerBusinessHubUrl(business.name, ownerEmail) },
                  { key: 'tab-events', label: 'Live Events Page', url: QRHostingService.getCustomerEventsHubUrl(business.name, ownerEmail) },
                  { key: 'tab-orders', label: 'Customer Online Orders', url: QRHostingService.getCustomerOrdersUrl(business.name, ownerEmail) },
                  { key: 'tab-stock', label: 'Stock Live Page', url: QRHostingService.getStockQrUrl(business.name, ownerEmail) },
                  { key: 'tab-menu-images', label: 'Hotel Menu / Images QR', url: QRHostingService.getCustomerMenuImagesUrl(business.name, ownerEmail) },
                ].map((linkItem) => (
                  <div
                    key={linkItem.key}
                    className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-slate-700 dark:text-slate-200 truncate">
                        {linkItem.label}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {linkItem.url}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={linkItem.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 flex items-center gap-1 transition"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopySpecificUrl(linkItem.key, linkItem.url)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 font-bold text-[11px] shrink-0 flex items-center gap-1 transition cursor-pointer"
                      >
                        {copiedLiveLinkKey === linkItem.key ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedLiveLinkKey === linkItem.key ? (t('copied_badge', business?.language) || 'Copied') : (t('copy', business?.language) || 'Copy')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons: Download PNG, Share, Customer Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-md mx-auto mt-4">
              <button
                onClick={handleDownloadPng}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-98"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('download_png', business?.language) || 'Download PNG'}</span>
              </button>

              <button
                onClick={() => handleShareLink(qrScope)}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-98"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{t('share_link', business?.language) || 'Share Link'}</span>
              </button>

              <button
                onClick={() => {
                  if (activePage) {
                    CloudflareService.saveSingleQrPage(activePage, ownerEmail, { immediate: true }).catch(() => {});
                  }
                  onOpenCustomerView(activePage, qrScope === 'all' ? undefined : (qrScope as any));
                }}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-98 shadow-sm shadow-emerald-600/20 sm:col-span-1 col-span-1"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{t('test_preview', business?.language) || 'Test Preview'}</span>
              </button>
            </div>
          </div>

          {/* Printable Table Stand / Wall Poster Generator Card */}
          <div className="bg-emerald-50/70 dark:bg-emerald-950/30 rounded-3xl p-5 border border-emerald-200 dark:border-emerald-800/80 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Printer className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  {t('print_poster_title', business?.language) || 'Print Table & Wall QR Code Poster (PDF)'}
                </h3>
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  {t('print_poster_desc', business?.language) || 'Download a high-resolution A4 poster with your business name & QR code.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase">
                  {t('qr_code_name', business?.language) || 'QR Code Name'}
                </label>
                <input
                  type="text"
                  placeholder={t('qr_name_placeholder', business?.language) || 'e.g. Main Office, Reception, Entrance, Display Poster'}
                  value={tableNumberForPrint}
                  onChange={(e) => setTableNumberForPrint(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex items-end">
                <button
                  onClick={handleDownloadTableStandPdf}
                  disabled={isGeneratingPdf}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-98 disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{isGeneratingPdf ? (t('generating_pdf', business?.language) || 'Generating PDF...') : (t('download_poster_pdf', business?.language) || 'Download Table & Wall Poster (PDF)')}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setFlyerPosterTarget({
                  qrValue: customerPageUrl,
                  qrDataUrl,
                  title: activePage.title || business.name || 'Business',
                  defaultLabel: tableNumberForPrint,
                })
              }
              disabled={!qrDataUrl}
              className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Upload Business Flyer & Place QR (A4 / A3 / Table Sizes)</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: BUSINESS INFORMATION */}
      {activeTab === 'info' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
          {/* Quick QR Generation Action Bar for Info Page */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                  {t('gen_info_qr_title', business?.language) || 'Generate Info & Contacts QR Code'}
                </h3>
                <p className="text-[11px] text-indigo-700 dark:text-indigo-400">
                  {t('gen_info_qr_desc', business?.language) || 'Create a QR code that opens directly to this Info & Contacts page'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleOpenQuickQr('about')}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm shadow-indigo-600/20 active:scale-95 transition shrink-0"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{t('gen_info_qr_btn', business?.language) || 'Generate Info QR Code'}</span>
            </button>
          </div>

          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            {t('business_venue_details', business?.language) || 'Business & Venue Details'}
          </h2>

          {!canEditQr && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>View-only mode: Editing business details is restricted for your account.</span>
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-400">
                {t('venue_title', business?.language) || 'Venue / Business Title'}
              </label>
              <input
                type="text"
                disabled={!canEditQr}
                value={activePage.title}
                onChange={(e) => handleUpdateActivePage({ title: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-sm disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-400">
                {t('tagline_slogan', business?.language) || 'Tagline / Slogan'}
              </label>
              <input
                type="text"
                disabled={!canEditQr}
                placeholder={t('tagline_placeholder', business?.language) || 'e.g. Fine Dining, Artisan Coffee & Luxury Comfort'}
                value={activePage.tagline || ''}
                onChange={(e) => handleUpdateActivePage({ tagline: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-400">
                {t('about_welcome_msg', business?.language) || 'About / Welcome Message'}
              </label>
              <textarea
                rows={3}
                disabled={!canEditQr}
                placeholder={t('about_placeholder', business?.language) || 'Describe your dishes, restaurant concept, or services...'}
                value={activePage.description || ''}
                onChange={(e) => handleUpdateActivePage({ description: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            {/* Announcement Banner */}
            <div>
              <label className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('promo_announcement_notice', business?.language) || 'Special Promo / Announcement Notice (Optional)'}</span>
              </label>
              <input
                type="text"
                disabled={!canEditQr}
                placeholder={t('promo_placeholder', business?.language) || 'e.g. 20% off all cocktails every Friday 5PM - 8PM!'}
                value={activePage.announcement || ''}
                onChange={(e) => handleUpdateActivePage({ announcement: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 focus:ring-2 focus:ring-amber-500 focus:outline-none text-amber-900 dark:text-amber-200 disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <PhoneInputField
                id="input-qr-phone"
                label={t('phone_number', business?.language) || 'Phone Number'}
                value={activePage.phone || ''}
                onChange={(val) => handleUpdateActivePage({ phone: val })}
                placeholder="700 123 456"
                disabled={!canEditQr}
              />

              <PhoneInputField
                id="input-qr-whatsapp"
                label={t('whatsapp_number', business?.language) || 'WhatsApp Number'}
                icon={MessageCircle}
                value={activePage.whatsapp || ''}
                onChange={(val) => handleUpdateActivePage({ whatsapp: val })}
                placeholder="700 123 456"
                disabled={!canEditQr}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">
                  {t('physical_address', business?.language) || 'Physical Address / Location'}
                </label>
                <input
                  type="text"
                  disabled={!canEditQr}
                  placeholder="Plot 22 Kampala Road, Kampala"
                  value={activePage.address || ''}
                  onChange={(e) => handleUpdateActivePage({ address: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">
                  {t('opening_hours', business?.language) || 'Opening Hours'}
                </label>
                <input
                  type="text"
                  disabled={!canEditQr}
                  placeholder="Mon - Sun: 7:00 AM - 11:30 PM"
                  value={activePage.openingHours || ''}
                  onChange={(e) => handleUpdateActivePage({ openingHours: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* Guest Wi-Fi details */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h4 className="font-bold text-slate-800 dark:text-slate-200">
                  {t('wifi_details', business?.language) || 'Guest Wi-Fi Details'}
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">
                    {t('wifi_ssid', business?.language) || 'Wi-Fi Name (SSID)'}
                  </label>
                  <input
                    type="text"
                    disabled={!canEditQr}
                    placeholder="Guest_WiFi"
                    value={activePage.wifiName || ''}
                    onChange={(e) => handleUpdateActivePage({ wifiName: e.target.value })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400">
                    {t('wifi_pass', business?.language) || 'Wi-Fi Password'}
                  </label>
                  <input
                    type="text"
                    disabled={!canEditQr}
                    placeholder="Password123"
                    value={activePage.wifiPassword || ''}
                    onChange={(e) => handleUpdateActivePage({ wifiPassword: e.target.value })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            {/* Customer Self-Ordering (Briivu Orders) Toggle */}
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  Allow Customer Self-Ordering (Briivu Orders)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Enables your dedicated Customer Orders QR link so guests can order menu items, book rooms &amp; request services live.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!canEditQr}
                checked={activePage.allowCustomerOrdering !== false}
                onChange={(e) => handleUpdateActivePage({ allowCustomerOrdering: e.target.checked })}
                className="w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
              />
            </div>

            {/* WhatsApp Ordering Toggle */}
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800">
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  {t('allow_whatsapp_orders', business?.language) || 'Allow WhatsApp Orders for Items'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('whatsapp_orders_desc', business?.language) || 'Customers can tap items, add table number, and send order straight to your WhatsApp'}
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!canEditQr}
                checked={activePage.allowWhatsAppOrdering !== false}
                onChange={(e) => handleUpdateActivePage({ allowWhatsAppOrdering: e.target.checked })}
                className="w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
              />
            </div>

            {/* Branding Logos & Banners */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    {t('visual_branding', business?.language) || 'Visual Branding (Logo & Cover Banner)'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('branding_desc', business?.language) || 'Uploaded branding appears on customer QR screens and PDF table stands'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Business Logo Box */}
                <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t('business_logo_label', business?.language) || 'Business Logo'}</span>
                    </span>
                    {activePage.logo && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        {t('uploaded', business?.language) || 'Uploaded'}
                      </span>
                    )}
                  </div>

                  {activePage.logo ? (
                    <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                        <img
                          src={activePage.logo}
                          alt="Uploaded Logo"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {t('current_logo', business?.language) || 'Current Logo'}
                        </p>
                        <div className="flex items-center gap-2">
                          {canEditQr && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!requireLoggedInForBusinessQr()) return;
                                logoInputRef.current?.click();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition active:scale-95"
                            >
                              {t('change', business?.language) || 'Change'}
                            </button>
                          )}
                          {canDeleteQr && (
                            <button
                              type="button"
                              onClick={handleRemoveLogo}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-bold flex items-center gap-1 transition active:scale-95"
                              title={t('delete', business?.language) || 'Delete logo'}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{t('delete', business?.language) || 'Delete'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : canUploadQr ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (!requireLoggedInForBusinessQr()) return;
                        logoInputRef.current?.click();
                      }}
                      className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/10 text-center transition flex flex-col items-center justify-center gap-1.5"
                    >
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
                        <Upload className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-xs text-slate-700 dark:text-slate-300">{t('upload_business_logo', business?.language) || 'Upload Business Logo'}</span>
                      <span className="text-[10px] text-slate-400">PNG, JPG or WEBP</span>
                    </button>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-[11px] text-slate-400">
                      No logo uploaded
                    </div>
                  )}
                </div>

                {/* Cover Banner Box */}
                <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-teal-600" />
                      <span>{t('cover_banner', business?.language) || 'Cover Banner'}</span>
                    </span>
                    {activePage.coverImage && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        {t('uploaded', business?.language) || 'Uploaded'}
                      </span>
                    )}
                  </div>

                  {activePage.coverImage ? (
                    <div className="space-y-2 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="w-full h-20 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 relative">
                        <img
                          src={activePage.coverImage}
                          alt="Cover Banner"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {t('header_backdrop', business?.language) || 'Header Backdrop'}
                        </span>
                        <div className="flex items-center gap-2">
                          {canEditQr && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!requireLoggedInForBusinessQr()) return;
                                coverInputRef.current?.click();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition active:scale-95"
                            >
                              {t('change', business?.language) || 'Change'}
                            </button>
                          )}
                          {canDeleteQr && (
                            <button
                              type="button"
                              onClick={handleRemoveCoverImage}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 text-[11px] font-bold flex items-center gap-1 transition active:scale-95"
                              title={t('delete', business?.language) || 'Delete cover banner'}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{t('delete', business?.language) || 'Delete'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : canUploadQr ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (!requireLoggedInForBusinessQr()) return;
                        coverInputRef.current?.click();
                      }}
                      className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/10 text-center transition flex flex-col items-center justify-center gap-1.5"
                    >
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
                        <Upload className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-xs text-slate-700 dark:text-slate-300">{t('upload_cover_banner', business?.language) || 'Upload Cover Banner'}</span>
                      <span className="text-[10px] text-slate-400">Wide banner landscape image</span>
                    </button>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-[11px] text-slate-400">
                      No cover banner uploaded
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Social Channels & Online Links Section */}
            <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      {t('social_channels_links', business?.language) || 'Social Channels & Links'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('social_channels_desc', business?.language) || 'Added socials appear at the bottom of your hosted Business QR page'}
                    </p>
                  </div>
                </div>

                {canUploadQr && (
                  <button
                    type="button"
                    onClick={handleOpenAddSocial}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('add_social', business?.language) || 'Add Social'}</span>
                  </button>
                )}
              </div>

              {activePage.customSocialLinks && activePage.customSocialLinks.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {activePage.customSocialLinks.map((soc) => (
                    <div
                      key={soc.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">
                          {soc.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                          {soc.url}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {canEditQr && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditSocial(soc)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                            title="Edit social link"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDeleteQr && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSocial(soc.id)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 transition"
                            title="Remove social link"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3.5 text-center rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                  {t('no_socials_added', business?.language) || 'No social channels added yet. Tap + Add Social to add where customers can find and follow you (Instagram, TikTok, WhatsApp, Facebook, Website, etc.).'}
                </div>
              )}
            </div>

            </div>
        </div>
      )}

      {/* TAB 3: HOTEL / RESTAURANT ITEMS */}
      {activeTab === 'menu' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  {t('digital_items_title', business?.language) || 'Digital Items'}
                </h2>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  {formatNumber(activePage.menuItems.length, business?.language)}/{formatNumber(MAX_ITEMS, business?.language)} Max
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {formatNumber(activePage.menuItems.length, business?.language)} / {formatNumber(MAX_ITEMS, business?.language)} {t('items', business?.language) || 'items'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleOpenQuickQr('menu')}
                className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 font-bold text-xs flex items-center gap-1.5 shadow-xs transition active:scale-95"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{t('generate_items_qr', business?.language) || 'Generate Items QR'}</span>
              </button>

              {canUploadQr && (
                <button
                  type="button"
                  onClick={() => handleOpenItemModal()}
                  disabled={activePage.menuItems.length >= MAX_ITEMS}
                  className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition ${
                    activePage.menuItems.length >= MAX_ITEMS
                      ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {activePage.menuItems.length >= MAX_ITEMS
                      ? `Limit Reached (${MAX_ITEMS}/${MAX_ITEMS})`
                      : (t('add_new_item', business?.language) || 'Add Item')}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Category Bar & Filter Chips */}
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Categories</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 font-bold">
                  {userCategories.length}
                </span>
              </div>

              {canUploadQr && (
                <button
                  type="button"
                  onClick={handleOpenCategoryModal}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>+ Add Category</span>
                </button>
              )}
            </div>

            {categoryFeedback && (
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 animate-fadeIn flex items-center gap-1">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{categoryFeedback}</span>
              </p>
            )}

            {/* Category Badges & Filter Bar */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedCategoryFilter('All')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  selectedCategoryFilter === 'All'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>All Items</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                    selectedCategoryFilter === 'All'
                      ? 'bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {activePage.menuItems.length}
                </span>
              </button>

              {userCategories.map((cat) => {
                const itemCount = activePage.menuItems.filter((i) => (i.category || 'General').toLowerCase() === cat.toLowerCase()).length;
                const isSelected = selectedCategoryFilter.toLowerCase() === cat.toLowerCase();
                return (
                  <div
                    key={cat}
                    className={`inline-flex items-center gap-1.5 pl-3 ${canDeleteQr ? 'pr-1.5' : 'pr-3'} py-1.5 rounded-xl text-xs font-bold transition ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryFilter(cat)}
                      className="flex items-center gap-1.5"
                    >
                      <span>{cat}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {itemCount}
                      </span>
                    </button>

                    {canDeleteQr && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCategory(cat);
                        }}
                        className={`p-1 rounded-lg hover:bg-rose-500 hover:text-white transition ${
                          isSelected ? 'text-white/80 hover:bg-white/20' : 'text-slate-400 hover:text-rose-500'
                        }`}
                        title={`Remove category "${cat}"`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Items List */}
          {activePage.menuItems.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200 dark:border-slate-800">
              <Utensils className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No items yet</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Add items, products, dishes or services with prices and photos.
              </p>
              {canUploadQr && (
                <button
                  onClick={() => handleOpenItemModal()}
                  className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  + Add First Item
                </button>
              )}
            </div>
          ) : filteredMenuItems.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200 dark:border-slate-800">
              <Utensils className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No items in "{selectedCategoryFilter}"</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Add your first item under the "{selectedCategoryFilter}" category.
              </p>
              {canUploadQr && (
                <button
                  onClick={() => handleOpenItemModal()}
                  disabled={activePage.menuItems.length >= MAX_ITEMS}
                  className={`mt-4 px-4 py-2 rounded-xl text-xs font-bold ${
                    activePage.menuItems.length >= MAX_ITEMS
                      ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  {activePage.menuItems.length >= MAX_ITEMS
                    ? `Limit Reached (${MAX_ITEMS}/${MAX_ITEMS})`
                    : `+ Add Item in ${selectedCategoryFilter}`}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredMenuItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.photoUrl ? (
                      <img
                        src={item.photoUrl}
                        alt={item.name}
                        className="w-12 h-12 rounded-xl object-contain shrink-0 bg-slate-100 dark:bg-slate-800"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                        <Utensils className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                          {item.name}
                        </h4>
                        <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {item.category}
                        </span>
                        {item.size && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                            Size: {item.size}
                          </span>
                        )}
                      </div>
                      {item.hasPromo ? (
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          {item.promoPrice ? (
                            <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                              {activePage.currency} {item.promoPrice.toLocaleString()}
                            </span>
                          ) : null}
                          <span
                            className={`text-xs ${
                              item.promoPrice
                                ? 'line-through text-slate-400'
                                : 'font-extrabold text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {activePage.currency} {item.price.toLocaleString()}
                          </span>
                          <span className="px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[9px] font-extrabold flex items-center gap-0.5">
                            <BadgePercent className="w-2.5 h-2.5" />
                            <span>Promo{item.promoEndDate ? ` to ${item.promoEndDate}` : ' Active'}</span>
                          </span>
                          {item.promoDescription && (
                            <p className="w-full text-[10px] text-amber-600 dark:text-amber-400 font-medium italic truncate">
                              "{item.promoDescription}"
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          {activePage.currency} {item.price.toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenItemQrModal(item)}
                      className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 flex items-center justify-center transition border border-emerald-200 dark:border-emerald-800/60"
                      title={`Generate QR Code for ${item.name}`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>

                    {canEditQr && (
                      <button
                        onClick={() => handleToggleItemAvailability(item.id)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                          item.isAvailable !== false
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-500 dark:bg-slate-800'
                        }`}
                      >
                        {item.isAvailable !== false ? 'In Stock' : 'Sold Out'}
                      </button>
                    )}

                    {canEditQr && (
                      <button
                        onClick={() => handleOpenItemModal(item)}
                        className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900 flex items-center justify-center"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {canDeleteQr && (
                      <button
                        onClick={() => handleDeleteMenuItem(item.id)}
                        className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center hover:bg-rose-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BUSINESS PHOTOS & GALLERY */}
      {activeTab === 'photos' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  {t('photo_gallery_title', business?.language) || 'Business Photos'}
                </h2>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  {formatNumber(activePage.photos.length, business?.language)}/{formatNumber(MAX_PHOTOS, business?.language)} Max
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {formatNumber(activePage.photos.length, business?.language)} / {formatNumber(MAX_PHOTOS, business?.language)} {t('photos', business?.language) || 'photos'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenQuickQr('photos')}
                className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60 font-bold text-xs flex items-center gap-1.5 shadow-xs transition active:scale-95"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{t('generate_photos_qr', business?.language) || 'Generate Photos QR'}</span>
              </button>

              {canUploadQr && (
                <button
                  onClick={handlePhotoUploadClick}
                  disabled={activePage.photos.length >= MAX_PHOTOS}
                  className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition ${
                    activePage.photos.length >= MAX_PHOTOS
                      ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <span>{activePage.photos.length >= MAX_PHOTOS ? `Limit Reached (${MAX_PHOTOS}/${MAX_PHOTOS})` : (t('upload_photo_btn', business?.language) || 'Upload Photo')}</span>
                </button>
              )}
            </div>
          </div>

          {activePage.photos.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200 dark:border-slate-800">
              <Camera className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No photos uploaded yet</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Customers love seeing real photos of your venue, products, and services (Max {formatNumber(MAX_PHOTOS, business?.language)} photos).
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {canUploadQr && (
                  <button
                    onClick={handlePhotoUploadClick}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs active:scale-95 transition"
                  >
                    + Upload Business Photos
                  </button>
                )}
                {ownerEmail && (
                  <button
                    type="button"
                    onClick={() => handleRecoverCloudPhotos(true, false)}
                    disabled={isRecoveringCloudPhotos}
                    className="px-4 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-xs font-bold shadow-xs active:scale-95 transition flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRecoveringCloudPhotos ? 'animate-spin' : ''}`} />
                    <span>{isRecoveringCloudPhotos ? 'Restoring...' : 'Restore from Cloud'}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {activePage.photos.map((photo) => (
                <div
                  key={photo.id}
                  onClick={() => { if (canEditQr) handleEditPhoto(photo); }}
                  className={`relative group aspect-4/3 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 shadow-2xs transition ${canEditQr ? 'cursor-pointer hover:border-emerald-500/70 hover:shadow-md' : ''}`}
                  title={canEditQr ? 'Click to edit photo title, category & badge' : undefined}
                >
                  <img
                    src={photo.url}
                    alt={photo.title || 'Photo'}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />

                  {/* Top Bar: Badge & Action Buttons */}
                  <div className="absolute inset-x-0 top-0 p-2 flex items-start justify-between gap-1 z-10">
                    <div>
                      {photo.badge ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-bold shadow-xs backdrop-blur-xs flex items-center gap-0.5">
                          <Tag className="w-2.5 h-2.5" />
                          <span>{photo.badge}</span>
                        </span>
                      ) : canEditQr ? (
                        <span className="opacity-0 group-hover:opacity-100 transition px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-semibold backdrop-blur-xs">
                          Edit
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPhotoQrModal(photo);
                        }}
                        className="w-7 h-7 rounded-full bg-emerald-600/90 hover:bg-emerald-600 text-white flex items-center justify-center transition shadow-md backdrop-blur-xs"
                        title="Generate QR Code for this photo"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                      {canEditQr && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditPhoto(photo);
                          }}
                          className="w-7 h-7 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center transition shadow-md backdrop-blur-xs"
                          title="Edit title, category & badge"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDeleteQr && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePhoto(photo.id);
                          }}
                          className="w-7 h-7 rounded-full bg-red-600/80 hover:bg-red-600 text-white flex items-center justify-center transition shadow-md backdrop-blur-xs"
                          title="Delete photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bottom Bar: Title & Category */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2.5 flex flex-col justify-end">
                    <p className="text-xs font-bold text-white truncate drop-shadow-xs">
                      {photo.title || 'Business Photo'}
                    </p>
                    {photo.category && (
                      <p className="text-[10px] font-semibold text-emerald-300 truncate mt-0.5">
                        {photo.category}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4B: CUSTOM PAGES */}
      {activeTab === 'pages' && (
        <BusinessPagesAndStaffEditor
          mode="pages"
          activePage={activePage}
          canUpload={canUploadQr}
          canEdit={canEditQr}
          canDelete={canDeleteQr}
          requireLoggedIn={requireLoggedInForBusinessQr}
          onUpdatePage={handleUpdateActivePage}
          showToast={showToast}
        />
      )}

      {/* TAB 4C: OUR STAFF */}
      {activeTab === 'staff' && (
        <BusinessPagesAndStaffEditor
          mode="staff"
          activePage={activePage}
          canUpload={canUploadQr}
          canEdit={canEditQr}
          canDelete={canDeleteQr}
          requireLoggedIn={requireLoggedInForBusinessQr}
          onUpdatePage={handleUpdateActivePage}
          showToast={showToast}
        />
      )}

      {/* TAB 5: BUSINESS SOCIALS & CUSTOM LINKS */}
      {activeTab === 'socials' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  Business Channels
                </span>
                <span className="text-xs font-bold text-slate-400">
                  {(activePage.customSocialLinks || []).length} Connected
                </span>
              </div>
              <h2 className="text-base font-black text-slate-900 dark:text-slate-100">
                Business Socials & Links
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add your social channels (Instagram, TikTok, WhatsApp, Facebook, Website). All added socials appear at the bottom of your hosted Business QR page on Cloud.
              </p>
            </div>

            {canUploadQr && (
              <button
                type="button"
                onClick={handleOpenAddSocial}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 active:scale-95 transition shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Social</span>
              </button>
            )}
          </div>

          {/* Social Links List */}
          {activePage.customSocialLinks && activePage.customSocialLinks.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activePage.customSocialLinks.map((soc) => (
                <div
                  key={soc.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between gap-3 hover:border-emerald-300 dark:hover:border-emerald-700 transition"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-900/40 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
                      <Share2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                        {soc.name}
                      </h4>
                      <a
                        href={soc.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline truncate block font-mono mt-0.5"
                      >
                        {soc.url}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={soc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 transition"
                      title="Open link"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    {canEditQr && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditSocial(soc)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 transition"
                        title="Edit social"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {canDeleteQr && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSocial(soc.id)}
                        className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 transition"
                        title="Delete social"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <Share2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  No Business Socials Added
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  Connect your business social profiles so customers scanning your Business QR code can easily follow and message you on Instagram, TikTok, WhatsApp, Facebook, or your website.
                </p>
              </div>
              {canUploadQr && (
                <button
                  type="button"
                  onClick={handleOpenAddSocial}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 active:scale-95 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Social</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT BUSINESS SOCIAL LINK (ONLY SOCIAL NAME & LINK) */}
      {showSocialModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[88dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-white my-auto">
            {/* Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {editingSocial ? 'Edit Social Link' : 'Add Social Link'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Displayed on your hosted Business QR page
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSocialModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body - ONLY Social Name and Link */}
            <div className="p-4 space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Social Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Instagram, TikTok, WhatsApp, Facebook, Website"
                  value={socialName}
                  onChange={(e) => setSocialName(e.target.value)}
                  className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-900 dark:text-slate-100 text-sm"
                  autoFocus
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Link / URL *</label>
                <input
                  type="text"
                  placeholder="https://instagram.com/yourbusiness or link URL"
                  value={socialUrl}
                  onChange={(e) => setSocialUrl(e.target.value)}
                  className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-900 dark:text-slate-100 font-mono text-xs"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={() => setShowSocialModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSocial}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 active:scale-95 transition flex items-center gap-1.5"
              >
                <span>{editingSocial ? 'Save Changes' : 'Add Social'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: ADD / EDIT ITEM */}
      {showAddItemModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[88dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden min-h-0 my-auto">
            {/* Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {editingItem ? 'Edit Item' : 'Add New Item'}
              </h3>
              <button
                onClick={() => setShowAddItemModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-600"
              >
                Cancel
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1 text-xs">
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">Item Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Char-Grilled T-Bone Steak"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-600 dark:text-slate-400">Category *</label>
                    {canUploadQr && (
                      <button
                        type="button"
                        onClick={handleOpenCategoryModal}
                        className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" />
                        <span>New</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="e.g. Room Service, Dining, Drinks, Spa"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-900 dark:text-slate-100 text-xs sm:text-sm"
                  />
                  {userCategories.length > 0 && (
                    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-slate-400 font-medium mr-1">Quick Select:</span>
                      {userCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setItemCategory(cat)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                            itemCategory.toLowerCase() === cat.toLowerCase()
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-400">Price ({activeCurrency}) *</label>
                  <input
                    type="number"
                    placeholder="35000"
                    value={itemPrice}
                    onChange={(e) => handlePriceChange(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">Size / Variant (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Medium, Large, 500ml, Size 42"
                  value={itemSize}
                  onChange={(e) => setItemSize(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">Description & Ingredients</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Served with pepper sauce, grilled vegetables and fries..."
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Photo */}
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">Item Photo</label>
                <div className="flex items-center gap-3 mt-1">
                  {itemPhotoUrl ? (
                    <img
                      src={itemPhotoUrl}
                      alt="Preview"
                      className="w-14 h-14 rounded-xl object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                  {(itemPhotoUrl ? canEditQr : canUploadQr) && (
                    <button
                      type="button"
                      onClick={() => itemPhotoInputRef.current?.click()}
                      disabled={isUploadingToCloudflare}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-bold text-xs disabled:opacity-50"
                    >
                      {isUploadingToCloudflare ? (
                        <span className="flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 dark:text-sky-400" />
                          <span>Uploading...</span>
                        </span>
                      ) : itemPhotoUrl ? (
                        'Replace Photo'
                      ) : (
                        'Upload Photo'
                      )}
                    </button>
                  )}
                  {itemPhotoUrl && !isUploadingToCloudflare && canDeleteQr && (
                    <button
                      type="button"
                      onClick={() => setPendingAssetDelete({ type: 'item_photo' })}
                      className="text-xs text-red-500 font-semibold hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {/* Badges & Tags */}
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">Badges & Tags (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Best Seller, Popular, Chef Special, Organic, VIP"
                  value={itemTagsInput}
                  onChange={(e) => setItemTagsInput(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-900 dark:text-slate-100 text-xs"
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  Ex: Best Seller, Popular, Chef Special (separate with commas for multiple)
                </p>
              </div>

              {/* Promo Toggle & Scheduled Dates */}
              <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                        itemHasPromo
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                      }`}
                    >
                      <BadgePercent className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Promotion & Discount
                        </h4>
                        {itemHasPromo ? (
                          <span className="px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 text-[9px] font-extrabold uppercase">
                            Tuned ON
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.2 rounded-md bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400 text-[9px] font-bold uppercase">
                            OFF
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Turn on promo to schedule promotional start & end dates
                      </p>
                    </div>
                  </div>

                  {/* Promo Tune ON/OFF Button */}
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !itemHasPromo;
                      setItemHasPromo(nextVal);
                      if (nextVal && !itemPromoStartDate) {
                        setItemPromoStartDate(new Date().toISOString().split('T')[0]);
                      }
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      itemHasPromo ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    role="switch"
                    aria-checked={itemHasPromo}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        itemHasPromo ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Promo Fields (Visible when tuned ON) */}
                {itemHasPromo && (
                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 space-y-3">
                    {/* Dual Percentage and Amount Inputs (Promo Price on Top) */}
                    <div className="space-y-2.5">
                      {/* Promo / Discounted Price Amount (ON TOP) */}
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 text-xs flex items-center justify-between">
                          <span>Promo Price ({activePage.currency}) *</span>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Amount</span>
                        </label>
                        <input
                          type="number"
                          placeholder={
                            itemPrice
                              ? `e.g. ${(Math.round((parseFloat(itemPrice) * 0.8) / 100) * 100).toString()}`
                              : 'e.g. 25000'
                          }
                          value={itemPromoPrice}
                          onChange={(e) => handlePromoPriceChange(e.target.value)}
                          className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:outline-none text-xs sm:text-sm"
                        />
                      </div>

                      {/* Discount Percentage (BELOW PROMO PRICE) */}
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 text-xs flex items-center justify-between">
                          <span>Discount % <span className="font-normal text-slate-400 dark:text-slate-500 text-[10px]">(Optional)</span></span>
                          <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">Percentage</span>
                        </label>
                        <div className="relative mt-1">
                          <input
                            type="number"
                            min="1"
                            max="99"
                            placeholder="e.g. 20"
                            value={itemPromoPercent}
                            onChange={(e) => handlePromoPercentChange(e.target.value)}
                            className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:outline-none text-xs sm:text-sm"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 font-black text-xs text-amber-600 dark:text-amber-400 pointer-events-none">
                            %
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Savings Summary Banner */}
                    {parseFloat(itemPrice) > 0 && parseFloat(itemPromoPrice) > 0 && (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between text-xs gap-2">
                        <span className="text-amber-900 dark:text-amber-200 font-medium text-[11px] leading-tight">
                          Customer pays <strong className="font-bold">{activePage.currency} {parseFloat(itemPromoPrice).toLocaleString()}</strong> (Saves {activePage.currency} {Math.max(0, parseFloat(itemPrice) - parseFloat(itemPromoPrice)).toLocaleString()})
                        </span>
                        {parseFloat(itemPrice) > parseFloat(itemPromoPrice) && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-black text-[10px] shrink-0">
                            {Math.round(((parseFloat(itemPrice) - parseFloat(itemPromoPrice)) / parseFloat(itemPrice)) * 100)}% OFF
                          </span>
                        )}
                      </div>
                    )}

                    {/* Discount Description */}
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 text-xs">
                        Discount Description
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 20% off weekend special, happy hour discount..."
                        value={itemPromoDescription}
                        onChange={(e) => setItemPromoDescription(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                        Brief details explaining this discount or promotional offer
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-amber-500" />
                          <span>Start Date *</span>
                        </label>
                        <input
                          type="date"
                          value={itemPromoStartDate}
                          onChange={(e) => setItemPromoStartDate(e.target.value)}
                          className="w-full mt-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-amber-500" />
                          <span>End Date *</span>
                        </label>
                        <input
                          type="date"
                          value={itemPromoEndDate}
                          onChange={(e) => setItemPromoEndDate(e.target.value)}
                          className="w-full mt-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowAddItemModal(false)}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveMenuItem}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs"
              >
                Save Item
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: ADD / MANAGE CATEGORY */}
      {showCategoryModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[88dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden min-h-0 my-auto">
            {/* Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Add Category
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Create a new category for your digital items & services
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-3.5 text-xs overflow-y-auto flex-1">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  Category Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. VIP Suites, Cocktails, Breakfast, Spa Services..."
                  value={categoryModalInput}
                  onChange={(e) => {
                    setCategoryModalInput(e.target.value);
                    if (categoryModalError) setCategoryModalError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveCategoryModal();
                    }
                  }}
                  className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-900 dark:text-slate-100 text-sm"
                  autoFocus
                />
                {categoryModalError && (
                  <p className="text-rose-500 font-semibold text-[11px] mt-1.5 flex items-center gap-1">
                    <span>{categoryModalError}</span>
                  </p>
                )}
              </div>

              {/* Existing Categories */}
              {userCategories.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Existing Categories ({userCategories.length}):
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap mt-1.5 max-h-28 overflow-y-auto">
                    {userCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700"
                      >
                        {cat}
                        {canDeleteQr && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat)}
                            className="text-slate-400 hover:text-rose-500 p-0.5 transition"
                            title={`Delete "${cat}"`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 font-bold text-xs transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCategoryModal}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Category</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: ADD / EDIT BUSINESS PHOTO (TITLE, CATEGORY, BADGE, DETAILS) */}
      {showPhotoModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[88dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden min-h-0 my-auto">
            {/* Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-slate-900 z-10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {editingPhoto ? 'Edit Photo Details' : 'Add Photo Details'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Add title text, category, and badges to display
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPhotoModal(false);
                  setEditingPhoto(null);
                }}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-4 flex-1 text-xs">
              {/* Photo Preview & Change Option */}
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1.5">
                  Photo Preview
                </label>
                    {photoUrl ? (
                  <div className="relative aspect-16/9 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-inner group">
                    <img
                      src={photoUrl}
                      alt={photoTitle || 'Preview'}
                      className="w-full h-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                    {(editingPhoto ? canEditQr : canUploadQr) && (
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-xl bg-white text-slate-900 font-bold text-xs shadow-md flex items-center gap-1.5"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Change Photo</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : canUploadQr ? (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="w-full aspect-16/9 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-2 hover:border-emerald-500 transition text-slate-500"
                  >
                    <Camera className="w-8 h-8 text-slate-400" />
                    <span className="font-bold text-xs">Click to select photo</span>
                  </button>
                ) : null}
                {photoUrl && (editingPhoto ? canEditQr : canUploadQr) && (
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <Camera className="w-3 h-3" />
                      <span>Choose a different photo</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Photo Title */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Photo Title / Headline Text (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Enter title or leave blank..."
                  value={photoTitle}
                  onChange={(e) => setPhotoTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  autoFocus
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  This headline is shown directly over the photo on the customer view.
                </p>
              </div>

              {/* Category */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Category (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Products, Interior, Outdoor, Dishes..."
                  value={photoCategory}
                  onChange={(e) => setPhotoCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Badge / Tag */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Badge / Highlight Tag (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Featured, Special, Popular..."
                  value={photoBadge}
                  onChange={(e) => setPhotoBadge(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Description / Caption */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Description / Caption (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Brief details shown when customers tap on the photo..."
                  value={photoDescription}
                  onChange={(e) => setPhotoDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none text-xs resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowPhotoModal(false);
                  setEditingPhoto(null);
                }}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 font-bold text-xs hover:bg-slate-200/50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePhotoModal}
                disabled={!photoUrl}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition"
              >
                {editingPhoto ? 'Save Changes' : 'Save Photo'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 3: QUICK PAGE-SPECIFIC QR CODE GENERATOR MODAL */}
      {showQuickQrModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md max-h-[88dvh] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden min-h-0 my-auto">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">
                    Generate Specific Page QR Code
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activePage.title}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowQuickQrModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {/* Target Page Pill Switcher */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                  Select Page Destination:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {SCOPE_OPTIONS.map((scope) => {
                    const IconComponent = scope.icon;
                    const isSelected = quickQrScope === scope.id;
                    return (
                      <button
                        key={scope.id}
                        type="button"
                        onClick={() => {
                          setQuickQrScope(scope.id);
                          setQuickQrCopied(false);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 font-bold'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                          }`}
                        >
                          <IconComponent className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-xs truncate">{scope.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* QR Code Name Input Field On Top of QR Code Box */}
              <div className="text-left mb-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1 flex items-center justify-between">
                  <span>QR Code Name</span>
                  {quickQrTableNumber && (
                    <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      Included on Downloads
                    </span>
                  )}
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder="e.g. Main Office, Reception, Entrance, Display Poster"
                    value={quickQrTableNumber}
                    onChange={(e) => setQuickQrTableNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                  />
                  {quickQrTableNumber && (
                    <button
                      type="button"
                      onClick={() => setQuickQrTableNumber('')}
                      className="absolute right-2.5 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      title="Clear"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scannable QR Code Frame */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80 text-center">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold mb-2">
                  <span>{SCOPE_OPTIONS.find((s) => s.id === quickQrScope)?.badge}</span>
                </div>

                <div
                  className="inline-block p-3 rounded-2xl shadow-md transition-all relative"
                  style={{
                    backgroundColor: activeBoxBgColor,
                    borderColor: activeBoxBorderColor === 'transparent' ? 'transparent' : activeBoxBorderColor,
                    borderWidth: activeBoxBorderColor === 'transparent' ? '0px' : '3px',
                    borderStyle: 'solid',
                  }}
                >
                  {quickQrTableNumber && (
                    <div className="mb-2 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-900/90 dark:bg-white/90 text-white dark:text-slate-900 text-[10px] font-black uppercase tracking-wider shadow-xs">
                        {quickQrTableNumber}
                      </span>
                    </div>
                  )}
                  {quickQrDataUrl ? (
                    <img
                      src={quickQrDataUrl}
                      alt="Specific Page QR Code"
                      className="w-44 h-44 mx-auto object-contain"
                      style={{
                        backgroundColor: activeLightColor,
                        borderRadius: '12px',
                        padding: '6px',
                      }}
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-slate-400 text-xs">
                      Generating QR Code...
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                  Scanning this code opens directly into {SCOPE_OPTIONS.find((s) => s.id === quickQrScope)?.label}.
                </p>
              </div>

              {/* Direct Link Box */}
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-slate-600 dark:text-slate-300 truncate flex-1 min-w-0">
                  {quickQrCustomerUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyQuickQrLink}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 flex items-center gap-1 transition"
                >
                  {quickQrCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{quickQrCopied ? (t('copied_badge', business?.language) || 'Copied') : (t('copy_link', business?.language) || 'Copy Link')}</span>
                </button>
              </div>

              {/* Printable Table Stand PDF Action Button */}
              <button
                type="button"
                onClick={handleDownloadQuickQrPdf}
                disabled={quickQrPdfLoading}
                className="w-full justify-center px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-xs transition active:scale-98 cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{quickQrPdfLoading ? (t('generating_pdf', business?.language) || 'Generating PDF...') : (t('print_table_wall_pdf', business?.language) || 'Print Table & Wall QR Code Poster (PDF)')}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFlyerPosterTarget({
                    qrValue: quickQrCustomerUrl,
                    qrDataUrl: quickQrDataUrl,
                    title: activePage.title || business.name || 'Business',
                    defaultLabel: quickQrTableNumber,
                  })
                }
                disabled={!quickQrDataUrl}
                className="w-full justify-center px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 disabled:opacity-50 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-2 shadow-2xs transition active:scale-98 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Upload Business Flyer & Place QR (A4 / A3 / Table Sizes)</span>
              </button>
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 grid grid-cols-3 gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadQuickQrPng}
                className="py-2.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 shadow-2xs transition active:scale-98"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('png_format', business?.language) || 'PNG'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleShareLink(quickQrScope)}
                className="py-2.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 shadow-2xs transition active:scale-98"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{t('share', business?.language) || 'Share'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowQuickQrModal(false);
                  onOpenCustomerView(
                    activePage,
                    quickQrScope === 'all' ? undefined : (quickQrScope as any)
                  );
                }}
                className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-sm shadow-emerald-600/20 transition active:scale-98"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{t('test_view', business?.language) || 'Test View'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 4: SPECIFIC ITEM QR CODE MODAL */}
      {itemQrModalItem && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md max-h-[88dvh] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden min-h-0 my-auto">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs z-10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 truncate">
                    Item QR Code & Deep Link
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Direct access to {itemQrModalItem.name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setItemQrModalItem(null)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {/* Item Card Overview */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-3">
                {itemQrModalItem.photoUrl ? (
                  <img
                    src={itemQrModalItem.photoUrl}
                    alt={itemQrModalItem.name}
                    className="w-14 h-14 rounded-xl object-contain shrink-0 bg-slate-200"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                    <Utensils className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {itemQrModalItem.name}
                    </h4>
                    <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {itemQrModalItem.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    {itemQrModalItem.hasPromo && itemQrModalItem.promoPrice ? (
                      <>
                        <span className="text-xs font-black text-amber-600 dark:text-amber-400">
                          {activePage.currency} {itemQrModalItem.promoPrice.toLocaleString()}
                        </span>
                        <span className="text-[11px] line-through text-slate-400">
                          {activePage.currency} {itemQrModalItem.price.toLocaleString()}
                        </span>
                        <span className="px-1 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9px] font-bold">
                          Promo
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                        {activePage.currency} {itemQrModalItem.price.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* QR Code Name Input Field On Top of QR Code Box */}
              <div className="text-left mb-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1 flex items-center justify-between">
                  <span>QR Code Name</span>
                  {itemQrTableNumber && (
                    <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      Included on Downloads
                    </span>
                  )}
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder="e.g. Front Desk, Counter, Display Stand, Section A"
                    value={itemQrTableNumber}
                    onChange={(e) => setItemQrTableNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                  />
                  {itemQrTableNumber && (
                    <button
                      type="button"
                      onClick={() => setItemQrTableNumber('')}
                      className="absolute right-2.5 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      title="Clear"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scannable Item QR Code Frame */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80 text-center">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold mb-2">
                  <span>Direct Item Ordering QR</span>
                </div>

                <div className="inline-block p-3 bg-white rounded-2xl shadow-md border-2 border-slate-100 relative">
                  {itemQrTableNumber && (
                    <div className="mb-2 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-black uppercase tracking-wider shadow-xs">
                        {itemQrTableNumber}
                      </span>
                    </div>
                  )}
                  {itemQrDataUrl ? (
                    <img
                      src={itemQrDataUrl}
                      alt={`${itemQrModalItem.name} QR Code`}
                      className="w-44 h-44 mx-auto object-contain"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-slate-400 text-xs">
                      Generating Item QR...
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                  When customers scan this QR code, they are taken directly to {itemQrModalItem.name} on your hosted page.
                </p>
              </div>

              {/* Direct Item Link Box */}
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-slate-600 dark:text-slate-300 truncate flex-1 min-w-0">
                  {itemQrCustomerUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyItemLink}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 flex items-center gap-1 transition"
                >
                  {itemQrCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{itemQrCopied ? (t('copied_badge', business?.language) || 'Copied') : (t('copy_link', business?.language) || 'Copy Link')}</span>
                </button>
              </div>

              {/* Printable Table Stand Action Button */}
              <button
                type="button"
                onClick={handleDownloadItemPdf}
                disabled={itemQrPdfLoading}
                className="w-full justify-center px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-xs transition active:scale-98 cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{itemQrPdfLoading ? (t('generating_pdf', business?.language) || 'Generating PDF...') : (t('print_table_wall_pdf', business?.language) || 'Print Table & Wall QR Code Poster (PDF)')}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFlyerPosterTarget({
                    qrValue: itemQrCustomerUrl,
                    qrDataUrl: itemQrDataUrl,
                    title: itemQrModalItem?.name || activePage.title || 'Item',
                    defaultLabel: itemQrTableNumber,
                  })
                }
                disabled={!itemQrDataUrl}
                className="w-full justify-center px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 disabled:opacity-50 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-2 shadow-2xs transition active:scale-98 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Upload Business Flyer & Place QR (A4 / A3 / Table Sizes)</span>
              </button>
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 grid grid-cols-3 gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadItemPng}
                className="py-2.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 shadow-2xs transition active:scale-98"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('png_format', business?.language) || 'PNG'}</span>
              </button>

              <button
                type="button"
                onClick={handleShareItemLink}
                className="py-2.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 shadow-2xs transition active:scale-98"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{t('share', business?.language) || 'Share'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const item = itemQrModalItem;
                  setItemQrModalItem(null);
                  onOpenCustomerView(activePage, 'menu', item.id);
                }}
                className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-sm shadow-emerald-600/20 transition active:scale-98"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{t('test_view', business?.language) || 'Test View'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL 5: SPECIFIC PHOTO QR CODE MODAL */}
      {photoQrModalPhoto && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md max-h-[88dvh] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden min-h-0 my-auto">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs z-10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 truncate">
                    Photo QR Code
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {photoQrModalPhoto.title || photoQrModalPhoto.caption || 'Venue Photo'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPhotoQrModalPhoto(null)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {/* Photo Overview Card */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-3">
                <img
                  src={photoQrModalPhoto.url}
                  alt={photoQrModalPhoto.title || 'Photo'}
                  className="w-16 h-14 rounded-xl object-contain shrink-0 bg-slate-200"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {photoQrModalPhoto.title || photoQrModalPhoto.caption || 'Business Photo'}
                  </h4>
                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                    {photoQrModalPhoto.category && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        {photoQrModalPhoto.category}
                      </span>
                    )}
                    {photoQrModalPhoto.badge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        {photoQrModalPhoto.badge}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* QR Code Name Input Field On Top of QR Code Box */}
              <div className="text-left mb-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-1 flex items-center justify-between">
                  <span>QR Code Name</span>
                  {photoQrTableNumber && (
                    <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      Included on Downloads
                    </span>
                  )}
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder="e.g. Gallery Wall, Reception, Entrance, Spotlight"
                    value={photoQrTableNumber}
                    onChange={(e) => setPhotoQrTableNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                  />
                  {photoQrTableNumber && (
                    <button
                      type="button"
                      onClick={() => setPhotoQrTableNumber('')}
                      className="absolute right-2.5 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      title="Clear"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scannable Photo QR Code Frame */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80 text-center">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold mb-2">
                  <span>Photo QR Code</span>
                </div>

                <div className="inline-block p-3 bg-white rounded-2xl shadow-md border-2 border-slate-100 relative">
                  {photoQrTableNumber && (
                    <div className="mb-2 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-black uppercase tracking-wider shadow-xs">
                        {photoQrTableNumber}
                      </span>
                    </div>
                  )}
                  {photoQrDataUrl ? (
                    <img
                      src={photoQrDataUrl}
                      alt="Photo QR Code"
                      className="w-44 h-44 mx-auto object-contain"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-slate-400 text-xs">
                      Generating Photo QR...
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                  Scanning opens your photos directly zoomed into this spotlight photo.
                </p>
              </div>

              {/* Direct Photo Link Box */}
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-slate-600 dark:text-slate-300 truncate flex-1 min-w-0">
                  {photoQrCustomerUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPhotoLink}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 flex items-center gap-1 transition"
                >
                  {photoQrCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{photoQrCopied ? (t('copied_badge', business?.language) || 'Copied') : (t('copy_link', business?.language) || 'Copy Link')}</span>
                </button>
              </div>

              {/* Printable Table Stand Action Button */}
              <button
                type="button"
                onClick={handleDownloadPhotoPdf}
                disabled={photoQrPdfLoading}
                className="w-full justify-center px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-xs transition active:scale-98 cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{photoQrPdfLoading ? (t('generating_pdf', business?.language) || 'Generating PDF...') : (t('print_table_wall_pdf', business?.language) || 'Print Table & Wall QR Code Poster (PDF)')}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFlyerPosterTarget({
                    qrValue: photoQrCustomerUrl,
                    qrDataUrl: photoQrDataUrl,
                    title: photoQrModalPhoto?.title || photoQrModalPhoto?.caption || activePage.title || 'Photo',
                    defaultLabel: photoQrTableNumber,
                  })
                }
                disabled={!photoQrDataUrl}
                className="w-full justify-center px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 disabled:opacity-50 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-2 shadow-2xs transition active:scale-98 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Upload Business Flyer & Place QR (A4 / A3 / Table Sizes)</span>
              </button>
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 grid grid-cols-3 gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPhotoPng}
                className="py-2.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 shadow-2xs transition active:scale-98"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('png_format', business?.language) || 'PNG'}</span>
              </button>

              <button
                type="button"
                onClick={handleSharePhotoLink}
                className="py-2.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 shadow-2xs transition active:scale-98"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{t('share', business?.language) || 'Share'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const photo = photoQrModalPhoto;
                  setPhotoQrModalPhoto(null);
                  onOpenCustomerView(activePage, 'photos', undefined, photo.id);
                }}
                className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-sm shadow-emerald-600/20 transition active:scale-98"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{t('test_view', business?.language) || 'Test View'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete QR Page Confirmation Modal */}
      {pageToDelete && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl my-auto">
            <div className="p-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-3.5 shadow-sm">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                Delete QR Page?
              </h3>

              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Are you sure you want to permanently delete <strong className="text-slate-800 dark:text-slate-200">&quot;{pageToDelete.title}&quot;</strong>?
              </p>

              <div className="mt-3 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-left flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-[11px] font-bold text-amber-900 dark:text-amber-200 leading-snug">
                  Warning: Deleting this QR page will stop your live QR codes (Business, Menu, Items &amp; Photos QRs) from working for anyone who scans them.
                </p>
              </div>

              <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 dark:text-slate-400 text-left space-y-1">
                <div className="flex items-center justify-between">
                  <span>Items attached:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">{pageToDelete.menuItems?.length || 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Photos attached:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">{pageToDelete.photos?.length || 0}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPageToDelete(null)}
                className="py-2.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition active:scale-95"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDeletePage}
                className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-sm shadow-rose-600/20 transition active:scale-95 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Page</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Confirm Delete Modal for QR Photos, Logo, Cover, Items, Socials & Categories */}
      <QrDeleteConfirmModal
        isOpen={Boolean(pendingAssetDelete)}
        title={
          pendingAssetDelete?.type === 'logo'
            ? 'Delete Business Logo?'
            : pendingAssetDelete?.type === 'cover'
            ? 'Delete Cover Banner?'
            : pendingAssetDelete?.type === 'photo'
            ? 'Delete QR Gallery Photo?'
            : pendingAssetDelete?.type === 'item'
            ? 'Delete Digital Item?'
            : pendingAssetDelete?.type === 'item_photo'
            ? 'Remove Item Photo?'
            : pendingAssetDelete?.type === 'social'
            ? 'Delete Social Link?'
            : pendingAssetDelete?.type === 'category'
            ? 'Delete Category?'
            : 'Confirm Delete?'
        }
        description={
          pendingAssetDelete?.type === 'logo'
            ? 'Are you sure you want to delete your business logo from cloud storage and your hosted QR page?'
            : pendingAssetDelete?.type === 'cover'
            ? 'Are you sure you want to delete your cover banner from cloud storage and your hosted QR page?'
            : pendingAssetDelete?.type === 'photo'
            ? `Are you sure you want to delete "${pendingAssetDelete.title || 'this photo'}"?`
            : pendingAssetDelete?.type === 'item'
            ? `Are you sure you want to delete "${pendingAssetDelete.name || 'this item'}" from your live QR menu/catalog?`
            : pendingAssetDelete?.type === 'item_photo'
            ? 'Are you sure you want to remove this photo from the item?'
            : pendingAssetDelete?.type === 'social'
            ? `Are you sure you want to remove "${pendingAssetDelete.name || 'this social link'}" from your Business QR page?`
            : pendingAssetDelete?.type === 'category'
            ? `Are you sure you want to remove the "${pendingAssetDelete.name}" category from your QR menu?`
            : 'Are you sure you want to delete this item?'
        }
        warningText={
          pendingAssetDelete?.type === 'photo'
            ? 'Warning: Deleting this photo will remove it from your live Photos QR page and stop any individual Photo QR code printed or shared for it from working.'
            : pendingAssetDelete?.type === 'item'
            ? 'Warning: Deleting this item will remove it from your live QR page and stop any QR code generated specifically for this item from working.'
            : 'Warning: Deleting this will update or stop your live QR code content from displaying properly when customers scan it.'
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (!pendingAssetDelete) return;
          if (pendingAssetDelete.type === 'logo') void confirmRemoveLogo();
          else if (pendingAssetDelete.type === 'cover') void confirmRemoveCoverImage();
          else if (pendingAssetDelete.type === 'photo') void confirmDeletePhoto(pendingAssetDelete.id);
          else if (pendingAssetDelete.type === 'item') void confirmDeleteMenuItem(pendingAssetDelete.id);
          else if (pendingAssetDelete.type === 'item_photo') void confirmRemoveItemPhoto();
          else if (pendingAssetDelete.type === 'social') confirmDeleteSocial(pendingAssetDelete.id);
          else if (pendingAssetDelete.type === 'category') confirmDeleteCategory(pendingAssetDelete.name);
          setPendingAssetDelete(null);
        }}
        onCancel={() => setPendingAssetDelete(null)}
      />
        </>
        )
      )}

      {/* Bottom Native Advanced Ad */}
      <div className="pt-4 pb-6">
        <AdMobNativeAd
          context="qr"
          variant="bottom"
          unitId={ADMOB_UNITS.NATIVE_ADVANCED}
        />
      </div>

      {/* Custom Flyer & Poster Builder (Local Only, Zero Cloud Upload) */}
      <FlyerQrPosterModal
        isOpen={Boolean(flyerPosterTarget)}
        onClose={() => setFlyerPosterTarget(null)}
        qrValue={flyerPosterTarget?.qrValue}
        qrDataUrl={flyerPosterTarget?.qrDataUrl || ''}
        title={flyerPosterTarget?.title || activePage.title || business.name || 'Business'}
        defaultLabel={flyerPosterTarget?.defaultLabel || ''}
        accentColor={activePage.accentColor || '#059669'}
        qrColor={{
          dark: activeDarkColor,
          light: activeLightColor,
          eyeColor: activeEyeColor,
        }}
        onToast={showToast}
      />
    </div>
  );
};
