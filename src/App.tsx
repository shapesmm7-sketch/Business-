import React, { useState, useEffect, useCallback } from 'react';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { HomeScreen } from './components/HomeScreen';
import { DocumentWorkspaceScreen, DocumentWorkspaceTab } from './components/DocumentWorkspaceScreen';
import { QuotationScreen, QuotationTab } from './components/QuotationScreen';
import { ReceiptPreviewScreen } from './components/ReceiptPreviewScreen';
import { ReceiptsHistoryScreen } from './components/ReceiptsHistoryScreen';
import { BusinessProfileScreen } from './components/BusinessProfileScreen';
import { OnboardingBusinessTypeScreen } from './components/OnboardingBusinessTypeScreen';
import { OnboardingPreferencesScreen } from './components/OnboardingPreferencesScreen';
import { TemplatesScreen } from './components/TemplatesScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { InventoryScreen } from './components/InventoryScreen';
import { QRCodeHostingScreen } from './components/QRCodeHostingScreen';
import { HotelMenuScreen } from './components/HotelMenuScreen';
import { BusinessSectorWorkspaceScreen } from './components/BusinessSectorWorkspaceScreen';
import { QRCustomerViewScreen } from './components/QRCustomerViewScreen';
import { PublicStockStoreView } from './components/PublicStockStoreView';
import { getBusinessTypeConfig } from './utils/businessTypeConfig';
import { ReceiptsInvoicesScreen } from './components/ReceiptsInvoicesScreen';
import { UpgradeScreen } from './components/UpgradeScreen';
import { AppLockScreen } from './components/AppLockScreen';
import { AppLockSetupScreen } from './components/AppLockSetupScreen';
import { CloudBackupScreen } from './components/CloudBackupScreen';
import { DownloadSuccessModal } from './components/DownloadSuccessModal';
import { QrCodeScannerModal } from './components/QrCodeScannerModal';
import { SyncToGoogleDriveScreen } from './components/SyncToGoogleDriveScreen';
import { MoreFeaturesScreen } from './components/MoreFeaturesScreen';
import { IntegrationsScreen } from './components/IntegrationsScreen';
import { BulkSmsScreen } from './components/BulkSmsScreen';
import { BriivuSmsInboxScreen } from './components/BriivuSmsInboxScreen';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { AdMobModalOverlay } from './components/AdMobModalOverlay';
import { AppUpdatePromptModal } from './components/AppUpdatePromptModal';
import { AdMobService, ADMOB_UNITS } from './services/admobService';
import {
  PlayUpdateService,
  PlayUpdateInfo,
  PlayUpdateStateEvent,
  PLAY_INSTALL_STATUS,
} from './services/playUpdateService';
import { StorageService } from './services/storage';
import { PlayBillingService } from './services/playBillingService';
import { GoogleDriveService } from './services/googleDriveService';
import { CloudflareService } from './services/cloudflareService';
import { QRHostingService } from './services/qrHostingService';
import { PdfGenerator } from './services/pdfGenerator';
import { PushNotificationService } from './services/pushNotificationService';
import { OrderSyncService } from './services/orderSyncService';
import { OrderService } from './services/orderService';
import {
  IntegrationsService,
  peekOAuthReturnContext,
  clearOAuthReturnContext,
  saveOAuthFlashNotice,
} from './services/integrationsService';
import { SmsService, SmsLaunchContext } from './services/smsService';
import { App as CapApp } from '@capacitor/app';
import { BrivuAuthService } from './services/brivuAuthService';
import { AlertCircle, Ticket, Sparkles, Loader2, Crown, X } from 'lucide-react';
import {
  ActiveScreen,
  AppSettings,
  BusinessProfile,
  DefaultStartPageConfig,
  QrCategoryId,
  Receipt,
  ReceiptTemplateId,
  InventoryTab,
  IntegrationsSectionKey,
  MoreFeatureKey,
  QRCodeHostedPage,
  AppLockConfig,
  WorkerPageKey,
} from './types';
import { countEnabledWorkerPages, getFirstAllowedWorkerTarget } from './utils/orderHelpers';
import { BRIIVU_ROOT_DOMAIN, extractBusinessSubdomainFromHostname } from './utils/subdomain';

export function getQrPageIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const hostSubdomain = extractBusinessSubdomainFromHostname(window.location.hostname);

  // 1. Check query parameters
  const params = new URLSearchParams(window.location.search);
  const fromQuery =
    params.get('qr') ||
    params.get('event') ||
    params.get('eventId') ||
    (params.get('events') ? 'events-hub-all' : null) ||
    params.get('website') ||
    params.get('websiteId') ||
    (params.get('websites') ? 'websites-hub-all' : null) ||
    params.get('social') ||
    params.get('socialId') ||
    (params.get('socials') ? 'socials-hub-all' : null) ||
    params.get('room') ||
    params.get('roomId') ||
    (params.get('rooms') ? 'rooms-hub-all' : null) ||
    params.get('stock') ||
    (params.get('stockCatalog') ? 'stock-all' : null);
  if (fromQuery) return fromQuery;

  if (params.get('tab') === 'websites' || params.get('tab') === 'website') {
    return 'websites-hub-all';
  }

  if (params.get('tab') === 'socials' || params.get('tab') === 'social') {
    return 'socials-hub-all';
  }

  if (params.get('tab') === 'events' || params.get('tab') === 'event') {
    return 'events-hub-all';
  }

  if (params.get('tab') === 'rooms' || params.get('tab') === 'room') {
    return 'rooms-hub-all';
  }

  if (params.get('tab') === 'stock' || params.get('tab') === 'stock-catalog') {
    return 'stock-all';
  }

  // 2. Check pathname: /qr/:pageId
  const pathname = window.location.pathname || '';
  if (pathname.includes('/qr/')) {
    const afterQr = pathname.split('/qr/')[1];
    if (afterQr) {
      const pageId = afterQr.split('/')[0].split('?')[0].split('#')[0].trim();
      if (pageId) return decodeURIComponent(pageId);
    }
  }

  // 3. Check clean paths when running on a business subdomain (e.g. kafe.briivu.com/orders)
  if (hostSubdomain) {
    const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
    const lowerPath = cleanPath.toLowerCase();
    if (lowerPath === '/orders' || lowerPath === '/customer-orders') return 'customer-orders-all';
    if (lowerPath === '/stock' || lowerPath === '/shop' || lowerPath === '/store') return 'stock-all';
    if (lowerPath === '/events') return 'events-hub-all';
    if (lowerPath.startsWith('/events/')) {
      const evtId = cleanPath.slice('/events/'.length).split('/')[0]?.trim();
      return evtId ? decodeURIComponent(evtId) : 'events-hub-all';
    }
    if (lowerPath === '/websites') return 'websites-hub-all';
    if (lowerPath === '/socials') return 'socials-hub-all';
    if (lowerPath === '/rooms') return 'rooms-hub-all';
    if (lowerPath.startsWith('/rooms/')) {
      const roomId = cleanPath.slice('/rooms/'.length).split('/')[0]?.trim();
      return roomId ? decodeURIComponent(roomId) : 'rooms-hub-all';
    }
    if (lowerPath === '/menu-images' || lowerPath === '/menu') return 'latest';
    if (lowerPath === '/staff' || lowerPath.startsWith('/page/')) return 'latest';
    return 'latest';
  }

  // 4. Check for owner email parameter
  if (params.get('email') || params.get('u') || params.get('user')) {
    return 'latest';
  }

  return null;
}

export function isCustomerPathFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  if (extractBusinessSubdomainFromHostname(window.location.hostname)) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  if (
    params.get('qr') ||
    params.get('email') ||
    params.get('u') ||
    params.get('user') ||
    params.get('photoId') ||
    params.get('photo') ||
    params.get('itemId') ||
    params.get('item') ||
    params.get('tab') ||
    params.get('event') ||
    params.get('eventId') ||
    params.get('events') ||
    params.get('website') ||
    params.get('websiteId') ||
    params.get('websites') ||
    params.get('social') ||
    params.get('socialId') ||
    params.get('socials') ||
    params.get('room') ||
    params.get('roomId') ||
    params.get('rooms') ||
    params.get('stock') ||
    params.get('stockCatalog')
  ) {
    return true;
  }
  const pathname = window.location.pathname || '';
  return Boolean(pathname.includes('/qr/') || pathname === '/qr' || pathname.startsWith('/qr/'));
}

export function hasMeaningfulQrData(p: any): boolean {
  if (!p || typeof p !== 'object' || p.isEmptyFallback) return false;
  if (Array.isArray(p.websitesQrItems) && p.websitesQrItems.length > 0) return true;
  if (Array.isArray(p.socialsQrItems) && p.socialsQrItems.length > 0) return true;
  if (Array.isArray(p.eventsQrItems) && p.eventsQrItems.length > 0) return true;
  if (Array.isArray(p.roomsQrItems) && p.roomsQrItems.length > 0) return true;
  if (Array.isArray(p.menuItems) && p.menuItems.length > 0) return true;
  if (Array.isArray(p.menuImages) && p.menuImages.length > 0) return true;
  if (Array.isArray(p.stockItems) && p.stockItems.length > 0) return true;
  if (Array.isArray(p.photos) && p.photos.length > 0) return true;
  if (Array.isArray(p.customSocialLinks) && p.customSocialLinks.length > 0) return true;
  if (p.socialLinks && typeof p.socialLinks === 'object' && Object.values(p.socialLinks).some((v: any) => typeof v === 'string' && v.trim().length > 0)) return true;
  if (p.wifiName || p.wifiPassword || p.openingHours || p.whatsapp || p.announcement || p.description || p.googleMapsUrl || p.phone || p.address) return true;
  if (p.logo || p.coverImage) return true;
  const tagline = typeof p.tagline === 'string' ? p.tagline.trim() : '';
  if (tagline && tagline !== 'Welcome to our official business page') return true;
  const title = typeof p.title === 'string' ? p.title.trim() : '';
  if (
    title &&
    !title.endsWith("'s Business") &&
    ![
      'Briivu Business',
      'My Business',
      'Business Page',
      'Official Website & App Links',
      'Official Social Media Channels',
      'Official Upcoming Events',
      'Our Upcoming Events',
      'Our Events',
      'Our Sites',
      'Social Media Hub',
      'Official Social Links',
      'our social media platforms',
    ].includes(title)
  ) {
    return true;
  }
  return false;
}

export function hasCustomerQrItems(p: any): boolean {
  return hasMeaningfulQrData(p);
}

export function getLegalRouteFromUrl(): 'privacy' | 'terms' | null {
  if (typeof window === 'undefined') return null;
  const pathname = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
  if (pathname === '/privacypolicy') return 'privacy';
  if (pathname === '/termsofuse') return 'terms';
  return null;
}

export function App() {
  const [lockConfig, setLockConfig] = useState<AppLockConfig | null>(() =>
    StorageService.getAppLockConfig()
  );
  const [legalRoute, setLegalRoute] = useState<'privacy' | 'terms' | null>(() =>
    getLegalRouteFromUrl()
  );
  useEffect(() => {
    const handlePopState = () => {
      setLegalRoute(getLegalRouteFromUrl());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [isAppLocked, setIsAppLocked] = useState<boolean>(() => {
    if (isCustomerPathFromUrl() || getLegalRouteFromUrl()) {
      return false;
    }
    return StorageService.isAppLocked();
  });

  const [startupDefaultPage] = useState<DefaultStartPageConfig | null>(() =>
    StorageService.getDefaultStartPage()
  );

  const [activeScreen, setActiveScreen] = useState<ActiveScreen>(() => {
    if (isCustomerPathFromUrl()) {
      return 'qr-customer-view';
    }
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('integrations_oauth')) {
        return 'integrations';
      }
      if (
        params.get('pesapal_return') ||
        params.get('pesapal_cancelled') ||
        params.get('OrderTrackingId')
      ) {
        return 'upgrade';
      }
      const pendingOAuth = peekOAuthReturnContext();
      if (pendingOAuth?.redirected) {
        return 'integrations';
      }
    }
    const initUser = BrivuAuthService.getCurrentUser();
    if (initUser?.isWorkerSession && !initUser?.isAssignedAdmin) {
      const ctx = StorageService.getActiveActorContext();
      const bType = StorageService.getProfile()?.businessType;
      const enabledCount = countEnabledWorkerPages(ctx.allowedPages, bType);
      if (enabledCount !== 1) {
        return 'home';
      }
      return getFirstAllowedWorkerTarget(ctx.allowedPages, bType).screen;
    }
    if (initUser?.isAssignedAdmin) {
      const savedAdminStart = StorageService.getDefaultStartPage();
      if (savedAdminStart?.screen && !['inventory', 'upgrade', 'app-lock-setup', 'onboarding-business-type', 'onboarding-preferences'].includes(savedAdminStart.screen)) {
        return savedAdminStart.screen;
      }
      return 'home';
    }
    if (!StorageService.hasSelectedBusinessType()) {
      return 'onboarding-business-type';
    }
    if (!StorageService.hasConfiguredPreferences()) {
      return 'onboarding-preferences';
    }
    if (!StorageService.hasFilledBusinessDetails()) {
      return 'profile';
    }
    const saved = StorageService.getDefaultStartPage();
    if (saved?.screen === 'inventory' && !saved.inventoryTab) {
      return 'home';
    }
    return saved?.screen || 'home';
  });
  const [previousScreen, setPreviousScreen] = useState<ActiveScreen>('home');
  const [activeBranchId, setActiveBranchId] = useState<string>(() => StorageService.getActiveBranchId());
  const [appLockInitialMode, setAppLockInitialMode] = useState<'view' | 'form'>('view');
  const [inventoryInitialTab, setInventoryInitialTab] = useState<InventoryTab>(() => {
    const initUser = BrivuAuthService.getCurrentUser();
    if (initUser?.isWorkerSession && !initUser?.isAssignedAdmin) {
      const target = getFirstAllowedWorkerTarget(StorageService.getActiveActorContext().allowedPages);
      return (target.tab as InventoryTab) || 'orders';
    }
    return startupDefaultPage?.screen === 'inventory' && startupDefaultPage.inventoryTab
      ? startupDefaultPage.inventoryTab
      : 'stock';
  });
  const [inventoryShowAddInline, setInventoryShowAddInline] = useState<boolean>(false);
  const [inventoryInitialCategory, setInventoryInitialCategory] = useState<'products' | 'money' | 'people' | null>(() => {
    const initUser = BrivuAuthService.getCurrentUser();
    if (initUser?.isWorkerSession && !initUser?.isAssignedAdmin) {
      const target = getFirstAllowedWorkerTarget(StorageService.getActiveActorContext().allowedPages);
      return target.category || 'products';
    }
    return startupDefaultPage?.screen === 'inventory'
      ? (startupDefaultPage.inventoryCategory ?? null)
      : null;
  });
  const [inventoryCategory, setInventoryCategory] = useState<'products' | 'money' | 'people' | null>(() => {
    const initUser = BrivuAuthService.getCurrentUser();
    if (initUser?.isWorkerSession && !initUser?.isAssignedAdmin) {
      const target = getFirstAllowedWorkerTarget(StorageService.getActiveActorContext().allowedPages);
      return target.category || 'products';
    }
    return startupDefaultPage?.screen === 'inventory'
      ? (startupDefaultPage.inventoryCategory ?? null)
      : null;
  });
  const [inventoryEntryOrigin, setInventoryEntryOrigin] = useState<'home' | 'inventory'>('home');
  const [inventoryNavKey, setInventoryNavKey] = useState<number>(0);
  const [inventoryInitialIsPosMode, setInventoryInitialIsPosMode] = useState<boolean>(() =>
    Boolean(
      startupDefaultPage?.screen === 'inventory' &&
        startupDefaultPage?.isPosMode &&
        startupDefaultPage?.inventoryTab === 'sales'
    )
  );
  const [inventoryPreselectSaleProductId, setInventoryPreselectSaleProductId] = useState<string | null>(null);
  const [moreFeaturesInitialKey, setMoreFeaturesInitialKey] = useState<MoreFeatureKey | null>(() =>
    startupDefaultPage?.screen === 'more-features'
      ? (startupDefaultPage.moreFeatureKey ?? null)
      : null
  );
  const [integrationsInitialTab, setIntegrationsInitialTab] = useState<IntegrationsSectionKey>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const oauthParam = params.get('integrations_oauth');
      const providerParam = params.get('provider') || '';
      if (oauthParam) {
        const ctx = peekOAuthReturnContext(providerParam);
        if (ctx?.section) return ctx.section;
        return providerParam.startsWith('google:') ? 'google' : providerParam ? 'social' : 'hub';
      }
      const pendingOAuth = peekOAuthReturnContext();
      if (pendingOAuth?.redirected && pendingOAuth.section) {
        return pendingOAuth.section;
      }
    }
    return startupDefaultPage?.screen === 'integrations'
      ? (startupDefaultPage.integrationsTab ?? 'hub')
      : 'hub';
  });
  const [smsLaunchCtx, setSmsLaunchCtx] = useState<SmsLaunchContext | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'briivu-sms') {
        return {
          isAndroidNative: false,
          isStandaloneSmsLauncher: true,
          mode: 'sms-inbox',
          initialRecipient: params.get('to') || '',
          initialBody: params.get('body') || '',
        };
      }
    }
    return null;
  });
  useEffect(() => {
    let active = true;
    SmsService.getLaunchContext()
      .then((ctx) => {
        if (!active) return;
        if (ctx.isAndroidNative) {
          setSmsLaunchCtx(ctx);
        } else if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('mode') === 'briivu-sms') {
            setSmsLaunchCtx({
              ...ctx,
              isStandaloneSmsLauncher: true,
              mode: 'sms-inbox',
            });
          } else {
            setSmsLaunchCtx(ctx);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [isPosModeActive, setIsPosModeActive] = useState<boolean>(false);
  useEffect(() => {
    if (activeScreen !== 'inventory' && isPosModeActive) {
      setIsPosModeActive(false);
    }
  }, [activeScreen, isPosModeActive]);
  const activeScreenRef = React.useRef<ActiveScreen>(activeScreen);
  activeScreenRef.current = activeScreen;
  const inventoryTabRef = React.useRef<InventoryTab>(inventoryInitialTab);
  inventoryTabRef.current = inventoryInitialTab;
  const [qrInitialCategory, setQrInitialCategory] = useState<QrCategoryId | null>(() =>
    startupDefaultPage?.screen === 'qr-hosting'
      ? (startupDefaultPage.qrCategory ?? null)
      : null
  );
  const [qrReturnToHotelMenu, setQrReturnToHotelMenu] = useState<boolean>(false);
  const [sectorSectionKey, setSectorSectionKey] = useState<string | undefined>(undefined);

  const [isCustomerDataResolving, setIsCustomerDataResolving] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const pathname = window.location.pathname || '';
    const hasQrParams = Boolean(
      isCustomerPathFromUrl() ||
      params.get('qr') ||
      params.get('page') ||
      params.get('email') ||
      params.get('tab') ||
      params.get('events') ||
      params.get('event') ||
      params.get('itemId') ||
      params.get('item') ||
      params.get('photoId') ||
      params.get('photo') ||
      pathname.includes('/qr/')
    );
    if (!hasQrParams) return false;
    const emailParam = (params.get('email') || params.get('u') || params.get('user') || '').toLowerCase().trim();
    const initialPage = (window as any).__INITIAL_QR_PAGE__;
    const initialEmail = (initialPage?.userEmail || initialPage?.email || '').toLowerCase().trim();
    const initialIsExpired = Boolean(initialPage?.qrExpired || initialPage?.graceExpired);
    if (initialPage && (initialIsExpired || hasMeaningfulQrData(initialPage)) && (!emailParam || !initialEmail || initialEmail === emailParam)) {
      return false;
    }
    return true;
  });

  const [activeCustomerPage, setActiveCustomerPage] = useState<QRCodeHostedPage | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const pathname = window.location.pathname || '';
      const emailParam = (params.get('email') || params.get('u') || params.get('user') || '').toLowerCase().trim();
      const initialPage = (window as any).__INITIAL_QR_PAGE__;
      const initialEmail = (initialPage?.userEmail || initialPage?.email || '').toLowerCase().trim();
      const initialIsExpired = Boolean(initialPage?.qrExpired || initialPage?.graceExpired);
      if (initialPage && initialPage.id && (initialIsExpired || hasMeaningfulQrData(initialPage)) && (!emailParam || !initialEmail || initialEmail === emailParam)) {
        if (emailParam && !initialPage.userEmail) {
          initialPage.userEmail = emailParam;
        }
        return initialPage;
      }

      const hasQrLink = Boolean(
        isCustomerPathFromUrl() ||
        params.get('qr') ||
        params.get('page') ||
        params.get('email') ||
        params.get('tab') ||
        params.get('events') ||
        params.get('event') ||
        pathname.includes('/qr/')
      );
      if (hasQrLink) {
        return null;
      }

      const qrPageId = getQrPageIdFromUrl();
      if (qrPageId) {
        const found = StorageService.getHostedQRPage(qrPageId);
        if (found) {
          const foundEmail = (found.userEmail || found.email || '').toLowerCase().trim();
          if (!emailParam || foundEmail === emailParam) {
            return found;
          }
        }
      }
      if (
        params.get('tab') === 'socials' ||
        params.get('tab') === 'social' ||
        params.get('socials') ||
        params.get('social') ||
        pathname.includes('/qr/socials') ||
        pathname.includes('/qr/socials-hub') ||
        qrPageId?.startsWith('socials-hub') ||
        qrPageId === 'socials' ||
        qrPageId === 'socials-hub-all'
      ) {
        const socials = StorageService.getSocialsQrItems();
        const business = StorageService.getProfile();
        return QRHostingService.convertSocialsHubToHostedPage(socials, business);
      }
      if (
        params.get('tab') === 'websites' ||
        params.get('tab') === 'website' ||
        params.get('websites') ||
        params.get('website') ||
        pathname.includes('/qr/websites') ||
        pathname.includes('/qr/websites-hub') ||
        qrPageId?.startsWith('websites-hub') ||
        qrPageId === 'websites' ||
        qrPageId === 'websites-hub-all'
      ) {
        const websites = StorageService.getWebsitesQrItems();
        const business = StorageService.getProfile();
        return QRHostingService.convertWebsitesHubToHostedPage(websites, business);
      }
      if (
        params.get('tab') === 'events' ||
        params.get('tab') === 'event' ||
        params.get('events') ||
        params.get('event') ||
        pathname.includes('/qr/events') ||
        pathname.includes('/qr/event-') ||
        qrPageId?.startsWith('event') ||
        qrPageId?.includes('events')
      ) {
        const events = StorageService.getEventsQrItems();
        const business = StorageService.getProfile();
        if (qrPageId?.startsWith('event-') && !qrPageId?.startsWith('events-hub')) {
          const singleEvt = events.find(e => e.id === qrPageId);
          if (singleEvt) return QRHostingService.convertEventToHostedPage(singleEvt, business);
        }
        return QRHostingService.convertEventsHubToHostedPage(events, business);
      }

      if (emailParam) {
        const pages = StorageService.getHostedQRPages();
        const userPage = pages.find((p) => (p.userEmail || p.email || '').toLowerCase().trim() === emailParam);
        if (userPage) return userPage;
        const prefix = emailParam.split('@')[0] || 'My Business';
        return {
          id: qrPageId || 'default',
          title: prefix.charAt(0).toUpperCase() + prefix.slice(1),
          pageType: 'business_showcase',
          menuItems: [],
          menuCategories: [],
          photos: [],
          email: emailParam,
          userEmail: emailParam,
          currency: 'UGX',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        } as QRCodeHostedPage;
      }
    }
    const pages = StorageService.getHostedQRPages();
    return pages[0] || ({
      id: 'default',
      title: 'Briivu Business',
      pageType: 'business_showcase',
      menuItems: [],
      menuCategories: [],
      photos: [],
      currency: 'UGX',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as QRCodeHostedPage);
  });
  const [customerInitialTab, setCustomerInitialTab] = useState<'menu' | 'photos' | 'about' | 'menu-images'>(() => {
    if (typeof window !== 'undefined') {
      const cleanPath = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
      if (cleanPath === '/menu-images' || cleanPath === '/menu') return 'menu-images';
      const params = new URLSearchParams(window.location.search);
      if (params.get('photo') || params.get('photoId')) return 'photos';
      if (params.get('item') || params.get('itemId')) return 'menu';
      const tabParam = params.get('tab');
      if (tabParam === 'menu-images') return 'menu-images';
      if (tabParam === 'photos' || tabParam === 'gallery') return 'photos';
      if (tabParam === 'about' || tabParam === 'info') return 'about';
      if (tabParam === 'menu' || tabParam === 'items') return 'menu';
    }
    return 'menu';
  });
  const [customerInitialItemId, setCustomerInitialItemId] = useState<string | undefined>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('item') || params.get('itemId') || undefined;
    }
    return undefined;
  });
  const [customerInitialPhotoId, setCustomerInitialPhotoId] = useState<string | undefined>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('photo') || params.get('photoId') || undefined;
    }
    return undefined;
  });
  const [isCustomerViewMode, setIsCustomerViewMode] = useState<boolean>(() => {
    return isCustomerPathFromUrl();
  });

  const [business, setBusiness] = useState<BusinessProfile>(() => StorageService.getProfile());
  const [settings, setSettings] = useState<AppSettings>(() => StorageService.getSettings());
  const [receipts, setReceipts] = useState<Receipt[]>(() => StorageService.getReceipts());
  const [stats, setStats] = useState(() => StorageService.getStats());
  const [inventoryCount, setInventoryCount] = useState<number>(() => StorageService.getInventoryProducts().length);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Current receipt or invoice for preview or editing
  const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null);
  const [duplicateSeed, setDuplicateSeed] = useState<Receipt | null>(null);
  const [receiptTab, setReceiptTab] = useState<DocumentWorkspaceTab>(() =>
    startupDefaultPage?.screen === 'receipts'
      ? 'list'
      : startupDefaultPage?.screen === 'create-receipt' && startupDefaultPage.docTab
      ? startupDefaultPage.docTab
      : 'create'
  );
  const [invoiceTab, setInvoiceTab] = useState<DocumentWorkspaceTab>(() =>
    startupDefaultPage?.screen === 'invoices'
      ? 'list'
      : startupDefaultPage?.screen === 'create-invoice' && startupDefaultPage.docTab
      ? startupDefaultPage.docTab
      : 'create'
  );
  const [quotationTab, setQuotationTab] = useState<QuotationTab>(() =>
    startupDefaultPage?.screen === 'quotations'
      ? 'list'
      : startupDefaultPage?.screen === 'create-quotation' && startupDefaultPage.docTab
      ? startupDefaultPage.docTab
      : 'create'
  );
  const [isQrScannerOpen, setIsQrScannerOpen] = useState<boolean>(false);
  const [playUpdateInfo, setPlayUpdateInfo] = useState<PlayUpdateInfo | null>(null);
  const [playUpdateState, setPlayUpdateState] = useState<PlayUpdateStateEvent | null>(null);
  const [isPlayUpdateModalOpen, setIsPlayUpdateModalOpen] = useState<boolean>(false);
  const [isLaunchingPlayUpdate, setIsLaunchingPlayUpdate] = useState<boolean>(false);
  const [playUpdateError, setPlayUpdateError] = useState<string | null>(null);
  const [installedVersionName, setInstalledVersionName] = useState<string>('1.9.0');
  const [appDownloadModal, setAppDownloadModal] = useState<{
    isOpen: boolean;
    fileName?: string;
    folderName?: string;
    documentType?: 'receipt' | 'invoice' | 'quotation';
    documentNumber?: string;
  }>({ isOpen: false });
  const [graceExpiredNoticeOpen, setGraceExpiredNoticeOpen] = useState<boolean>(false);
  const [graceExpiredMessage, setGraceExpiredMessage] = useState<string>(
    'Your trial ended. Please you are advised to upgrade to a Basic plan to continue hosting your QR codes info. Thank you.'
  );

  // Check URL params for QR Code scanning (e.g. ?qr=page-id&tab=events...)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qrPageId = getQrPageIdFromUrl();
      const photoIdParam = params.get('photo') || params.get('photoId');
      const itemIdParam = params.get('item') || params.get('itemId');
      const tabParam = params.get('tab');
      const integrationsOAuthParam = params.get('integrations_oauth');
      const integrationsProviderParam = params.get('provider') || '';

      const hasCustomerParam = Boolean(qrPageId || photoIdParam || itemIdParam || tabParam || isCustomerPathFromUrl());

      if (!hasCustomerParam && integrationsOAuthParam) {
        const oauthErrorParam = params.get('oauth_error') || '';
        const ctx = peekOAuthReturnContext(integrationsProviderParam);
        const targetSection: IntegrationsSectionKey =
          ctx?.section ||
          (integrationsProviderParam.startsWith('google:')
            ? 'google'
            : integrationsProviderParam
            ? 'social'
            : 'hub');
        const label = integrationsProviderParam
          ? integrationsProviderParam.replace(/^google:/, '').replace(/[-_]/g, ' ')
          : 'Account';
        const prettyLabel = label.charAt(0).toUpperCase() + label.slice(1);
        const flashNotice =
          integrationsOAuthParam === 'success'
            ? {
                type: 'success' as const,
                text: `${prettyLabel} connected to Briivu.`,
              }
            : {
                type: 'error' as const,
                text: oauthErrorParam || `Could not complete ${prettyLabel} authorization.`,
              };
        saveOAuthFlashNotice(flashNotice);
        try {
          window.dispatchEvent(new CustomEvent('briivu_oauth_flash_notice', { detail: flashNotice }));
        } catch {}
        clearOAuthReturnContext();
        params.delete('integrations_oauth');
        params.delete('provider');
        params.delete('oauth_error');
        const nextSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
        try {
          window.history.replaceState({}, '', cleanUrl);
        } catch {}
        setIntegrationsInitialTab(targetSection);
        setActiveScreen('integrations');
        void IntegrationsService.fetchIntegrationsStatus();
      }

      if (hasCustomerParam) {
        if (photoIdParam) {
          setCustomerInitialPhotoId(photoIdParam);
          setCustomerInitialTab('photos');
        } else if (itemIdParam) {
          setCustomerInitialItemId(itemIdParam);
          setCustomerInitialTab('menu');
        } else if (tabParam === 'menu-images' || (window.location.pathname || '').toLowerCase().replace(/\/+$/, '') === '/menu-images' || (window.location.pathname || '').toLowerCase().replace(/\/+$/, '') === '/menu') {
          setCustomerInitialTab('menu-images');
        } else if (tabParam === 'photos' || tabParam === 'gallery') {
          setCustomerInitialTab('photos');
        } else if (tabParam === 'about' || tabParam === 'info') {
          setCustomerInitialTab('about');
        } else {
          setCustomerInitialTab('menu');
        }

        let found: QRCodeHostedPage | undefined;
        if (qrPageId) {
          found = StorageService.getHostedQRPage(qrPageId);
        }

        setIsCustomerDataResolving(true);
        setIsCustomerViewMode(true);
        setActiveScreen('qr-customer-view');

        const subdomainOwnerEmail = String((window as any).__SUBDOMAIN_OWNER__?.email || '').toLowerCase().trim();
        const emailFromUrl = (
          subdomainOwnerEmail ||
          params.get('email') ||
          params.get('u') ||
          params.get('user') ||
          ''
        )
          .toLowerCase()
          .trim();
        const fetchId = qrPageId || 'default';
        const normFetchId = fetchId.toLowerCase();
        const isCustomerOrders =
          normFetchId.startsWith('customer-orders') ||
          normFetchId.includes('customer_orders') ||
          tabParam === 'customer-orders' ||
          params.get('order') === '1';
        const isWebsites = !isCustomerOrders && (normFetchId.includes('website') || normFetchId.includes('web-hub'));
        const isSocials = !isCustomerOrders && !isWebsites && normFetchId.includes('social');
        const isEvents = !isCustomerOrders && !isWebsites && !isSocials && normFetchId.includes('event');
        const isRooms = !isCustomerOrders && !isWebsites && !isSocials && !isEvents && (normFetchId.includes('room') || tabParam === 'rooms' || tabParam === 'room');
        const isStock =
          !isCustomerOrders &&
          !isWebsites &&
          !isSocials &&
          !isEvents &&
          !isRooms &&
          (normFetchId.startsWith('stock-') ||
            normFetchId === 'stock' ||
            normFetchId === 'stock_catalog' ||
            normFetchId === 'stock-catalog' ||
            tabParam === 'stock' ||
            tabParam === 'stock-catalog' ||
            params.has('stock'));
        const isBiz = !isCustomerOrders && !isWebsites && !isSocials && !isEvents && !isRooms && !isStock;

        const initialSsrPage = (window as any).__INITIAL_QR_PAGE__;
        const initialSsrEmail = (initialSsrPage?.userEmail || initialSsrPage?.email || '').toLowerCase().trim();
        const initialSsrIsExpired = Boolean(initialSsrPage?.qrExpired || initialSsrPage?.graceExpired);
        const hasValidInitialSsr = Boolean(
          initialSsrPage &&
          (initialSsrIsExpired || hasMeaningfulQrData(initialSsrPage)) &&
          (!emailFromUrl || !initialSsrEmail || initialSsrEmail === emailFromUrl)
        );

        const resolveSignedInEmail = (): string => {
          const authEmail = StorageService.getAuthenticatedEmail();
          if (authEmail) return authEmail.toLowerCase().trim();
          const authUser = StorageService.getAuthUser();
          if (authUser?.email) return authUser.email.toLowerCase().trim();
          const profEmail = StorageService.getProfile()?.email;
          return profEmail ? profEmail.toLowerCase().trim() : '';
        };

        const buildFallbackCleanPage = (): QRCodeHostedPage => {
          const nowIso = new Date().toISOString();
          return {
            id: fetchId,
            title: isStock ? 'Online Stock Store' : isCustomerOrders ? 'Customer Orders' : isRooms ? 'Rooms & Prices' : 'Briivu Business',
            tagline: isStock
              ? 'Browse our products online and order via WhatsApp'
              : isCustomerOrders
              ? 'Order menu items, book rooms & request services'
              : 'Welcome to our official business page',
            description: '',
            pageType: isStock
              ? 'stock_catalog'
              : isCustomerOrders
              ? 'customer_orders'
              : isRooms
              ? 'rooms_hub'
              : isEvents
              ? 'events_hub'
              : isSocials
              ? 'socials_hub'
              : isWebsites
              ? 'websites_hub'
              : 'menu',
            accentColor: isStock ? '#0E6A33' : '#059669',
            theme: 'emerald',
            phone: '',
            whatsapp: '',
            email: emailFromUrl || '',
            address: '',
            currency: 'UGX',
            allowWhatsAppOrdering: true,
            allowCustomerOrdering: true,
            photos: [],
            menuCategories: ['All'],
            menuItems: [],
            stockItems: isStock ? [] : undefined,
            websitesQrItems: [],
            socialsQrItems: [],
            eventsQrItems: [],
            roomsQrItems: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        };

        if (fetchId || emailFromUrl) {
          let cancelled = false;
          let resolved = false;
          setIsCustomerViewMode(true);
          setActiveScreen('qr-customer-view');

          const tryLocalOwnerFallback = (): boolean => {
            const signedInEmail = resolveSignedInEmail();
            if (!emailFromUrl || (signedInEmail && signedInEmail === emailFromUrl)) {
              const profile = StorageService.getProfile();
              if (isWebsites) {
                const websites = StorageService.getWebsitesQrItems();
                if (websites.length > 0) {
                  setActiveCustomerPage(QRHostingService.convertWebsitesHubToHostedPage(websites, profile));
                  return true;
                }
              } else if (isSocials) {
                const socials = StorageService.getSocialsQrItems();
                if (socials.length > 0) {
                  setActiveCustomerPage(QRHostingService.convertSocialsHubToHostedPage(socials, profile));
                  return true;
                }
              } else if (isEvents) {
                const events = StorageService.getEventsQrItems();
                if (events.length > 0) {
                  if (normFetchId.includes('event') && !normFetchId.includes('events-hub') && normFetchId !== 'events') {
                    const rawTarget = fetchId.toLowerCase().replace(/^event-/, '').replace(/^qr-/, '');
                    const singleEvt = events.find((e: any) => {
                      const eId = String(e.id || '').toLowerCase();
                      const eRaw = eId.replace(/^event-/, '').replace(/^qr-/, '');
                      return eId === fetchId.toLowerCase() || eRaw === rawTarget || `event-${eId}` === fetchId.toLowerCase();
                    });
                    if (singleEvt) {
                      setActiveCustomerPage(QRHostingService.convertEventToHostedPage(singleEvt, profile));
                      return true;
                    }
                  }
                  setActiveCustomerPage(QRHostingService.convertEventsHubToHostedPage(events, profile));
                  return true;
                }
              } else if (isRooms) {
                const rooms = StorageService.getRoomsQrItems();
                if (rooms.length > 0) {
                  if (normFetchId.includes('room') && !normFetchId.includes('rooms-hub') && !normFetchId.includes('room-hub') && normFetchId !== 'rooms') {
                    const rawTarget = fetchId.toLowerCase().replace(/^room-/, '').replace(/^qr-/, '');
                    const singleRoom = rooms.find((r: any) => {
                      const rId = String(r.id || '').toLowerCase();
                      const rRaw = rId.replace(/^room-/, '').replace(/^qr-/, '');
                      return rId === fetchId.toLowerCase() || rRaw === rawTarget || `room-${rId}` === fetchId.toLowerCase();
                    });
                    if (singleRoom) {
                      setActiveCustomerPage(QRHostingService.convertRoomToHostedPage(singleRoom, profile));
                      return true;
                    }
                  }
                  setActiveCustomerPage(QRHostingService.convertRoomsHubToHostedPage(rooms, profile));
                  return true;
                }
              } else if (isStock) {
                const stockPage = QRHostingService.convertStockCatalogToHostedPage(profile, found);
                setActiveCustomerPage(stockPage);
                return true;
              } else if (isCustomerOrders) {
                const baseBiz = found || StorageService.getHostedQRPages()[0];
                const rooms = StorageService.getRoomsQrItems();
                if (baseBiz || rooms.length > 0 || profile?.name) {
                  setActiveCustomerPage(QRHostingService.convertCustomerOrdersToHostedPage(profile, baseBiz, rooms));
                  return true;
                }
              } else if (isBiz) {
                const localCandidate = found || StorageService.getHostedQRPage(fetchId) || StorageService.getHostedQRPages()[0];
                if (localCandidate && hasMeaningfulQrData(localCandidate)) {
                  setActiveCustomerPage(localCandidate);
                  return true;
                }
              }
            }
            return false;
          };

          const finishWithPage = (page: QRCodeHostedPage) => {
            if (cancelled) return;
            resolved = true;
            setActiveCustomerPage(page);
            setIsCustomerDataResolving(false);
          };

          // Fast watchdog: guarantees Loading... finishes quickly even on slow/stalled mobile networks
          // When SSR already injected verified server data, cap blocking wait at 1.5s; otherwise give live fetch + retry 8.0s
          const maxWaitMs = hasValidInitialSsr ? 1500 : 8000;
          const watchdogTimer = setTimeout(() => {
            if (cancelled || resolved) return;
            if (hasValidInitialSsr) {
              finishWithPage(initialSsrPage);
            } else if (!tryLocalOwnerFallback()) {
              finishWithPage(buildFallbackCleanPage());
            } else {
              resolved = true;
              setIsCustomerDataResolving(false);
            }
          }, maxWaitMs);

          CloudflareService.getHostedQrPage(fetchId, emailFromUrl, 6000)
            .then(async (remotePage) => {
              if (cancelled) return;
              clearTimeout(watchdogTimer);

              if (remotePage && (remotePage.qrExpired || remotePage.graceExpired || (!remotePage.isEmptyFallback && hasMeaningfulQrData(remotePage)))) {
                setActiveCustomerPage(remotePage);
                setIsCustomerDataResolving(false);
                resolved = true;
                return;
              }

              // If /api/qr itself failed (network error / null), try one bounded backup lookup as last resort
              if (!remotePage && emailFromUrl && !hasValidInitialSsr) {
                try {
                  const bData = await CloudflareService.fetchUserBackupData(emailFromUrl, 3000);
                  if (cancelled) return;
                  if (bData) {
                    const profile = bData.profile || { name: 'Business', currency: 'UGX', phone: '', address: '' };
                    const hostedPages = Array.isArray(bData.qrHostedPages) ? bData.qrHostedPages : [];
                    if (isWebsites) {
                      const delWebSet = new Set(
                        Array.isArray((bData as any).deletedWebsiteIds)
                          ? (bData as any).deletedWebsiteIds.map((id: any) => String(id || '').trim().toLowerCase()).filter(Boolean)
                          : []
                      );
                      let websites = (Array.isArray(bData.websitesQrItems) ? bData.websitesQrItems : [])
                        .filter((w: any) => w?.id && !delWebSet.has(String(w.id).trim().toLowerCase()));
                      if (websites.length === 0) {
                        const hub = hostedPages.find((p: any) => Array.isArray(p?.websitesQrItems) && p.websitesQrItems.length > 0);
                        if (hub) {
                          websites = hub.websitesQrItems.filter((w: any) => w?.id && !delWebSet.has(String(w.id).trim().toLowerCase()));
                        }
                      }
                      if (websites.length > 0) {
                        finishWithPage(QRHostingService.convertWebsitesHubToHostedPage(websites, profile));
                        return;
                      }
                    } else if (isSocials) {
                      let socials = Array.isArray(bData.socialsQrItems) ? bData.socialsQrItems : [];
                      if (socials.length === 0) {
                        const hub = hostedPages.find((p: any) => Array.isArray(p?.socialsQrItems) && p.socialsQrItems.length > 0);
                        if (hub) socials = hub.socialsQrItems;
                      }
                      if (socials.length > 0) {
                        finishWithPage(QRHostingService.convertSocialsHubToHostedPage(socials, profile));
                        return;
                      }
                    } else if (isEvents) {
                      const evtHub = hostedPages.find((p: any) => Array.isArray(p?.eventsQrItems) && p.eventsQrItems.length > 0);
                      const singleEvtItems = hostedPages
                        .filter((p: any) => p && p.pageType === 'event' && Array.isArray(p.eventsQrItems))
                        .flatMap((p: any) => p.eventsQrItems);
                      const mergedEvtMap = new Map<string, any>();
                      for (const e of [
                        ...(Array.isArray(bData.eventsQrItems) ? bData.eventsQrItems : []),
                        ...(Array.isArray(evtHub?.eventsQrItems) ? evtHub.eventsQrItems : []),
                        ...singleEvtItems,
                      ]) {
                        if (e && e.id && !mergedEvtMap.has(e.id)) mergedEvtMap.set(e.id, e);
                      }
                      const events = Array.from(mergedEvtMap.values());
                      if (events.length > 0) {
                        if (normFetchId.includes('event') && !normFetchId.includes('events-hub') && normFetchId !== 'events') {
                          const rawTarget = fetchId.toLowerCase().replace(/^event-/, '').replace(/^qr-/, '');
                          const singleEvt = events.find((e: any) => {
                            const eId = String(e.id || '').toLowerCase();
                            const eRaw = eId.replace(/^event-/, '').replace(/^qr-/, '');
                            return eId === fetchId.toLowerCase() || eRaw === rawTarget || `event-${eId}` === fetchId.toLowerCase();
                          });
                          if (singleEvt) {
                            finishWithPage(QRHostingService.convertEventToHostedPage(singleEvt, profile));
                            return;
                          }
                        }
                        finishWithPage(QRHostingService.convertEventsHubToHostedPage(events, profile));
                        return;
                      }
                    } else if (isRooms) {
                      const roomHub = hostedPages.find((p: any) => Array.isArray(p?.roomsQrItems) && p.roomsQrItems.length > 0);
                      const singleRoomItems = hostedPages
                        .filter((p: any) => p && p.pageType === 'room' && Array.isArray(p.roomsQrItems))
                        .flatMap((p: any) => p.roomsQrItems);
                      const mergedRoomsMap = new Map<string, any>();
                      for (const rm of [
                        ...(Array.isArray(bData.roomsQrItems) ? bData.roomsQrItems : []),
                        ...(Array.isArray(roomHub?.roomsQrItems) ? roomHub.roomsQrItems : []),
                        ...singleRoomItems,
                      ]) {
                        if (rm && rm.id && !mergedRoomsMap.has(rm.id)) mergedRoomsMap.set(rm.id, rm);
                      }
                      const rooms = Array.from(mergedRoomsMap.values());
                      if (rooms.length > 0) {
                        if (normFetchId.includes('room') && !normFetchId.includes('rooms-hub') && !normFetchId.includes('room-hub') && normFetchId !== 'rooms') {
                          const rawTarget = fetchId.toLowerCase().replace(/^room-/, '').replace(/^qr-/, '');
                          const singleRoom = rooms.find((r: any) => {
                            const rId = String(r.id || '').toLowerCase();
                            const rRaw = rId.replace(/^room-/, '').replace(/^qr-/, '');
                            return rId === fetchId.toLowerCase() || rRaw === rawTarget || `room-${rId}` === fetchId.toLowerCase();
                          });
                          if (singleRoom) {
                            finishWithPage(QRHostingService.convertRoomToHostedPage(singleRoom, profile));
                            return;
                          }
                        }
                        finishWithPage(QRHostingService.convertRoomsHubToHostedPage(rooms, profile));
                        return;
                      }
                    } else if (isStock) {
                      const catMap = new Map<string, string>();
                      for (const c of (Array.isArray(bData.productCategories) ? bData.productCategories : [])) {
                        if (c?.id && c?.name) catMap.set(String(c.id), String(c.name));
                      }
                      const invProducts = Array.isArray(bData.inventoryProducts) ? bData.inventoryProducts : [];
                      finishWithPage(
                        QRHostingService.convertStockCatalogToHostedPage(profile, undefined, invProducts, catMap)
                      );
                      return;
                    } else if (isCustomerOrders) {
                      const bizPage = QRHostingService.convertBackupToHostedPage(bData);
                      const rooms = Array.isArray(bData.roomsQrItems) ? bData.roomsQrItems : [];
                      finishWithPage(QRHostingService.convertCustomerOrdersToHostedPage(profile, bizPage, rooms));
                      return;
                    } else if (isBiz) {
                      const bizPage = QRHostingService.convertBackupToHostedPage(bData);
                      if (bizPage && hasMeaningfulQrData(bizPage)) {
                        finishWithPage({ ...bizPage, id: fetchId });
                        return;
                      }
                    }
                  }
                } catch (_) {}
              }

              // If SSR injected meaningful data, preserve it instead of clobbering with empty shell
              if (hasValidInitialSsr) {
                finishWithPage(initialSsrPage);
                return;
              }

              // Same-device owner fallback only when viewing own email or without conflicting email param
              if (tryLocalOwnerFallback()) {
                resolved = true;
                setIsCustomerDataResolving(false);
                return;
              }

              // If not found with data anywhere, preserve minimal remotePage if present, else render clean fallback
              finishWithPage(remotePage || buildFallbackCleanPage());
            })
            .catch(() => {
              if (cancelled) return;
              clearTimeout(watchdogTimer);
              if (hasValidInitialSsr) {
                finishWithPage(initialSsrPage);
              } else if (!tryLocalOwnerFallback()) {
                finishWithPage(buildFallbackCleanPage());
              } else {
                resolved = true;
                setIsCustomerDataResolving(false);
              }
            });

          return () => {
            cancelled = true;
            clearTimeout(watchdogTimer);
          };
        } else {
          const nowIso = new Date().toISOString();
          const fallbackCleanPage: QRCodeHostedPage = {
            id: fetchId,
            title: isCustomerOrders ? 'Customer Orders' : isRooms ? 'Rooms & Prices' : 'Briivu Business',
            tagline: isCustomerOrders ? 'Order menu items, book rooms & request services' : 'Welcome to our official business page',
            description: '',
            pageType: isCustomerOrders
              ? 'customer_orders'
              : isRooms
              ? 'rooms_hub'
              : isEvents
              ? 'events_hub'
              : isSocials
              ? 'socials_hub'
              : isWebsites
              ? 'websites_hub'
              : 'menu',
            accentColor: '#059669',
            theme: 'emerald',
            phone: '',
            whatsapp: '',
            email: emailFromUrl || '',
            address: '',
            currency: 'UGX',
            allowWhatsAppOrdering: true,
            allowCustomerOrdering: true,
            photos: [],
            menuCategories: ['All'],
            menuItems: [],
            websitesQrItems: [],
            socialsQrItems: [],
            eventsQrItems: [],
            roomsQrItems: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setActiveCustomerPage(fallbackCleanPage);
          setIsCustomerDataResolving(false);
        }
      }
    }
  }, []);

  // Sync dark mode class on <html> and <body>
  useEffect(() => {
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
    }
  }, [settings.darkMode]);

  // Online / Offline listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Automatically back up local stock changes to Google Drive when connected
  useEffect(() => {
    if (isCustomerPathFromUrl()) return;
    GoogleDriveService.initAutoSyncListener();
  }, []);

  // Sync active Play Store subscription first, then initialize Google AdMob only for non-subscribers
  useEffect(() => {
    if (isCustomerPathFromUrl()) return;
    let active = true;
    let resumeHandle: { remove: () => Promise<void> } | null = null;
    let syncInFlight = false;
    let lastSyncAt = 0;

    const syncSubscriptionAndAds = async () => {
      const now = Date.now();
      if (syncInFlight || now - lastSyncAt < 3000) return;
      syncInFlight = true;
      lastSyncAt = now;
      try {
        try {
          await PlayBillingService.syncActiveSubscriptionSilently();
        } catch {}
        if (!active) return;

        if (!AdMobService.shouldShowAds()) {
          await AdMobService.hideAllAds();
          return;
        }

        AdMobService.initNativeAdMob()
          .then(() => {
            if (!active || !AdMobService.shouldShowAds()) return;
            AdMobService.preloadNativeAdvanced().catch(() => {});
            AdMobService.preloadInterstitial().catch(() => {});
          })
          .catch(console.error);
      } finally {
        syncInFlight = false;
      }
    };

    const timer = window.setTimeout(() => {
      if (active) syncSubscriptionAndAds();
    }, 350);

    try {
      CapApp.addListener('appStateChange', (state) => {
        if (state.isActive) {
          window.setTimeout(() => {
            if (active) syncSubscriptionAndAds();
          }, 500);
        }
      })
        .then((handle) => {
          resumeHandle = handle;
        })
        .catch(() => {});
    } catch {}

    return () => {
      active = false;
      window.clearTimeout(timer);
      if (resumeHandle) {
        resumeHandle.remove().catch(() => {});
      }
    };
  }, []);

  // Google Play In-App Updates API: check on startup, resume, and manual triggers
  useEffect(() => {
    if (isCustomerPathFromUrl()) return;

    let active = true;
    let lastCheckedAt = 0;
    let stateListenerHandle: { remove: () => Promise<void> } | null = null;
    let appResumeHandle: { remove: () => Promise<void> } | null = null;

    const runUpdateCheck = async (forcePrompt: boolean) => {
      if (!active || !PlayUpdateService.isAndroidNative()) return;
      const now = Date.now();
      if (!forcePrompt && now - lastCheckedAt < 15 * 60 * 1000) {
        return;
      }
      lastCheckedAt = now;

      try {
        const [verInfo, updateInfo] = await Promise.all([
          PlayUpdateService.getAppVersionInfo(),
          PlayUpdateService.checkForUpdate(),
        ]);
        if (!active) return;

        if (verInfo?.versionName) {
          setInstalledVersionName(verInfo.versionName);
        }

        const needsAction = Boolean(
          updateInfo.downloaded ||
            updateInfo.installStatus === PLAY_INSTALL_STATUS.DOWNLOADED ||
            updateInfo.developerTriggeredUpdateInProgress ||
            updateInfo.updateAvailable
        );

        if (needsAction) {
          setPlayUpdateInfo(updateInfo);
          setPlayUpdateError(null);
          if (forcePrompt || PlayUpdateService.shouldAutoPrompt(updateInfo)) {
            setIsPlayUpdateModalOpen(true);
          }
        }
      } catch (err) {
        console.warn('[PlayUpdate] Update check note:', err);
      }
    };

    PlayUpdateService.addStateListener((event) => {
      if (!active) return;
      setPlayUpdateState(event);
      if (event.downloaded || event.installStatus === PLAY_INSTALL_STATUS.DOWNLOADED) {
        setPlayUpdateInfo((prev) =>
          prev
            ? { ...prev, downloaded: true, installStatus: PLAY_INSTALL_STATUS.DOWNLOADED }
            : {
                apiAvailable: true,
                updateAvailable: true,
                downloaded: true,
                installStatus: PLAY_INSTALL_STATUS.DOWNLOADED,
                availableVersionCode: event.availableVersionCode,
              }
        );
        setPlayUpdateError(null);
        setIsPlayUpdateModalOpen(true);
      } else if (event.installed) {
        setIsPlayUpdateModalOpen(false);
      } else if (event.failed) {
        setPlayUpdateError('Update download could not be completed. You can update directly from Google Play.');
      }
    }).then((handle) => {
      stateListenerHandle = handle;
    });

    const handleManualOpenEvent = (e: Event) => {
      const custom = e as CustomEvent<{ info?: PlayUpdateInfo }>;
      if (custom.detail?.info) {
        setPlayUpdateInfo(custom.detail.info);
        setPlayUpdateError(null);
        setIsPlayUpdateModalOpen(true);
      } else {
        runUpdateCheck(true);
      }
    };
    window.addEventListener('brivu_open_play_update_modal', handleManualOpenEvent);

    try {
      CapApp.addListener('appStateChange', (state) => {
        if (state.isActive) {
          runUpdateCheck(false);
        }
      }).then((handle) => {
        appResumeHandle = handle;
      }).catch(() => {});
    } catch {
      // Ignore on web
    }

    const startupTimer = setTimeout(() => {
      runUpdateCheck(false);
    }, 2500);

    return () => {
      active = false;
      clearTimeout(startupTimer);
      window.removeEventListener('brivu_open_play_update_modal', handleManualOpenEvent);
      if (stateListenerHandle) {
        stateListenerHandle.remove().catch(() => {});
      }
      if (appResumeHandle) {
        appResumeHandle.remove().catch(() => {});
      }
    };
  }, []);

  // Setup global interaction tracking on mount
  useEffect(() => {
    if (isCustomerPathFromUrl()) return;
    // Track user clicks / taps to trigger an ad popup every 25 interactions
    const handleGlobalInteraction = () => {
      AdMobService.recordInteraction();
    };

    window.addEventListener('click', handleGlobalInteraction, { passive: true });

    return () => {
      window.removeEventListener('click', handleGlobalInteraction);
    };
  }, []);

  // Free Trial (7 Days) and Grace Period (7 Days) lifecycle management
  useEffect(() => {
    const showGracePurgedNoticeIfNeeded = (customMessage?: string) => {
      try {
        if (isCustomerPathFromUrl()) return;
        const alreadyShown = localStorage.getItem('quickreceipt_grace_purged_notice_shown_v1') === 'true';
        if (alreadyShown) return;
        localStorage.setItem('quickreceipt_grace_purged_notice_shown_v1', 'true');
        const msg =
          customMessage ||
          'Your trial ended. Please you are advised to upgrade to a Basic plan to continue hosting your QR codes info. Thank you.';
        setGraceExpiredMessage(msg);
        setGraceExpiredNoticeOpen(true);
        PushNotificationService.triggerBusinessAlert({
          title: 'Trial Ended',
          body: msg,
          type: 'debt_reminder',
          actionUrl: 'upgrade',
        }).catch(() => {});
      } catch {}
    };

    const handleGracePurgedEvent = (e: Event) => {
      const detail = (e as CustomEvent<any>)?.detail;
      window.dispatchEvent(new CustomEvent('brivu_data_restored'));
      if (!StorageService.isSubscribed()) {
        showGracePurgedNoticeIfNeeded(detail?.message);
      }
    };

    window.addEventListener('brivu_grace_expired_purged', handleGracePurgedEvent);

    const handleSubscriptionLifecycle = async () => {
      try {
        const playCheck = await PlayBillingService.verifyAndSyncSubscriptionSilently(true).catch(() => ({
          active: StorageService.isSubscribed(),
          verifiedFromPlay: false,
        }));
        const serverSync = await CloudflareService.syncSubscriptionStatusToCloud({
          playVerifiedNoPurchase: playCheck.verifiedFromPlay && !playCheck.active,
        }).catch(() => null);
        const status = StorageService.getTrialStatus();

        // 1. If subscribed locally, on Google Play, or on Cloudflare D1, hide ads and NEVER purge
        const isConfirmedSubscriber = Boolean(
          status.subscribed ||
            playCheck.active ||
            serverSync?.isSubscribed ||
            serverSync?.trialInfo?.isSubscribed
        );
        if (isConfirmedSubscriber) {
          setGraceExpiredNoticeOpen(false);
          AdMobService.hideAllAds().catch(() => {});
          return;
        }

        // 2. Safety gate: never purge while offline, when Android Play Billing couldn't respond, or when signed-in server check failed
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const playUnavailableOnAndroid = PlayBillingService.isAndroid() && !playCheck.verifiedFromPlay;
        const signedInEmail = StorageService.getAuthenticatedEmail();
        const serverVerificationMissing = Boolean(signedInEmail && !serverSync?.success);

        if (isOffline || playUnavailableOnAndroid || serverVerificationMissing) {
          return;
        }

        // 3. Handle Grace Period Expiry ONLY when verified not subscribed on both Google Play and Cloudflare
        const isGraceOver = Boolean(
          signedInEmail
            ? serverSync?.gracePeriodExpired && !serverSync?.isSubscribed
            : status.isGracePeriodExpired
        );
        if (isGraceOver) {
          const alreadyWiped = localStorage.getItem('quickreceipt_cloud_wiped_v1') === 'true';
          const hasResidualQr = StorageService.hasLocalQrAssets();
          if (!alreadyWiped || hasResidualQr || serverSync?.purged) {
            if (!alreadyWiped || hasResidualQr) {
              const purgeResult = await StorageService.purgeAllCloudData();
              if (!purgeResult.success) return;
            } else {
              StorageService.clearLocalQrData();
            }
            window.dispatchEvent(new CustomEvent('brivu_data_restored'));
            showGracePurgedNoticeIfNeeded(serverSync?.message);
          } else {
            showGracePurgedNoticeIfNeeded(serverSync?.message);
          }
          return;
        }

        // 3. Handle reminder triggers for active 7-day free trial or 7-day grace period (never for active subscribers)
        if (isConfirmedSubscriber || status.subscribed || StorageService.isSubscribed()) {
          return;
        }
        const daysSinceInstall = status.daysSinceInstall;
        // Trigger reminder on days 0, 2, 4, 6, 7 (Trial) and days 8, 10, 12, 14 (Grace Period)
        const isReminderDay = [0, 2, 4, 6, 7, 8, 10, 12, 14].includes(daysSinceInstall);
        if (isReminderDay) {
          const lastAlertDay = localStorage.getItem('quickreceipt_last_alert_day_v1');
          if (lastAlertDay !== String(daysSinceInstall)) {
            // Mark alert shown for this day
            localStorage.setItem('quickreceipt_last_alert_day_v1', String(daysSinceInstall));

            if (status.isFreeTrial && !status.subscribed && !StorageService.isSubscribed()) {
              const remaining = status.remainingTrialDays;
              const title = 'Free Trial Remaining';
              const message = `Your Briivu 7-Day Free Trial is remaining with ${remaining} days! Subscribe to a paid plan to keep your automatic cloud backup and keep qr code and business info hosting working.`;

              // Send native local notification alert to notification box only
              PushNotificationService.triggerBusinessAlert({
                title: `🎁 ${title}: ${remaining} Days Left`,
                body: message,
                type: 'sale',
              }).catch(() => {});
            } else if (status.isGracePeriod && !status.subscribed && !StorageService.isSubscribed()) {
              const remaining = status.remainingGraceDays;
              const title = 'Grace Period Warning';
              const message = `You have ${remaining} remaining days for your grace period. If you don't subscribe, all your QR code info and photos will be automatically deleted from the app and from cloud, while receipts remain safe on your device.`;

              // Send native local notification alert to notification box only
              PushNotificationService.triggerBusinessAlert({
                title: `⚠️ ${title}: ${remaining} Days Left`,
                body: message,
                type: 'debt_reminder',
                actionUrl: 'upgrade',
              }).catch(() => {});
            }
          }
        }
      } catch (err) {
        console.warn('Subscription lifecycle handler error:', err);
      }
    };

    // Delay checking slightly to ensure smooth main UI load
    const timer = setTimeout(() => {
      handleSubscriptionLifecycle();
    }, 1500);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('brivu_grace_expired_purged', handleGracePurgedEvent);
    };
  }, []);

  // Handle notification click navigation
  useEffect(() => {
    const handleAlertNavigate = (e: Event) => {
      try {
        const customEvent = e as CustomEvent<string>;
        const url = customEvent.detail;
        if (!url) return;

        if (url.includes('inventory')) {
          handleNavigateToInventory('stock', false, 'products');
        } else if (url.includes('receipt') || url.includes('invoice')) {
          handleNavigate('receipts');
        } else if (url.includes('upgrade') || url.includes('pro') || url.includes('basic')) {
          handleNavigate('upgrade');
        } else if (url.includes('setting')) {
          handleNavigate('settings');
        } else if (url.includes('qr')) {
          handleNavigate('qr-hosting');
        }
      } catch (err) {
        console.warn('[App] Error navigating from notification event:', err);
      }
    };

    const handleOpenOrdersRooms = () => {
      try {
        sessionStorage.setItem('brivu_orders_target_workspace_tab', 'rooms');
      } catch {}
      handleNavigateToInventory('orders', false, 'products');
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('brivu_open_orders_rooms'));
      }, 60);
    };

    window.addEventListener('brivu_navigate_alert', handleAlertNavigate);
    window.addEventListener('brivu_navigate_orders_rooms', handleOpenOrdersRooms);
    return () => {
      window.removeEventListener('brivu_navigate_alert', handleAlertNavigate);
      window.removeEventListener('brivu_navigate_orders_rooms', handleOpenOrdersRooms);
    };
  }, []);

  // Reload data from storage
  const refreshData = useCallback(() => {
    setActiveBranchId(StorageService.getActiveBranchId());
    setBusiness(StorageService.getProfile());
    setSettings(StorageService.getSettings());
    const all = StorageService.getReceipts();
    setReceipts(all);
    setStats(StorageService.getStats());
    setInventoryCount(StorageService.getInventoryProducts().length);
    setLockConfig(StorageService.getAppLockConfig());
  }, []);

  // Listen for data restoration & receipt events globally to refresh state instantly
  useEffect(() => {
    let moreFeaturesSyncTimer: number | null = null;
    const handleDataRestored = () => {
      refreshData();
    };
    const handleMoreFeaturesChanged = () => {
      refreshData();
      const ent = StorageService.getEntitlements();
      const session = StorageService.getAuthSession();
      if (ent.autoCloudSync && session?.sessionToken) {
        if (moreFeaturesSyncTimer) window.clearTimeout(moreFeaturesSyncTimer);
        moreFeaturesSyncTimer = window.setTimeout(() => {
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }, 700);
      }
    };
    window.addEventListener('brivu_data_restored', handleDataRestored);
    window.addEventListener('brivu_data_refreshed', handleDataRestored);
    window.addEventListener('brivu_receipts_changed', handleDataRestored);
    window.addEventListener('brivu_branch_changed', handleDataRestored);
    window.addEventListener('brivu_more_features_changed', handleMoreFeaturesChanged);
    window.addEventListener('storage', handleDataRestored);
    return () => {
      if (moreFeaturesSyncTimer) window.clearTimeout(moreFeaturesSyncTimer);
      window.removeEventListener('brivu_data_restored', handleDataRestored);
      window.removeEventListener('brivu_data_refreshed', handleDataRestored);
      window.removeEventListener('brivu_receipts_changed', handleDataRestored);
      window.removeEventListener('brivu_branch_changed', handleDataRestored);
      window.removeEventListener('brivu_more_features_changed', handleMoreFeaturesChanged);
      window.removeEventListener('storage', handleDataRestored);
    };
  }, [refreshData]);

  // Automatic cash register shift scheduler (auto-open & auto-close shifts on configured times)
  useEffect(() => {
    const runAutoRegisters = () => {
      try {
        StorageService.processAutoCashRegisters();
      } catch {
        // non-blocking
      }
    };
    runAutoRegisters();
    const timer = window.setInterval(runAutoRegisters, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // App Lock Lifecycle: automatically enforce auto-lock on app launch, background/resume, reload, or visibility change
  useEffect(() => {
    let lastBackgroundTimestamp = 0;
    let lastResumeTimestamp = 0;

    const handleAppGoingBackground = () => {
      lastBackgroundTimestamp = Date.now();
      const currentCfg = StorageService.getAppLockConfig();
      if (currentCfg?.isEnabled && currentCfg?.pin && currentCfg?.autoLockOnExit !== false) {
        StorageService.setAppLocked(true);
        setIsAppLocked(true);
      }
    };

    const handleAppResuming = async () => {
      const now = Date.now();
      // Deduplicate simultaneous visibilitychange + Capacitor appStateChange events on Android reopen
      if (now - lastResumeTimestamp < 1200) return;
      lastResumeTimestamp = now;

      // Validate persisted Brivu session silently on app resume (deferred slightly off first frame)
      window.setTimeout(() => {
        BrivuAuthService.validateSession().catch(() => {});
      }, 400);

      const currentCfg = StorageService.getAppLockConfig();
      setLockConfig(currentCfg);

      // Check if the customer QR public view or public legal page is active
      const isPublic = isCustomerPathFromUrl() || Boolean(getLegalRouteFromUrl());

      if (isPublic) return;

      // If user has not yet filled their business details (owners only), show business profile page on every open/reopen
      const curAuthUser = BrivuAuthService.getCurrentUser();
      if (!curAuthUser?.isWorkerSession && !curAuthUser?.isAssignedAdmin && !StorageService.hasFilledBusinessDetails()) {
        if (!StorageService.consumeSystemActionActive() && !StorageService.isSystemActionActive()) {
          setActiveScreen('profile');
        }
      }

      if (currentCfg?.isEnabled && currentCfg.pin && currentCfg.autoLockOnExit !== false) {
        // If returning from system dialog (e.g. file picker / share sheet / native Google chooser), do not lock
        if (StorageService.consumeSystemActionActive()) {
          return;
        }

        // Lock the app on every resume/reopen when App Lock is active
        StorageService.setAppLocked(true);
        setIsAppLocked(true);
      }
    };

    // 1. Web visibility change (works across browsers, PWAs, WebViews)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleAppGoingBackground();
      } else if (document.visibilityState === 'visible') {
        handleAppResuming();
      }
    };

    // 2. Native Capacitor App State Change
    let capListenerHandle: any = null;
    try {
      CapApp.addListener('appStateChange', (state) => {
        if (!state.isActive) {
          handleAppGoingBackground();
        } else {
          handleAppResuming();
        }
      }).then((handle) => {
        capListenerHandle = handle;
      }).catch((err) => {
        console.warn('[AppLock] CapApp listener note:', err);
      });
    } catch (capErr) {
      console.warn('[AppLock] CapApp setup note:', capErr);
    }

    // Validate persisted Brivu session and pre-warm Google Auth config on startup (non-blocking)
    let stopSessionMonitor = () => {};
    if (!isCustomerPathFromUrl()) {
      BrivuAuthService.validateSession().catch(() => {});
      BrivuAuthService.getGoogleWebClientId().catch(() => {});
      stopSessionMonitor = BrivuAuthService.startSessionMonitor();
    }

    const initialAuthUser = BrivuAuthService.getCurrentUser();
    const wasWorkerSessionRef = {
      current: Boolean(initialAuthUser?.isWorkerSession && !initialAuthUser?.isAssignedAdmin),
    };
    const prevWorkerIdentityRef = {
      current:
        initialAuthUser?.isWorkerSession && !initialAuthUser?.isAssignedAdmin
          ? `${initialAuthUser.id || initialAuthUser.email || ''}::${initialAuthUser.workerId || ''}`
          : null,
    };

    const handleUserUpdatedSync = (e?: Event) => {
      refreshData();
      const detail = (e as CustomEvent<any>)?.detail;
      if (detail?.isWorkerSession && !detail?.isAssignedAdmin) {
        wasWorkerSessionRef.current = true;
        const nextWorkerIdentity = `${detail.id || detail.email || ''}::${detail.workerId || ''}`;
        const isFreshWorkerLogin =
          e?.type === 'brivu_auth_changed' &&
          prevWorkerIdentityRef.current !== nextWorkerIdentity;
        prevWorkerIdentityRef.current = nextWorkerIdentity;

        const ctx = StorageService.getActiveActorContext();
        const bType = StorageService.getProfile()?.businessType;
        const enabledCount = countEnabledWorkerPages(ctx.allowedPages, bType);
        const curScreen = activeScreenRef.current;
        const curInvTab = inventoryTabRef.current;
        const tabToPageMap: Partial<Record<InventoryTab, WorkerPageKey>> = {
          orders: 'orders',
          myBusiness: 'services',
          services: 'services',
          sales: 'sales',
          stock: 'stock',
          shoppingList: 'shoppingList',
          expense: 'expense',
          debts: 'debts',
          report: 'report',
          customers: 'customers',
          workers: 'workers',
        };
        const currentPageStillAllowed =
          curScreen === 'qr-customer-view' ||
          (curScreen === 'home' && enabledCount !== 1) ||
          (curScreen === 'qr-hosting' && ctx.allowedPages.qrHosting) ||
          (curScreen === 'sector-workspace' && ctx.allowedPages.sectorWorkspace) ||
          (['receipts-invoices', 'create-receipt', 'receipts', 'create-invoice', 'invoices', 'create-quotation', 'quotations', 'preview-receipt'].includes(curScreen) &&
            ctx.allowedPages.receipts) ||
          (curScreen === 'inventory' && Boolean(tabToPageMap[curInvTab] && ctx.allowedPages[tabToPageMap[curInvTab]!]));

        if (isFreshWorkerLogin || !currentPageStillAllowed) {
          if (enabledCount !== 1) {
            setActiveScreen('home');
          } else {
            const first = getFirstAllowedWorkerTarget(ctx.allowedPages, bType);
            if (first.screen === 'inventory') {
              setInventoryInitialTab((first.tab as InventoryTab) || 'orders');
              setInventoryInitialCategory(first.category || 'products');
              setInventoryCategory(first.category || 'products');
              setInventoryNavKey((prev) => prev + 1);
              setActiveScreen('inventory');
            } else {
              setActiveScreen(first.screen);
            }
          }
        }
      } else if ((e?.type === 'brivu_auth_changed' && !detail) || e?.type === 'brivu_auth_expired') {
        const wasWorker = wasWorkerSessionRef.current;
        wasWorkerSessionRef.current = false;
        prevWorkerIdentityRef.current = null;
        if (wasWorker) {
          setInventoryInitialTab('stock');
          setInventoryInitialCategory(null);
          setInventoryCategory(null);
          setActiveScreen('home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          window.setTimeout(() => {
            window.dispatchEvent(new CustomEvent('brivu_open_auth_modal'));
          }, 80);
        }
      } else if (detail) {
        wasWorkerSessionRef.current = false;
        prevWorkerIdentityRef.current = null;
        if (
          detail.isAssignedAdmin &&
          e?.type === 'brivu_auth_changed' &&
          ['onboarding-business-type', 'onboarding-preferences', 'profile', 'upgrade', 'app-lock-setup'].includes(activeScreenRef.current)
        ) {
          setActiveScreen('home');
        }
      }
    };
    window.addEventListener('brivu_auth_changed', handleUserUpdatedSync);
    window.addEventListener('brivu_auth_expired', handleUserUpdatedSync);
    window.addEventListener('brivu_data_refreshed', handleUserUpdatedSync);
    window.addEventListener('storage', handleUserUpdatedSync);

    // 3. Pagehide / beforeunload listeners (clean web unload)
    const handlePageHide = () => {
      handleAppGoingBackground();
    };

    // 4. File input click interceptor to prevent file picking from triggering app lock on return
    const handleFileInputClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'file' ||
         target.closest('input[type="file"]') ||
         target.getAttribute('type') === 'file')
      ) {
        StorageService.markSystemActionActive(60000);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    document.addEventListener('click', handleFileInputClick, true);

    return () => {
      stopSessionMonitor();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      document.removeEventListener('click', handleFileInputClick, true);
      window.removeEventListener('brivu_auth_changed', handleUserUpdatedSync);
      window.removeEventListener('brivu_auth_expired', handleUserUpdatedSync);
      window.removeEventListener('brivu_data_refreshed', handleUserUpdatedSync);
      window.removeEventListener('storage', handleUserUpdatedSync);
      if (capListenerHandle && typeof capListenerHandle.remove === 'function') {
        capListenerHandle.remove();
      }
    };
  }, []);

  // Real-Time Order Sync Service (incremental polling + offline queue + multi-tab broadcast)
  useEffect(() => {
    if (isCustomerPathFromUrl()) return;
    let stopSync = () => {};
    const syncLifecycle = () => {
      stopSync();
      if (StorageService.getAuthSession()?.sessionToken) {
        stopSync = OrderSyncService.start();
      }
    };
    syncLifecycle();
    const runAutoCheckoutSweep = () => {
      void OrderService.processExpiredRoomCheckouts().catch(() => {});
    };
    const handleVisibilitySweep = () => {
      if (document.visibilityState === 'visible') {
        runAutoCheckoutSweep();
      }
    };
    runAutoCheckoutSweep();
    const autoCheckoutTimer = window.setInterval(runAutoCheckoutSweep, 15000);
    window.addEventListener('focus', runAutoCheckoutSweep);
    document.addEventListener('visibilitychange', handleVisibilitySweep);
    window.addEventListener('brivu_auth_changed', syncLifecycle);
    window.addEventListener('brivu_auth_expired', syncLifecycle);
    const stopEfrisAutoSync = IntegrationsService.initAutoSyncListener();
    return () => {
      stopEfrisAutoSync();
      stopSync();
      window.clearInterval(autoCheckoutTimer);
      window.removeEventListener('focus', runAutoCheckoutSweep);
      document.removeEventListener('visibilitychange', handleVisibilitySweep);
      window.removeEventListener('brivu_auth_changed', syncLifecycle);
      window.removeEventListener('brivu_auth_expired', syncLifecycle);
    };
  }, []);

  useEffect(() => {
    OrderSyncService.setFastMode(activeScreen === 'inventory' && inventoryInitialTab === 'orders');
  }, [activeScreen, inventoryInitialTab]);

  // Hardware Back Button handling on Android / Capacitor devices
  useEffect(() => {
    let backListenerHandle: any = null;
    try {
      CapApp.addListener('backButton', () => {
        const smsBackEvt = new CustomEvent('briivu-sms-back', { cancelable: true });
        window.dispatchEvent(smsBackEvt);
        if (smsBackEvt.defaultPrevented) {
          return;
        }
        if (smsLaunchCtx?.isStandaloneSmsLauncher) {
          CapApp.exitApp();
          return;
        }
        const curBackUser = BrivuAuthService.getCurrentUser();
        if (curBackUser?.isWorkerSession && !curBackUser?.isAssignedAdmin) {
          const ctx = StorageService.getActiveActorContext();
          if (countEnabledWorkerPages(ctx.allowedPages) > 1 && activeScreen !== 'home') {
            handleNavigate('home');
          } else {
            CapApp.exitApp();
          }
        } else if (activeScreen === 'home') {
          CapApp.exitApp();
        } else if (activeScreen === 'qr-hosting' && qrReturnToHotelMenu) {
          handleNavigate('hotel-menu');
        } else if (
          [
            'create-receipt',
            'receipts',
            'create-invoice',
            'invoices',
            'create-quotation',
            'quotations',
            'preview-receipt',
            'templates',
            'settings',
            'profile',
            'inventory',
            'hotel-menu',
            'sector-workspace',
            'qr-hosting',
            'upgrade',
            'app-lock-setup',
            'cloud-backup',
            'google-drive-sync',
            'integrations',
            'bulk-sms',
            'receipts-invoices',
          ].includes(activeScreen)
        ) {
          handleNavigate('home');
        } else if (previousScreen && previousScreen !== activeScreen) {
          handleNavigate(previousScreen);
        } else {
          handleNavigate('home');
        }
      }).then((handle) => {
        backListenerHandle = handle;
      }).catch((err) => {
        console.warn('[App] BackButton listener note:', err);
      });
    } catch (err) {
      console.warn('[App] BackButton setup note:', err);
    }

    return () => {
      if (backListenerHandle && typeof backListenerHandle.remove === 'function') {
        backListenerHandle.remove();
      }
    };
  }, [activeScreen, previousScreen, qrReturnToHotelMenu, smsLaunchCtx]);

  // Handler to navigate
  const handleNavigate = (screen: ActiveScreen) => {
    const curUser = BrivuAuthService.getCurrentUser();
    const isWorker = Boolean(curUser?.isWorkerSession && !curUser?.isAssignedAdmin);
    const isAssignedAdmin = Boolean(curUser?.isAssignedAdmin);
    const ownerOnlyScreens: ActiveScreen[] = [
      'profile',
      'templates',
      'settings',
      'upgrade',
      'app-lock-setup',
      'cloud-backup',
      'google-drive-sync',
      'integrations',
      'bulk-sms',
      'onboarding-business-type',
      'onboarding-preferences',
      'hotel-menu',
    ];
    if (isAssignedAdmin && screen !== 'qr-customer-view') {
      if (
        !StorageService.canAdminView() ||
        ['upgrade', 'app-lock-setup', 'onboarding-business-type', 'onboarding-preferences'].includes(screen)
      ) {
        setActiveScreen('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (isWorker && screen !== 'qr-customer-view') {
      const ctx = StorageService.getActiveActorContext();
      const ap = ctx.allowedPages;
      const bType = StorageService.getProfile()?.businessType;
      const enabledCount = countEnabledWorkerPages(ap, bType);
      const isReceiptScreen = [
        'receipts-invoices',
        'create-receipt',
        'receipts',
        'create-invoice',
        'invoices',
        'create-quotation',
        'quotations',
        'preview-receipt',
      ].includes(screen);

      const allowedScreen =
        !ownerOnlyScreens.includes(screen) &&
        ((screen === 'home' && enabledCount !== 1) ||
          (screen === 'qr-hosting' && ap.qrHosting) ||
          (screen === 'sector-workspace' && ap.sectorWorkspace) ||
          (isReceiptScreen && ap.receipts));

      if (!allowedScreen) {
        if (enabledCount !== 1) {
          setActiveScreen('home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const first = getFirstAllowedWorkerTarget(ap, bType);
        if (first.screen === 'inventory') {
          handleNavigateToInventory((first.tab as InventoryTab) || 'orders', false, first.category || 'products');
        } else {
          setActiveScreen(first.screen);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
    }
    const resolvedScreen: ActiveScreen = screen === 'inventory' ? 'home' : screen;
    if (activeScreen !== resolvedScreen && activeScreen !== 'upgrade') {
      setPreviousScreen(activeScreen);
    }
    if (resolvedScreen !== 'preview-receipt') {
      setSelectedReceipt(null);
      setDuplicateSeed(null);
    }
    if (resolvedScreen === 'qr-hosting') {
      setQrInitialCategory(null);
      setQrReturnToHotelMenu(false);
    } else if (resolvedScreen !== 'qr-customer-view') {
      setQrReturnToHotelMenu(false);
    }
    if (resolvedScreen === 'more-features') {
      setMoreFeaturesInitialKey(null);
    }
    if (resolvedScreen === 'integrations') {
      setIntegrationsInitialTab('hub');
    }
    if (resolvedScreen === 'create-receipt') {
      setReceiptTab('create');
    } else if (resolvedScreen === 'receipts') {
      setReceiptTab('list');
    } else if (resolvedScreen === 'create-invoice') {
      setInvoiceTab('create');
    } else if (resolvedScreen === 'invoices') {
      setInvoiceTab('list');
    } else if (resolvedScreen === 'create-quotation') {
      setQuotationTab('create');
    } else if (resolvedScreen === 'quotations') {
      setQuotationTab('list');
    }
    setActiveScreen(resolvedScreen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateToInventory = (
    tab: InventoryTab = 'stock',
    showAddInline: boolean = false,
    explicitCategory?: 'products' | 'money' | 'people' | null
  ) => {
    let targetTab = tab;
    let targetCategory = explicitCategory;
    const curUser = BrivuAuthService.getCurrentUser();
    if (curUser?.isAssignedAdmin && !StorageService.canAdminView()) {
      setActiveScreen('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (curUser?.isWorkerSession && !curUser?.isAssignedAdmin) {
      const ctx = StorageService.getActiveActorContext();
      const bType = StorageService.getProfile()?.businessType;
      if (countEnabledWorkerPages(ctx.allowedPages, bType) === 0) {
        setActiveScreen('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const tabToPageMap: Partial<Record<InventoryTab, WorkerPageKey>> = {
        orders: 'orders',
        myBusiness: 'services',
        services: 'services',
        sales: 'sales',
        stock: 'stock',
        shoppingList: 'shoppingList',
        expense: 'expense',
        debts: 'debts',
        report: 'report',
        customers: 'customers',
        workers: 'workers',
      };
      const pageKey = tabToPageMap[targetTab];
      if (!pageKey || !ctx.allowedPages[pageKey]) {
        const first = getFirstAllowedWorkerTarget(ctx.allowedPages, bType);
        if (first.screen !== 'inventory') {
          handleNavigate(first.screen);
          return;
        }
        targetTab = (first.tab as InventoryTab) || 'orders';
        targetCategory = first.category || 'products';
      }
    }
    setInventoryInitialTab(targetTab);
    setInventoryInitialIsPosMode(false);
    setInventoryShowAddInline(showAddInline);
    setSelectedReceipt(null);
    setDuplicateSeed(null);
    setInventoryEntryOrigin('home');
    setInventoryNavKey((prev) => prev + 1);
    if (targetCategory !== undefined) {
      setInventoryInitialCategory(targetCategory);
      setInventoryCategory(targetCategory);
    } else if (targetTab === 'expense' || targetTab === 'debts' || targetTab === 'report') {
      setInventoryInitialCategory('money');
      setInventoryCategory('money');
    } else if (targetTab === 'customers' || targetTab === 'agents' || targetTab === 'workers' || targetTab === 'classes') {
      setInventoryInitialCategory('people');
      setInventoryCategory('people');
    } else if (targetTab === 'stock' || targetTab === 'sales' || targetTab === 'shoppingList' || targetTab === 'orders' || targetTab === 'services') {
      setInventoryInitialCategory('products');
      setInventoryCategory('products');
    } else {
      setInventoryInitialCategory(null);
      setInventoryCategory(null);
    }
    setActiveScreen('inventory');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateToQrCategory = (category: QrCategoryId) => {
    if (activeScreen !== 'qr-hosting' && activeScreen !== 'upgrade') {
      setPreviousScreen(activeScreen);
    }
    setQrReturnToHotelMenu(activeScreen === 'hotel-menu');
    setQrInitialCategory(category);
    setActiveScreen('qr-hosting');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateToSectorWorkspace = (sectionKey?: string) => {
    const curUser = BrivuAuthService.getCurrentUser();
    if (curUser?.isWorkerSession && !curUser?.isAssignedAdmin) {
      const ctx = StorageService.getActiveActorContext();
      if (!ctx.allowedPages.sectorWorkspace) {
        setActiveScreen('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (activeScreen !== 'sector-workspace' && activeScreen !== 'upgrade') {
      setPreviousScreen(activeScreen);
    }
    setSectorSectionKey(sectionKey);
    setActiveScreen('sector-workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handler when user creates or updates a receipt or invoice
  const handleReceiptSaved = (savedReceipt: Receipt) => {
    refreshData();
    setSelectedReceipt(savedReceipt);
    setDuplicateSeed(null);
    setActiveScreen('preview-receipt');
    // Pop up AdMob Interstitial Ad immediately after save
    AdMobService.showInterstitial('receipt_or_invoice_saved');
  };

  // Handler to open an existing receipt/invoice in preview
  const handleOpenReceipt = (receipt: Receipt) => {
    setSelectedReceipt(receipt);
    setActiveScreen('preview-receipt');
  };

  // Handler to edit a receipt, invoice, or quotation
  const handleEditReceipt = (receipt: Receipt) => {
    setSelectedReceipt(receipt);
    setDuplicateSeed(null);
    if (receipt.documentType === 'quotation') {
      setQuotationTab('create');
      setActiveScreen('create-quotation');
    } else if (receipt.documentType === 'invoice') {
      setInvoiceTab('create');
      setActiveScreen('create-invoice');
    } else {
      setReceiptTab('create');
      setActiveScreen('create-receipt');
    }
  };

  // Handler to duplicate a receipt, invoice, or quotation
  const handleDuplicateReceipt = (receipt: Receipt) => {
    setDuplicateSeed(receipt);
    setSelectedReceipt(null);
    if (receipt.documentType === 'quotation') {
      setQuotationTab('create');
      setActiveScreen('create-quotation');
    } else if (receipt.documentType === 'invoice') {
      setInvoiceTab('create');
      setActiveScreen('create-invoice');
    } else {
      setReceiptTab('create');
      setActiveScreen('create-receipt');
    }
  };

  // Direct share from history or preview
  const handleShareReceipt = async (receipt: Receipt) => {
    try {
      await PdfGenerator.shareReceiptPdf(receipt);
    } catch (err) {
      console.error('Share error:', err);
    }
  };

  // Direct download from history
  const handleDownloadReceipt = async (receipt: Receipt) => {
    try {
      const res = await PdfGenerator.downloadPdf(receipt);
      setAppDownloadModal({
        isOpen: true,
        fileName: res.filename,
        folderName: res.folder || 'Documents/Briivu',
        documentType:
          receipt.documentType === 'quotation'
            ? 'quotation'
            : receipt.documentType === 'invoice'
            ? 'invoice'
            : 'receipt',
        documentNumber: receipt.receiptNumber,
      });
      // Pop up AdMob Interstitial Ad immediately on download
      AdMobService.showInterstitial('receipt_downloaded');
    } catch (err) {
      console.error('Download error:', err);
    }
  };

  // Delete receipt or invoice permanently from local & cloud
  const handleDeleteReceipt = async (id: string) => {
    if (!StorageService.canDeleteRecord('deleteReceipts')) {
      return;
    }
    // 1. Delete locally & immediately update UI state
    StorageService.deleteReceipt(id);
    refreshData();

    // 2. Await cloud wipe
    try {
      await StorageService.deleteReceiptAsync(id);
      refreshData();
    } catch (err) {
      console.warn('Cloud delete background note:', err);
    }
  };

  // Business profile updated
  const handleUpdateBusiness = (updated: BusinessProfile) => {
    const prevCurrency = business.currency;
    StorageService.saveProfile(updated);
    const persisted = StorageService.getProfile();
    StorageService.syncBrandColorsToExistingDocuments(persisted);
    setBusiness(persisted);
    setSelectedReceipt((prev) => {
      if (!prev) return null;
      const refreshed = StorageService.getReceipts().find((r) => r.id === prev.id);
      return (
        refreshed || {
          ...prev,
          accentColor: undefined,
          businessSnapshot: { ...prev.businessSnapshot, ...persisted },
        }
      );
    });
    refreshData();

    const authUser = StorageService.getAuthUser();
    const session = StorageService.getAuthSession();
    if (authUser && session?.sessionToken) {
      CloudflareService.syncUserProfile(authUser, persisted).catch(() => {});
    }

    if (prevCurrency !== persisted.currency && StorageService.isSubscribed() && StorageService.getAuthenticatedEmail()) {
      const rooms = StorageService.getRoomsQrItems();
      if (rooms.length > 0) {
        QRHostingService.syncAllRoomsPages(rooms, persisted).catch(() => {});
      } else {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
    }
  };

  // Settings updated
  const handleUpdateSettings = (updated: AppSettings) => {
    StorageService.saveSettings(updated);
    setSettings(updated);
    refreshData();
  };

  // Template set as default
  const handleSetDefaultTemplate = (
    templateId: ReceiptTemplateId,
    docTypeFilter?: 'receipt' | 'invoice' | 'quotation'
  ) => {
    const updated = { ...settings, defaultTemplate: templateId };
    setSettings(updated);
    StorageService.saveSettings(updated);
    StorageService.applyTemplateToDocuments(templateId, docTypeFilter);
    setSelectedReceipt((prev) => {
      if (!prev) return null;
      const prevDocType = prev.documentType || 'receipt';
      if (docTypeFilter && prevDocType !== docTypeFilter) return prev;
      return { ...prev, template: templateId };
    });
    refreshData();
  };

  // Dark mode toggle in Header
  const handleToggleDarkMode = () => {
    const updated = { ...settings, darkMode: !settings.darkMode };
    setSettings(updated);
    StorageService.saveSettings(updated);
  };

  const isPublicCustomerView = isCustomerPathFromUrl();

  // Standalone Briivu SMS launcher activity — open directly into ordinary SMS inbox
  if (smsLaunchCtx?.isStandaloneSmsLauncher) {
    return (
      <BriivuSmsInboxScreen
        standalone
        initialRecipient={smsLaunchCtx.initialRecipient}
        initialBody={smsLaunchCtx.initialBody}
        darkMode={settings.darkMode}
        onToggleDarkMode={handleToggleDarkMode}
      />
    );
  }

  if (legalRoute) {
    return (
      <PrivacyPolicyModal
        isOpen
        standalonePage
        initialTab={legalRoute}
        onClose={() => {
          setLegalRoute(null);
          if (typeof window !== 'undefined' && window.history?.pushState) {
            window.history.pushState({}, '', '/');
            document.title = 'Briivu - Business, POS & QR Receipt App';
          }
        }}
      />
    );
  }

  // If App PIN is active and app is locked, lock the WHOLE APP completely
  if (!isPublicCustomerView && isAppLocked && lockConfig && lockConfig.isEnabled) {
    return (
      <AppLockScreen
        business={business}
        lockConfig={lockConfig}
        onUnlock={() => {
          setIsAppLocked(false);
          StorageService.setAppLocked(false);
        }}
        onResetPinRequested={() => {
          setIsAppLocked(false);
          setAppLockInitialMode('form');
          setActiveScreen('app-lock-setup');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F9F7] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      {/* Header - shown on all screens except Inventory, Hotel & menu, Sector Workspace, QR Customer View, and Google Drive Sync */}
      {activeScreen !== 'inventory' && activeScreen !== 'hotel-menu' && activeScreen !== 'sector-workspace' && activeScreen !== 'qr-customer-view' && activeScreen !== 'google-drive-sync' && (
        <Header
          business={business}
          darkMode={settings.darkMode}
          isOnline={isOnline}
          currentScreen={activeScreen}
          receiptsCount={receipts.length}
          activeTemplate={settings.defaultTemplate}
          onToggleDarkMode={handleToggleDarkMode}
          onNavigateHome={() => handleNavigate('home')}
          onNavigate={handleNavigate}
          onNavigateToInventory={handleNavigateToInventory}
          onUpdateBusiness={handleUpdateBusiness}
          onLockApp={() => {
            setLockConfig(StorageService.getAppLockConfig());
            setIsAppLocked(true);
          }}
          onOpenQrScanner={() => setIsQrScannerOpen(true)}
          onOpenGoogleDriveSync={() => handleNavigate('google-drive-sync')}
        />
      )}

      {/* Main Screen Content */}
      <main key={`branch-${activeBranchId}`} className={`flex-1 w-full ${activeScreen === 'inventory' || activeScreen === 'hotel-menu' || activeScreen === 'sector-workspace' || activeScreen === 'qr-customer-view' || activeScreen === 'google-drive-sync' ? 'max-w-none p-0' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6'}`}>
        {activeScreen === 'home' && (
          <HomeScreen
            business={business}
            stats={stats}
            activeTemplate={settings.defaultTemplate}
            onNavigate={handleNavigate}
            onNavigateToInventory={handleNavigateToInventory}
            onNavigateToQrCategory={handleNavigateToQrCategory}
            onNavigateToSectorWorkspace={handleNavigateToSectorWorkspace}
            onSelectReceipt={handleOpenReceipt}
            onShareReceipt={handleShareReceipt}
            onOpenCustomerView={(page) => {
              setActiveCustomerPage(page);
              setIsCustomerViewMode(false);
              setActiveScreen('qr-customer-view');
            }}
            onOpenQrScanner={() => setIsQrScannerOpen(true)}
          />
        )}

        {activeScreen === 'receipts-invoices' && (
          <ReceiptsInvoicesScreen
            business={business}
            stats={stats}
            onNavigate={handleNavigate}
            onNavigateHome={() => handleNavigate('home')}
          />
        )}

        {(activeScreen === 'create-receipt' || activeScreen === 'receipts') && (
          <DocumentWorkspaceScreen
            docType="receipt"
            activeTab={receiptTab}
            onTabChange={(tab) => {
              if (tab === 'list') {
                setSelectedReceipt(null);
                setDuplicateSeed(null);
              }
              setReceiptTab(tab);
              setActiveScreen('create-receipt');
            }}
            business={business}
            defaultTemplate={settings.defaultTemplate}
            defaultPaymentMethod={settings.defaultPaymentMethod}
            receipts={receipts}
            editingDocument={selectedReceipt}
            duplicateFromDocument={duplicateSeed}
            onCancel={() => handleNavigate('home')}
            onSaveOnly={() => {
              refreshData();
              setSelectedReceipt(null);
              setDuplicateSeed(null);
              setReceiptTab('list');
              setActiveScreen('create-receipt');
            }}
            onSaveAndPreview={handleReceiptSaved}
            onQuickDownload={async (rcpt) => {
              handleReceiptSaved(rcpt);
              try {
                const res = await PdfGenerator.downloadPdf(rcpt);
                setAppDownloadModal({
                  isOpen: true,
                  fileName: res.filename,
                  folderName: res.folder || 'Documents/Briivu',
                  documentType: 'receipt',
                  documentNumber: rcpt.receiptNumber,
                });
              } catch (err) {
                console.error('Download error:', err);
              }
            }}
            onQuickShare={async (rcpt) => {
              handleReceiptSaved(rcpt);
              await handleShareReceipt(rcpt);
            }}
            onOpenReceipt={handleOpenReceipt}
            onEditReceipt={handleEditReceipt}
            onShareReceipt={handleShareReceipt}
            onDuplicateReceipt={handleDuplicateReceipt}
            onDownloadReceipt={handleDownloadReceipt}
            onDeleteReceipt={handleDeleteReceipt}
            onCreateNewFromList={() => {
              setSelectedReceipt(null);
              setDuplicateSeed(null);
              setReceiptTab('create');
              setActiveScreen('create-receipt');
            }}
            onOpenTemplates={() => handleNavigate('templates')}
            onEditProfile={() => handleNavigate('profile')}
          />
        )}

        {(activeScreen === 'create-invoice' || activeScreen === 'invoices') && (
          <DocumentWorkspaceScreen
            docType="invoice"
            activeTab={invoiceTab}
            onTabChange={(tab) => {
              if (tab === 'list') {
                setSelectedReceipt(null);
                setDuplicateSeed(null);
              }
              setInvoiceTab(tab);
              setActiveScreen('create-invoice');
            }}
            business={business}
            defaultTemplate={settings.defaultTemplate}
            defaultPaymentMethod={settings.defaultPaymentMethod}
            receipts={receipts}
            editingDocument={selectedReceipt}
            duplicateFromDocument={duplicateSeed}
            onCancel={() => handleNavigate('home')}
            onSaveOnly={() => {
              refreshData();
              setSelectedReceipt(null);
              setDuplicateSeed(null);
              setInvoiceTab('list');
              setActiveScreen('create-invoice');
            }}
            onSaveAndPreview={handleReceiptSaved}
            onQuickDownload={async (inv) => {
              handleReceiptSaved(inv);
              try {
                const res = await PdfGenerator.downloadPdf(inv);
                setAppDownloadModal({
                  isOpen: true,
                  fileName: res.filename,
                  folderName: res.folder || 'Documents/Briivu',
                  documentType: 'invoice',
                  documentNumber: inv.receiptNumber,
                });
              } catch (err) {
                console.error('Download error:', err);
              }
            }}
            onQuickShare={async (inv) => {
              handleReceiptSaved(inv);
              await handleShareReceipt(inv);
            }}
            onOpenReceipt={handleOpenReceipt}
            onEditReceipt={handleEditReceipt}
            onShareReceipt={handleShareReceipt}
            onDuplicateReceipt={handleDuplicateReceipt}
            onDownloadReceipt={handleDownloadReceipt}
            onDeleteReceipt={handleDeleteReceipt}
            onCreateNewFromList={() => {
              setSelectedReceipt(null);
              setDuplicateSeed(null);
              setInvoiceTab('create');
              setActiveScreen('create-invoice');
            }}
            onOpenTemplates={() => handleNavigate('templates')}
            onEditProfile={() => handleNavigate('profile')}
          />
        )}

        {(activeScreen === 'create-quotation' || activeScreen === 'quotations') && (
          <QuotationScreen
            activeTab={quotationTab}
            onTabChange={(tab) => {
              if (tab === 'list') {
                setSelectedReceipt(null);
                setDuplicateSeed(null);
              }
              setQuotationTab(tab);
              setActiveScreen('create-quotation');
            }}
            business={business}
            defaultTemplate={settings.defaultTemplate}
            defaultPaymentMethod={settings.defaultPaymentMethod}
            receipts={receipts}
            editingQuotation={selectedReceipt}
            duplicateFromQuotation={duplicateSeed}
            onCancel={() => handleNavigate('home')}
            onSaveOnly={() => {
              refreshData();
              setSelectedReceipt(null);
              setDuplicateSeed(null);
              setQuotationTab('list');
              setActiveScreen('create-quotation');
            }}
            onSaveAndPreview={handleReceiptSaved}
            onQuickDownload={async (qtn) => {
              handleReceiptSaved(qtn);
              try {
                const res = await PdfGenerator.downloadPdf(qtn);
                setAppDownloadModal({
                  isOpen: true,
                  fileName: res.filename,
                  folderName: res.folder || 'Documents/Briivu',
                  documentType: 'quotation',
                  documentNumber: qtn.receiptNumber,
                });
              } catch (err) {
                console.error('Download error:', err);
              }
            }}
            onQuickShare={async (qtn) => {
              handleReceiptSaved(qtn);
              await handleShareReceipt(qtn);
            }}
            onOpenReceipt={handleOpenReceipt}
            onEditReceipt={handleEditReceipt}
            onShareReceipt={handleShareReceipt}
            onDuplicateReceipt={handleDuplicateReceipt}
            onDownloadReceipt={handleDownloadReceipt}
            onDeleteReceipt={handleDeleteReceipt}
            onCreateNewFromList={() => {
              setSelectedReceipt(null);
              setDuplicateSeed(null);
              setQuotationTab('create');
              setActiveScreen('create-quotation');
            }}
            onOpenTemplates={() => handleNavigate('templates')}
            onEditProfile={() => handleNavigate('profile')}
          />
        )}

        {activeScreen === 'preview-receipt' && (
          selectedReceipt ? (
            <ReceiptPreviewScreen
              receipt={selectedReceipt}
              onBack={() =>
                handleNavigate(
                  selectedReceipt.documentType === 'quotation'
                    ? 'quotations'
                    : selectedReceipt.documentType === 'invoice'
                    ? 'invoices'
                    : 'receipts'
                )
              }
              onEdit={handleEditReceipt}
              onDuplicate={handleDuplicateReceipt}
            />
          ) : (
            <ReceiptsHistoryScreen
              receipts={receipts}
              business={business}
              mode="receipts"
              onOpenReceipt={handleOpenReceipt}
              onEditReceipt={handleEditReceipt}
              onShareReceipt={handleShareReceipt}
              onDuplicateReceipt={handleDuplicateReceipt}
              onDownloadReceipt={handleDownloadReceipt}
              onDeleteReceipt={handleDeleteReceipt}
              onOpenTemplates={() => handleNavigate('templates')}
              onCreateNew={() => {
                setSelectedReceipt(null);
                setDuplicateSeed(null);
                setReceiptTab('create');
                setActiveScreen('create-receipt');
              }}
              onEditProfile={() => handleNavigate('profile')}
            />
          )
        )}

        {activeScreen === 'onboarding-business-type' && (
          <OnboardingBusinessTypeScreen
            initialProfile={business}
            onNext={(updated) => {
              handleUpdateBusiness(updated);
              StorageService.setInitialBusinessTypeDone(true);
              setActiveScreen('onboarding-preferences');
            }}
          />
        )}

        {activeScreen === 'onboarding-preferences' && (
          <OnboardingPreferencesScreen
            initialProfile={business}
            onNext={(updated) => {
              handleUpdateBusiness(updated);
              StorageService.setInitialPreferencesDone(true);
              setActiveScreen('profile');
            }}
          />
        )}

        {activeScreen === 'profile' && (
          <BusinessProfileScreen
            initialProfile={business}
            onSave={(updated) => {
              handleUpdateBusiness(updated);
              StorageService.setInitialProfileSetupDone(true);
              handleNavigate('home');
            }}
            onBack={() => {
              handleNavigate('home');
            }}
            isInitialOnboarding={!StorageService.hasCompletedProfileOnboarding()}
            onSkipOnboarding={() => {
              StorageService.setInitialProfileSetupDone(true);
              handleNavigate('home');
            }}
          />
        )}

        {activeScreen === 'inventory' && (
          <InventoryScreen
            business={business}
            initialTab={inventoryInitialTab}
            initialIsPosMode={inventoryInitialIsPosMode}
            initialPreselectSaleProductId={inventoryPreselectSaleProductId}
            onConsumedPreselectSaleProduct={() => setInventoryPreselectSaleProductId(null)}
            initialCategory={inventoryInitialCategory}
            initialShowAddInline={inventoryShowAddInline}
            entryOrigin={inventoryEntryOrigin}
            resetTick={inventoryNavKey}
            onNavigateHome={() => {
              setIsPosModeActive(false);
              handleNavigate('home');
            }}
            onNavigateUpgrade={() => {
              setIsPosModeActive(false);
              handleNavigate('upgrade');
            }}
            onCategoryChange={setInventoryCategory}
            onPosModeChange={setIsPosModeActive}
            onCreateReceiptWithItem={(item) => {
              const draftReceipt: Partial<Receipt> = {
                items: [
                  {
                    id: `item-${Date.now()}`,
                    name: item.name,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    subtotal: item.unitPrice * item.quantity,
                  },
                ],
                subtotal: item.unitPrice * item.quantity,
                total: item.unitPrice * item.quantity,
              };
              setDuplicateSeed(draftReceipt as Receipt);
              setReceiptTab('create');
              setActiveScreen('create-receipt');
            }}
            onCreateInvoiceWithItem={(item) => {
              const draftInvoice: Partial<Receipt> = {
                items: [
                  {
                    id: `item-${Date.now()}`,
                    name: item.name,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    subtotal: item.unitPrice * item.quantity,
                  },
                ],
                subtotal: item.unitPrice * item.quantity,
                total: item.unitPrice * item.quantity,
              };
              setDuplicateSeed(draftInvoice as Receipt);
              setInvoiceTab('create');
              setActiveScreen('create-invoice');
            }}
          />
        )}

        {activeScreen === 'templates' && (() => {
          const templatesMode =
            previousScreen === 'invoices' || previousScreen === 'create-invoice'
              ? 'invoices'
              : previousScreen === 'quotations' || previousScreen === 'create-quotation'
              ? 'quotations'
              : previousScreen === 'receipts' || previousScreen === 'create-receipt'
              ? 'receipts'
              : undefined;
          const docFilter =
            templatesMode === 'invoices'
              ? 'invoice'
              : templatesMode === 'quotations'
              ? 'quotation'
              : templatesMode === 'receipts'
              ? 'receipt'
              : undefined;
          return (
            <TemplatesScreen
              currentDefault={settings.defaultTemplate}
              onSetDefault={(tplId) => handleSetDefaultTemplate(tplId, docFilter)}
              onBack={() => handleNavigate(previousScreen && previousScreen !== 'templates' ? previousScreen : 'home')}
              business={business}
              onUpdateBusiness={handleUpdateBusiness}
              mode={templatesMode}
            />
          );
        })()}

        {activeScreen === 'settings' && (
          <SettingsScreen
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onNavigate={handleNavigate}
            onDataRestored={refreshData}
            onLockApp={() => {
              setLockConfig(StorageService.getAppLockConfig());
              setIsAppLocked(true);
            }}
            onOpenGoogleDriveSync={() => handleNavigate('google-drive-sync')}
          />
        )}

        {activeScreen === 'hotel-menu' &&
          (getBusinessTypeConfig(business.businessType).showHotelMenu ? (
            <HotelMenuScreen
              business={business}
              onNavigateHome={() => handleNavigate('home')}
              onOpenQrCategory={handleNavigateToQrCategory}
            />
          ) : (
            <HomeScreen
              business={business}
              stats={stats}
              activeTemplate={settings.defaultTemplate}
              onNavigate={handleNavigate}
              onNavigateToInventory={handleNavigateToInventory}
              onNavigateToQrCategory={handleNavigateToQrCategory}
              onNavigateToSectorWorkspace={handleNavigateToSectorWorkspace}
              onSelectReceipt={handleOpenReceipt}
              onShareReceipt={handleShareReceipt}
              onOpenCustomerView={(page) => {
                setActiveCustomerPage(page);
                setIsCustomerViewMode(false);
                setActiveScreen('qr-customer-view');
              }}
              onOpenQrScanner={() => setIsQrScannerOpen(true)}
            />
          ))}

        {activeScreen === 'sector-workspace' && (
          <BusinessSectorWorkspaceScreen
            business={business}
            initialSectionKey={sectorSectionKey}
            onNavigateHome={() => handleNavigate('home')}
            onCreateReceiptWithItem={(item) => {
              const draftReceipt: Partial<Receipt> = {
                customerName: item.customerName,
                customerPhone: item.customerPhone,
                items: [
                  {
                    id: `item-${Date.now()}`,
                    name: item.name,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    subtotal: item.unitPrice * item.quantity,
                  },
                ],
                subtotal: item.unitPrice * item.quantity,
                total: item.unitPrice * item.quantity,
              };
              setDuplicateSeed(draftReceipt as Receipt);
              setReceiptTab('create');
              setActiveScreen('create-receipt');
            }}
            onCreateInvoiceWithItem={(item) => {
              const draftInvoice: Partial<Receipt> = {
                customerName: item.customerName,
                customerPhone: item.customerPhone,
                items: [
                  {
                    id: `item-${Date.now()}`,
                    name: item.name,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    subtotal: item.unitPrice * item.quantity,
                  },
                ],
                subtotal: item.unitPrice * item.quantity,
                total: item.unitPrice * item.quantity,
              };
              setDuplicateSeed(draftInvoice as Receipt);
              setInvoiceTab('create');
              setActiveScreen('create-invoice');
            }}
          />
        )}

        {activeScreen === 'qr-hosting' && (
          <QRCodeHostingScreen
            business={business}
            initialCategory={qrInitialCategory}
            onNavigateHome={() => handleNavigate('home')}
            onBackFromInitialCategory={qrReturnToHotelMenu ? () => handleNavigate('hotel-menu') : undefined}
            backLabel={qrReturnToHotelMenu ? 'Hotel & menu' : undefined}
            onNavigateUpgrade={() => handleNavigate('upgrade')}
            onOpenCustomerView={(page, initialTab, initialItemId, initialPhotoId) => {
              setPreviousScreen('qr-hosting');
              setActiveCustomerPage(page);
              setCustomerInitialTab(initialTab || 'menu');
              setCustomerInitialItemId(initialItemId);
              setCustomerInitialPhotoId(initialPhotoId);
              setIsCustomerViewMode(false);
              setActiveScreen('qr-customer-view');
            }}
            onOpenQrScanner={() => setIsQrScannerOpen(true)}
            onOpenBusinessProfile={() => handleNavigate('profile')}
          />
        )}

        {activeScreen === 'qr-customer-view' && (
          isCustomerDataResolving ? (
            <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center animate-pulse">
              <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center mb-4 text-emerald-600 dark:text-emerald-400 shadow-sm">
                <Sparkles className="w-8 h-8 animate-spin" />
              </div>
              <h2 className="text-base font-black text-slate-800 dark:text-slate-100">Loading...</h2>
              <div className="w-full max-w-sm mt-6 space-y-3">
                <div className="h-16 bg-slate-200/70 dark:bg-slate-800/60 rounded-2xl"></div>
                <div className="h-16 bg-slate-200/70 dark:bg-slate-800/60 rounded-2xl"></div>
                <div className="h-16 bg-slate-200/70 dark:bg-slate-800/60 rounded-2xl"></div>
              </div>
            </div>
          ) : (() => {
            const resolvedCustomerPage = activeCustomerPage || StorageService.getHostedQRPages()[0];
            const isStockPage =
              resolvedCustomerPage?.pageType === 'stock_catalog' ||
              String(resolvedCustomerPage?.id || '').toLowerCase().startsWith('stock-');
            const handleExitCustomerView = () => {
              if (isCustomerViewMode) {
                if (typeof window !== 'undefined' && extractBusinessSubdomainFromHostname(window.location.hostname)) {
                  window.location.href = `https://${BRIIVU_ROOT_DOMAIN}`;
                  return;
                }
                if (typeof window !== 'undefined' && window.history) {
                  window.history.replaceState({}, document.title, window.location.pathname);
                }
                setIsCustomerViewMode(false);
                handleNavigate('home');
              } else if (previousScreen === 'hotel-menu') {
                handleNavigate('hotel-menu');
              } else {
                handleNavigate('qr-hosting');
              }
            };
            if (isStockPage && resolvedCustomerPage) {
              return (
                <PublicStockStoreView
                  page={resolvedCustomerPage}
                  isMerchantPreview={!isCustomerViewMode}
                  onExitPreview={handleExitCustomerView}
                />
              );
            }
            return (
              <QRCustomerViewScreen
                page={resolvedCustomerPage}
                initialTab={customerInitialTab}
                initialItemId={customerInitialItemId}
                initialPhotoId={customerInitialPhotoId}
                onBackToApp={handleExitCustomerView}
                isMerchantPreview={!isCustomerViewMode}
              />
            );
          })()
        )}

        {activeScreen === 'upgrade' && (
          <UpgradeScreen
            onBack={() => handleNavigate(previousScreen !== 'upgrade' ? previousScreen : 'home')}
          />
        )}

        {activeScreen === 'app-lock-setup' && (
          <AppLockSetupScreen
            initialMode={appLockInitialMode}
            onBack={() => {
              setAppLockInitialMode('view');
              handleNavigate(previousScreen !== 'app-lock-setup' ? previousScreen : 'home');
            }}
            onLockNow={() => {
              setLockConfig(StorageService.getAppLockConfig());
              setIsAppLocked(true);
            }}
            onConfigChange={(newCfg) => {
              setLockConfig(newCfg);
            }}
          />
        )}

        {activeScreen === 'cloud-backup' && (
          <CloudBackupScreen
            onBack={() => handleNavigate('settings')}
            onDataRestored={refreshData}
          />
        )}

        {activeScreen === 'google-drive-sync' && (
          <SyncToGoogleDriveScreen
            onBack={() => handleNavigate(previousScreen || 'settings')}
            onDataRestored={refreshData}
            onUpgrade={() => handleNavigate('upgrade')}
          />
        )}

        {activeScreen === 'more-features' && (
          <MoreFeaturesScreen
            business={business}
            settings={settings}
            initialFeature={moreFeaturesInitialKey}
            onUpdateSettings={handleUpdateSettings}
            onUpdateBusiness={handleUpdateBusiness}
            onOpenStudentRegistration={() => handleNavigateToSectorWorkspace('students')}
            onOpenExpenses={() => handleNavigateToInventory('expense', false, 'money')}
            onSellInventoryProduct={(productId) => {
              refreshData();
              setInventoryPreselectSaleProductId(productId);
              handleNavigateToInventory('sales', false, 'products');
            }}
            onBack={() => handleNavigate('home')}
          />
        )}

        {activeScreen === 'integrations' && (
          <IntegrationsScreen
            business={business}
            initialSection={integrationsInitialTab}
            onBack={() => handleNavigate('home')}
            onOpenGoogleDriveSync={() => handleNavigate('google-drive-sync')}
            onOpenInventoryStock={() => handleNavigateToInventory('stock', false, 'products')}
          />
        )}

        {activeScreen === 'bulk-sms' && (
          <BulkSmsScreen
            business={business}
            onBack={() => handleNavigate('home')}
          />
        )}

        {/* Safety Catch-All Screen: Guarantees the UI never renders empty white space */}
        {![
          'home',
          'onboarding-business-type',
          'onboarding-preferences',
          'receipts-invoices',
          'create-receipt',
          'create-invoice',
          'create-quotation',
          'preview-receipt',
          'receipts',
          'invoices',
          'quotations',
          'profile',
          'inventory',
          'templates',
          'settings',
          'qr-hosting',
          'hotel-menu',
          'sector-workspace',
          'qr-customer-view',
          'upgrade',
          'app-lock-setup',
          'cloud-backup',
          'google-drive-sync',
          'integrations',
          'bulk-sms',
          'more-features',
        ].includes(activeScreen) && (
          <HomeScreen
            business={business}
            stats={stats}
            activeTemplate={settings.defaultTemplate}
            onNavigate={handleNavigate}
            onNavigateToInventory={handleNavigateToInventory}
            onNavigateToQrCategory={handleNavigateToQrCategory}
            onNavigateToSectorWorkspace={handleNavigateToSectorWorkspace}
            onSelectReceipt={handleOpenReceipt}
            onShareReceipt={handleShareReceipt}
            onOpenCustomerView={(page) => {
              setActiveCustomerPage(page);
              setIsCustomerViewMode(false);
              setActiveScreen('qr-customer-view');
            }}
            onOpenQrScanner={() => setIsQrScannerOpen(true)}
          />
        )}
      </main>



      {/* Google AdMob Modal Overlays (Interstitial, Rewarded, App Open) */}
      {activeScreen !== 'qr-customer-view' && !isPosModeActive && <AdMobModalOverlay />}

      {/* Android Bottom Navigation - Only displayed on primary tabs, hidden during creation/preview/customer view/onboarding/google-drive-sync/POS mode */}
      {!(
        isPosModeActive ||
        ['preview-receipt', 'qr-customer-view', 'app-lock-setup', 'onboarding-business-type', 'onboarding-preferences', 'google-drive-sync'].includes(activeScreen) ||
        ((activeScreen === 'create-receipt' || activeScreen === 'receipts') && receiptTab === 'create') ||
        ((activeScreen === 'create-invoice' || activeScreen === 'invoices') && invoiceTab === 'create') ||
        ((activeScreen === 'create-quotation' || activeScreen === 'quotations') && quotationTab === 'create')
      ) && (
        <BottomNav
          currentScreen={activeScreen}
          onNavigate={handleNavigate}
          inventoryCount={inventoryCount}
          lang={business.language}
        />
      )}

      <DownloadSuccessModal
        isOpen={appDownloadModal.isOpen}
        onClose={() => setAppDownloadModal({ isOpen: false })}
        fileName={appDownloadModal.fileName}
        folderName={appDownloadModal.folderName}
        documentType={appDownloadModal.documentType}
        documentNumber={appDownloadModal.documentNumber}
      />

      {/* Unified QR Code Scanner Modal (Camera & Live Viewfinder) */}
      <QrCodeScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onOpenReceipt={(rec) => {
          setSelectedReceipt(rec);
          setActiveScreen('preview-receipt');
        }}
        onOpenCustomerPage={(page, tab, itemId, photoId) => {
          setActiveCustomerPage(page);
          setCustomerInitialTab(tab || 'menu');
          setCustomerInitialItemId(itemId);
          setCustomerInitialPhotoId(photoId);
          setIsCustomerViewMode(false);
          setActiveScreen('qr-customer-view');
        }}
        onOpenInventoryProduct={(_prod) => {
          handleNavigateToInventory('stock');
        }}
        onCreateReceiptWithItem={(item) => {
          const draftReceipt: Partial<Receipt> = {
            items: [
              {
                id: `item-${Date.now()}`,
                name: item.name,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                subtotal: item.unitPrice * item.quantity,
              },
            ],
            subtotal: item.unitPrice * item.quantity,
            total: item.unitPrice * item.quantity,
          };
          setDuplicateSeed(draftReceipt as Receipt);
          setReceiptTab('create');
          setActiveScreen('create-receipt');
        }}
        onCreateInvoiceWithItem={(item) => {
          const draftInvoice: Partial<Receipt> = {
            items: [
              {
                id: `item-${Date.now()}`,
                name: item.name,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                subtotal: item.unitPrice * item.quantity,
              },
            ],
            subtotal: item.unitPrice * item.quantity,
            total: item.unitPrice * item.quantity,
          };
          setDuplicateSeed(draftInvoice as Receipt);
          setInvoiceTab('create');
          setActiveScreen('create-invoice');
        }}
      />


      <AppUpdatePromptModal
        isOpen={isPlayUpdateModalOpen}
        updateInfo={playUpdateInfo}
        updateState={playUpdateState}
        currentVersionName={installedVersionName}
        isLaunching={isLaunchingPlayUpdate}
        errorMessage={playUpdateError}
        onDismiss={() => {
          if (playUpdateInfo && !PlayUpdateService.isMandatoryOrImmediate(playUpdateInfo)) {
            PlayUpdateService.snoozeFlexiblePrompt(playUpdateInfo.availableVersionCode);
          }
          setIsPlayUpdateModalOpen(false);
          setPlayUpdateError(null);
        }}
        onStartUpdate={async () => {
          if (!playUpdateInfo) return;
          setIsLaunchingPlayUpdate(true);
          setPlayUpdateError(null);
          try {
            const preferredType = PlayUpdateService.getPreferredUpdateType(playUpdateInfo);
            const result = await PlayUpdateService.startUpdate(preferredType);
            if (!result.started) {
              setPlayUpdateError(
                result.error || 'Unable to launch the Google Play update dialog on this device.'
              );
            } else if (result.cancelled) {
              if (!PlayUpdateService.isMandatoryOrImmediate(playUpdateInfo)) {
                PlayUpdateService.snoozeFlexiblePrompt(playUpdateInfo.availableVersionCode);
                setIsPlayUpdateModalOpen(false);
              }
            } else if (result.failed) {
              setPlayUpdateError('Google Play update failed to start. Please try updating from the Play Store.');
            } else if (result.accepted && result.updateType === 'flexible') {
              // Keep modal open cleanly showing live download progress (user can dismiss to background)
              setPlayUpdateState((prev) => ({
                ...prev,
                downloading: true,
                installStatus: PLAY_INSTALL_STATUS.PENDING,
              }));
            }
          } finally {
            setIsLaunchingPlayUpdate(false);
          }
        }}
        onCompleteUpdate={async () => {
          const res = await PlayUpdateService.completeUpdate();
          if (!res.success) {
            setPlayUpdateError(res.error || 'Could not restart to install the update.');
          }
        }}
        onOpenPlayStore={async () => {
          await PlayUpdateService.openPlayStore();
        }}
      />

      {graceExpiredNoticeOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                    Trial Ended
                  </h3>
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Upgrade to Basic to continue hosting
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGraceExpiredNoticeOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {graceExpiredMessage}
            </p>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setGraceExpiredNoticeOpen(false);
                  handleNavigate('upgrade');
                }}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs transition cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade to Basic</span>
              </button>
              <button
                type="button"
                onClick={() => setGraceExpiredNoticeOpen(false)}
                className="py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold transition cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
