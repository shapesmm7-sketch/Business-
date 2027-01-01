import React, { useState, useEffect, useMemo } from 'react';
import {
  Phone,
  MessageCircle,
  MapPin,
  Clock,
  Wifi,
  Search,
  Share2,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  ShoppingBag,
  Sparkles,
  ExternalLink,
  Flame,
  Leaf,
  Star,
  Plus,
  Minus,
  X,
  Send,
  Camera,
  Utensils,
  Info,
  Check,
  Tag,
  BadgePercent,
  Calendar,
  Heart,
  Mail,
  Copy,
  Globe,
  Ticket,
  Smartphone,
  ShieldCheck,
  BedDouble,
  Users,
  CheckCircle2,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { QRCodeHostedPage, QRMenuItem, QRBusinessPhoto, RoomQrItem, QRCustomPage, QRStaffMember, QRStaffPlacement, PublicStockProductVariant, PublicCustomerService } from '../types';
import { shareContent } from '../services/fileSaver';
import { QRHostingService } from '../services/qrHostingService';
import { StorageService } from '../services/storage';
import { PhoneInputField } from './PhoneInputField';
import { TouchZoomLightbox, LightboxImageItem } from './TouchZoomLightbox';
import { CustomerSelfOrderView } from './CustomerSelfOrderView';
import { AfpAdSlot } from './AfpAdSlot';
import { t, formatNumber } from '../utils/i18n';

export const cleanForbiddenWords = (text: string): string => {
  if (!text) return '';
  let cleaned = text;
  // Case-insensitive replacements
  cleaned = cleaned.replace(/verified online portals/gi, '');
  cleaned = cleaned.replace(/verified official websites/gi, '');
  cleaned = cleaned.replace(/portals & mobile apps/gi, '');
  cleaned = cleaned.replace(/verified official channels/gi, '');
  cleaned = cleaned.replace(/upcoming events hub/gi, '');
  
  // Replacements with custom text
  cleaned = cleaned.replace(/official websites & apps/gi, 'our sites');
  cleaned = cleaned.replace(/business events hub/gi, 'our Events');
  cleaned = cleaned.replace(/official social media hub/gi, 'our social media platforms');
  
  // Clean up double spaces or trailing/leading punctuation
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  // If we cleaned up words, make sure we don't leave double commas or starting/trailing commas
  cleaned = cleaned.replace(/,\s*,/g, ',').replace(/^,|,$/g, '').trim();
  return cleaned;
};

interface QRCustomerViewScreenProps {
  page: QRCodeHostedPage;
  onBackToApp?: () => void;
  isMerchantPreview?: boolean;
  initialTab?: 'menu' | 'photos' | 'about' | 'menu-images';
  initialItemId?: string;
  initialPhotoId?: string;
}

interface TrayItem {
  item: QRMenuItem;
  quantity: number;
}

export const QRCustomerViewScreen: React.FC<QRCustomerViewScreenProps> = ({
  page,
  onBackToApp,
  isMerchantPreview = false,
  initialTab,
  initialItemId,
  initialPhotoId,
}) => {
  const effectivePageCurrency = isMerchantPreview
    ? (StorageService.getProfile().currency || page.currency || 'UGX')
    : (page.currency || 'UGX');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'menu' | 'photos' | 'about' | 'menu-images'>(() => {
    if (initialPhotoId) return 'photos';
    if (initialItemId) return 'menu';
    if (typeof window !== 'undefined') {
      const cleanPath = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
      if (cleanPath === '/menu-images' || cleanPath === '/menu') return 'menu-images';
      const params = new URLSearchParams(window.location.search);
      const photoIdParam = params.get('photo') || params.get('photoId');
      if (photoIdParam) return 'photos';
      const itemIdParam = params.get('item') || params.get('itemId');
      if (itemIdParam) return 'menu';
      const tabParam = params.get('tab');
      if (tabParam === 'menu-images') return 'menu-images';
      if (tabParam === 'photos' || tabParam === 'gallery') return 'photos';
      if (tabParam === 'about' || tabParam === 'info') return 'about';
      if (tabParam === 'menu' || tabParam === 'items') return 'menu';
    }
    if (initialTab) return initialTab;
    return 'menu';
  });

  const [selectedPhoto, setSelectedPhoto] = useState<QRBusinessPhoto | null>(() => {
    let targetPhotoId = initialPhotoId;
    if (!targetPhotoId && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      targetPhotoId = params.get('photo') || params.get('photoId') || undefined;
    }
    if (targetPhotoId) {
      return page.photos.find((p) => p.id === targetPhotoId) || null;
    }
    return null;
  });

  const [selectedItemModal, setSelectedItemModal] = useState<QRMenuItem | null>(() => {
    let targetItemId = initialItemId;
    if (!targetItemId && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      targetItemId = params.get('item') || params.get('itemId') || undefined;
    }
    if (targetItemId) {
      return page.menuItems.find((i) => i.id === targetItemId) || null;
    }
    return null;
  });

  useEffect(() => {
    let targetPhotoId = initialPhotoId;
    let targetItemId = initialItemId;
    let targetTab: 'menu' | 'photos' | 'about' | 'menu-images' | undefined = initialTab;

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const photoIdParam = params.get('photo') || params.get('photoId');
      const itemIdParam = params.get('item') || params.get('itemId');
      const tabParam = params.get('tab');

      if (photoIdParam) {
        targetPhotoId = photoIdParam;
        targetTab = 'photos';
      }
      if (itemIdParam) {
        targetItemId = itemIdParam;
        targetTab = 'menu';
      }
      const cleanPath = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
      if (!photoIdParam && !itemIdParam && (cleanPath === '/menu-images' || cleanPath === '/menu')) {
        targetTab = 'menu-images';
      }
      if (!photoIdParam && !itemIdParam && tabParam) {
        if (tabParam === 'menu-images') targetTab = 'menu-images';
        else if (tabParam === 'photos' || tabParam === 'gallery') targetTab = 'photos';
        else if (tabParam === 'about' || tabParam === 'info') targetTab = 'about';
        else if (tabParam === 'menu' || tabParam === 'items') targetTab = 'menu';
      }
    }

    if (targetPhotoId) {
      const foundIdx = page.photos.findIndex((p) => p.id === targetPhotoId);
      if (foundIdx !== -1) {
        const found = page.photos[foundIdx];
        setActiveTab('photos');
        setSelectedPhoto(found);
        setLightboxImage({
          url: found.url,
          title: found.title || page.title,
          description: found.description || found.caption,
          category: found.category,
          badge: found.badge,
          photoIndex: foundIdx,
        });
        return;
      }
    }

    if (targetItemId) {
      const found = page.menuItems.find((i) => i.id === targetItemId);
      if (found) {
        setActiveTab('menu');
        setSelectedItemModal(found);
        return;
      }
    }

    if (targetTab) {
      setActiveTab(targetTab);
    }
  }, [initialTab, initialItemId, initialPhotoId, page.id, page.menuItems, page.photos]);
  const [showWifiModal, setShowWifiModal] = useState<boolean>(false);
  const [showOrderTrayModal, setShowOrderTrayModal] = useState<boolean>(false);
  const [tableNumber, setTableNumber] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [trayItems, setTrayItems] = useState<Record<string, TrayItem>>({});

  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedWifi, setCopiedWifi] = useState<boolean>(false);
  const [copiedPhone, setCopiedPhone] = useState<boolean>(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState<boolean>(false);
  const [copiedEmail, setCopiedEmail] = useState<boolean>(false);
  const [photoCopiedLink, setPhotoCopiedLink] = useState<boolean>(false);
  const [bookingRoom, setBookingRoom] = useState<RoomQrItem | null>(null);
  const [bookingGuestName, setBookingGuestName] = useState<string>('');
  const [bookingCheckIn, setBookingCheckIn] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [bookingNights, setBookingNights] = useState<number>(1);
  const [bookingGuestsCount, setBookingGuestsCount] = useState<string>('');
  const [bookingNotes, setBookingNotes] = useState<string>('');
  const [servicePhotoIdxById, setServicePhotoIdxById] = useState<Record<string, number>>({});
  const [activeCustomPageSlug, setActiveCustomPageSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = (window.location.pathname || '').replace(/\/+$/, '');
    if (p.toLowerCase().startsWith('/page/')) {
      const slug = p.slice('/page/'.length).split('/')[0]?.trim();
      return slug ? decodeURIComponent(slug).toLowerCase() : null;
    }
    const q = new URLSearchParams(window.location.search).get('page');
    return q ? q.trim().toLowerCase() : null;
  });
  const [roomLightbox, setRoomLightbox] = useState<{
    photos: string[];
    index: number;
    roomName: string;
    subtitle?: string;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    title: string;
    description?: string;
    category?: string;
    badge?: string;
    photoIndex?: number;
  } | null>(() => {
    let targetPhotoId = initialPhotoId;
    if (!targetPhotoId && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      targetPhotoId = params.get('photo') || params.get('photoId') || undefined;
    }
    if (targetPhotoId) {
      const foundIdx = page.photos.findIndex((p) => p.id === targetPhotoId);
      if (foundIdx !== -1) {
        const found = page.photos[foundIdx];
        return {
          url: found.url,
          title: found.title || page.title,
          description: found.description || found.caption,
          category: found.category,
          badge: found.badge,
          photoIndex: foundIdx,
        };
      }
    }
    return null;
  });

  // Keyboard navigation for fullscreen photo lightbox
  useEffect(() => {
    if (!lightboxImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxImage(null);
      } else if (e.key === 'ArrowRight' && lightboxImage.photoIndex !== undefined && page.photos.length > 1) {
        const nextIdx = (lightboxImage.photoIndex + 1) % page.photos.length;
        const p = page.photos[nextIdx];
        setLightboxImage({
          url: p.url,
          title: p.title || page.title,
          description: p.description || p.caption,
          category: p.category,
          badge: p.badge,
          photoIndex: nextIdx,
        });
      } else if (e.key === 'ArrowLeft' && lightboxImage.photoIndex !== undefined && page.photos.length > 1) {
        const prevIdx = (lightboxImage.photoIndex - 1 + page.photos.length) % page.photos.length;
        const p = page.photos[prevIdx];
        setLightboxImage({
          url: p.url,
          title: p.title || page.title,
          description: p.description || p.caption,
          category: p.category,
          badge: p.badge,
          photoIndex: prevIdx,
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxImage, page.photos]);

  // Automatically reset category filter to 'All' when switching to 'menu' tab so items are always visible
  useEffect(() => {
    if (activeTab === 'menu') {
      setSelectedCategory('All');
    }
  }, [activeTab]);

  const [favorites, setFavorites] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(`quickreceipt_favorites_${page.id}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const toggleFavorite = (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const updated = { ...prev, [itemId]: !prev[itemId] };
      try {
        localStorage.setItem(`quickreceipt_favorites_${page.id}`, JSON.stringify(updated));
      } catch (err) {
        console.warn(err);
      }
      return updated;
    });
  };

  // Check if promo is currently active based on date range
  const isItemPromoActive = (item: QRMenuItem): boolean => {
    if (!item.hasPromo) return false;
    const today = new Date().toISOString().split('T')[0];
    if (item.promoStartDate && item.promoStartDate > today) return false;
    if (item.promoEndDate && item.promoEndDate < today) return false;
    return true;
  };

  const getItemEffectivePrice = (item: QRMenuItem): number => {
    if (isItemPromoActive(item) && item.promoPrice !== undefined && item.promoPrice > 0) {
      return item.promoPrice;
    }
    return item.price;
  };

  // Effective menu items with fallback to pre-injected window.__INITIAL_QR_PAGE__
  const initialQrSnapshot = useMemo(() => {
    try {
      return typeof window !== 'undefined' ? (window as any).__INITIAL_QR_PAGE__ : null;
    } catch {
      return null;
    }
  }, []);

  const effectiveStockItems = useMemo(() => {
    const rawFromPage = Array.isArray(page.stockItems) ? page.stockItems : [];
    const rawFromInitial = Array.isArray(initialQrSnapshot?.stockItems) ? initialQrSnapshot.stockItems : [];
    let list = rawFromPage.length > 0 ? rawFromPage : rawFromInitial;
    if (list.length === 0 && isMerchantPreview) {
      try {
        list = QRHostingService.convertInventoryProductsToPublicStock(
          StorageService.getInventoryProducts()
        );
      } catch {
        list = [];
      }
    }
    return list.filter((it: any) => it && it.name && it.showOnLivePage !== false);
  }, [page.stockItems, initialQrSnapshot, isMerchantPreview]);

  const effectiveMenuItems = useMemo(() => {
    const baseItems: QRMenuItem[] =
      page.menuItems && page.menuItems.length > 0
        ? page.menuItems
        : initialQrSnapshot?.menuItems && initialQrSnapshot.menuItems.length > 0
        ? initialQrSnapshot.menuItems
        : [];
    const seenNames = new Set<string>();
    const combined: QRMenuItem[] = [];
    const stockByName = new Map<string, any>();
    for (const st of effectiveStockItems as any[]) {
      const sName = String(st?.name || '').trim().toLowerCase();
      if (sName && !stockByName.has(sName)) {
        stockByName.set(sName, st);
      }
    }
    const buildStockVariantFields = (st: any) => {
      const rawVariants: PublicStockProductVariant[] = Array.isArray(st?.variants)
        ? st.variants
            .filter((v: any) => v && String(v.name || '').trim().length > 0)
            .map((v: any, idx: number) => ({
              id: String(v.id || `${st.id || 'item'}-var-${idx}`),
              name: String(v.name).trim(),
              itemId: v.itemId ? String(v.itemId) : undefined,
              color: v.color ? String(v.color) : undefined,
              description: v.description ? String(v.description) : undefined,
              quantity: Number.isFinite(Number(v.quantity ?? v.stockQuantity ?? 0))
                ? Math.max(0, Number(v.quantity ?? v.stockQuantity ?? 0))
                : 0,
              unit: v.unit || st?.unit || undefined,
              sellingPrice: Number.isFinite(Number(v.sellingPrice ?? v.price ?? st?.sellingPrice ?? 0))
                ? Math.max(0, Number(v.sellingPrice ?? v.price ?? st?.sellingPrice ?? 0))
                : 0,
              offerPercent: Number.isFinite(Number(v.offerPercent ?? st?.offerPercent))
                ? Number(v.offerPercent ?? st?.offerPercent)
                : undefined,
              image: v.image || v.photoUrl || undefined,
              allowNegativeStock: Boolean(v.allowNegativeStock || st?.allowNegativeStock),
            }))
        : [];
      const qtyRaw = st?.quantity ?? st?.stockQuantity;
      const qtyNum = qtyRaw !== undefined && qtyRaw !== null && qtyRaw !== '' ? Number(qtyRaw) : NaN;
      const allowNegative = Boolean(st?.allowNegativeStock);
      const mainAvailable =
        st?.isAvailable === false
          ? false
          : allowNegative || !Number.isFinite(qtyNum) || qtyNum > 0;
      const anyVariantAvailable = rawVariants.some(
        (v) => v.allowNegativeStock || Number(v.quantity || 0) > 0
      );
      const isAvailable = rawVariants.length > 0 ? mainAvailable || anyVariantAvailable : mainAvailable;
      const offerPct = Number(st?.offerPercent || 0);
      return {
        rawVariants,
        qtyNum,
        allowNegative,
        mainAvailable,
        isAvailable,
        offerPct: Number.isFinite(offerPct) && offerPct > 0 && offerPct < 100 ? offerPct : 0,
        sizes: Array.isArray(st?.sizes) && st.sizes.length > 0 ? st.sizes.map(String) : undefined,
        itemId: st?.itemId ? String(st.itemId) : undefined,
        color: st?.color ? String(st.color) : undefined,
        unit: st?.unit ? String(st.unit) : undefined,
      };
    };
    for (const it of baseItems) {
      if (!it || !it.name) continue;
      const key = it.name.trim().toLowerCase();
      if (!seenNames.has(key)) seenNames.add(key);
      const matchedStock = stockByName.get(key);
      if (matchedStock && (!it.variants || it.variants.length === 0)) {
        const meta = buildStockVariantFields(matchedStock);
        if (meta.rawVariants.length > 0) {
          combined.push({
            ...it,
            itemId: it.itemId || meta.itemId,
            color: it.color || meta.color,
            sizes: it.sizes || meta.sizes,
            unit: it.unit || meta.unit,
            stockQuantity: Number.isFinite(meta.qtyNum) ? meta.qtyNum : it.stockQuantity,
            allowNegativeStock: it.allowNegativeStock ?? meta.allowNegative,
            offerPercent: it.offerPercent ?? (meta.offerPct || undefined),
            variants: meta.rawVariants,
            isAvailable: meta.isAvailable,
          });
          continue;
        }
      }
      combined.push(it);
    }
    for (const st of effectiveStockItems as any[]) {
      const name = String(st?.name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      const price = Number(st?.sellingPrice ?? st?.price ?? 0);
      const meta = buildStockVariantFields(st);
      const hasOffer = meta.offerPct > 0 && price > 0;
      const promoPrice = hasOffer ? Math.round(price * (1 - meta.offerPct / 100)) : undefined;
      const stockTag =
        meta.rawVariants.length > 0
          ? `${meta.rawVariants.length + 1} options`
          : !meta.isAvailable
          ? 'Out of stock'
          : Number.isFinite(meta.qtyNum) && meta.qtyNum > 0
          ? `${meta.qtyNum} in stock`
          : 'In stock';
      combined.push({
        id: `live-stock-${String(st.id || key.replace(/[^a-z0-9]/g, '-'))}`,
        name,
        category: String(st?.category || 'Products').trim() || 'Products',
        price,
        description: String(st?.description || '').trim() || undefined,
        photoUrl: st?.image || st?.photoUrl || undefined,
        isAvailable: meta.isAvailable,
        hasPromo: hasOffer,
        promoPrice,
        promoDescription: hasOffer ? `${meta.offerPct}% off` : undefined,
        offerPercent: hasOffer ? meta.offerPct : undefined,
        tags: [stockTag],
        itemId: meta.itemId,
        color: meta.color,
        sizes: meta.sizes,
        unit: meta.unit,
        stockQuantity: Number.isFinite(meta.qtyNum) ? meta.qtyNum : undefined,
        allowNegativeStock: meta.allowNegative,
        variants: meta.rawVariants.length > 0 ? meta.rawVariants : undefined,
      } as QRMenuItem);
    }
    return combined;
  }, [page.menuItems, initialQrSnapshot, effectiveStockItems]);

  const effectiveBusinessRooms = useMemo(() => {
    if (Array.isArray(page.roomsQrItems) && page.roomsQrItems.length > 0) return page.roomsQrItems;
    if (Array.isArray(initialQrSnapshot?.roomsQrItems) && initialQrSnapshot.roomsQrItems.length > 0) return initialQrSnapshot.roomsQrItems;
    if (isMerchantPreview) {
      try {
        return StorageService.getRoomsQrItems();
      } catch {}
    }
    return [];
  }, [page.roomsQrItems, initialQrSnapshot, isMerchantPreview]);

  const isHotelBusinessPage = useMemo(() => {
    const rawType = String(
      page.businessType ||
        initialQrSnapshot?.businessType ||
        (isMerchantPreview ? StorageService.getProfile().businessType : '') ||
        ''
    )
      .trim()
      .toLowerCase();
    return rawType === 'hotels-restaurant';
  }, [page.businessType, initialQrSnapshot, isMerchantPreview]);

  const effectiveHospitalityServices = useMemo<PublicCustomerService[]>(() => {
    if (!isHotelBusinessPage) return [];
    const fromPage = Array.isArray(page.hospitalityServices) ? page.hospitalityServices : [];
    if (fromPage.length > 0) {
      return fromPage.filter((s) => s && s.name && s.isAvailable !== false);
    }
    const fromInitial = Array.isArray(initialQrSnapshot?.hospitalityServices)
      ? initialQrSnapshot.hospitalityServices
      : [];
    if (fromInitial.length > 0) {
      return fromInitial.filter((s: PublicCustomerService) => s && s.name && s.isAvailable !== false);
    }
    if (isMerchantPreview) {
      try {
        return StorageService.getHotelFacilities()
          .filter((f) => f && f.name && f.isAvailable !== false)
          .map((f) => ({
            id: f.id,
            name: f.name,
            presetKey: f.presetKey,
            pricingMethod: f.pricingMethod || 'per_session',
            price: Number(f.price || 0),
            additionalFees: f.additionalFees,
            description: f.description,
            photos: Array.isArray(f.photos) && f.photos.length > 0 ? f.photos : f.photoUrl ? [f.photoUrl] : undefined,
            photoUrl: (Array.isArray(f.photos) && f.photos[0]) || f.photoUrl || undefined,
            isAvailable: f.isAvailable !== false,
          }));
      } catch {}
    }
    return [];
  }, [isHotelBusinessPage, page.hospitalityServices, initialQrSnapshot, isMerchantPreview]);

  const effectiveBusinessEvents = useMemo(() => {
    if (Array.isArray(page.eventsQrItems) && page.eventsQrItems.length > 0) return page.eventsQrItems;
    if (Array.isArray(initialQrSnapshot?.eventsQrItems) && initialQrSnapshot.eventsQrItems.length > 0) return initialQrSnapshot.eventsQrItems;
    if (isMerchantPreview) {
      try {
        return StorageService.getEventsQrItems();
      } catch {}
    }
    return [];
  }, [page.eventsQrItems, initialQrSnapshot, isMerchantPreview]);

  const effectiveBusinessWebsites = useMemo(() => {
    if (Array.isArray(page.websitesQrItems) && page.websitesQrItems.length > 0) return page.websitesQrItems;
    if (Array.isArray(initialQrSnapshot?.websitesQrItems) && initialQrSnapshot.websitesQrItems.length > 0) return initialQrSnapshot.websitesQrItems;
    if (isMerchantPreview) {
      try {
        return StorageService.getWebsitesQrItems();
      } catch {}
    }
    return [];
  }, [page.websitesQrItems, initialQrSnapshot, isMerchantPreview]);

  const effectiveBusinessSocials = useMemo(() => {
    if (Array.isArray(page.socialsQrItems) && page.socialsQrItems.length > 0) return page.socialsQrItems;
    if (Array.isArray(initialQrSnapshot?.socialsQrItems) && initialQrSnapshot.socialsQrItems.length > 0) return initialQrSnapshot.socialsQrItems;
    if (isMerchantPreview) {
      try {
        return StorageService.getSocialsQrItems();
      } catch {}
    }
    return [];
  }, [page.socialsQrItems, initialQrSnapshot, isMerchantPreview]);

  // Filter menu & live stock items
  const filteredItems = useMemo(() => {
    return effectiveMenuItems.filter((item) => {
      const matchesCategory =
        selectedCategory === 'All' || item.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch =
        !searchQuery ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCategory && matchesSearch;
    });
  }, [effectiveMenuItems, selectedCategory, searchQuery]);

  // Effective photos strictly limited to images added inside the Business Page Photos section
  const effectivePhotos = useMemo(() => {
    if (page.photos && page.photos.length > 0) return page.photos;
    if (initialQrSnapshot?.photos && initialQrSnapshot.photos.length > 0) return initialQrSnapshot.photos;
    return [];
  }, [page.photos, initialQrSnapshot]);

  // Effective published custom pages (live page + SSR snapshot)
  const effectiveCustomPages = useMemo<QRCustomPage[]>(() => {
    const raw =
      Array.isArray(page.customPages) && page.customPages.length > 0
        ? page.customPages
        : Array.isArray(initialQrSnapshot?.customPages) && initialQrSnapshot.customPages.length > 0
        ? initialQrSnapshot.customPages
        : [];
    return raw
      .filter((cp) => cp && cp.isPublished !== false && String(cp.title || '').trim() !== '')
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [page.customPages, initialQrSnapshot]);

  // Effective staff members (live page + SSR snapshot)
  const effectiveStaffMembers = useMemo<QRStaffMember[]>(() => {
    const raw =
      Array.isArray(page.staffMembers) && page.staffMembers.length > 0
        ? page.staffMembers
        : Array.isArray(initialQrSnapshot?.staffMembers) && initialQrSnapshot.staffMembers.length > 0
        ? initialQrSnapshot.staffMembers
        : [];
    return raw
      .filter((st) => st && String(st.name || '').trim() !== '')
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [page.staffMembers, initialQrSnapshot]);

  const effectiveStaffTitle = (page.staffSectionTitle || initialQrSnapshot?.staffSectionTitle || 'Our Staff').trim() || 'Our Staff';
  const effectiveStaffDescription = (page.staffSectionDescription || initialQrSnapshot?.staffSectionDescription || '').trim();
  const effectiveStaffPlacement: QRStaffPlacement =
    (page.staffSectionPlacement || initialQrSnapshot?.staffSectionPlacement || 'above_about') as QRStaffPlacement;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
    if (p === '/staff' && effectiveStaffMembers.length > 0) {
      const tmr = setTimeout(() => {
        document.getElementById('staff')?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
      return () => clearTimeout(tmr);
    }
  }, [effectiveStaffMembers.length]);

  // Total in tray
  const trayList = useMemo(() => Object.values(trayItems) as TrayItem[], [trayItems]);
  const totalTrayCount = useMemo(() => trayList.reduce((sum, i) => sum + i.quantity, 0), [trayList]);
  const totalTrayPrice = useMemo(
    () => trayList.reduce((sum, i) => sum + i.quantity * getItemEffectivePrice(i.item), 0),
    [trayList]
  );

  const buildVariantCartItem = (baseItem: QRMenuItem, variant: PublicStockProductVariant): QRMenuItem => {
    const basePrice = Number(variant.sellingPrice ?? baseItem.price ?? 0);
    const vOfferRaw = Number(variant.offerPercent ?? baseItem.offerPercent ?? 0);
    const hasOffer = Number.isFinite(vOfferRaw) && vOfferRaw > 0 && vOfferRaw < 100 && basePrice > 0;
    const promoPrice = hasOffer ? Math.round(basePrice * (1 - vOfferRaw / 100)) : undefined;
    const allowNeg = Boolean(variant.allowNegativeStock || baseItem.allowNegativeStock);
    const maxQty = Number(variant.quantity ?? 0);
    return {
      id: `${baseItem.id}__var__${variant.id}`,
      name: `${baseItem.name} (${variant.name})`,
      category: baseItem.category,
      description: variant.description || baseItem.description,
      price: basePrice,
      photoUrl: variant.image || baseItem.photoUrl,
      isAvailable: allowNeg || maxQty > 0,
      hasPromo: hasOffer,
      promoPrice,
      promoDescription: hasOffer ? `${vOfferRaw}% off` : undefined,
      offerPercent: hasOffer ? vOfferRaw : undefined,
      unit: variant.unit || baseItem.unit,
      stockQuantity: Number.isFinite(maxQty) ? maxQty : undefined,
      allowNegativeStock: allowNeg,
    };
  };

  const getVariantQtyInTray = (baseItemId: string, variantId: string): number => {
    return trayItems[`${baseItemId}__var__${variantId}`]?.quantity || 0;
  };

  const getItemTotalInTray = (item: QRMenuItem): number => {
    let total = trayItems[item.id]?.quantity || 0;
    if (Array.isArray(item.variants) && item.variants.length > 0) {
      for (const v of item.variants) {
        total += trayItems[`${item.id}__var__${v.id}`]?.quantity || 0;
      }
    }
    return total;
  };

  const handleAddToCart = (item: QRMenuItem) => {
    const allowNeg = Boolean(item.allowNegativeStock);
    const hasStockCap = typeof item.stockQuantity === 'number' && Number.isFinite(item.stockQuantity) && !allowNeg;
    if (hasStockCap && item.stockQuantity! <= 0) {
      return;
    }
    setTrayItems((prev) => {
      const existing = prev[item.id];
      if (existing) {
        if (hasStockCap && existing.quantity >= item.stockQuantity!) {
          return prev;
        }
        return {
          ...prev,
          [item.id]: { ...existing, quantity: existing.quantity + 1 },
        };
      }
      return {
        ...prev,
        [item.id]: { item, quantity: 1 },
      };
    });
  };

  const handleRemoveFromCart = (itemId: string) => {
    setTrayItems((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return {
        ...prev,
        [itemId]: { ...existing, quantity: existing.quantity - 1 },
      };
    });
  };

  const handleShareMenu = async () => {
    const url = window.location.href;
    const res = await shareContent({
      title: page.title,
      text: page.tagline || `Check out ${page.title} digital items & showcase!`,
      url,
      dialogTitle: 'Share Menu',
    });

    if (res.method === 'clipboard_copy') {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleSharePhoto = async (photo: QRBusinessPhoto) => {
    const url = QRHostingService.getCustomerPhotoUrl(page.id, photo.id, page.userEmail || page.email, true);
    const title = `${photo.title || 'Photo'} - ${page.title}`;
    const text = photo.description || `Check out this photo from ${page.title}`;
    const res = await shareContent({
      title,
      text,
      url,
      dialogTitle: 'Share Photo',
    });

    if (res.method === 'clipboard_copy') {
      setPhotoCopiedLink(true);
      setTimeout(() => setPhotoCopiedLink(false), 2500);
    }
  };

  const handleSendWhatsAppOrder = () => {
    if (!page.whatsapp && !page.phone) {
      alert('No business WhatsApp number configured for this page.');
      return;
    }

    const cleanNumber = (page.whatsapp || page.phone || '').replace(/[^0-9]/g, '');
    let orderMsg = `👋 Hello *${page.title}*,\nI would like to place an order for the following items:\n\n`;

    if (tableNumber.trim()) {
      orderMsg += `📍 *Table / Room Number:* ${tableNumber.trim()}\n`;
    }
    if (customerName.trim()) {
      orderMsg += `👤 *Customer:* ${customerName.trim()}\n`;
    }
    if (customerPhone.trim()) {
      orderMsg += `📞 *Phone:* ${customerPhone.trim()}\n`;
    }
    if (orderNotes.trim()) {
      orderMsg += `📝 *Order Description / Notes:* ${orderNotes.trim()}\n`;
    }
    orderMsg += `\n*Order Details:*\n`;

    trayList.forEach((t) => {
      const effPrice = getItemEffectivePrice(t.item);
      const isPromo = isItemPromoActive(t.item) && t.item.promoPrice !== undefined && t.item.promoPrice > 0;
      orderMsg += `• ${t.quantity}x ${t.item.name}${isPromo ? ' (🔥 PROMO)' : ''} (${effectivePageCurrency} ${(t.quantity * effPrice).toLocaleString()})\n`;
    });

    orderMsg += `\n*Total:* ${effectivePageCurrency} ${totalTrayPrice.toLocaleString()}\n`;
    orderMsg += `\nThank you!`;

    const waUrl = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(orderMsg)}`;
    window.open(waUrl, '_blank');
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    set.add('All');
    (page.menuCategories || []).forEach((c) => {
      if (c && c.trim() && c.trim() !== 'All') {
        set.add(c.trim());
      }
    });
    effectiveMenuItems.forEach((i) => {
      if (i.category && i.category.trim()) {
        set.add(i.category.trim());
      }
    });
    return Array.from(set);
  }, [page.menuCategories, effectiveMenuItems]);

  const pathname = typeof window !== 'undefined' ? (window.location.pathname || '').toLowerCase().replace(/\/+$/, '') : '';
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();

  const liveBusinessName = isMerchantPreview
    ? (StorageService.getProfile().name?.trim() || page.businessName || page.title || '')
    : (page.businessName?.trim() || page.title || '');

  const isEventsHub =
    page.pageType === 'events_hub' ||
    page.id.startsWith('events-hub') ||
    page.id.startsWith('event-hub') ||
    page.id === 'events-hub-all' ||
    page.id === 'events' ||
    page.id.includes('events-hub') ||
    pathname === '/events' ||
    pathname.includes('/qr/events-hub') ||
    pathname.includes('/qr/events') ||
    searchParams.get('tab') === 'events' ||
    Boolean(searchParams.get('qr')?.includes('events'));

  const isCustomerOrdersPage =
    page.pageType === 'customer_orders' ||
    page.id.startsWith('customer-orders') ||
    page.id.startsWith('customer_orders') ||
    pathname === '/orders' ||
    pathname === '/customer-orders' ||
    pathname.includes('/qr/customer-orders') ||
    searchParams.get('tab') === 'customer-orders' ||
    searchParams.get('order') === '1' ||
    Boolean(searchParams.get('qr')?.startsWith('customer-orders'));

  const isBusinessPage =
    !isCustomerOrdersPage &&
    !pathname.startsWith('/events') &&
    !pathname.startsWith('/rooms') &&
    pathname !== '/socials' &&
    pathname !== '/websites' &&
    (page.id.startsWith('qr-') ||
      page.id.startsWith('business-') ||
      page.id === 'default' ||
      page.id === 'latest' ||
      page.pageType === 'menu' ||
      page.pageType === 'business_showcase' ||
      page.pageType === 'business' ||
      pathname === '/menu-images' ||
      pathname === '/menu' ||
      pathname.includes('/qr/qr-') ||
      pathname.includes('/qr/business-') ||
      searchParams.get('tab') === 'menu' ||
      searchParams.get('tab') === 'menu-images' ||
      Boolean(searchParams.get('qr')?.startsWith('qr-')) ||
      Boolean(searchParams.get('qr')?.startsWith('business-')));

  const isEventPage =
    !isBusinessPage &&
    (isEventsHub ||
      page.pageType === 'event' ||
      page.id.startsWith('event-') ||
      pathname.startsWith('/events/') ||
      pathname.includes('/qr/event-'));

  const isRoomPage =
    !isBusinessPage &&
    !isEventPage &&
    (page.pageType === 'rooms_hub' ||
      page.pageType === 'room' ||
      page.id.startsWith('rooms-hub') ||
      page.id.startsWith('room-hub') ||
      page.id.startsWith('room-') ||
      page.id === 'rooms' ||
      pathname === '/rooms' ||
      pathname.startsWith('/rooms/') ||
      pathname.includes('/qr/rooms') ||
      pathname.includes('/qr/room-') ||
      searchParams.get('tab') === 'rooms' ||
      searchParams.get('tab') === 'room' ||
      Boolean(searchParams.get('room') || searchParams.get('roomId') || searchParams.get('rooms') || searchParams.get('qr')?.includes('room')));

  const isSocialsHub =
    !isBusinessPage &&
    !isEventPage &&
    !isRoomPage &&
    (page.pageType === 'socials_hub' ||
      page.pageType === 'socials' ||
      page.id.startsWith('socials-hub') ||
      page.id.startsWith('social-hub') ||
      page.id === 'socials-hub-all' ||
      page.id === 'socials' ||
      pathname === '/socials' ||
      pathname.includes('/qr/socials') ||
      pathname.includes('/qr/socials-hub') ||
      searchParams.get('tab') === 'socials' ||
      searchParams.get('tab') === 'social' ||
      Boolean(searchParams.get('qr')?.includes('socials')));

  const isWebsitesHub =
    !isBusinessPage &&
    !isEventPage &&
    !isRoomPage &&
    !isSocialsHub &&
    (page.pageType === 'websites_hub' ||
      page.pageType === 'websites' ||
      page.id.startsWith('websites-hub') ||
      page.id.startsWith('web-hub') ||
      page.id === 'websites-hub-all' ||
      page.id === 'websites' ||
      pathname === '/websites' ||
      pathname.includes('/qr/websites') ||
      pathname.includes('/qr/websites-hub') ||
      searchParams.get('tab') === 'websites' ||
      searchParams.get('tab') === 'website' ||
      Boolean(searchParams.get('qr')?.includes('websites-hub')));

  const getSocialLinkIcon = (name: string) => {
    const n = (name || '').toLowerCase();
    if (n.includes('whatsapp') || n.includes('chat')) return <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    if (n.includes('instagram') || n.includes('photo') || n.includes('camera')) return <Camera className="w-4 h-4 text-pink-600 dark:text-pink-400" />;
    if (n.includes('phone') || n.includes('call') || n.includes('tel')) return <Phone className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
    if (n.includes('email') || n.includes('mail')) return <Mail className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
    if (n.includes('map') || n.includes('location')) return <MapPin className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
    if (n.includes('ticket') || n.includes('event')) return <Ticket className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
    if (n.includes('web') || n.includes('site') || n.includes('online')) return <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
    return <Share2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
  };

  if ((page as any)?.qrExpired || (page as any)?.graceExpired) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-7 shadow-xl space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-black text-slate-900 dark:text-slate-100">
            QR Page Unavailable
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            This business&apos;s QR code hosting trial and grace period have ended, so its QR menu and cloud files have been automatically removed.
          </p>
          {isMerchantPreview && onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition cursor-pointer"
            >
              Back to QR Hosting
            </button>
          )}
        </div>
      </div>
    );
  }

  const scannedTableParam = searchParams.get('table') || searchParams.get('t') || '';
  const scannedRoomParam = searchParams.get('room') || searchParams.get('roomNumber') || '';
  const isCustomerOrderingEnabled = page.allowCustomerOrdering !== false;

  if (isCustomerOrdersPage) {
    if (!isCustomerOrderingEnabled) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-7 shadow-xl space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-black text-slate-900 dark:text-slate-100">
              Customer Self-Ordering Paused
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              This business has temporarily disabled online customer self-ordering.
            </p>
            {isMerchantPreview && onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition cursor-pointer"
              >
                Back to Editor
              </button>
            )}
          </div>
        </div>
      );
    }
    const requestedSubTab: 'menu' | 'rooms' | 'services' | 'tracking' =
      searchParams.get('sub') === 'rooms'
        ? 'rooms'
        : searchParams.get('sub') === 'services'
        ? 'services'
        : searchParams.get('sub') === 'tracking'
        ? 'tracking'
        : 'menu';
    return (
      <CustomerSelfOrderView
        page={page}
        currency={effectivePageCurrency}
        isMerchantPreview={isMerchantPreview}
        initialSubTab={requestedSubTab}
        initialTable={scannedTableParam || undefined}
        initialRoom={scannedRoomParam || undefined}
        onClose={onBackToApp}
      />
    );
  }

  // Dedicated Rooms & Prices Customer View
  if (isRoomPage) {
    const initialQrObj = typeof window !== 'undefined' ? (window as any).__INITIAL_QR_PAGE__ : null;
    const isRoomsHubView =
      page.pageType === 'rooms_hub' ||
      page.id.startsWith('rooms-hub') ||
      page.id.startsWith('room-hub') ||
      page.id === 'rooms' ||
      searchParams.get('tab') === 'rooms';

    let effectiveRoomsList: RoomQrItem[] =
      Array.isArray(page.roomsQrItems) && page.roomsQrItems.length > 0
        ? page.roomsQrItems
        : Array.isArray(initialQrObj?.roomsQrItems) && initialQrObj.roomsQrItems.length > 0
        ? initialQrObj.roomsQrItems
        : [];

    if (effectiveRoomsList.length === 0 && isMerchantPreview) {
      try {
        const stored = StorageService.getRoomsQrItems();
        if (stored && stored.length > 0) {
          effectiveRoomsList = isRoomsHubView ? stored : stored.filter((r) => r.id === page.id);
        }
      } catch {}
    }

    const currency = isMerchantPreview
      ? (StorageService.getProfile().currency || page.currency || 'UGX')
      : (page.currency || 'UGX');
    const defaultWaDigits = (page.whatsapp || page.phone || '').replace(/[^0-9]/g, '');
    const heroCoverUrl = page.coverImage || effectiveRoomsList[0]?.photos?.[0] || '';
    const heroLogoUrl = page.logo || effectiveRoomsList[0]?.photos?.[0] || '';

    const formatOccupancy = (occ?: string): string => {
      const val = (occ || '').trim();
      if (!val) return '2 Guests';
      return /^\d+$/.test(val) ? `${val} ${val === '1' ? 'Guest' : 'Guests'}` : val;
    };

    const openBookingModal = (room: RoomQrItem) => {
      setBookingRoom(room);
      setBookingNights(1);
      setBookingGuestsCount(formatOccupancy(room.occupancy));
      setBookingNotes('');
    };

    const buildBookingWaUrl = (room: RoomQrItem): string => {
      const targetWa = (room.whatsappPhone || defaultWaDigits || '').replace(/[^0-9]/g, '');
      if (!targetWa) return '';
      const nights = Math.max(1, bookingNights || 1);
      const roomCur = currency || room.currency;
      const estimatedTotal = Number(room.pricePerNight || 0) * nights;
      const lines = [
        `🏨 *Room Booking Request*`,
        `📍 *Property:* ${page.title || 'Our Property'}`,
        `🛏️ *Room:* ${room.name}`,
        `💵 *Rate:* ${roomCur} ${formatNumber(room.pricePerNight)} / night`,
        bookingCheckIn ? `📅 *Check-in:* ${bookingCheckIn}` : '',
        `🌙 *Nights:* ${nights}`,
        `👥 *Guests:* ${bookingGuestsCount || room.occupancy || '2 Guests'}`,
        `💰 *Estimated Total:* ${roomCur} ${formatNumber(estimatedTotal)}`,
        bookingGuestName.trim() ? `👤 *Guest Name:* ${bookingGuestName.trim()}` : '',
        bookingNotes.trim() ? `📝 *Notes:* ${bookingNotes.trim()}` : '',
        `\nPlease confirm availability. Thank you!`,
      ].filter(Boolean);
      return `https://wa.me/${targetWa}?text=${encodeURIComponent(lines.join('\n'))}`;
    };

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans pb-24">
        {isMerchantPreview && (
          <div className="bg-emerald-700 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between sticky top-0 z-50 shadow-md">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              <span>Rooms (Live Preview)</span>
            </div>
            {onBackToApp && (
              <button
                onClick={onBackToApp}
                className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back to Editor</span>
              </button>
            )}
          </div>
        )}

        {/* Hero Header */}
        <div className="relative w-full overflow-hidden bg-slate-900 text-white">
          {heroCoverUrl ? (
            <div className="absolute inset-0 z-0">
              <img
                src={heroCoverUrl}
                alt={page.title}
                className="w-full h-full object-cover opacity-35 filter blur-[1px] scale-105"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-transparent" />
            </div>
          ) : (
            <div className="absolute inset-0 z-0 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-950 opacity-95" />
          )}

          <div className="relative z-10 max-w-2xl mx-auto px-4 pt-6 pb-6 sm:pt-8 sm:pb-8">
            <div className="flex items-center justify-between mb-4">
              {onBackToApp ? (
                <button
                  onClick={onBackToApp}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center text-white transition active:scale-95 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/30 text-emerald-200 text-xs font-bold backdrop-blur-md border border-emerald-400/40 max-w-[70%]">
                  <BedDouble className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">{isRoomsHubView ? 'Rooms & Prices' : (liveBusinessName || 'Rooms')}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleShareMenu}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold backdrop-blur-md border border-white/15 transition active:scale-95 shadow-xs cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-300" />
                <span>{copiedLink ? 'Link Copied!' : 'Share'}</span>
              </button>
            </div>

            <div className="flex items-start gap-3.5 sm:gap-4">
              {heroLogoUrl ? (
                <img
                  src={heroLogoUrl}
                  alt={page.title}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain border-2 border-emerald-400/30 shadow-xl bg-slate-800 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white text-2xl font-black shadow-xl border-2 border-white/20 shrink-0">
                  <BedDouble className="w-8 h-8" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  {isRoomsHubView ? (liveBusinessName || page.title || 'Rooms') : (page.title || liveBusinessName || 'Rooms')}
                </h1>
                {isRoomsHubView && (
                  <p className="text-xs text-emerald-200/90 font-semibold mt-0.5">
                    Rooms &amp; Prices
                  </p>
                )}
                {page.address && (
                  <p className="text-xs text-emerald-200/90 font-medium mt-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{page.address}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Quick Reception Actions */}
            <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-white/10">
              {defaultWaDigits && (
                <a
                  href={`https://wa.me/${defaultWaDigits}?text=${encodeURIComponent(`Hello ${page.title || ''}, I would like to inquire about room availability.`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 min-w-[90px] min-h-[44px] flex flex-col items-center justify-center py-2 px-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition text-center shadow-sm"
                >
                  <MessageCircle className="w-4 h-4 mb-1 text-emerald-300" />
                  <span className="text-[11px]">WhatsApp Reception</span>
                </a>
              )}
              {page.phone && (
                <a
                  href={`tel:${page.phone}`}
                  className="flex-1 min-w-[80px] flex flex-col items-center justify-center py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition text-center"
                >
                  <Phone className="w-4 h-4 mb-1 text-emerald-300" />
                  <span className="text-[11px]">Call</span>
                </a>
              )}
              {page.address && (
                <a
                  href={page.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(page.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 min-w-[80px] flex flex-col items-center justify-center py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition text-center"
                >
                  <MapPin className="w-4 h-4 mb-1 text-emerald-300" />
                  <span className="text-[11px]">Directions</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Rooms Content List */}
        <main className="max-w-2xl mx-auto px-4 pt-5 flex-1 w-full space-y-5">
          <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <BedDouble className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>Available Rooms</span>
            </h2>
            <span className="text-xs font-bold text-slate-500">
              {effectiveRoomsList.length} Room{effectiveRoomsList.length === 1 ? '' : 's'}
            </span>
          </div>

          {effectiveRoomsList.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6">
              <BedDouble className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No rooms published yet</p>
              <p className="text-xs text-slate-400 mt-1">
                Rooms added in the QR Code &gt; Rooms section will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {effectiveRoomsList.map((room) => {
                const roomPhotos = Array.isArray(room.photos) ? room.photos.filter(Boolean) : [];
                const roomCur = currency || room.currency;
                const occLabel = formatOccupancy(room.occupancy);
                const priceSub = `${roomCur} ${formatNumber(room.pricePerNight)} / night • ${occLabel}`;
                return (
                  <div
                    key={room.id}
                    className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-md overflow-hidden flex flex-col"
                  >
                    {/* Room Photos Gallery (Tap to open online full-screen zoom) */}
                    {roomPhotos.length > 0 ? (
                      <div className="bg-slate-100 dark:bg-slate-800">
                        <div
                          onClick={() =>
                            setRoomLightbox({
                              photos: roomPhotos,
                              index: 0,
                              roomName: room.name,
                              subtitle: priceSub,
                            })
                          }
                          className="relative w-full aspect-[4/3] sm:aspect-[16/10] cursor-pointer overflow-hidden group"
                        >
                          <img
                            src={roomPhotos[0]}
                            alt={room.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute top-3 left-3 flex items-center gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-black shadow-sm backdrop-blur-md ${
                                room.isAvailable !== false
                                  ? 'bg-emerald-600/90 text-white'
                                  : 'bg-rose-600/90 text-white'
                              }`}
                            >
                              {room.isAvailable !== false ? 'Available' : 'Booked'}
                            </span>
                          </div>
                          <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-bold flex items-center gap-1 backdrop-blur-sm">
                            <Maximize2 className="w-3 h-3" />
                            <span>{roomPhotos.length > 1 ? `View ${roomPhotos.length} Photos` : 'Tap to zoom'}</span>
                          </div>
                        </div>

                        {roomPhotos.length > 1 && (
                          <div className="flex gap-2 p-2.5 overflow-x-auto bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800">
                            {roomPhotos.map((phUrl, pIdx) => (
                              <button
                                key={pIdx}
                                type="button"
                                onClick={() =>
                                  setRoomLightbox({
                                    photos: roomPhotos,
                                    index: pIdx,
                                    roomName: room.name,
                                    subtitle: priceSub,
                                  })
                                }
                                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden shrink-0 border-2 border-transparent hover:border-emerald-500 transition cursor-pointer bg-slate-200 dark:bg-slate-800"
                              >
                                <img
                                  src={phUrl}
                                  alt={`${room.name} view ${pIdx + 1}`}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-full aspect-video bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-emerald-950/40 dark:to-slate-900 flex flex-col items-center justify-center text-emerald-600/60 dark:text-emerald-400/50 p-6">
                        <BedDouble className="w-14 h-14 stroke-[1.5] mb-2" />
                        <span className="text-xs font-black uppercase tracking-wider">{room.name}</span>
                      </div>
                    )}

                    {/* Room Details */}
                    <div className="p-4 sm:p-5 space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-snug">
                            {room.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                              <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              {occLabel}
                            </span>
                            {room.bedType && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                                <BedDouble className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                {room.bedType}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 leading-tight">
                            {roomCur} {formatNumber(room.pricePerNight)}
                          </div>
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                            per night
                          </span>
                        </div>
                      </div>

                      {room.description && (
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {room.description}
                        </p>
                      )}

                      {Array.isArray(room.amenities) && room.amenities.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                            Amenities
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {room.amenities.map((am, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 text-xs font-bold text-emerald-800 dark:text-emerald-200"
                              >
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>{am}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* WhatsApp Room Inquiry */}
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => openBookingModal(room)}
                          className="w-full min-h-[44px] py-3.5 px-5 bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/25 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-98 transition cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Book Room on WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {/* BOOK ROOM ON WHATSAPP MODAL */}
        {bookingRoom && (() => {
          const waHref = buildBookingWaUrl(bookingRoom);
          const roomCur = currency || bookingRoom.currency;
          const totalEstimate = Number(bookingRoom.pricePerNight || 0) * Math.max(1, bookingNights || 1);

          return (
            <div className="fixed inset-0 z-[9998] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
              <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-white animate-fadeIn">
                <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <BedDouble className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-black truncate">Book: {bookingRoom.name}</h3>
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {roomCur} {formatNumber(bookingRoom.pricePerNight)} / night
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookingRoom(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-3.5 max-h-[75dvh] overflow-y-auto">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                        Check-in Date
                      </label>
                      <input
                        type="date"
                        value={bookingCheckIn}
                        onChange={(e) => setBookingCheckIn(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                        Number of Nights
                      </label>
                      <div className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => setBookingNights((n) => Math.max(1, n - 1))}
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-white cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-sm font-black px-2">{bookingNights}</span>
                        <button
                          type="button"
                          onClick={() => setBookingNights((n) => n + 1)}
                          className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                        Your Name
                      </label>
                      <input
                        type="text"
                        placeholder="Optional guest name"
                        value={bookingGuestName}
                        onChange={(e) => setBookingGuestName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                        Guests
                      </label>
                      <input
                        type="text"
                        placeholder={bookingRoom.occupancy}
                        value={bookingGuestsCount}
                        onChange={(e) => setBookingGuestsCount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                      Special Request (Optional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Arrival time, airport pickup, extra pillows..."
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                  </div>

                  <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      Estimated Total ({bookingNights} night{bookingNights === 1 ? '' : 's'})
                    </span>
                    <span className="text-base font-black text-emerald-700 dark:text-emerald-300">
                      {roomCur} {formatNumber(totalEstimate)}
                    </span>
                  </div>

                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setBookingRoom(null)}
                      className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 active:scale-98 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send Booking to WhatsApp</span>
                    </a>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-bold text-center">
                      No WhatsApp booking number is configured yet for this property.
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ROOM PHOTOS ZOOM LIGHTBOX */}
        {roomLightbox && roomLightbox.photos[roomLightbox.index] && (
          <TouchZoomLightbox
            image={{
              url: roomLightbox.photos[roomLightbox.index],
              title: roomLightbox.roomName,
              description: roomLightbox.subtitle,
              photoIndex: roomLightbox.index,
              totalPhotos: roomLightbox.photos.length,
            }}
            onClose={() => setRoomLightbox(null)}
            onNext={
              roomLightbox.photos.length > 1
                ? () =>
                    setRoomLightbox((prev) =>
                      prev
                        ? { ...prev, index: (prev.index + 1) % prev.photos.length }
                        : null
                    )
                : undefined
            }
            onPrev={
              roomLightbox.photos.length > 1
                ? () =>
                    setRoomLightbox((prev) =>
                      prev
                        ? { ...prev, index: (prev.index - 1 + prev.photos.length) % prev.photos.length }
                        : null
                    )
                : undefined
            }
          />
        )}
      </div>
    );
  }

  // Dedicated Standalone Event Customer View
  if (isEventPage) {
    const cleanWaNumber = (page.whatsapp || page.phone || '').replace(/[^0-9]/g, '');
    const defaultRsvpMsg = encodeURIComponent(
      `👋 Hello *${page.title}*,\nI would like to RSVP and confirm my attendance for this event!\n📍 *Venue:* ${page.address || 'Event Location'}\n\nPlease share any additional entrance passes or details. Thank you!`
    );
    const waRsvpUrl = cleanWaNumber ? `https://wa.me/${cleanWaNumber}?text=${defaultRsvpMsg}` : '';

    const isWaUrl = (u?: string): boolean => Boolean(u && /wa\.me\/|whatsapp\.com\//i.test(u));
    const normalizeHttpUrl = (raw?: string): string => {
      const s = (raw || '').trim();
      if (!s || s === 'https://' || s === 'http://' || isWaUrl(s)) return '';
      return /^https?:\/\//i.test(s) ? s : `https://${s}`;
    };

    const initialQrObj = typeof window !== 'undefined' ? (window as any).__INITIAL_QR_PAGE__ : null;
    const singleEvtCandidate =
      page.eventsQrItems?.[0] ||
      initialQrObj?.eventsQrItems?.[0] ||
      (isMerchantPreview ? StorageService.getEventsQrItems().find((e) => e.id === page.id) : null) ||
      null;
    const singleMenuFallback = (page.menuItems?.[0] || initialQrObj?.menuItems?.[0] || null) as any;
    const heroWebsiteUrl = !isEventsHub
      ? normalizeHttpUrl(
          singleEvtCandidate?.websiteUrl ||
            (!isWaUrl(singleEvtCandidate?.rsvpUrl) ? singleEvtCandidate?.rsvpUrl : '') ||
            singleMenuFallback?.websiteUrl ||
            (!isWaUrl(singleMenuFallback?.url) ? singleMenuFallback?.url : '') ||
            page.socialLinks?.website
        )
      : '';

    const singleCoverUrl = page.coverImage || singleEvtCandidate?.photos?.[0] || singleMenuFallback?.photoUrl || '';
    const singleLogoUrl = page.logo || singleEvtCandidate?.photos?.[0] || singleMenuFallback?.photoUrl || '';

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-purple-500 selection:text-white pb-24">
        {/* Merchant preview top bar */}
        {isMerchantPreview && (
          <div className="bg-purple-700 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between sticky top-0 z-50 shadow-md">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-300 animate-pulse" />
              <span>Event View Mode (Live Preview)</span>
            </div>
            {onBackToApp && (
              <button
                onClick={onBackToApp}
                className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold transition flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back to Editor</span>
              </button>
            )}
          </div>
        )}

        {/* Hero Header */}
        <div className="relative w-full overflow-hidden bg-slate-900 text-white">
          {singleCoverUrl ? (
            <div className="absolute inset-0 z-0">
              <img
                src={singleCoverUrl}
                alt={page.title}
                className="w-full h-full object-cover opacity-35 filter blur-[1px] scale-105"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent" />
            </div>
          ) : (
            <div className="absolute inset-0 z-0 bg-gradient-to-br from-purple-950 via-slate-900 to-indigo-950 opacity-95">
              <div className="absolute inset-0 bg-[radial-gradient(#8b5cf6_1px,transparent_1px)] [background-size:16px_16px] opacity-20" />
            </div>
          )}

          <div className="relative z-10 max-w-2xl mx-auto px-4 pt-6 pb-6 sm:pt-8 sm:pb-8">
            {/* Top Actions: Share & Back */}
            <div className="flex items-center justify-between mb-4">
              {onBackToApp ? (
                <button
                  onClick={onBackToApp}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center text-white transition active:scale-95"
                  title="Back"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/30 text-purple-200 text-xs font-bold backdrop-blur-md border border-purple-400/40 max-w-[70%]">
                  <Ticket className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                  <span className="truncate">{liveBusinessName || (isEventsHub ? 'All Events' : 'Event Invitation')}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleShareMenu}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold backdrop-blur-md border border-white/15 transition active:scale-95 shadow-xs"
              >
                <Share2 className="w-3.5 h-3.5 text-purple-300" />
                <span>{copiedLink ? 'Link Copied!' : 'Share Event'}</span>
              </button>
            </div>

            {/* Event Logo & Main Title */}
            <div className="flex items-start gap-3.5 sm:gap-4">
              {singleLogoUrl ? (
                <img
                  src={singleLogoUrl}
                  alt={page.title}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain border-2 border-purple-400/30 shadow-xl bg-slate-800 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-700 flex items-center justify-center text-white text-2xl font-black shadow-xl border-2 border-white/20 shrink-0">
                  <Ticket className="w-8 h-8" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                {!isEventsHub && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[11px] font-bold tracking-wide uppercase border border-purple-500/30 mb-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />
                    <span>RSVP Open</span>
                  </div>
                )}
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  {cleanForbiddenWords(isEventsHub ? (liveBusinessName || page.title || 'Our Events') : (page.title || liveBusinessName || 'Our Events'))}
                </h1>
                {isEventsHub && (
                  <p className="text-xs sm:text-sm text-purple-200/90 font-semibold mt-0.5">
                    Live Events &amp; Passes
                  </p>
                )}
                {page.tagline && !isEventsHub && cleanForbiddenWords(page.tagline) && (
                  <p className="text-xs sm:text-sm text-purple-200/90 font-medium mt-1 leading-snug">
                    {cleanForbiddenWords(page.tagline)}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions Bar */}
            <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-white/10">
              {waRsvpUrl ? (
                <a
                  href={waRsvpUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 min-w-[80px] flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition active:scale-98 text-center shadow-sm shadow-emerald-600/30"
                >
                  <MessageCircle className="w-4 h-4 mb-1" />
                  <span className="truncate w-full text-[11px]">RSVP WhatsApp</span>
                </a>
              ) : null}

              {heroWebsiteUrl ? (
                <a
                  href={heroWebsiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 min-w-[80px] flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition active:scale-98 text-center shadow-sm shadow-purple-600/30"
                >
                  <Globe className="w-4 h-4 mb-1" />
                  <span className="truncate w-full text-[11px]">Website</span>
                </a>
              ) : null}

              {page.phone ? (
                <a
                  href={`tel:${page.phone}`}
                  className="flex-1 min-w-[80px] flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition active:scale-98 text-center"
                >
                  <Phone className="w-4 h-4 mb-1 text-purple-300" />
                  <span className="truncate w-full text-[11px]">Call Host</span>
                </a>
              ) : null}

              {page.address ? (
                <a
                  href={page.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(page.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 min-w-[80px] flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition active:scale-98 text-center"
                >
                  <MapPin className="w-4 h-4 mb-1 text-purple-300" />
                  <span className="truncate w-full text-[11px]">Venue Map</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>

        {/* Main Event Content */}
        {(() => {
          const mapEventsToMenuItems = (evts: any[]): QRMenuItem[] =>
            evts.map((e: any) => ({
              id: `rsvp-${e.id}`,
              name: e.title,
              category: 'Our Events',
              price: 0,
              description: e.description || '',
              url: e.websiteUrl || e.rsvpUrl || undefined,
              websiteUrl: normalizeHttpUrl(e.websiteUrl || (!isWaUrl(e.rsvpUrl) ? e.rsvpUrl : '')) || undefined,
              guestOfHonor: e.guestOfHonor || undefined,
              speakers: Array.isArray(e.speakers) && e.speakers.length > 0 ? e.speakers : undefined,
              ctaText: e.ctaText || 'RSVP & Join',
              tags: [e.startDate || 'Upcoming', e.location || 'Event'],
              isSpecial: true,
              isAvailable: true,
              photoUrl: e.photos?.[0] || undefined,
            }));

          let effectiveEventsList: QRMenuItem[] =
            page.menuItems && page.menuItems.length > 0
              ? page.menuItems
              : page.eventsQrItems && page.eventsQrItems.length > 0
                ? mapEventsToMenuItems(page.eventsQrItems)
                : [];

          if (effectiveEventsList.length === 0) {
            try {
              const initial = typeof window !== 'undefined' ? (window as any).__INITIAL_QR_PAGE__ : null;
              if (initial?.eventsQrItems && initial.eventsQrItems.length > 0) {
                effectiveEventsList = mapEventsToMenuItems(initial.eventsQrItems);
              } else if (initial?.menuItems && initial.menuItems.length > 0 && (initial.pageType === 'events_hub' || String(initial.id).includes('events'))) {
                effectiveEventsList = initial.menuItems;
              }
            } catch {}
          }
          if (effectiveEventsList.length === 0 && isMerchantPreview) {
            try {
              const stored = StorageService.getEventsQrItems();
              if (stored && stored.length > 0) {
                effectiveEventsList = mapEventsToMenuItems(stored);
              }
            } catch {}
          }

          const allKnownEvents =
            (page.eventsQrItems && page.eventsQrItems.length > 0)
              ? page.eventsQrItems
              : (initialQrObj?.eventsQrItems && initialQrObj.eventsQrItems.length > 0)
                ? initialQrObj.eventsQrItems
                : (isMerchantPreview ? StorageService.getEventsQrItems() : []);

          return (
            <main className="max-w-2xl mx-auto px-4 pt-5 flex-1 w-full space-y-6">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  <span>Events</span>
                </h2>
                <span className="text-xs font-bold text-slate-500">
                  {isEventsHub ? effectiveEventsList.length : 1} Event{isEventsHub && effectiveEventsList.length !== 1 ? 's' : ''}
                </span>
              </div>

              {/* Facebook-style Card Renderer */}
              {isEventsHub ? (
                effectiveEventsList.length > 0 ? (
                  <div className="space-y-6">
                    {effectiveEventsList.map((evtItem, evtIdx) => {
                      const matchingEvt =
                        allKnownEvents.find(
                          (e: any) =>
                            `rsvp-${e.id}` === evtItem.id ||
                            `evt-${e.id}` === evtItem.id ||
                            `event-pass-${e.id}` === evtItem.id ||
                            `event-${e.id}` === evtItem.id ||
                            e.id === evtItem.id ||
                            (e.title && evtItem.name && e.title.trim().toLowerCase() === evtItem.name.trim().toLowerCase())
                        ) ||
                        allKnownEvents[evtIdx] ||
                        null;

                      const evtLocation = matchingEvt?.location || page.address;
                      const evtStartDate = matchingEvt?.startDate || matchingEvt?.eventDate;
                      const evtEndDate = matchingEvt?.endDate || evtStartDate;
                      const evtStartTime = matchingEvt?.startTime;
                      const evtEndTime = matchingEvt?.endTime;
                      const evtPhone = matchingEvt?.contactPhone || (matchingEvt as any)?.phone || page.phone || page.whatsapp;
                      const evtEmail = matchingEvt?.contactEmail || (matchingEvt as any)?.email || page.email;
                      const evtGuestOfHonor = matchingEvt?.guestOfHonor || evtItem.guestOfHonor;
                      const evtSpeakers =
                        matchingEvt?.speakers && matchingEvt.speakers.length > 0
                          ? matchingEvt.speakers
                          : Array.isArray(evtItem.speakers) && evtItem.speakers.length > 0
                            ? evtItem.speakers
                            : [];
                      const evtWebsiteUrl = normalizeHttpUrl(
                        matchingEvt?.websiteUrl ||
                          evtItem.websiteUrl ||
                          (!isWaUrl(matchingEvt?.rsvpUrl) ? matchingEvt?.rsvpUrl : '') ||
                          (!isWaUrl(evtItem.url) ? evtItem.url : '')
                      );
                      const evtOnlineRsvpUrl = normalizeHttpUrl(
                        !isWaUrl(matchingEvt?.rsvpUrl) ? matchingEvt?.rsvpUrl : !isWaUrl(evtItem.url) ? evtItem.url : ''
                      );
                      const hasDistinctOnlineRsvp = Boolean(evtOnlineRsvpUrl && evtOnlineRsvpUrl !== evtWebsiteUrl);

                      const formattedStartTime = QRHostingService.formatTimeToAMPM(evtStartTime);
                      const formattedEndTime = QRHostingService.formatTimeToAMPM(evtEndTime);
                      const hasEndTime = formattedEndTime && formattedEndTime !== formattedStartTime;

                      const evtRsvpMsg = encodeURIComponent(
                        `👋 Hello,\nI would like to RSVP for *${evtItem.name}*!\n\nPlease confirm ticket availability and booking. Thank you!`
                      );
                      const evtRsvpPhoneDigits = matchingEvt?.rsvpUrl && isWaUrl(matchingEvt.rsvpUrl)
                        ? (matchingEvt.rsvpUrl.match(/wa\.me\/([0-9]+)/)?.[1] || cleanWaNumber)
                        : (evtPhone ? String(evtPhone).replace(/[^0-9]/g, '') : cleanWaNumber);
                      const evtWaUrl = evtRsvpPhoneDigits ? `https://wa.me/${evtRsvpPhoneDigits}?text=${evtRsvpMsg}` : '';

                      const evtPhotoUrl = evtItem.photoUrl || matchingEvt?.photos?.[0] || '';
                      const evtDescription = matchingEvt?.description || evtItem.description || '';

                      return (
                        <div key={evtItem.id} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-md overflow-hidden flex flex-col w-full space-y-4 pb-5">
                          {/* Post Header */}
                          <div className="flex items-center gap-3 px-4 pt-4">
                            {page.logo ? (
                              <img src={page.logo} alt="Organizer" className="w-10 h-10 rounded-full object-contain border border-slate-100" />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-white font-bold text-sm">
                                {page.title.slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                                {page.title}
                              </h3>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                                Official Invitation • RSVP Open
                              </p>
                            </div>
                          </div>

                          {/* Image / Poster - Full Width */}
                          {evtPhotoUrl ? (
                            <div className="w-full bg-slate-100 dark:bg-slate-800 overflow-hidden border-y border-slate-100 dark:border-slate-800 max-h-[480px]">
                              <img
                                src={evtPhotoUrl}
                                alt={evtItem.name}
                                className="w-full h-auto object-contain max-h-[480px]"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                          ) : (
                            <div className="w-full aspect-video bg-gradient-to-br from-purple-100 to-indigo-100 dark:from-purple-950/40 dark:to-slate-900 border-y border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center text-purple-600/60 dark:text-purple-400/50 p-6">
                              <Ticket className="w-16 h-16 stroke-[1.5] mb-2 animate-pulse" />
                              <span className="text-xs font-black uppercase tracking-wider">Business Event Pass</span>
                            </div>
                          )}

                          {/* Details Box */}
                          <div className="px-4 space-y-3.5">
                            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                              {evtItem.name}
                            </h2>

                            {evtDescription && (
                              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                                {evtDescription}
                              </p>
                            )}

                            <div className="space-y-3 pt-1">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                                {evtLocation && (
                                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                    <MapPin className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">Location</span>
                                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                        Location: {evtLocation}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {evtStartDate && (
                                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                    <Calendar className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">Start Date</span>
                                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                        Start Date: {evtStartDate}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {evtEndDate && (
                                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                    <Calendar className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">End Date</span>
                                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                        End Date: {evtEndDate}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {(formattedStartTime || formattedEndTime) && (
                                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                    <Clock className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">Time</span>
                                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                        {formattedStartTime && hasEndTime ? (
                                          `Time: ${formattedStartTime} - ${formattedEndTime}`
                                        ) : formattedStartTime ? (
                                          `Start Time: ${formattedStartTime}`
                                        ) : (
                                          `End Time: ${formattedEndTime}`
                                        )}
                                      </p>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {evtGuestOfHonor && (
                                <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-200">
                                  <span className="text-[10px] font-black uppercase tracking-wide text-amber-600 dark:text-amber-400 block mb-0.5">Guest of Honor</span>
                                  <p className="font-bold">{evtGuestOfHonor}</p>
                                </div>
                              )}

                              {evtSpeakers.length > 0 && (
                                <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-900/40 text-xs text-indigo-900 dark:text-indigo-200">
                                  <span className="text-[10px] font-black uppercase tracking-wide text-indigo-600 dark:text-indigo-400 block mb-1">Key Speakers</span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {evtSpeakers.map((sp: string, idx: number) => (
                                      <span key={idx} className="px-2.5 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 font-semibold text-xs text-indigo-900 dark:text-indigo-200">
                                        {sp}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {evtWebsiteUrl && (
                                <a
                                  href={evtWebsiteUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-purple-50/80 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-900/40 text-xs text-purple-900 dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <Globe className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-black uppercase tracking-wide text-purple-600 dark:text-purple-400 block">Event Website</span>
                                      <p className="font-bold text-purple-800 dark:text-purple-200 truncate underline">{evtWebsiteUrl}</p>
                                    </div>
                                  </div>
                                  <ExternalLink className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                                </a>
                              )}

                              {(evtPhone || evtEmail) && (
                                <div className="p-3.5 rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-100/60 dark:border-purple-900/40 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                                  <span className="text-[10px] font-black text-purple-600 dark:text-purple-400 uppercase tracking-wider block">Inquiries & Contact</span>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {evtPhone && (
                                      <div className="flex items-center gap-2">
                                        <Phone className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                                        <div className="min-w-0">
                                          <span className="text-[10px] text-slate-400 block font-semibold">Phone Number</span>
                                          <a href={`tel:${evtPhone.replace(/[^0-9+]/g, '')}`} className="font-bold text-purple-700 dark:text-purple-300 hover:underline">
                                            Phone: {evtPhone}
                                          </a>
                                        </div>
                                      </div>
                                    )}
                                    {evtEmail && (
                                      <div className="flex items-center gap-2">
                                        <Mail className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                                        <div className="min-w-0">
                                          <span className="text-[10px] text-slate-400 block font-semibold">Email Address</span>
                                          <a href={`mailto:${evtEmail}`} className="font-bold text-purple-700 dark:text-purple-300 hover:underline truncate block">
                                            Email: {evtEmail}
                                          </a>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Action buttons */}
                            <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-1">
                              {evtWaUrl && (
                                <a
                                  href={evtWaUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-98 text-center cursor-pointer"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                  <span>Confirm RSVP on WhatsApp</span>
                                </a>
                              )}

                              {evtWebsiteUrl && (
                                <a
                                  href={evtWebsiteUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex-1 py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-98 text-center cursor-pointer"
                                >
                                  <Globe className="w-4 h-4" />
                                  <span>Visit Event Website</span>
                                </a>
                              )}

                              {hasDistinctOnlineRsvp && (
                                <a
                                  href={evtOnlineRsvpUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-98 text-center cursor-pointer"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                  <span>Online Tickets / RSVP</span>
                                </a>
                              )}

                              {(evtLocation || page.address) && (
                                <a
                                  href={page.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(evtLocation || page.address || '')}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-98 text-center"
                                >
                                  <MapPin className="w-4 h-4 text-rose-500" />
                                  <span>Open Maps</span>
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                    <Calendar className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                      No Events Scheduled Yet
                    </h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Upcoming events and official RSVP invitation passes will appear here.
                    </p>
                  </div>
                )
              ) : (() => {
                const singleEvt = singleEvtCandidate;
                const evtLocation = singleEvt?.location || page.address;
                const evtStartDate = singleEvt?.startDate || singleEvt?.eventDate;
                const evtEndDate = singleEvt?.endDate || evtStartDate;
                const evtStartTime = singleEvt?.startTime;
                const evtEndTime = singleEvt?.endTime;
                const evtPhone = singleEvt?.contactPhone || (singleEvt as any)?.phone || page.phone || page.whatsapp;
                const evtEmail = singleEvt?.contactEmail || (singleEvt as any)?.email || page.email;
                const evtGuestOfHonor = singleEvt?.guestOfHonor || singleMenuFallback?.guestOfHonor;
                const evtSpeakers =
                  singleEvt?.speakers && singleEvt.speakers.length > 0
                    ? singleEvt.speakers
                    : Array.isArray(singleMenuFallback?.speakers) && singleMenuFallback.speakers.length > 0
                      ? singleMenuFallback.speakers
                      : [];
                const evtWebsiteUrl = normalizeHttpUrl(
                  singleEvt?.websiteUrl ||
                    singleMenuFallback?.websiteUrl ||
                    (!isWaUrl(singleEvt?.rsvpUrl) ? singleEvt?.rsvpUrl : '') ||
                    (!isWaUrl(singleMenuFallback?.url) ? singleMenuFallback?.url : '') ||
                    page.socialLinks?.website
                );
                const evtOnlineRsvpUrl = normalizeHttpUrl(
                  !isWaUrl(singleEvt?.rsvpUrl) ? singleEvt?.rsvpUrl : !isWaUrl(singleMenuFallback?.url) ? singleMenuFallback?.url : ''
                );
                const hasDistinctOnlineRsvp = Boolean(evtOnlineRsvpUrl && evtOnlineRsvpUrl !== evtWebsiteUrl);

                const formattedStartTime = QRHostingService.formatTimeToAMPM(evtStartTime);
                const formattedEndTime = QRHostingService.formatTimeToAMPM(evtEndTime);
                const hasEndTime = formattedEndTime && formattedEndTime !== formattedStartTime;

                const singleDescription = singleEvt?.description || (page.description && cleanForbiddenWords(page.description)) || '';

                return (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden flex flex-col w-full space-y-4 pb-5">
                    {/* Post Header */}
                    <div className="flex items-center gap-3 px-4 pt-4">
                      {singleLogoUrl ? (
                        <img src={singleLogoUrl} alt="Organizer" className="w-10 h-10 rounded-full object-contain border border-slate-100" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-white font-bold text-sm">
                          {page.title.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                          {page.title}
                        </h3>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          Official Invitation • RSVP Open
                        </p>
                      </div>
                    </div>

                    {/* Cover Image - Big as a Facebook post */}
                    {singleCoverUrl ? (
                      <div className="w-full bg-slate-100 dark:bg-slate-800 overflow-hidden border-y border-slate-100 dark:border-slate-800 max-h-[480px]">
                        <img
                          src={singleCoverUrl}
                          alt={page.title}
                          className="w-full h-auto object-contain max-h-[480px]"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                    ) : (
                      <div className="w-full aspect-video bg-gradient-to-br from-purple-100 to-indigo-100 dark:from-purple-950/40 dark:to-slate-900 border-y border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center text-purple-600/60 dark:text-purple-400/50 p-6">
                        <Ticket className="w-16 h-16 stroke-[1.5] mb-2 animate-pulse" />
                        <span className="text-xs font-black uppercase tracking-wider">Business Event Pass</span>
                      </div>
                    )}

                    {/* Details Box */}
                    <div className="px-4 space-y-3.5">
                      <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                        {page.title}
                      </h2>

                      {singleDescription && (
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {singleDescription}
                        </p>
                      )}

                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {evtLocation && (
                            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                              <MapPin className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">Location</span>
                                <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                  Location: {evtLocation}
                                </p>
                              </div>
                            </div>
                          )}

                          {evtStartDate && (
                            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                              <Calendar className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">Start Date</span>
                                <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                  Start Date: {evtStartDate}
                                </p>
                              </div>
                            </div>
                          )}

                          {evtEndDate && (
                            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                              <Calendar className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">End Date</span>
                                <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                  End Date: {evtEndDate}
                                </p>
                              </div>
                            </div>
                          )}

                          {(formattedStartTime || formattedEndTime) && (
                            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                              <Clock className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide block">Time</span>
                                <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                                  {formattedStartTime && hasEndTime ? (
                                    `Time: ${formattedStartTime} - ${formattedEndTime}`
                                  ) : formattedStartTime ? (
                                    `Start Time: ${formattedStartTime}`
                                  ) : (
                                    `End Time: ${formattedEndTime}`
                                  )}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {evtGuestOfHonor && (
                          <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-200">
                            <span className="text-[10px] font-black uppercase tracking-wide text-amber-600 dark:text-amber-400 block mb-0.5">Guest of Honor</span>
                            <p className="font-bold">{evtGuestOfHonor}</p>
                          </div>
                        )}

                        {evtSpeakers.length > 0 && (
                          <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-900/40 text-xs text-indigo-900 dark:text-indigo-200">
                            <span className="text-[10px] font-black uppercase tracking-wide text-indigo-600 dark:text-indigo-400 block mb-1">Key Speakers</span>
                            <div className="flex flex-wrap gap-1.5">
                              {evtSpeakers.map((sp: string, idx: number) => (
                                <span key={idx} className="px-2.5 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 font-semibold text-xs text-indigo-900 dark:text-indigo-200">
                                  {sp}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {evtWebsiteUrl && (
                          <a
                            href={evtWebsiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-purple-50/80 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-900/40 text-xs text-purple-900 dark:text-purple-200 hover:bg-purple-100/80 dark:hover:bg-purple-900/40 transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Globe className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[10px] font-black uppercase tracking-wide text-purple-600 dark:text-purple-400 block">Event Website</span>
                                <p className="font-bold text-purple-800 dark:text-purple-200 truncate underline">{evtWebsiteUrl}</p>
                              </div>
                            </div>
                            <ExternalLink className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          </a>
                        )}

                        {(evtPhone || evtEmail) && (
                          <div className="p-3.5 rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-100/60 dark:border-purple-900/40 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                            <span className="text-[10px] font-black text-purple-600 dark:text-purple-400 uppercase tracking-wider block">Inquiries & Contact</span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {evtPhone && (
                                <div className="flex items-center gap-2">
                                  <Phone className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-[10px] text-slate-400 block font-semibold">Phone Number</span>
                                    <a href={`tel:${evtPhone.replace(/[^0-9+]/g, '')}`} className="font-bold text-purple-700 dark:text-purple-300 hover:underline">
                                      Phone: {evtPhone}
                                    </a>
                                  </div>
                                </div>
                              )}
                              {evtEmail && (
                                <div className="flex items-center gap-2">
                                  <Mail className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                                  <div className="min-w-0">
                                    <span className="text-[10px] text-slate-400 block font-semibold">Email Address</span>
                                    <a href={`mailto:${evtEmail}`} className="font-bold text-purple-700 dark:text-purple-300 hover:underline truncate block">
                                      Email: {evtEmail}
                                    </a>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-1">
                        {waRsvpUrl && (
                          <a
                            href={waRsvpUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-98 text-center cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>Confirm RSVP on WhatsApp</span>
                          </a>
                        )}

                        {evtWebsiteUrl && (
                          <a
                            href={evtWebsiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-98 text-center cursor-pointer"
                          >
                            <Globe className="w-4 h-4" />
                            <span>Visit Event Website</span>
                          </a>
                        )}

                        {hasDistinctOnlineRsvp && (
                          <a
                            href={evtOnlineRsvpUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-98 text-center cursor-pointer"
                          >
                            <ExternalLink className="w-4 h-4" />
                            <span>Online Tickets / RSVP</span>
                          </a>
                        )}

                        {(evtLocation || page.address) && (
                          <a
                            href={page.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(evtLocation || page.address || '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition active:scale-98 text-center"
                          >
                            <MapPin className="w-4 h-4 text-rose-500" />
                            <span>Open Maps</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {!isMerchantPreview && (
                <AfpAdSlot ownerEmail={page.userEmail || page.email} pageId={page.id} className="mt-4" />
              )}

              {/* Footer */}
              <div className="pt-6 pb-4 text-center border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-400 font-medium">Powered by Briivu</p>
              </div>
            </main>
          );
        })()}

        {/* Lightbox Modal */}
        {lightboxImage && (
          <TouchZoomLightbox
            image={{
              ...lightboxImage,
              totalPhotos: page.photos.length,
            }}
            onClose={() => setLightboxImage(null)}
            onNext={
              page.photos.length > 1 && lightboxImage.photoIndex !== undefined
                ? () => {
                    const nextIdx = (lightboxImage.photoIndex! + 1) % page.photos.length;
                    const p = page.photos[nextIdx];
                    setLightboxImage({
                      url: p.url,
                      title: p.title || page.title,
                      description: p.description || p.caption,
                      category: p.category,
                      badge: p.badge,
                      photoIndex: nextIdx,
                    });
                  }
                : undefined
            }
            onPrev={
              page.photos.length > 1 && lightboxImage.photoIndex !== undefined
                ? () => {
                    const prevIdx = (lightboxImage.photoIndex! - 1 + page.photos.length) % page.photos.length;
                    const p = page.photos[prevIdx];
                    setLightboxImage({
                      url: p.url,
                      title: p.title || page.title,
                      description: p.description || p.caption,
                      category: p.category,
                      badge: p.badge,
                      photoIndex: prevIdx,
                    });
                  }
                : undefined
            }
          />
        )}
      </div>
    );
  }

  // Dedicated Standalone Websites & Apps Directory Customer View
  if (isWebsitesHub) {
    const rawWebsites =
      page.websitesQrItems && page.websitesQrItems.length > 0
        ? page.websitesQrItems
        : page.menuItems && page.menuItems.length > 0
          ? page.menuItems.map((item: any) => ({
              id: item.id,
              title: item.name || 'Official Link',
              url:
                item.url ||
                (typeof item.description === 'string' && item.description.startsWith('http')
                  ? item.description
                  : item.url) ||
                '#',
              type: (item.itemType || item.tags?.[0] || 'website') as any,
              description:
                item.description && !item.description.startsWith('http') ? item.description : undefined,
              ctaText: item.ctaText || item.tags?.[1] || 'Visit Website',
              phone: item.phone,
              phoneAction: item.phoneAction,
            }))
          : [];

    let finalWebsites = rawWebsites;
    if (finalWebsites.length === 0) {
      try {
        const initial = typeof window !== 'undefined' ? (window as any).__INITIAL_QR_PAGE__ : null;
        if (initial?.websitesQrItems && initial.websitesQrItems.length > 0) {
          finalWebsites = initial.websitesQrItems;
        } else if (initial?.menuItems && initial.menuItems.length > 0 && (initial.pageType === 'websites_hub' || String(initial.id).includes('websites'))) {
          finalWebsites = initial.menuItems.map((item: any) => ({
            id: item.id,
            title: item.name || 'Official Link',
            url: item.url || '#',
            type: (item.itemType || item.tags?.[0] || 'website') as any,
            description: item.description,
            ctaText: item.ctaText || 'Visit Website',
            phone: item.phone,
            phoneAction: item.phoneAction,
          }));
        }
      } catch {}
    }
    if (finalWebsites.length === 0) {
      try {
        const stored = StorageService.getWebsitesQrItems();
        if (stored && stored.length > 0) {
          finalWebsites = stored;
        }
      } catch {}
    }

    const filteredWebsites = finalWebsites.filter((w) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        w.title.toLowerCase().includes(q) ||
        w.url.toLowerCase().includes(q) ||
        (w.description && w.description.toLowerCase().includes(q)) ||
        (w.type && w.type.toLowerCase().includes(q))
      );
    });

    const cleanWaNumber = (page.whatsapp || page.phone || '').replace(/[^0-9]/g, '');
    const defaultDirectoryMsg = encodeURIComponent(
      `👋 Hello *${page.title}*,\nI found your official websites directory and have a quick inquiry. Thank you!`
    );
    const waDirectoryUrl = cleanWaNumber ? `https://wa.me/${cleanWaNumber}?text=${defaultDirectoryMsg}` : '';

    const getTypeIcon = (type: string) => {
      switch (type) {
        case 'android_app':
          return Smartphone;
        case 'ios_app':
          return Smartphone;
        case 'web_app':
          return Globe;
        case 'phone_link':
          return Phone;
        default:
          return Globe;
      }
    };

    const getTypeBadgeStyle = (type: string) => {
      switch (type) {
        case 'android_app':
          return {
            label: 'Android App',
            style: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
          };
        case 'ios_app':
          return {
            label: 'iOS App',
            style: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
          };
        case 'web_app':
          return {
            label: 'Web Application',
            style: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border-purple-200 dark:border-purple-800',
          };
        case 'phone_link':
          return {
            label: 'Call / WhatsApp',
            style: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border-teal-200 dark:border-teal-800',
          };
        case 'custom':
          return {
            label: 'Direct Portal',
            style: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200 dark:border-amber-800',
          };
        default:
          return {
            label: 'Official Website',
            style: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border-blue-200 dark:border-blue-800',
          };
      }
    };

    const getDomainFromUrl = (urlStr: string) => {
      try {
        const u = new URL(urlStr);
        return u.hostname.replace(/^www\./, '');
      } catch {
        return urlStr.replace(/^https?:\/\//, '').split('/')[0];
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white pb-24">
        {/* Merchant preview top bar */}
        {isMerchantPreview && (
          <div className="bg-blue-700 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between sticky top-0 z-50 shadow-md">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-300 animate-pulse" />
              <span>Websites Directory Mode (Live Preview)</span>
            </div>
            {onBackToApp && (
              <button
                onClick={onBackToApp}
                className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back to Editor</span>
              </button>
            )}
          </div>
        )}

        {/* Hero Header */}
        <div className="relative w-full overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-white">
          <div className="absolute inset-0 z-0 bg-[radial-gradient(#3b82f6_1px,transparent_1px)] [background-size:20px_20px] opacity-15" />
          <div className="relative z-10 max-w-2xl mx-auto px-4 pt-6 pb-6 sm:pt-8 sm:pb-8">
            {/* Top Actions: Share & Back */}
            <div className="flex items-center justify-between mb-4">
              {onBackToApp ? (
                <button
                  onClick={onBackToApp}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center text-white transition active:scale-95 cursor-pointer"
                  title="Back"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-200 text-xs font-bold backdrop-blur-md border border-blue-400/30">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                  <span>Powered by Briivu</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleShareMenu}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold backdrop-blur-md border border-white/15 transition active:scale-95 shadow-xs cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-blue-300" />
                <span>{copiedLink ? 'Link Copied!' : 'Share Directory'}</span>
              </button>
            </div>

            {/* Business Logo & Main Title */}
            <div className="flex items-start gap-3.5 sm:gap-4">
              {page.logo ? (
                <img
                  src={page.logo}
                  alt={page.title}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain border-2 border-blue-400/30 shadow-xl bg-slate-800 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white text-2xl font-black shadow-xl border-2 border-white/20 shrink-0">
                  <Globe className="w-8 h-8" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  {cleanForbiddenWords(liveBusinessName || page.title || 'Links/URLs')}
                </h1>
                {page.tagline && cleanForbiddenWords(page.tagline) && (
                  <p className="text-xs sm:text-sm text-blue-200/90 font-medium mt-1 leading-snug">
                    {cleanForbiddenWords(page.tagline)}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions Bar */}
            <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-white/10">
              {waDirectoryUrl ? (
                <a
                  href={waDirectoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition active:scale-98 text-center shadow-sm shadow-emerald-600/30"
                >
                  <MessageCircle className="w-4 h-4 mb-1" />
                  <span className="truncate w-full text-[11px]">WhatsApp Us</span>
                </a>
              ) : null}

              {page.phone ? (
                <a
                  href={`tel:${page.phone}`}
                  className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition active:scale-98 text-center"
                >
                  <Phone className="w-4 h-4 mb-1 text-blue-300" />
                  <span className="truncate w-full text-[11px]">Call Us</span>
                </a>
              ) : null}

              {page.address ? (
                <a
                  href={page.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(page.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition active:scale-98 text-center"
                >
                  <MapPin className="w-4 h-4 mb-1 text-blue-300" />
                  <span className="truncate w-full text-[11px]">Location</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <main className="max-w-2xl mx-auto px-4 pt-5 flex-1 w-full space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Globe className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Official Links & Websites</span>
            </h2>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full">
              {finalWebsites.length} Link{finalWebsites.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Search bar when more than 2 items */}
          {finalWebsites.length > 2 && (
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search websites or apps..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Websites Cards List */}
          {filteredWebsites.length > 0 ? (
            <div className="space-y-3.5">
              {filteredWebsites.map((item, idx) => {
                const Icon = getTypeIcon(item.type);
                const badge = getTypeBadgeStyle(item.type);
                const domain = getDomainFromUrl(item.url);
                const cleanPhone = (item.phone || '').replace(/[^0-9+]/g, '');
                const supportWaUrl = cleanPhone
                  ? item.phoneAction === 'tel'
                    ? `tel:${cleanPhone}`
                    : `https://wa.me/${cleanPhone.replace(/[^0-9]/g, '')}`
                  : '';

                return (
                  <div
                    key={item.id || idx}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-4 sm:p-5 hover:shadow-md transition flex flex-col gap-3 group"
                  >
                    {/* Top Row: Type Badge + Domain + Action */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.style}`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{badge.label}</span>
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono font-medium truncate max-w-[150px] sm:max-w-[200px]">
                          {domain}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          navigator.clipboard?.writeText(item.url);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 text-xs transition cursor-pointer"
                        title="Copy direct link"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Middle: Title & Description */}
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                      <p className="text-[11px] text-blue-600 dark:text-blue-400 font-medium mt-1.5 truncate max-w-full">
                        {item.url}
                      </p>
                    </div>

                    {/* Bottom: Action Buttons */}
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-98 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition text-center cursor-pointer"
                      >
                        <span>{item.ctaText || 'Visit Website'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>

                      {supportWaUrl && (
                        <a
                          href={supportWaUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-98 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1 transition text-center shrink-0 cursor-pointer"
                          title="Contact support"
                        >
                          <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span className="hidden sm:inline">Support</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <Globe className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                {searchQuery ? 'No websites found matching your search' : 'No Official Websites Added Yet'}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {searchQuery
                  ? 'Try clearing the search query to see all verified links.'
                  : 'Official links and verified websites configured by the merchant will appear here.'}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl hover:bg-blue-500 transition cursor-pointer"
                >
                  Clear Search
                </button>
              )}
            </div>
          )}

          {!isMerchantPreview && (
            <AfpAdSlot ownerEmail={page.userEmail || page.email} pageId={page.id} className="mt-4" />
          )}

          {/* Footer */}
          <div className="pt-6 pb-4 text-center border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-400 font-medium">Powered by Briivu</p>
          </div>
        </main>
      </div>
    );
  }

  // Dedicated Standalone Socials & Messaging Directory Customer View
  if (isSocialsHub) {
    const rawSocials =
      page.socialsQrItems && page.socialsQrItems.length > 0
        ? page.socialsQrItems
        : page.menuItems && page.menuItems.length > 0
          ? page.menuItems.map((item: any) => ({
              id: item.id,
              platform: (item.itemType || item.tags?.[0] || 'custom') as any,
              customPlatformName: item.name,
              title: item.name || 'Social Media',
              usernameOrPhone: item.usernameOrPhone || '',
              fullUrl:
                item.url ||
                (typeof item.description === 'string' && item.description.startsWith('http')
                  ? item.description
                  : item.url) ||
                '#',
              prefilledMessage:
                item.description && !item.description.startsWith('http') ? item.description : undefined,
              ctaText: item.ctaText || item.tags?.[1] || 'Connect',
              darkColor: '#059669',
              lightColor: '#ffffff',
              createdAt: new Date().toISOString(),
            }))
          : [];

    let finalSocials = rawSocials;
    if (finalSocials.length === 0) {
      try {
        const initial = typeof window !== 'undefined' ? (window as any).__INITIAL_QR_PAGE__ : null;
        if (initial?.socialsQrItems && initial.socialsQrItems.length > 0) {
          finalSocials = initial.socialsQrItems;
        } else if (initial?.menuItems && initial.menuItems.length > 0 && (initial.pageType === 'socials_hub' || String(initial.id).includes('socials'))) {
          finalSocials = initial.menuItems.map((item: any) => ({
            id: item.id,
            platform: (item.itemType || item.tags?.[0] || 'custom') as any,
            customPlatformName: item.name,
            title: item.name || 'Social Media',
            usernameOrPhone: item.usernameOrPhone || '',
            fullUrl: item.url || '#',
            prefilledMessage: item.description,
            ctaText: item.ctaText || 'Connect',
            darkColor: '#059669',
            lightColor: '#ffffff',
            createdAt: new Date().toISOString(),
          }));
        }
      } catch {}
    }
    if (finalSocials.length === 0) {
      try {
        const stored = StorageService.getSocialsQrItems();
        if (stored && stored.length > 0) {
          finalSocials = stored;
        }
      } catch {}
    }

    const filteredSocials = finalSocials.filter((s) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.fullUrl.toLowerCase().includes(q) ||
        (s.platform && s.platform.toLowerCase().includes(q)) ||
        (s.customPlatformName && s.customPlatformName.toLowerCase().includes(q)) ||
        (s.usernameOrPhone && s.usernameOrPhone.toLowerCase().includes(q)) ||
        (s.prefilledMessage && s.prefilledMessage.toLowerCase().includes(q))
      );
    });

    const cleanWaNumber = (page.whatsapp || page.phone || '').replace(/[^0-9]/g, '');
    const defaultDirectoryMsg = encodeURIComponent(
      `👋 Hello *${page.title}*,\nI found your social media platforms and would like to connect. Thank you!`
    );
    const waDirectoryUrl = cleanWaNumber ? `https://wa.me/${cleanWaNumber}?text=${defaultDirectoryMsg}` : '';

    const getPlatformBrand = (platform: string) => {
      switch (platform) {
        case 'whatsapp':
          return { name: 'WhatsApp', color: '#25D366', bgClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' };
        case 'instagram':
          return { name: 'Instagram', color: '#E1306C', bgClass: 'bg-pink-500/10 text-pink-600 border-pink-500/20' };
        case 'facebook':
          return { name: 'Facebook', color: '#1877F2', bgClass: 'bg-blue-500/10 text-blue-600 border-blue-500/20' };
        case 'tiktok':
          return { name: 'TikTok', color: '#000000', bgClass: 'bg-slate-900/10 text-slate-900 dark:text-white border-slate-700/20' };
        case 'x_twitter':
          return { name: 'X (Twitter)', color: '#000000', bgClass: 'bg-slate-900/10 text-slate-900 dark:text-white border-slate-700/20' };
        case 'youtube':
          return { name: 'YouTube', color: '#FF0000', bgClass: 'bg-red-500/10 text-red-600 border-red-500/20' };
        case 'linkedin':
          return { name: 'LinkedIn', color: '#0A66C2', bgClass: 'bg-sky-600/10 text-sky-600 border-sky-600/20' };
        case 'telegram':
          return { name: 'Telegram', color: '#229ED9', bgClass: 'bg-sky-500/10 text-sky-500 border-sky-500/20' };
        case 'snapchat':
          return { name: 'Snapchat', color: '#FFFC00', bgClass: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20' };
        case 'threads':
          return { name: 'Threads', color: '#000000', bgClass: 'bg-slate-900/10 text-slate-900 dark:text-white border-slate-700/20' };
        case 'pinterest':
          return { name: 'Pinterest', color: '#BD081C', bgClass: 'bg-red-600/10 text-red-600 border-red-600/20' };
        case 'reddit':
          return { name: 'Reddit', color: '#FF4500', bgClass: 'bg-orange-500/10 text-orange-600 border-orange-500/20' };
        case 'discord':
          return { name: 'Discord', color: '#5865F2', bgClass: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20' };
        case 'twitch':
          return { name: 'Twitch', color: '#9146FF', bgClass: 'bg-purple-500/10 text-purple-600 border-purple-500/20' };
        case 'spotify':
          return { name: 'Spotify', color: '#1DB954', bgClass: 'bg-emerald-600/10 text-emerald-600 border-emerald-600/20' };
        default:
          return { name: 'Social Channel', color: '#059669', bgClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' };
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-emerald-600 selection:text-white pb-24">
        {/* Merchant preview top bar */}
        {isMerchantPreview && (
          <div className="bg-emerald-700 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between sticky top-0 z-50 shadow-md">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              <span>Socials Hub Mode (Live Preview)</span>
            </div>
            {onBackToApp && (
              <button
                onClick={onBackToApp}
                className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back to Editor</span>
              </button>
            )}
          </div>
        )}

        {/* Hero Header */}
        <div className="relative w-full overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white">
          <div className="absolute inset-0 z-0 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:20px_20px] opacity-15" />
          <div className="relative z-10 max-w-2xl mx-auto px-4 pt-6 pb-6 sm:pt-8 sm:pb-8">
            {/* Top Actions: Share & Back */}
            <div className="flex items-center justify-between mb-4">
              {onBackToApp ? (
                <button
                  onClick={onBackToApp}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center text-white transition active:scale-95 cursor-pointer"
                  title="Back"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-200 text-xs font-bold backdrop-blur-md border border-emerald-400/30">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Official Social Hub</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleShareMenu}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold backdrop-blur-md border border-white/15 transition active:scale-95 shadow-xs cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-300" />
                <span>{copiedLink ? 'Link Copied!' : 'Share Hub'}</span>
              </button>
            </div>

            {/* Business Logo & Main Title */}
            <div className="flex items-start gap-3.5 sm:gap-4">
              {page.logo ? (
                <img
                  src={page.logo}
                  alt={page.title}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain border-2 border-emerald-400/30 shadow-xl bg-slate-800 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white text-2xl font-black shadow-xl border-2 border-white/20 shrink-0">
                  <MessageCircle className="w-8 h-8" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  {cleanForbiddenWords(liveBusinessName || page.title || 'Socials')}
                </h1>
                {(page.tagline || 'Connect Across All Official Social Channels & Messaging Apps') && (
                  <p className="text-xs sm:text-sm text-emerald-200/90 font-medium mt-1 leading-snug">
                    {cleanForbiddenWords(page.tagline || 'Connect Across All Official Social Channels & Messaging Apps')}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions Bar */}
            <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-white/10">
              {waDirectoryUrl ? (
                <a
                  href={waDirectoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition active:scale-98 text-center shadow-sm shadow-emerald-600/30"
                >
                  <MessageCircle className="w-4 h-4 mb-1" />
                  <span className="truncate w-full text-[11px]">Chat on WhatsApp</span>
                </a>
              ) : null}

              {page.phone ? (
                <a
                  href={`tel:${page.phone}`}
                  className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition active:scale-98 text-center"
                >
                  <Phone className="w-4 h-4 mb-1 text-emerald-300" />
                  <span className="truncate w-full text-[11px]">Call Us</span>
                </a>
              ) : null}

              {page.address ? (
                <a
                  href={page.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(page.address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center justify-center py-2 px-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition active:scale-98 text-center"
                >
                  <MapPin className="w-4 h-4 mb-1 text-emerald-300" />
                  <span className="truncate w-full text-[11px]">Location</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <main className="max-w-2xl mx-auto px-4 pt-5 flex-1 w-full space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>Official Social Media & Messaging</span>
            </h2>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full">
              {finalSocials.length} Channel{finalSocials.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Search bar when more than 2 items */}
          {finalSocials.length > 2 && (
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search social platforms or channels..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Social Channels List */}
          {filteredSocials.length > 0 ? (
            <div className="space-y-3.5">
              {filteredSocials.map((item, idx) => {
                const brand = getPlatformBrand(item.platform);
                const platformDisplayName = item.customPlatformName || brand.name;

                return (
                  <div
                    key={item.id || idx}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-4 sm:p-5 hover:shadow-md transition flex flex-col gap-3 group"
                  >
                    {/* Top Row: Brand Badge + Handle/Username + Copy */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${brand.bgClass}`}
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>{platformDisplayName}</span>
                        </span>
                        {item.usernameOrPhone && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono font-medium truncate max-w-[150px] sm:max-w-[200px]">
                            {item.usernameOrPhone}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          navigator.clipboard?.writeText(item.fullUrl);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 text-xs transition cursor-pointer"
                        title="Copy direct link"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Middle: Title & Message */}
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
                        {item.title}
                      </h3>
                      {item.prefilledMessage && (
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                          {item.prefilledMessage}
                        </p>
                      )}
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1.5 truncate max-w-full">
                        {item.fullUrl}
                      </p>
                    </div>

                    {/* Bottom: Direct Connect Action Button */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <a
                        href={item.fullUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition text-center cursor-pointer"
                      >
                        <span>{item.ctaText || `Connect on ${platformDisplayName}`}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <MessageCircle className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                {searchQuery ? 'No social channels found matching your search' : 'No Official Social Channels Added Yet'}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {searchQuery
                  ? 'Try clearing the search query to see all verified channels.'
                  : 'Official social profiles and messaging channels configured by the merchant will appear here.'}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-4 py-2 bg-emerald-600 text-white font-bold text-xs rounded-xl hover:bg-emerald-500 transition cursor-pointer"
                >
                  Clear Search
                </button>
              )}
            </div>
          )}

          {!isMerchantPreview && (
            <AfpAdSlot ownerEmail={page.userEmail || page.email} pageId={page.id} className="mt-4" />
          )}

          {/* Footer */}
          <div className="pt-6 pb-4 text-center border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-400 font-medium">Powered by Briivu</p>
          </div>
        </main>
      </div>
    );
  }

  const isPrivateMenuImagesRoute =
    pathname === '/menu-images' ||
    pathname === '/menu' ||
    searchParams.get('tab') === 'menu-images' ||
    initialTab === 'menu-images';

  const displayBusinessTitle = liveBusinessName || page.title;

  const isOnSubdomainHost =
    typeof window !== 'undefined' &&
    Boolean(window.location.hostname.endsWith('.briivu.com') && !window.location.hostname.startsWith('www.'));

  const buildSectionPageUrl = (path: string) =>
    isOnSubdomainHost
      ? path
      : path === '/stock'
      ? QRHostingService.getStockQrUrl(displayBusinessTitle, page.userEmail || page.email)
      : path === '/orders'
      ? QRHostingService.getCustomerOrdersUrl(displayBusinessTitle, page.userEmail || page.email)
      : path === '/orders?sub=services'
      ? (() => {
          const base = QRHostingService.getCustomerOrdersUrl(displayBusinessTitle, page.userEmail || page.email);
          return base.includes('?') ? `${base}&sub=services` : `${base}?sub=services`;
        })()
      : path === '/events'
      ? QRHostingService.getCustomerEventsHubUrl(displayBusinessTitle, page.userEmail || page.email)
      : path === '/rooms'
      ? QRHostingService.getCustomerRoomsHubUrl(displayBusinessTitle, page.userEmail || page.email)
      : path === '/websites'
      ? QRHostingService.getCustomerWebsitesHubUrl(displayBusinessTitle, page.userEmail || page.email)
      : path === '/socials'
      ? QRHostingService.getCustomerSocialsHubUrl(displayBusinessTitle, page.userEmail || page.email)
      : path;

  // Standalone private Menu / Images QR view (never linked or shown on the public business website)
  if (isPrivateMenuImagesRoute) {
    const menuImgs = Array.isArray(page.menuImages) ? page.menuImages : [];
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16">
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              {onBackToApp && (
                <button
                  type="button"
                  onClick={onBackToApp}
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                  title="Back"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <span className="text-sm sm:text-base font-bold truncate whitespace-nowrap">
                {displayBusinessTitle}
              </span>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              Menu / Images
            </span>
          </div>
        </header>

        <main className="max-w-3xl mx-auto px-4 pt-6 space-y-5">
          {menuImgs.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
              <Camera className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No menu images uploaded yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Upload menu photos in the QR Code section to display them here.
              </p>
            </div>
          ) : (
            menuImgs.map((img, idx) => {
              const multiUrls =
                Array.isArray(img.pageUrls) && img.pageUrls.length > 0
                  ? img.pageUrls
                  : img.url
                  ? [img.url]
                  : [];
              return (
                <section
                  key={img.id || `menu-img-${idx}`}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  {img.title && (
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {img.title}
                      </h2>
                      {multiUrls.length > 1 && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          {multiUrls.length} pages
                        </span>
                      )}
                    </div>
                  )}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {multiUrls.map((src, pageIdx) => (
                      <button
                        key={`${img.id || idx}-p-${pageIdx}`}
                        type="button"
                        onClick={() =>
                          setLightboxImage({
                            url: src,
                            title:
                              multiUrls.length > 1
                                ? `${img.title || 'Menu'} - Page ${pageIdx + 1}`
                                : img.title || displayBusinessTitle,
                            description: img.description || img.caption,
                          })
                        }
                        className="block w-full bg-slate-100 dark:bg-slate-950 relative cursor-pointer"
                        title="Tap to zoom"
                      >
                        <img
                          src={src}
                          alt={img.title || `Menu page ${pageIdx + 1}`}
                          className="w-full h-auto object-contain max-h-[85vh] mx-auto"
                          referrerPolicy="no-referrer"
                        />
                        <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-slate-950/75 text-white text-xs font-medium inline-flex items-center gap-1">
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Zoom</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </main>
      </div>
    );
  }

  const hasWebLinksSection =
    effectiveBusinessWebsites.length > 0 ||
    effectiveBusinessSocials.length > 0 ||
    (Array.isArray(page.customSocialLinks) && page.customSocialLinks.length > 0);
  const cleanBizDesc = page.description ? cleanForbiddenWords(page.description) : '';
  const cleanBizTagline =
    page.tagline && page.tagline.trim() !== 'Welcome to our official business page'
      ? page.tagline.trim()
      : '';
  const heroSubtitle = cleanBizTagline || cleanBizDesc;
  const cleanWaNumber = (page.whatsapp || '').replace(/[^0-9]/g, '');

  return (
    <div id="top" className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-emerald-600 selection:text-white pb-24">
      {/* Merchant preview bar */}
      {isMerchantPreview && (
        <div className="bg-emerald-800 text-white px-4 py-2 text-xs font-medium flex items-center justify-between">
          <span>Preview Mode</span>
          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="px-3 py-1 bg-white/15 hover:bg-white/25 rounded-lg text-white font-semibold transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back to Editor</span>
            </button>
          )}
        </div>
      )}

      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2 min-w-0">
            {onBackToApp && !isMerchantPreview && (
              <button
                type="button"
                onClick={onBackToApp}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                title="Back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <a
              href="#top"
              className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate max-w-[200px] sm:max-w-[260px]"
            >
              {displayBusinessTitle}
            </a>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            {effectiveMenuItems.length > 0 && (
              <a href="#products" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
                Products
              </a>
            )}
            {effectiveBusinessRooms.length > 0 && (
              <a href="#rooms" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
                Rooms
              </a>
            )}
            {isHotelBusinessPage && effectiveHospitalityServices.length > 0 && (
              <a href="#services" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
                Services
              </a>
            )}
            {effectiveBusinessEvents.length > 0 && (
              <a href="#events" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
                Events
              </a>
            )}
            {effectivePhotos.length > 0 && (
              <a href="#gallery" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
                Photos
              </a>
            )}
            {effectiveStaffMembers.length > 0 && (
              <a href="#staff" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
                {effectiveStaffTitle}
              </a>
            )}
            {effectiveCustomPages
              .filter((cp) => (cp.placements || []).includes('top_nav'))
              .map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => setActiveCustomPageSlug(cp.slug)}
                  className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {cp.title}
                </button>
              ))}
            {hasWebLinksSection && (
              <a href="#links" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
                Links
              </a>
            )}
            <a href="#about" className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap shrink-0">
              About
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {page.allowWhatsAppOrdering && totalTrayCount > 0 ? (
              <button
                type="button"
                onClick={() => setShowOrderTrayModal(true)}
                className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="tabular-nums">Bag ({totalTrayCount})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleShareMenu}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedLink ? 'Copied' : 'Share'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Full-Width Business Hero */}
      <section className="relative w-full overflow-hidden bg-slate-900 text-white border-b border-slate-800">
        {page.coverImage ? (
          <div className="absolute inset-0 z-0">
            <img
              src={page.coverImage}
              alt={displayBusinessTitle}
              className="w-full h-full object-cover opacity-40"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-slate-950/40" />
          </div>
        ) : (
          <div className="absolute inset-0 z-0 bg-gradient-to-br from-slate-950 via-emerald-950/90 to-slate-900" />
        )}

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
            {page.logo ? (
              <img
                src={page.logo}
                alt={displayBusinessTitle}
                className="w-18 h-18 sm:w-24 sm:h-24 rounded-xl object-contain border border-white/20 bg-white/10 p-1.5 shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-emerald-700 text-white text-2xl sm:text-3xl font-bold flex items-center justify-center shrink-0">
                {displayBusinessTitle.slice(0, 2).toUpperCase()}
              </div>
            )}

            <div className="flex-1 min-w-0 space-y-3">
              <h1
                className="text-2xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {displayBusinessTitle}
              </h1>

              {heroSubtitle && (
                <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed line-clamp-3">
                  {heroSubtitle}
                </p>
              )}

              {(page.address || page.openingHours || page.phone) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-300">
                  {page.address && <span>{page.address}</span>}
                  {page.address && page.openingHours && <span aria-hidden="true">·</span>}
                  {page.openingHours && <span>{page.openingHours}</span>}
                  {(page.address || page.openingHours) && page.phone && <span aria-hidden="true">·</span>}
                  {page.phone && <span className="tabular-nums">{page.phone}</span>}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                {effectiveMenuItems.length > 0 && (
                  <a
                    href="#products"
                    className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition whitespace-nowrap"
                  >
                    Browse Products
                  </a>
                )}
                {cleanWaNumber && (
                  <a
                    href={`https://wa.me/${cleanWaNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-5 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/20 text-sm font-semibold flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>
                )}
                {page.phone && (
                  <a
                    href={`tel:${page.phone}`}
                    className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call</span>
                  </a>
                )}
                {page.address && (
                  <a
                    href={page.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(page.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Directions</span>
                  </a>
                )}
                {(page.wifiName || page.wifiPassword) && (
                  <button
                    type="button"
                    onClick={() => setShowWifiModal(true)}
                    className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                  >
                    <Wifi className="w-4 h-4" />
                    <span>Wi-Fi</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Slim Announcement Banner */}
      {page.announcement && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 font-medium">
            {page.announcement}
          </div>
        </div>
      )}

      {/* Main Website Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-12 flex-1 w-full space-y-14 sm:space-y-16">
        {/* CUSTOM PAGES: TOP OF HOMEPAGE */}
        {(() => {
          const topPages = effectiveCustomPages.filter((cp) => (cp.placements || []).includes('homepage_top'));
          if (topPages.length === 0) return null;
          return (
            <section className="space-y-6">
              {topPages.map((cp) => (
                <article
                  key={cp.id}
                  id={`page-${cp.slug}`}
                  className="scroll-mt-20 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs"
                >
                  {cp.imageUrl && (
                    <div className="aspect-[16/6] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={cp.imageUrl}
                        alt={cp.title}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}
                  <div className="p-5 sm:p-6 space-y-2.5">
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {cp.title}
                    </h2>
                    {cp.shortDescription && (
                      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                        {cp.shortDescription}
                      </p>
                    )}
                    {cp.content && (
                      <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-2.5 whitespace-pre-line">
                        {cp.content}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </section>
          );
        })()}

        {/* OUR STAFF (when placed after hero) */}
        {effectiveStaffMembers.length > 0 && effectiveStaffPlacement === 'after_hero' && (
          <section id="staff" className="scroll-mt-20 space-y-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {effectiveStaffTitle}
              </h2>
              {effectiveStaffDescription && (
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {effectiveStaffDescription}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {effectiveStaffMembers.map((st) => (
                <article
                  key={st.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="aspect-[4/4] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {st.photoUrl ? (
                      <img
                        src={st.photoUrl}
                        alt={st.name}
                        className="w-full h-full object-cover object-top"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-slate-400 dark:text-slate-500">
                        {(st.name || 'S').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="p-3.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{st.name}</h3>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate mt-0.5">{st.role}</p>
                    {st.bio && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">{st.bio}</p>}
                    {st.phone && (
                      <a href={`tel:${st.phone}`} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 mt-2">
                        <Phone className="w-3 h-3" />
                        <span>{st.phone}</span>
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 1: LIVE PRODUCTS & ONLINE ORDERS */}
        <section id="products" className="scroll-mt-20 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Products &amp; Services
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {effectiveMenuItems.length > 0
                  ? `${effectiveMenuItems.length} live ${effectiveMenuItems.length === 1 ? 'item' : 'items'} available to browse and order`
                  : 'Explore products and online ordering options from this business'}
              </p>
            </div>

            {effectiveMenuItems.length > 0 && (
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search products or items..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-14 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {effectiveMenuItems.length > 0 && categories.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {categories.map((cat) => {
                const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-6">
              <ShoppingBag className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {searchQuery ? 'No matching items found' : 'No live products listed yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {searchQuery
                  ? 'Try a different search term or category.'
                  : 'Stock products set to live mode and customer online order items appear here automatically.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredItems.map((item) => {
                const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
                const inTray = hasVariants ? getItemTotalInTray(item) : (trayItems[item.id]?.quantity || 0);
                const stockInfo = Array.isArray(item.tags) && item.tags.length > 0 ? item.tags[0] : '';
                const hasPromo = isItemPromoActive(item) && item.promoPrice !== undefined && item.promoPrice > 0;

                return (
                  <article
                    key={item.id}
                    onClick={() => setSelectedItemModal(item)}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col cursor-pointer hover:border-slate-400 dark:hover:border-slate-600 transition-colors group"
                  >
                    <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                      {item.photoUrl ? (
                        <>
                          <img
                            src={item.photoUrl}
                            alt={item.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            referrerPolicy="no-referrer"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLightboxImage({
                                url: item.photoUrl!,
                                title: item.name,
                                description: item.description,
                                category: item.category,
                              });
                            }}
                            className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-950/65 hover:bg-slate-950/85 text-white cursor-pointer"
                            title="Zoom photo"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300 dark:text-slate-600 bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900">
                          <ShoppingBag className="w-8 h-8 opacity-60" />
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 flex flex-col justify-between flex-1 gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.category}
                          {stockInfo && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{stockInfo}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                          {item.name}
                        </h3>
                        {item.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          {hasPromo ? (
                            <>
                              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {effectivePageCurrency} {item.promoPrice!.toLocaleString()}
                              </span>
                              <span className="text-xs line-through text-slate-400 tabular-nums">
                                {effectivePageCurrency} {item.price.toLocaleString()}
                              </span>
                            </>
                          ) : (
                            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                              {effectivePageCurrency} {item.price.toLocaleString()}
                            </span>
                          )}
                        </div>

                        {page.allowWhatsAppOrdering && item.isAvailable !== false && (
                          hasVariants ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedItemModal(item);
                              }}
                              className={`w-full py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                inTray > 0
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-600/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                  : 'bg-emerald-700 hover:bg-emerald-600 text-white'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{inTray > 0 ? `Choose Options (${inTray})` : 'Choose Options'}</span>
                            </button>
                          ) : inTray > 0 ? (
                            <div className="flex items-center justify-between bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveFromCart(item.id);
                                }}
                                className="w-7 h-7 rounded-md bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center cursor-pointer"
                                title="Decrease quantity"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                                {inTray} in bag
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddToCart(item);
                                }}
                                className="w-7 h-7 rounded-md bg-emerald-700 text-white flex items-center justify-center cursor-pointer"
                                title="Increase quantity"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddToCart(item);
                              }}
                              className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add to Order</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* CUSTOM PAGES: AFTER PRODUCTS */}
        {(() => {
          const midPages = effectiveCustomPages.filter((cp) => (cp.placements || []).includes('homepage_after_products'));
          if (midPages.length === 0) return null;
          return (
            <section className="space-y-6 pt-2 border-t border-slate-200 dark:border-slate-800">
              {midPages.map((cp) => (
                <article
                  key={cp.id}
                  id={`page-${cp.slug}`}
                  className="scroll-mt-20 mt-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs"
                >
                  {cp.imageUrl && (
                    <div className="aspect-[16/6] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={cp.imageUrl}
                        alt={cp.title}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}
                  <div className="p-5 sm:p-6 space-y-2.5">
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {cp.title}
                    </h2>
                    {cp.shortDescription && (
                      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                        {cp.shortDescription}
                      </p>
                    )}
                    {cp.content && (
                      <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-2.5 whitespace-pre-line">
                        {cp.content}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </section>
          );
        })()}

        {/* OUR STAFF (when placed after products) */}
        {effectiveStaffMembers.length > 0 && effectiveStaffPlacement === 'after_products' && (
          <section id="staff" className="scroll-mt-20 space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="pt-6">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {effectiveStaffTitle}
              </h2>
              {effectiveStaffDescription && (
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {effectiveStaffDescription}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {effectiveStaffMembers.map((st) => (
                <article
                  key={st.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="aspect-[4/4] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {st.photoUrl ? (
                      <img
                        src={st.photoUrl}
                        alt={st.name}
                        className="w-full h-full object-cover object-top"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-slate-400 dark:text-slate-500">
                        {(st.name || 'S').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="p-3.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{st.name}</h3>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate mt-0.5">{st.role}</p>
                    {st.bio && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">{st.bio}</p>}
                    {st.phone && (
                      <a href={`tel:${st.phone}`} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 mt-2">
                        <Phone className="w-3 h-3" />
                        <span>{st.phone}</span>
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 2: ROOMS & ACCOMMODATION */}
        {effectiveBusinessRooms.length > 0 && (
          <section id="rooms" className="scroll-mt-20 space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-end justify-between gap-4 pt-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Rooms &amp; Rates
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Compare available rooms and send a direct booking request.
                </p>
              </div>
              <a
                href={buildSectionPageUrl('/rooms')}
                className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                View all rooms
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {effectiveBusinessRooms.map((rm: RoomQrItem) => {
                const roomPhoto = Array.isArray(rm.photos) ? rm.photos[0] : undefined;
                const amenities = Array.isArray(rm.amenities) ? rm.amenities.slice(0, 3).join(' · ') : '';
                return (
                  <article
                    key={rm.id}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                      {roomPhoto ? (
                        <img
                          src={roomPhoto}
                          alt={rm.name}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300 dark:text-slate-600">
                          <BedDouble className="w-8 h-8" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 flex flex-col justify-between flex-1 gap-3">
                      <div className="space-y-1">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {rm.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {rm.occupancy || 'Standard stay'}
                          {amenities && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{amenities}</span>
                            </>
                          )}
                        </p>
                        {rm.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-1">
                            {rm.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {effectivePageCurrency} {Number(rm.pricePerNight || 0).toLocaleString()}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400"> / night</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBookingRoom(rm)}
                          className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                        >
                          {rm.ctaText || 'Book Room'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 2B: HOTEL / HOSPITALITY SERVICES & FACILITIES (HOTELS-RESTAURANT ONLY) */}
        {isHotelBusinessPage && effectiveHospitalityServices.length > 0 && (
          <section id="services" className="scroll-mt-20 space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-end justify-between gap-4 pt-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Services &amp; Facilities
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Explore available guest services including sauna, steam bath, massage, pool, and more.
                </p>
              </div>
              <a
                href={buildSectionPageUrl('/orders?sub=services')}
                className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                Order online
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {effectiveHospitalityServices.map((srv) => {
                const srvPhotos =
                  Array.isArray(srv.photos) && srv.photos.length > 0
                    ? srv.photos.filter(Boolean)
                    : srv.photoUrl
                    ? [srv.photoUrl]
                    : [];
                const activeIdx = Math.min(servicePhotoIdxById[srv.id] || 0, Math.max(0, srvPhotos.length - 1));
                const activePhoto = srvPhotos[activeIdx];
                const rateUnit =
                  srv.pricingMethod === 'per_hour'
                    ? 'Per Hour'
                    : srv.pricingMethod === 'per_person'
                    ? 'Per Person'
                    : 'Per Session';
                const cleanWa = (page.whatsapp || page.phone || '').replace(/[^0-9]/g, '');
                const waText = `Hello *${displayBusinessTitle}*,\nI would like to request / book the following service:\n• *${srv.name}* (${effectivePageCurrency} ${Number(srv.price || 0).toLocaleString()} - ${rateUnit})`;
                const requestHref = cleanWa
                  ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(waText)}`
                  : buildSectionPageUrl('/orders?sub=services');

                return (
                  <article
                    key={srv.id}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                      {activePhoto ? (
                        <>
                          <img
                            src={activePhoto}
                            alt={srv.name}
                            onClick={() =>
                              setLightboxImage({
                                url: activePhoto,
                                title: srv.name,
                                description: srv.description,
                                category: rateUnit,
                              })
                            }
                            className="w-full h-full object-cover cursor-zoom-in hover:scale-[1.03] transition-transform duration-200"
                            referrerPolicy="no-referrer"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                url: activePhoto,
                                title: srv.name,
                                description: srv.description,
                                category: rateUnit,
                              })
                            }
                            className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-950/65 hover:bg-slate-950/85 text-white cursor-pointer"
                            title="Zoom photo"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300 dark:text-slate-600">
                          <Sparkles className="w-8 h-8 opacity-70" />
                        </div>
                      )}
                    </div>

                    {srvPhotos.length > 1 && (
                      <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 overflow-x-auto scrollbar-none">
                        {srvPhotos.map((pUrl, pIdx) => (
                          <button
                            key={`${srv.id}_thumb_${pIdx}`}
                            type="button"
                            onClick={() =>
                              setServicePhotoIdxById((prev) => ({ ...prev, [srv.id]: pIdx }))
                            }
                            className={`w-10 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                              pIdx === activeIdx
                                ? 'border-emerald-600 scale-105'
                                : 'border-transparent opacity-70 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={pUrl}
                              alt={`${srv.name} photo ${pIdx + 1}`}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="p-4 flex flex-col justify-between flex-1 gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                            {srv.name}
                          </h3>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pt-0.5">
                            {rateUnit}
                          </span>
                        </div>
                        {srv.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {srv.description}
                          </p>
                        )}
                        {Array.isArray(srv.additionalFees) && srv.additionalFees.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {srv.additionalFees.map((fee) => (
                              <span
                                key={fee.id}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums"
                              >
                                +{fee.name}: {effectivePageCurrency} {Number(fee.price || 0).toLocaleString()}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {effectivePageCurrency} {Number(srv.price || 0).toLocaleString()}
                        </div>
                        <a
                          href={requestHref}
                          target={cleanWa ? '_blank' : undefined}
                          rel={cleanWa ? 'noreferrer' : undefined}
                          className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Request Service</span>
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 3: UPCOMING EVENTS */}
        {effectiveBusinessEvents.length > 0 && (
          <section id="events" className="scroll-mt-20 space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-end justify-between gap-4 pt-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Upcoming Events
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Schedules, locations, and direct registration links.
                </p>
              </div>
              <a
                href={buildSectionPageUrl('/events')}
                className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                All events
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {effectiveBusinessEvents.map((evt: any) => {
                const evtPhoto = Array.isArray(evt?.photos) ? evt.photos[0] : undefined;
                const evtHref = isOnSubdomainHost && evt?.id
                  ? `/events/${encodeURIComponent(String(evt.id))}`
                  : evt?.websiteUrl || evt?.rsvpUrl || buildSectionPageUrl('/events');
                return (
                  <article
                    key={evt.id || evt.title}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                      {evtPhoto ? (
                        <img
                          src={evtPhoto}
                          alt={evt.title}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300 dark:text-slate-600">
                          <Calendar className="w-8 h-8" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 flex flex-col justify-between flex-1 gap-3">
                      <div className="space-y-1">
                        {(evt.date || evt.location) && (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {evt.date && <span>{evt.date}</span>}
                            {evt.date && evt.location && <span aria-hidden="true"> · </span>}
                            {evt.location && <span>{evt.location}</span>}
                          </div>
                        )}
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                          {evt.title}
                        </h3>
                        {evt.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {evt.description}
                          </p>
                        )}
                      </div>
                      <a
                        href={evtHref}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline pt-2 border-t border-slate-100 dark:border-slate-800"
                      >
                        <span>{evt.ctaText || 'View Event'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 4: PHOTO GALLERY (strictly Business Page Photos only) */}
        {effectivePhotos.length > 0 && (
          <section id="gallery" className="scroll-mt-20 space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="pt-6">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Photos
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {effectivePhotos.length} {effectivePhotos.length === 1 ? 'photo' : 'photos'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {effectivePhotos.map((photo, idx) => (
                <div
                  key={photo.id}
                  onClick={() =>
                    setLightboxImage({
                      url: photo.url,
                      title: photo.title || displayBusinessTitle,
                      description: photo.description || photo.caption,
                      category: photo.category,
                      badge: photo.badge,
                      photoIndex: idx,
                    })
                  }
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 cursor-pointer border border-slate-200 dark:border-slate-800"
                  title="Tap to view photo"
                >
                  <img
                    src={photo.url}
                    alt={photo.title || 'Business photo'}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    referrerPolicy="no-referrer"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSharePhoto(photo);
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-950/60 hover:bg-slate-950/85 text-white cursor-pointer"
                    title="Share photo link"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                  {(photo.title || photo.category) && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-2.5 text-white">
                      {photo.title && <p className="text-xs font-semibold truncate">{photo.title}</p>}
                      {photo.category && <p className="text-[11px] text-slate-200 truncate">{photo.category}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 5: LINKS/URLS & SOCIAL CHANNELS */}
        {hasWebLinksSection && (
          <section id="links" className="scroll-mt-20 space-y-6 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="pt-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
              {effectiveBusinessWebsites.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                      Links/URLs
                    </h2>
                    <a
                      href={buildSectionPageUrl('/websites')}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      View all
                    </a>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
                    {effectiveBusinessWebsites.map((w: any) => {
                      const rawUrl = String(w?.url || '').trim();
                      const href = rawUrl
                        ? /^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('mailto:') || rawUrl.startsWith('tel:')
                          ? rawUrl
                          : `https://${rawUrl}`
                        : '#';
                      return (
                        <a
                          key={w.id || w.title}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{w.title}</p>
                            {w.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{w.description}</p>
                            )}
                          </div>
                          <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {(effectiveBusinessSocials.length > 0 || (page.customSocialLinks && page.customSocialLinks.length > 0)) && (
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                      Social Channels
                    </h2>
                    {effectiveBusinessSocials.length > 0 && (
                      <a
                        href={buildSectionPageUrl('/socials')}
                        className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        View all
                      </a>
                    )}
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
                    {effectiveBusinessSocials.map((s: any) => {
                      const rawUrl = String(s?.fullUrl || s?.url || '').trim();
                      const href = rawUrl
                        ? /^https?:\/\//i.test(rawUrl)
                          ? rawUrl
                          : `https://${rawUrl}`
                        : '#';
                      const label = s.title || s.customPlatformName || s.platform || 'Social';
                      return (
                        <a
                          key={s.id || label}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {getSocialLinkIcon(label)}
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{label}</span>
                          </div>
                          <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                        </a>
                      );
                    })}
                    {(page.customSocialLinks || []).map((soc) => {
                      const href =
                        soc.url.startsWith('http://') ||
                        soc.url.startsWith('https://') ||
                        soc.url.startsWith('mailto:') ||
                        soc.url.startsWith('tel:')
                          ? soc.url
                          : `https://${soc.url}`;
                      return (
                        <a
                          key={soc.id || soc.name}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {getSocialLinkIcon(soc.name)}
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{soc.name}</span>
                          </div>
                          <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* OUR STAFF (default placement: above About & Contact) */}
        {effectiveStaffMembers.length > 0 && effectiveStaffPlacement === 'above_about' && (
          <section id="staff" className="scroll-mt-20 space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="pt-6">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {effectiveStaffTitle}
              </h2>
              {effectiveStaffDescription && (
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  {effectiveStaffDescription}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {effectiveStaffMembers.map((st) => (
                <article
                  key={st.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="aspect-[4/4] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {st.photoUrl ? (
                      <img
                        src={st.photoUrl}
                        alt={st.name}
                        className="w-full h-full object-cover object-top"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-slate-400 dark:text-slate-500">
                        {(st.name || 'S').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="p-3.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{st.name}</h3>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate mt-0.5">{st.role}</p>
                    {st.bio && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">{st.bio}</p>}
                    {st.phone && (
                      <a href={`tel:${st.phone}`} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 mt-2">
                        <Phone className="w-3 h-3" />
                        <span>{st.phone}</span>
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* CUSTOM PAGES: ABOVE ABOUT & CONTACT */}
        {(() => {
          const bottomPages = effectiveCustomPages.filter((cp) => (cp.placements || []).includes('homepage_bottom'));
          if (bottomPages.length === 0) return null;
          return (
            <section className="space-y-6 pt-2 border-t border-slate-200 dark:border-slate-800">
              {bottomPages.map((cp) => (
                <article
                  key={cp.id}
                  id={`page-${cp.slug}`}
                  className="scroll-mt-20 mt-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs"
                >
                  {cp.imageUrl && (
                    <div className="aspect-[16/6] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={cp.imageUrl}
                        alt={cp.title}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}
                  <div className="p-5 sm:p-6 space-y-2.5">
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {cp.title}
                    </h2>
                    {cp.shortDescription && (
                      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                        {cp.shortDescription}
                      </p>
                    )}
                    {cp.content && (
                      <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-2.5 whitespace-pre-line">
                        {cp.content}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </section>
          );
        })()}

        {/* SECTION 6: ABOUT, CONTACT, HOURS & LOCATION */}
        <section id="about" className="scroll-mt-20 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="pt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-4">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                About {displayBusinessTitle}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line max-w-[65ch]">
                {cleanBizDesc || `Welcome to ${displayBusinessTitle}. Reach us directly using our contact details to inquire, order, or visit our location.`}
              </p>

              {(page.wifiName || page.wifiPassword) && (
                <div className="mt-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <Wifi className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>Guest Wi-Fi</span>
                    </div>
                    {page.wifiPassword && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(page.wifiPassword || '');
                          setCopiedWifi(true);
                          setTimeout(() => setCopiedWifi(false), 2000);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {copiedWifi ? 'Copied' : 'Copy Password'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Network</span>
                      <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{page.wifiName || 'Guest WiFi'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Password</span>
                      <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">{page.wifiPassword || 'Open'}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {page.phone && (
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Phone</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums truncate">{page.phone}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(page.phone || '');
                        setCopiedPhone(true);
                        setTimeout(() => setCopiedPhone(false), 2000);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {copiedPhone ? 'Copied' : 'Copy'}
                    </button>
                    <a
                      href={`tel:${page.phone}`}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Call
                    </a>
                  </div>
                </div>
              )}

              {cleanWaNumber && (
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">WhatsApp</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums truncate">{page.whatsapp}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(page.whatsapp || '');
                        setCopiedWhatsApp(true);
                        setTimeout(() => setCopiedWhatsApp(false), 2000);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {copiedWhatsApp ? 'Copied' : 'Copy'}
                    </button>
                    <a
                      href={`https://wa.me/${cleanWaNumber}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Chat
                    </a>
                  </div>
                </div>
              )}

              {page.email && (
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Email</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{page.email}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(page.email || '');
                        setCopiedEmail(true);
                        setTimeout(() => setCopiedEmail(false), 2000);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {copiedEmail ? 'Copied' : 'Copy'}
                    </button>
                    <a
                      href={`mailto:${page.email}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                    >
                      Email
                    </a>
                  </div>
                </div>
              )}

              {page.address && (
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Location</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{page.address}</p>
                  </div>
                  <a
                    href={page.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(page.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Maps
                  </a>
                </div>
              )}

              {page.openingHours && (
                <div className="p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Opening Hours</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{page.openingHours}</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {!isMerchantPreview && (
          <AfpAdSlot ownerEmail={page.userEmail || page.email} pageId={page.id} className="mt-4" />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="mt-14 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            <span className="font-semibold text-slate-900 dark:text-white">{displayBusinessTitle}</span>
            {page.address && <span> · {page.address}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {effectiveStockItems.length > 0 && (
              <a href={buildSectionPageUrl('/stock')} className="hover:text-slate-900 dark:hover:text-white transition">
                Stock Live Page
              </a>
            )}
            <a href={buildSectionPageUrl('/orders')} className="hover:text-slate-900 dark:hover:text-white transition">
              Customer Orders
            </a>
            {effectiveBusinessEvents.length > 0 && (
              <a href={buildSectionPageUrl('/events')} className="hover:text-slate-900 dark:hover:text-white transition">
                Events
              </a>
            )}
            {effectiveBusinessRooms.length > 0 && (
              <a href={buildSectionPageUrl('/rooms')} className="hover:text-slate-900 dark:hover:text-white transition">
                Rooms
              </a>
            )}
            {isHotelBusinessPage && effectiveHospitalityServices.length > 0 && (
              <a href={buildSectionPageUrl('/orders?sub=services')} className="hover:text-slate-900 dark:hover:text-white transition">
                Services
              </a>
            )}
            {effectiveBusinessWebsites.length > 0 && (
              <a href={buildSectionPageUrl('/websites')} className="hover:text-slate-900 dark:hover:text-white transition">
                Links/URLs
              </a>
            )}
            {effectiveBusinessSocials.length > 0 && (
              <a href={buildSectionPageUrl('/socials')} className="hover:text-slate-900 dark:hover:text-white transition">
                Socials
              </a>
            )}
            {effectiveStaffMembers.length > 0 && (
              <a href="#staff" className="hover:text-slate-900 dark:hover:text-white transition">
                {effectiveStaffTitle}
              </a>
            )}
            {effectiveCustomPages
              .filter((cp) => (cp.placements || []).includes('footer'))
              .map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => setActiveCustomPageSlug(cp.slug)}
                  className="hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                >
                  {cp.title}
                </button>
              ))}
          </div>
        </div>
      </footer>

      {/* Dedicated Full-Page Reader Modal for Custom Pages (top_nav / footer / /page/<slug>) */}
      {(() => {
        if (!activeCustomPageSlug) return null;
        const foundPage = effectiveCustomPages.find(
          (cp) => (cp.slug || '').toLowerCase() === activeCustomPageSlug.toLowerCase()
        );
        if (!foundPage) return null;
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
            <div className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                    {foundPage.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCustomPageSlug(null)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer"
                  aria-label="Close page"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1">
                {foundPage.imageUrl && (
                  <div className="aspect-[16/7] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <img
                      src={foundPage.imageUrl}
                      alt={foundPage.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}
                <div className="p-5 sm:p-6 space-y-4">
                  {foundPage.shortDescription && (
                    <p className="text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300">
                      {foundPage.shortDescription}
                    </p>
                  )}
                  {foundPage.content && (
                    <div className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {foundPage.content}
                    </div>
                  )}
                </div>
              </div>
              <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60">
                <button
                  type="button"
                  onClick={() => setActiveCustomPageSlug(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back to {displayBusinessTitle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const shareUrl = isOnSubdomainHost
                      ? `${window.location.origin}/page/${foundPage.slug}`
                      : `${window.location.origin}${window.location.pathname}?page=${encodeURIComponent(foundPage.slug)}`;
                    void shareContent({ title: `${foundPage.title} — ${displayBusinessTitle}`, text: foundPage.shortDescription || foundPage.title, url: shareUrl });
                  }}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share Page</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Floating Order Bar at bottom */}
      {page.allowWhatsAppOrdering && totalTrayCount > 0 && (
        <div className="fixed bottom-4 inset-x-4 max-w-lg mx-auto z-40">
          <button
            onClick={() => setShowOrderTrayModal(true)}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold p-3.5 rounded-2xl shadow-xl shadow-emerald-600/30 flex items-center justify-between transition-transform active:scale-98"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-sm font-black">
                {totalTrayCount}
              </div>
              <div className="text-left">
                <p className="text-xs text-emerald-100 font-normal">View Current Order</p>
                <p className="text-sm font-extrabold">{totalTrayCount} items selected</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-base font-black">
                {effectivePageCurrency} {totalTrayPrice.toLocaleString()}
              </span>
              <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center">
                <Send className="w-3.5 h-3.5" />
              </div>
            </div>
          </button>
        </div>
      )}

      {/* MODAL: ORDER TRAY & WHATSAPP CHECKOUT */}
      {showOrderTrayModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Your Order Tray</h3>
                  <p className="text-[11px] text-slate-400">{totalTrayCount} items selected</p>
                </div>
              </div>

              <button
                onClick={() => setShowOrderTrayModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Items list */}
            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              {trayList.map((t) => (
                <div
                  key={t.item.id}
                  className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 text-xs"
                >
                  <div className="flex-1 pr-2">
                    <p className="font-bold text-slate-800 dark:text-slate-200">{t.item.name}</p>
                    <p className="text-slate-400">
                      {effectivePageCurrency} {getItemEffectivePrice(t.item).toLocaleString()} each
                      {isItemPromoActive(t.item) && t.item.promoPrice !== undefined && t.item.promoPrice > 0 && (
                        <span className="ml-1 text-[10px] font-bold text-amber-500">
                          (🔥 Promo)
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
                      <button
                        onClick={() => handleRemoveFromCart(t.item.id)}
                        className="w-6 h-6 rounded bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold px-1">{t.quantity}</span>
                      <button
                        onClick={() => handleAddToCart(t.item)}
                        className="w-6 h-6 rounded bg-emerald-600 text-white flex items-center justify-center font-bold"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="font-bold text-emerald-600 dark:text-emerald-400 w-16 text-right">
                      {effectivePageCurrency} {(t.quantity * getItemEffectivePrice(t.item)).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}

              {/* Table / Details inputs */}
              <div className="pt-3 space-y-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Table or Room Number</label>
                  <input
                    type="text"
                    placeholder="e.g. Table 4, Poolside, Room 12"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Your Name (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Sarah"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <PhoneInputField
                    id="input-customer-tray-phone"
                    label={<span className="text-[11px] font-bold text-slate-500 uppercase">Customer Phone Number (Optional)</span>}
                    value={customerPhone}
                    onChange={(val) => setCustomerPhone(val)}
                    placeholder="700 000000"
                    compact
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Order Description / Notes (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Less spicy, extra sauce, deliver to room terrace, bring cutlery..."
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Footer with checkout button */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-3">
              <div className="flex items-center justify-between text-sm font-extrabold">
                <span className="text-slate-600 dark:text-slate-400">Total:</span>
                <span className="text-lg text-emerald-600 dark:text-emerald-400">
                  {effectivePageCurrency} {totalTrayPrice.toLocaleString()}
                </span>
              </div>

              <button
                onClick={handleSendWhatsAppOrder}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 active:scale-98 transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send Order via WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FULLSCREEN ITEM DETAILS (SHOWS ALL INFORMATION & VARIANTS) */}
      {selectedItemModal && (() => {
        const modalVariants = Array.isArray(selectedItemModal.variants) ? selectedItemModal.variants : [];
        const modalHasVariants = modalVariants.length > 0;
        const mainAvailable =
          selectedItemModal.isAvailable !== false &&
          (Boolean(selectedItemModal.allowNegativeStock) ||
            typeof selectedItemModal.stockQuantity !== 'number' ||
            selectedItemModal.stockQuantity > 0);
        const mainHasPromo =
          isItemPromoActive(selectedItemModal) &&
          selectedItemModal.promoPrice !== undefined &&
          selectedItemModal.promoPrice > 0;
        const mainEffectivePrice = getItemEffectivePrice(selectedItemModal);
        const mainInTray = trayItems[selectedItemModal.id]?.quantity || 0;
        const mainMeta = [
          selectedItemModal.itemId ? `#${selectedItemModal.itemId}` : '',
          selectedItemModal.color || '',
          Array.isArray(selectedItemModal.sizes) && selectedItemModal.sizes.length > 0
            ? selectedItemModal.sizes.join(', ')
            : '',
          selectedItemModal.unit || '',
          !mainAvailable ? 'Out of stock' : '',
        ].filter(Boolean);
        const mainThumb = selectedItemModal.photoUrl || modalVariants.find((v) => v.image)?.image;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            onClick={() => setSelectedItemModal(null)}
          >
            <div
              className="relative w-full max-w-lg bg-slate-900 text-white rounded-3xl border border-white/10 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Scrollable Container */}
              <div className="overflow-y-auto flex-1">
                {/* Photo Display */}
                {mainThumb ? (
                  <div
                    className="w-full aspect-[4/3] max-h-[50vh] bg-slate-100 dark:bg-slate-800 overflow-hidden cursor-zoom-in group relative"
                    onClick={() => {
                      setLightboxImage({
                        url: mainThumb,
                        title: selectedItemModal.name,
                        description: selectedItemModal.description,
                        category: selectedItemModal.category,
                      });
                    }}
                    title="Click to view full picture with 2-finger pinch zoom"
                  >
                    <img
                      src={mainThumb}
                      alt={selectedItemModal.name}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                    {/* Top Badges Overlay inside Modal Photo */}
                    <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 pointer-events-none">
                      {isItemPromoActive(selectedItemModal) && (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-xs font-bold shadow-md uppercase tracking-wider flex items-center gap-1 backdrop-blur-xs">
                          <BadgePercent className="w-3.5 h-3.5" />
                          <span>Promo</span>
                        </span>
                      )}
                      {!modalHasVariants &&
                        selectedItemModal.tags &&
                        selectedItemModal.tags.length > 0 &&
                        selectedItemModal.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600/90 text-white text-xs font-bold shadow-md uppercase tracking-wider flex items-center gap-1 backdrop-blur-xs border border-white/20"
                          >
                            <Tag className="w-3.5 h-3.5" />
                            <span>{tag}</span>
                          </span>
                        ))}
                      {selectedItemModal.isSpecial && (
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-600/90 text-white text-xs font-bold shadow-md uppercase tracking-wider flex items-center gap-1 backdrop-blur-xs border border-white/20">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Special</span>
                        </span>
                      )}
                    </div>
                  </div>
                ) : null}

                {/* All Item Information */}
                <div className="p-5 sm:p-6 space-y-4">
                  {/* Category & Availability */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-emerald-400 text-xs font-bold uppercase tracking-wider border border-white/10">
                        {selectedItemModal.category}
                      </span>
                      {selectedItemModal.isAvailable !== false ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                          Available
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-xs font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                          Currently Unavailable
                        </span>
                      )}
                    </div>

                    {!modalHasVariants && (
                      <div className="flex flex-col items-end">
                        {mainHasPromo ? (
                          <>
                            <span className="text-xl sm:text-2xl font-black text-amber-400 font-mono leading-tight">
                              {effectivePageCurrency} {selectedItemModal.promoPrice!.toLocaleString()}
                            </span>
                            <span className="text-xs line-through text-slate-400 font-medium">
                              {effectivePageCurrency} {selectedItemModal.price.toLocaleString()}
                            </span>
                          </>
                        ) : (
                          <span className="text-xl sm:text-2xl font-black text-emerald-400 font-mono">
                            {effectivePageCurrency} {selectedItemModal.price.toLocaleString()}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Title */}
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">
                    {selectedItemModal.name}
                  </h2>

                  {/* Promo Banner if Active */}
                  {isItemPromoActive(selectedItemModal) && !modalHasVariants && (
                    <div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                            <BadgePercent className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-amber-300">Special Promotion Active</p>
                            <p className="text-[11px] text-slate-300">
                              {selectedItemModal.promoStartDate && selectedItemModal.promoEndDate
                                ? `Valid from ${selectedItemModal.promoStartDate} to ${selectedItemModal.promoEndDate}`
                                : selectedItemModal.promoEndDate
                                ? `Ends on ${selectedItemModal.promoEndDate}`
                                : 'Limited-time special offer'}
                            </p>
                          </div>
                        </div>
                        {selectedItemModal.promoPrice && selectedItemModal.promoPrice < selectedItemModal.price && (
                          <span className="shrink-0 text-[11px] font-extrabold text-amber-200 px-2 py-1 rounded-lg bg-amber-500/30 border border-amber-500/40">
                            SAVE {effectivePageCurrency} {(selectedItemModal.price - selectedItemModal.promoPrice).toLocaleString()}
                          </span>
                        )}
                      </div>
                      {selectedItemModal.promoDescription && (
                        <div className="pt-2 border-t border-amber-500/20 text-xs text-amber-200/90 font-medium">
                          "{selectedItemModal.promoDescription}"
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tags (when no variants) */}
                  {!modalHasVariants && selectedItemModal.tags && selectedItemModal.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedItemModal.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white/10 text-slate-200 border border-white/10"
                        >
                          {tag === 'Spicy' && <Flame className="w-3 h-3 text-rose-400" />}
                          {tag === 'Vegetarian' && <Leaf className="w-3 h-3 text-emerald-400" />}
                          {tag === 'Chef Special' && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Full Description */}
                  {selectedItemModal.description && (
                    <div className="space-y-1 pt-2 border-t border-white/10">
                      <h4 className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
                        Item Description
                      </h4>
                      <p className="text-sm text-slate-200 leading-relaxed font-normal">
                        {selectedItemModal.description}
                      </p>
                    </div>
                  )}

                  {/* Choose Option (Main + Variant cards matching Stock Live Page) */}
                  {modalHasVariants && (
                    <div className="space-y-2.5 pt-3 border-t border-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">Choose Option</h3>
                        <span className="text-xs text-slate-400">
                          {modalVariants.length + 1} options
                        </span>
                      </div>

                      {/* MAIN Option Card */}
                      <div
                        className={`flex items-center gap-3 p-3 rounded-xl border border-white/15 bg-slate-800/70 ${
                          !mainAvailable ? 'opacity-65' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (mainThumb) {
                              setLightboxImage({
                                url: mainThumb,
                                title: selectedItemModal.name,
                                description: selectedItemModal.description,
                                category: selectedItemModal.category,
                              });
                            }
                          }}
                          title="Tap to zoom"
                          className="w-14 h-14 rounded-xl overflow-hidden bg-slate-700 border border-white/10 shrink-0 cursor-zoom-in flex items-center justify-center"
                        >
                          {mainThumb ? (
                            <img
                              src={mainThumb}
                              alt={selectedItemModal.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <ShoppingBag className="w-5 h-5 text-slate-400" />
                          )}
                        </button>

                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-sm font-bold text-white truncate">
                              {selectedItemModal.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white text-slate-900 text-[10px] font-bold tracking-wide shrink-0">
                              MAIN
                            </span>
                          </div>
                          {mainMeta.length > 0 && (
                            <p className="text-[11px] text-slate-400 truncate">
                              {mainMeta.join(' · ')}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="text-right leading-tight">
                            {mainHasPromo && (
                              <div className="text-[10px] text-slate-400 line-through tabular-nums">
                                {effectivePageCurrency} {selectedItemModal.price.toLocaleString()}
                              </div>
                            )}
                            <div
                              className={`text-sm font-bold tabular-nums ${
                                mainHasPromo ? 'text-amber-400' : 'text-emerald-400'
                              }`}
                            >
                              {effectivePageCurrency} {mainEffectivePrice.toLocaleString()}
                            </div>
                          </div>

                          {page.allowWhatsAppOrdering && (
                            !mainAvailable ? (
                              <span className="text-[11px] font-semibold text-rose-400">Out of stock</span>
                            ) : mainInTray > 0 ? (
                              <div className="h-8 rounded-lg border border-emerald-500 bg-emerald-500/15 flex items-center overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveFromCart(selectedItemModal.id)}
                                  aria-label={`Remove one ${selectedItemModal.name}`}
                                  className="w-7 h-full flex items-center justify-center text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-2 text-xs font-bold text-white tabular-nums">
                                  {mainInTray}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(selectedItemModal)}
                                  aria-label={`Add one more ${selectedItemModal.name}`}
                                  className="w-7 h-full flex items-center justify-center text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddToCart(selectedItemModal)}
                                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* VARIANT Option Cards */}
                      {modalVariants.map((variant) => {
                        const vAvailable = Boolean(
                          variant.allowNegativeStock || Number(variant.quantity || 0) > 0
                        );
                        const vCartItem = buildVariantCartItem(selectedItemModal, variant);
                        const vHasPromo =
                          isItemPromoActive(vCartItem) &&
                          vCartItem.promoPrice !== undefined &&
                          vCartItem.promoPrice > 0;
                        const vEffectivePrice = getItemEffectivePrice(vCartItem);
                        const vInTray = getVariantQtyInTray(selectedItemModal.id, variant.id);
                        const vThumb = variant.image || selectedItemModal.photoUrl;
                        const vMeta = [
                          variant.itemId ? `#${variant.itemId}` : '',
                          variant.color || '',
                          variant.unit || '',
                          !vAvailable ? 'Out of stock' : '',
                        ].filter(Boolean);

                        return (
                          <div
                            key={variant.id}
                            className={`flex items-center gap-3 p-3 rounded-xl border border-white/15 bg-slate-800/70 ${
                              !vAvailable ? 'opacity-65' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (vThumb) {
                                  setLightboxImage({
                                    url: vThumb,
                                    title: `${selectedItemModal.name} (${variant.name})`,
                                    description: variant.description || selectedItemModal.description,
                                    category: selectedItemModal.category,
                                  });
                                }
                              }}
                              title="Tap to zoom"
                              className="w-14 h-14 rounded-xl overflow-hidden bg-slate-700 border border-white/10 shrink-0 cursor-zoom-in flex items-center justify-center"
                            >
                              {vThumb ? (
                                <img
                                  src={vThumb}
                                  alt={variant.name}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <ShoppingBag className="w-5 h-5 text-slate-400" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0 space-y-0.5">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="text-sm font-bold text-white truncate">
                                  {variant.name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/20 text-[10px] font-bold tracking-wide shrink-0">
                                  VARIANT
                                </span>
                              </div>
                              {vMeta.length > 0 && (
                                <p className="text-[11px] text-slate-400 truncate">
                                  {vMeta.join(' · ')}
                                </p>
                              )}
                              {variant.description && (
                                <p className="text-[11px] text-slate-300/90 whitespace-pre-line pt-0.5">
                                  {variant.description}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <div className="text-right leading-tight">
                                {vHasPromo && (
                                  <div className="text-[10px] text-slate-400 line-through tabular-nums">
                                    {effectivePageCurrency} {vCartItem.price.toLocaleString()}
                                  </div>
                                )}
                                <div
                                  className={`text-sm font-bold tabular-nums ${
                                    vHasPromo ? 'text-amber-400' : 'text-emerald-400'
                                  }`}
                                >
                                  {effectivePageCurrency} {vEffectivePrice.toLocaleString()}
                                </div>
                              </div>

                              {page.allowWhatsAppOrdering && (
                                !vAvailable ? (
                                  <span className="text-[11px] font-semibold text-rose-400">Out of stock</span>
                                ) : vInTray > 0 ? (
                                  <div className="h-8 rounded-lg border border-emerald-500 bg-emerald-500/15 flex items-center overflow-hidden">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFromCart(vCartItem.id)}
                                      aria-label={`Remove one ${variant.name}`}
                                      className="w-7 h-full flex items-center justify-center text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="px-2 text-xs font-bold text-white tabular-nums">
                                      {vInTray}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleAddToCart(vCartItem)}
                                      aria-label={`Add one more ${variant.name}`}
                                      className="w-7 h-full flex items-center justify-center text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleAddToCart(vCartItem)}
                                    className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98] cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Single-item WhatsApp Order Action (hidden when product has variants) */}
                  {page.allowWhatsAppOrdering && !modalHasVariants && (
                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-400">
                        {mainInTray ? (
                          <span className="text-emerald-400 font-semibold">
                            In your order ({mainInTray})
                          </span>
                        ) : (
                          <span>Ready to order?</span>
                        )}
                      </div>

                      <div>
                        {mainInTray ? (
                          <div className="flex items-center gap-2 bg-white/10 rounded-xl p-1 border border-white/10">
                            <button
                              onClick={() => handleRemoveFromCart(selectedItemModal.id)}
                              className="w-8 h-8 rounded-lg bg-white/20 text-white flex items-center justify-center font-bold hover:bg-white/30 active:scale-95"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="text-sm font-bold text-emerald-300 px-2 font-mono">
                              {mainInTray}
                            </span>
                            <button
                              onClick={() => handleAddToCart(selectedItemModal)}
                              className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold hover:bg-emerald-500 active:scale-95"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleAddToCart(selectedItemModal)}
                            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-600/30 active:scale-95 transition"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add to Order</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Footer */}
              <div className="p-3 bg-black/40 border-t border-white/10 flex items-center gap-2">
                <button
                  onClick={() => setSelectedItemModal(null)}
                  className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition cursor-pointer"
                >
                  Close
                </button>
                {page.allowWhatsAppOrdering && modalHasVariants && totalTrayCount > 0 && (
                  <button
                    onClick={() => {
                      setSelectedItemModal(null);
                      setShowOrderTrayModal(true);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>View Order ({totalTrayCount})</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: FULL-RESOLUTION ORIGINAL IMAGE LIGHTBOX (FOR ITEMS & PHOTOS WITH 2-FINGER PINCH ZOOM) */}
      {(lightboxImage || selectedPhoto) && (() => {
        const activeImg = lightboxImage || (selectedPhoto ? {
          url: selectedPhoto.url,
          title: selectedPhoto.title || page.title,
          description: selectedPhoto.description || selectedPhoto.caption,
          category: selectedPhoto.category,
          badge: selectedPhoto.badge,
        } : null);

        if (!activeImg) return null;

        const currentIdx = activeImg.photoIndex;
        const total = page.photos.length;

        return (
          <TouchZoomLightbox
            image={{
              ...activeImg,
              photoIndex: currentIdx,
              totalPhotos: total,
            }}
            onClose={() => {
              setLightboxImage(null);
              setSelectedPhoto(null);
            }}
            onNext={
              currentIdx !== undefined && total > 1
                ? () => {
                    const nextIdx = (currentIdx + 1) % total;
                    const p = page.photos[nextIdx];
                    setLightboxImage({
                      url: p.url,
                      title: p.title || page.title,
                      description: p.description || p.caption,
                      category: p.category,
                      badge: p.badge,
                      photoIndex: nextIdx,
                    });
                  }
                : undefined
            }
            onPrev={
              currentIdx !== undefined && total > 1
                ? () => {
                    const prevIdx = (currentIdx - 1 + total) % total;
                    const p = page.photos[prevIdx];
                    setLightboxImage({
                      url: p.url,
                      title: p.title || page.title,
                      description: p.description || p.caption,
                      category: p.category,
                      badge: p.badge,
                      photoIndex: prevIdx,
                    });
                  }
                : undefined
            }
            onShare={
              currentIdx !== undefined && page.photos[currentIdx]
                ? () => handleSharePhoto(page.photos[currentIdx])
                : undefined
            }
            isCopied={photoCopiedLink}
          />
        );
      })()}

      {/* MODAL: WI-FI INFO POPUP */}
      {showWifiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xs w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
              <Wifi className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Guest Wi-Fi Access</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Connect free during your visit</p>

            <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-left space-y-2 border border-slate-200 dark:border-slate-700">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Network Name:</span>
                <p className="font-bold text-xs text-slate-800 dark:text-slate-200">{page.wifiName || 'Guest WiFi'}</p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Password:</span>
                <p className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                  {page.wifiPassword || 'No password'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              {page.wifiPassword && (
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(page.wifiPassword || '');
                    setCopiedWifi(true);
                    setTimeout(() => setCopiedWifi(false), 2000);
                  }}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  {copiedWifi ? 'Copied!' : 'Copy Password'}
                </button>
              )}
              <button
                onClick={() => setShowWifiModal(false)}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
