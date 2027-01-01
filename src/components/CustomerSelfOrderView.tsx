import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Utensils,
  BedDouble,
  ShoppingBag,
  Clock,
  CheckCircle2,
  X,
  Plus,
  Minus,
  Search,
  RefreshCw,
  Bell,
  ArrowLeft,
  AlertCircle,
  MapPin,
  Users,
  Sparkles,
  Check,
  Loader2,
  ClipboardList,
  Maximize2,
} from 'lucide-react';
import {
  QRCodeHostedPage,
  PublicCustomerMenuItem,
  PublicCustomerRoom,
  PublicCustomerService,
  PublicCustomerOrderStatusView,
  RoomStayType,
  OrderStatus,
} from '../types';
import { CloudflareService } from '../services/cloudflareService';
import { StorageService } from '../services/storage';
import { PhoneInputField } from './PhoneInputField';
import { formatNumber } from '../utils/i18n';
import { getMenuOrderOptions } from '../utils/orderHelpers';
import { TouchZoomLightbox } from './TouchZoomLightbox';
import {
  buildPathDrilldownRows,
  buildPathTreeFromItems,
  getCategoryPathNames,
  itemMatchesCategoryPath,
  pathKey,
} from '../utils/categoryTree';

const TRACKED_ORDERS_STORAGE_KEY = 'brivu_customer_tracked_orders_v1';

interface StoredTrackedOrderRef {
  orderId: string;
  trackingToken: string;
  orderNumber: string;
  pageId: string;
  createdAt: string;
}

interface CartLine {
  key: string;
  item: PublicCustomerMenuItem;
  variant?: string;
  unitPrice: number;
  quantity: number;
  specialInstructions?: string;
}

interface CustomerSelfOrderViewProps {
  page: QRCodeHostedPage;
  currency: string;
  isMerchantPreview?: boolean;
  initialSubTab?: 'menu' | 'rooms' | 'services' | 'tracking';
  initialTable?: string;
  initialRoom?: string;
  preselectedRoomId?: string;
  onClose?: () => void;
}

const MENU_STATUS_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'New', label: 'New Order' },
  { status: 'Accepted', label: 'Accepted' },
  { status: 'Preparing', label: 'Preparing' },
  { status: 'Ready', label: 'Ready' },
  { status: 'Served', label: 'Served' },
  { status: 'Awaiting Payment Confirmation', label: 'Payment Check' },
  { status: 'Completed', label: 'Completed' },
];

const ROOM_STATUS_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'Reserved', label: 'Reserved' },
  { status: 'Checked In', label: 'Checked In' },
  { status: 'Checked Out', label: 'Checked Out' },
];

function isTerminalStatus(status: OrderStatus): boolean {
  return status === 'Completed' || status === 'Checked Out' || status === 'Cancelled' || status === 'No Show';
}

function getStatusDisplayLabel(status: OrderStatus): string {
  switch (status) {
    case 'New':
      return 'New Order';
    case 'Awaiting Payment Confirmation':
      return 'Awaiting Payment Confirmation';
    default:
      return status;
  }
}

function getStatusAccentClass(status: OrderStatus): string {
  if (status === 'Cancelled' || status === 'No Show') {
    return 'text-rose-700 dark:text-rose-300';
  }
  if (status === 'Completed' || status === 'Checked Out' || status === 'Ready' || status === 'Served') {
    return 'text-emerald-700 dark:text-emerald-300';
  }
  if (status === 'Preparing' || status === 'Accepted' || status === 'Checked In' || status === 'Reserved') {
    return 'text-amber-700 dark:text-amber-300';
  }
  return 'text-slate-700 dark:text-slate-300';
}

function readStoredTrackedOrders(): StoredTrackedOrderRef[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TRACKED_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.orderId === 'string' && typeof x.trackingToken === 'string')
      .slice(0, 20);
  } catch {
    return [];
  }
}

function writeStoredTrackedOrders(refs: StoredTrackedOrderRef[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRACKED_ORDERS_STORAGE_KEY, JSON.stringify(refs.slice(0, 20)));
  } catch {
    // Ignore storage quota issues
  }
}

function buildLocalCatalogFallback(page: QRCodeHostedPage): {
  menuCategories: string[];
  menuItems: PublicCustomerMenuItem[];
  rooms: PublicCustomerRoom[];
  services: PublicCustomerService[];
} {
  const officialCategories = StorageService.getMenuCategories() || [];
  const officialItems = StorageService.getMenuItems() || [];
  const officialRooms = StorageService.getBusinessRooms() || [];
  const officialFacilities = StorageService.getHotelFacilities() || [];
  const qrRooms = Array.isArray(page.roomsQrItems) && page.roomsQrItems.length > 0
    ? page.roomsQrItems
    : StorageService.getRoomsQrItems() || [];

  const menuItemMap = new Map<string, PublicCustomerMenuItem>();
  const categorySet = new Set<string>();

  for (const cat of officialCategories) {
    if (cat?.isActive !== false && cat?.name?.trim()) {
      categorySet.add(cat.name.trim());
    }
  }

  for (const item of officialItems) {
    if (!item || item.isAvailable === false) continue;
    const catName = (item.categoryName || 'General').trim();
    const catPath = getCategoryPathNames(item.categoryId, officialCategories);
    const finalPath = catPath.length > 0 ? catPath : catName ? [catName] : ['General'];
    if (catName) categorySet.add(catName);
    menuItemMap.set(item.id, {
      id: item.id,
      source: 'menu_item',
      menuItemId: item.id,
      categoryId: item.categoryId,
      categoryName: catName,
      categoryPath: finalPath,
      name: item.name,
      description: item.description,
      price: Number(item.price || 0),
      priceLabel: item.priceLabel,
      variants: Array.isArray(item.variants)
        ? item.variants.filter((v) => v.isAvailable !== false)
        : undefined,
      photoUrl: item.photoUrl,
      departmentName: item.departmentName,
      isAvailable: true,
      linkedProductId: item.linkedProductId,
    });
  }

  for (const qItem of page.menuItems || []) {
    if (!qItem || qItem.isAvailable === false) continue;
    if (String(qItem.id || '').startsWith('prod-')) continue;
    const existing = menuItemMap.get(qItem.id);
    if (existing) {
      menuItemMap.set(qItem.id, {
        ...existing,
        photoUrl: existing.photoUrl || qItem.photoUrl,
        description: existing.description || qItem.description,
        promoPrice: qItem.promoPrice,
        hasPromo: qItem.hasPromo,
        promoDescription: qItem.promoDescription,
      });
    } else {
      const catName = (qItem.category || 'General').trim();
      if (catName && catName.toLowerCase() !== 'all') categorySet.add(catName);
      menuItemMap.set(qItem.id, {
        id: qItem.id,
        source: 'qr_item',
        menuItemId: qItem.id,
        categoryName: catName || 'General',
        name: qItem.name,
        description: qItem.description,
        price: Number(qItem.price || 0),
        promoPrice: qItem.promoPrice,
        hasPromo: qItem.hasPromo,
        promoDescription: qItem.promoDescription,
        photoUrl: qItem.photoUrl,
        isAvailable: true,
      });
    }
  }

  const roomMap = new Map<string, PublicCustomerRoom>();
  for (const r of officialRooms) {
    if (!r || r.isAvailable === false) continue;
    const matchedQr = qrRooms.find(
      (qr) =>
        qr.id === r.id ||
        qr.name.trim().toLowerCase() === r.name.trim().toLowerCase() ||
        qr.name.trim().toLowerCase() === r.roomNumber.trim().toLowerCase()
    );
    roomMap.set(r.id, {
      id: r.id,
      source: 'business_room',
      roomNumber: r.roomNumber || r.name,
      name: r.name,
      roomType: r.roomType || 'Standard',
      description: r.description || matchedQr?.description,
      photos: Array.from(
        new Set([
          ...(Array.isArray(r.photos) ? r.photos.filter(Boolean) : []),
          ...(Array.isArray(matchedQr?.photos) ? matchedQr.photos.filter(Boolean) : []),
        ])
      ),
      overnightPrice: Number(r.overnightPrice || matchedQr?.pricePerNight || 0),
      shortStayPrice: Number(r.shortStayPrice || 0),
      shortStayDurationHours: Number(r.shortStayDurationHours || 4),
      hourlyPrice: r.hourlyPrice !== undefined ? Number(r.hourlyPrice) : undefined,
      occupancy: r.occupancy || matchedQr?.occupancy || '2 Guests',
      bedType: r.bedType || matchedQr?.bedType,
      amenities:
        Array.isArray(r.amenities) && r.amenities.length > 0
          ? r.amenities
          : Array.isArray(matchedQr?.amenities)
          ? matchedQr.amenities
          : [],
      isAvailable: true,
    });
  }

  for (const qr of qrRooms) {
    if (!qr || qr.isAvailable === false) continue;
    const alreadyExists = Array.from(roomMap.values()).some(
      (rm) =>
        rm.id === qr.id ||
        rm.name.trim().toLowerCase() === qr.name.trim().toLowerCase() ||
        rm.roomNumber.trim().toLowerCase() === qr.name.trim().toLowerCase()
    );
    if (!alreadyExists) {
      roomMap.set(qr.id, {
        id: qr.id,
        source: 'qr_room',
        roomNumber: qr.name,
        name: qr.name,
        roomType: qr.bedType || 'Standard',
        description: qr.description,
        photos: Array.isArray(qr.photos) ? qr.photos.filter(Boolean) : [],
        overnightPrice: Number(qr.pricePerNight || 0),
        shortStayPrice: 0,
        shortStayDurationHours: 4,
        occupancy: qr.occupancy || '2 Guests',
        bedType: qr.bedType,
        amenities: Array.isArray(qr.amenities) ? qr.amenities : [],
        isAvailable: true,
      });
    }
  }

  const services: PublicCustomerService[] = officialFacilities
    .filter((f) => f && f.isAvailable !== false && f.name)
    .map((f) => {
      const facPhotos = Array.isArray(f.photos)
        ? f.photos.map((p) => String(p || '').trim()).filter(Boolean)
        : f.photoUrl
        ? [String(f.photoUrl).trim()].filter(Boolean)
        : [];
      return {
        id: f.id,
        name: f.name,
        presetKey: f.presetKey,
        pricingMethod: f.pricingMethod || 'per_person',
        price: Number(f.price || 0),
        additionalFees: Array.isArray(f.additionalFees) ? f.additionalFees : undefined,
        description: f.description || undefined,
        photos: facPhotos,
        photoUrl: facPhotos[0] || undefined,
        isAvailable: true,
      };
    });

  return {
    menuCategories: Array.from(categorySet),
    menuItems: Array.from(menuItemMap.values()),
    rooms: Array.from(roomMap.values()),
    services,
  };
}

function getDefaultCheckInDateTime(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export const CustomerSelfOrderView: React.FC<CustomerSelfOrderViewProps> = ({
  page,
  currency,
  isMerchantPreview = false,
  initialSubTab,
  initialTable,
  initialRoom,
  preselectedRoomId,
  onClose,
}) => {
  const ownerEmailHint = useMemo(() => {
    return (page.userEmail || page.email || '').toLowerCase().trim();
  }, [page.userEmail, page.email]);

  const [subTab, setSubTab] = useState<'menu' | 'rooms' | 'services' | 'tracking'>(() => {
    if (initialSubTab) return initialSubTab;
    if (preselectedRoomId) return 'rooms';
    return 'menu';
  });

  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string>('');
  const [orderingAllowed, setOrderingAllowed] = useState<boolean>(page.allowCustomerOrdering !== false);
  const [resolvedCurrency, setResolvedCurrency] = useState<string>(currency || page.currency || 'UGX');
  const [resolvedBusinessName, setResolvedBusinessName] = useState<string>(
    isMerchantPreview
      ? (StorageService.getProfile().name?.trim() || page.businessName || page.title || 'Briivu Business')
      : (page.businessName || page.title || 'Briivu Business')
  );
  const [menuCategories, setMenuCategories] = useState<string[]>([]);
  const [menuItems, setMenuItems] = useState<PublicCustomerMenuItem[]>([]);
  const [rooms, setRooms] = useState<PublicCustomerRoom[]>([]);
  const [services, setServices] = useState<PublicCustomerService[]>([]);
  const [roomPhotoIdxById, setRoomPhotoIdxById] = useState<Record<string, number>>({});
  const [servicePhotoIdxById, setServicePhotoIdxById] = useState<Record<string, number>>({});
  const [lightboxState, setLightboxState] = useState<{
    photos: string[];
    index: number;
    title: string;
    description?: string;
    category?: string;
  } | null>(null);

  const [selectedCategoryPath, setSelectedCategoryPath] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<Record<string, string>>({});
  const [variantPickerItem, setVariantPickerItem] = useState<PublicCustomerMenuItem | null>(null);

  // Cart State
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [showCheckoutModal, setShowCheckoutModal] = useState<boolean>(false);
  const [orderType, setOrderType] = useState<'dine_in' | 'bar_counter' | 'takeaway' | 'delivery'>('dine_in');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [tableNumber, setTableNumber] = useState<string>(initialTable || initialRoom || '');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [isSubmittingMenu, setIsSubmittingMenu] = useState<boolean>(false);
  const [menuSubmitError, setMenuSubmitError] = useState<string>('');
  const menuRequestIdRef = useRef<string>('');

  // Room Booking Drawer State
  const [bookingRoom, setBookingRoom] = useState<PublicCustomerRoom | null>(null);
  const [stayType, setStayType] = useState<RoomStayType>('overnight');
  const [checkInDateTime, setCheckInDateTime] = useState<string>(() => getDefaultCheckInDateTime());
  const [stayUnitsCount, setStayUnitsCount] = useState<number>(1);
  const [guestsCount, setGuestsCount] = useState<number>(1);
  const [roomGuestName, setRoomGuestName] = useState<string>('');
  const [roomGuestPhone, setRoomGuestPhone] = useState<string>('');
  const [roomNotes, setRoomNotes] = useState<string>('');
  const [isSubmittingRoom, setIsSubmittingRoom] = useState<boolean>(false);
  const [roomSubmitError, setRoomSubmitError] = useState<string>('');
  const roomRequestIdRef = useRef<string>('');

  // Facility / Service Request Modal State
  const [bookingService, setBookingService] = useState<PublicCustomerService | null>(null);
  const [serviceUnits, setServiceUnits] = useState<number>(1);
  const [serviceExtraQtyById, setServiceExtraQtyById] = useState<Record<string, number>>({});
  const [serviceGuestName, setServiceGuestName] = useState<string>('');
  const [serviceGuestPhone, setServiceGuestPhone] = useState<string>('');
  const [serviceLocationNote, setServiceLocationNote] = useState<string>(initialTable || initialRoom || '');
  const [serviceNotes, setServiceNotes] = useState<string>('');
  const [isSubmittingService, setIsSubmittingService] = useState<boolean>(false);
  const [serviceSubmitError, setServiceSubmitError] = useState<string>('');
  const serviceRequestIdRef = useRef<string>('');

  // Live Tracking State
  const [trackedRefs, setTrackedRefs] = useState<StoredTrackedOrderRef[]>(() => readStoredTrackedOrders());
  const [trackedOrders, setTrackedOrders] = useState<PublicCustomerOrderStatusView[]>([]);
  const [trackingLoading, setTrackingLoading] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    return Notification.permission === 'granted';
  });
  const previousStatusMapRef = useRef<Record<string, OrderStatus>>({});

  // Load Public Catalog (reusing official admin Menu, Room & Services data)
  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');

    const res = await CloudflareService.fetchPublicQrCatalog(page.id, ownerEmailHint);
    if (res.success) {
      setOrderingAllowed(res.allowCustomerOrdering !== false);
      if (res.currency) setResolvedCurrency(res.currency);
      if (res.businessName) setResolvedBusinessName(res.businessName);
      const liveItems = res.menuItems || [];
      const liveRooms = res.rooms || [];
      const liveServices = res.services || [];
      const liveCats = res.menuCategories || [];

      if (isMerchantPreview && liveItems.length === 0 && liveRooms.length === 0 && liveServices.length === 0) {
        const localFallback = buildLocalCatalogFallback(page);
        setMenuCategories(localFallback.menuCategories);
        setMenuItems(localFallback.menuItems);
        setRooms(localFallback.rooms);
        setServices(localFallback.services);
      } else {
        setMenuCategories(liveCats);
        setMenuItems(liveItems);
        setRooms(liveRooms);
        setServices(liveServices);
      }
      setCatalogLoading(false);
      return;
    }

    if (isMerchantPreview) {
      const localFallback = buildLocalCatalogFallback(page);
      setMenuCategories(localFallback.menuCategories);
      setMenuItems(localFallback.menuItems);
      setRooms(localFallback.rooms);
      setServices(localFallback.services);
      setCatalogLoading(false);
      return;
    }

    setCatalogError(res.message || 'Unable to load menu, rooms & services right now.');
    setCatalogLoading(false);
  }, [page, ownerEmailHint, isMerchantPreview]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // If a specific room was clicked on the Rooms QR page, auto-open its booking drawer once rooms load
  useEffect(() => {
    if (!preselectedRoomId || rooms.length === 0) return;
    const match = rooms.find(
      (r) =>
        r.id === preselectedRoomId ||
        r.roomNumber.trim().toLowerCase() === preselectedRoomId.trim().toLowerCase() ||
        r.name.trim().toLowerCase() === preselectedRoomId.trim().toLowerCase()
    );
    if (match) {
      openRoomBooking(match);
    }
  }, [preselectedRoomId, rooms]);

  // Refresh tracked orders from token-scoped public endpoint
  const refreshTrackedOrders = useCallback(async (refsToCheck?: StoredTrackedOrderRef[]) => {
    const targetRefs = refsToCheck || trackedRefs;
    if (targetRefs.length === 0) {
      setTrackedOrders([]);
      return;
    }
    setTrackingLoading(true);
    const res = await CloudflareService.trackPublicCustomerOrders(
      targetRefs.map((r) => ({ orderId: r.orderId, trackingToken: r.trackingToken }))
    );
    setTrackingLoading(false);
    if (!res.success || !res.orders) return;

    const orderedList = [...res.orders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // Detect live status updates to notify customer clearly
    for (const ord of orderedList) {
      const prev = previousStatusMapRef.current[ord.orderId];
      if (prev && prev !== ord.status) {
        const msg = `Order #${ord.orderNumber} is now ${getStatusDisplayLabel(ord.status)}`;
        setStatusBanner(msg);
        if (alertsEnabled && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(resolvedBusinessName, {
              body: msg,
              tag: `brivu-cust-order-${ord.orderId}`,
            });
          } catch {
            // Browser notifications unsupported in this context
          }
        }
      }
      previousStatusMapRef.current[ord.orderId] = ord.status;
    }

    setTrackedOrders(orderedList);
  }, [trackedRefs, alertsEnabled, resolvedBusinessName]);

  useEffect(() => {
    if (trackedRefs.length === 0) return;
    refreshTrackedOrders(trackedRefs);
  }, [trackedRefs.length]);

  // Live polling every 8 seconds while customer has any active in-progress order
  useEffect(() => {
    if (trackedRefs.length === 0) return;
    const hasActiveOrder =
      trackedOrders.length === 0 ||
      trackedOrders.some((o) => !isTerminalStatus(o.status));
    if (!hasActiveOrder) return;

    const timer = window.setInterval(() => {
      refreshTrackedOrders();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [trackedRefs.length, trackedOrders, refreshTrackedOrders]);

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setAlertsEnabled(perm === 'granted');
    } catch {
      // Ignore permission rejection
    }
  };

  // Filtered Menu Categories Tree & Items
  const availableMenuItems = useMemo(
    () => menuItems.filter((item) => item && item.isAvailable !== false),
    [menuItems]
  );

  const menuCategoryTree = useMemo(
    () => buildPathTreeFromItems(availableMenuItems.map((item) => ({ ...item, quantity: 1 }))),
    [availableMenuItems]
  );

  const menuCategoryDrilldownRows = useMemo(
    () => buildPathDrilldownRows(selectedCategoryPath, menuCategoryTree),
    [selectedCategoryPath, menuCategoryTree]
  );

  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return availableMenuItems.filter((item) => {
      const matchesCat = itemMatchesCategoryPath(selectedCategoryPath, item);
      const pathText = (item.categoryPath || []).join(' ').toLowerCase();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        pathText.includes(q) ||
        (item.description && item.description.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
  }, [availableMenuItems, selectedCategoryPath, searchQuery]);

  // Cart Calculations
  const cartLines = useMemo(() => Object.values(cart), [cart]);
  const totalCartCount = useMemo(() => cartLines.reduce((sum, l) => sum + l.quantity, 0), [cartLines]);
  const totalCartAmount = useMemo(
    () => cartLines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0),
    [cartLines]
  );

  const localProducts = useMemo(() => StorageService.getInventoryProducts() || [], []);
  const inventorySettings = useMemo(() => StorageService.getSettings(), []);

  const checkVariantOutOfStock = (item: PublicCustomerMenuItem, variantName?: string) => {
    const vMatch = variantName && Array.isArray(item.variants)
      ? item.variants.find((v) => v.name === variantName)
      : undefined;
    const prodId = vMatch?.linkedProductId || item.linkedProductId;
    if (!prodId) return false;
    const prod = localProducts.find((p) => p.id === prodId);
    if (!prod) return false;
    if (prod.allowNegativeStock || inventorySettings.allowNegativeInventory) return false;
    return (prod.quantity || 0) <= 0;
  };

  const getBaseDisplayPrice = (item: PublicCustomerMenuItem): number => {
    if (item.hasPromo && item.promoPrice !== undefined && item.promoPrice > 0) {
      return Number(item.promoPrice);
    }
    return Number(item.price || 0);
  };

  const getEffectiveItemPrice = (item: PublicCustomerMenuItem, variantName?: string): number => {
    if (variantName && Array.isArray(item.variants) && item.variants.length > 0) {
      const matched = item.variants.find((v) => v.name === variantName && v.isAvailable !== false);
      if (matched) return Number(matched.price || 0);
    }
    return getBaseDisplayPrice(item);
  };

  const getLineKey = (itemId: string, variantName?: string) =>
    variantName ? `${itemId}::${variantName}` : itemId;

  const handleAddToCart = (item: PublicCustomerMenuItem, explicitOptionKey?: string) => {
    const options = getMenuOrderOptions({
      mainPrice: getBaseDisplayPrice(item),
      mainLabel: item.priceLabel,
      variants: item.variants,
    });

    if (!explicitOptionKey && options.length > 1) {
      setVariantPickerItem(item);
      return;
    }

    const chosenOpt =
      (explicitOptionKey ? options.find((o) => o.key === explicitOptionKey) : undefined) ||
      options[0];
    const chosenVariant = chosenOpt?.isMain ? undefined : chosenOpt?.variant?.name;

    if (checkVariantOutOfStock(item, chosenVariant)) return;
    const unitPrice = chosenOpt ? chosenOpt.price : getEffectiveItemPrice(item, chosenVariant);
    const key = getLineKey(item.id, chosenVariant);

    menuRequestIdRef.current = '';
    setCart((prev) => {
      const existing = prev[key];
      return {
        ...prev,
        [key]: {
          key,
          item,
          variant: chosenVariant,
          unitPrice,
          quantity: existing ? existing.quantity + 1 : 1,
          specialInstructions: existing?.specialInstructions,
        },
      };
    });
  };

  const handleDecrementLine = (key: string) => {
    menuRequestIdRef.current = '';
    setCart((prev) => {
      const existing = prev[key];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return {
        ...prev,
        [key]: { ...existing, quantity: existing.quantity - 1 },
      };
    });
  };

  const handleLineNotesChange = (key: string, val: string) => {
    setCart((prev) => {
      const existing = prev[key];
      if (!existing) return prev;
      return {
        ...prev,
        [key]: { ...existing, specialInstructions: val },
      };
    });
  };

  const handleSubmitMenuOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingMenu || cartLines.length === 0) return;
    setMenuSubmitError('');

    if (orderType === 'delivery' && !deliveryAddress.trim()) {
      setMenuSubmitError('Please enter your delivery address.');
      return;
    }

    if (!menuRequestIdRef.current) {
      menuRequestIdRef.current = `qr_menu_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }

    setIsSubmittingMenu(true);
    const res = await CloudflareService.submitPublicCustomerOrder({
      pageId: page.id,
      ownerEmailHint: ownerEmailHint || undefined,
      clientRequestId: menuRequestIdRef.current,
      orderKind: 'menu',
      orderType,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      tableNumber:
        orderType === 'dine_in' || orderType === 'bar_counter'
          ? (tableNumber.trim() || initialTable || undefined)
          : undefined,
      roomNumber: initialRoom || undefined,
      deliveryAddress: orderType === 'delivery' ? deliveryAddress.trim() : undefined,
      notes: orderNotes.trim() || undefined,
      items: cartLines.map((l) => ({
        menuItemId: l.item.menuItemId || l.item.id,
        itemName: l.item.name,
        quantity: l.quantity,
        variant: l.variant,
        specialInstructions: l.specialInstructions?.trim() || undefined,
      })),
    });
    setIsSubmittingMenu(false);

    if (!res.success || !res.order) {
      setMenuSubmitError(res.message || 'Could not place order. Please try again.');
      return;
    }

    const newRef: StoredTrackedOrderRef = {
      orderId: res.order.orderId,
      trackingToken: res.order.trackingToken,
      orderNumber: res.order.orderNumber,
      pageId: page.id,
      createdAt: res.order.createdAt,
    };
    const nextRefs = [newRef, ...trackedRefs.filter((r) => r.orderId !== newRef.orderId)].slice(0, 20);
    writeStoredTrackedOrders(nextRefs);
    setTrackedRefs(nextRefs);
    previousStatusMapRef.current[res.order.orderId] = res.order.status;
    setTrackedOrders((prev) => [res.order!, ...prev.filter((o) => o.orderId !== res.order!.orderId)]);

    setCart({});
    menuRequestIdRef.current = '';
    setShowCheckoutModal(false);
    setOrderNotes('');
    setStatusBanner(`Order #${res.order.orderNumber} sent to ${resolvedBusinessName}!`);
    setSubTab('tracking');
  };

  // Room Booking Helpers
  const openRoomBooking = (room: PublicCustomerRoom) => {
    setBookingRoom(room);
    setRoomSubmitError('');
    roomRequestIdRef.current = '';
    if (room.overnightPrice > 0) setStayType('overnight');
    else if (room.shortStayPrice > 0) setStayType('short_stay');
    else if ((room.hourlyPrice || 0) > 0) setStayType('hourly');
    else setStayType('overnight');
    setStayUnitsCount(1);
    setGuestsCount(1);
    setCheckInDateTime(getDefaultCheckInDateTime());
    setRoomNotes('');
  };

  const computedRoomRate = useMemo(() => {
    if (!bookingRoom) return 0;
    if (stayType === 'short_stay' && bookingRoom.shortStayPrice > 0) return bookingRoom.shortStayPrice;
    if (stayType === 'hourly' && (bookingRoom.hourlyPrice || 0) > 0) return Number(bookingRoom.hourlyPrice);
    return Number(bookingRoom.overnightPrice || 0);
  }, [bookingRoom, stayType]);

  const computedRoomCheckoutIso = useMemo(() => {
    if (!bookingRoom) return new Date().toISOString();
    const start = new Date(checkInDateTime);
    const baseMs = Number.isFinite(start.getTime()) ? start.getTime() : Date.now();
    const units = Math.max(1, stayUnitsCount);
    if (stayType === 'short_stay') {
      const hours = Math.max(1, bookingRoom.shortStayDurationHours || 4) * units;
      return new Date(baseMs + hours * 3600000).toISOString();
    }
    if (stayType === 'hourly') {
      return new Date(baseMs + units * 3600000).toISOString();
    }
    return new Date(baseMs + units * 86400000).toISOString();
  }, [bookingRoom, checkInDateTime, stayUnitsCount, stayType]);

  const computedRoomEstimate = computedRoomRate * Math.max(1, stayUnitsCount);

  const handleSubmitRoomBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingRoom || isSubmittingRoom) return;
    setRoomSubmitError('');

    const startDate = new Date(checkInDateTime);
    if (!Number.isFinite(startDate.getTime())) {
      setRoomSubmitError('Please pick a valid check-in date and time.');
      return;
    }

    if (!roomRequestIdRef.current) {
      roomRequestIdRef.current = `qr_room_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }

    setIsSubmittingRoom(true);
    const res = await CloudflareService.submitPublicCustomerOrder({
      pageId: page.id,
      ownerEmailHint: ownerEmailHint || undefined,
      clientRequestId: roomRequestIdRef.current,
      orderKind: 'room',
      orderType: 'room_booking',
      customerName: roomGuestName.trim() || undefined,
      customerPhone: roomGuestPhone.trim() || undefined,
      roomNumber: bookingRoom.roomNumber,
      notes: roomNotes.trim() || undefined,
      roomBooking: {
        roomId: bookingRoom.id,
        roomNumber: bookingRoom.roomNumber,
        stayType,
        checkInAt: startDate.toISOString(),
        expectedCheckoutAt: computedRoomCheckoutIso,
        guestsCount: Math.max(1, guestsCount),
      },
    });
    setIsSubmittingRoom(false);

    if (!res.success || !res.order) {
      setRoomSubmitError(res.message || 'Could not submit room booking. Please try again.');
      return;
    }

    const newRef: StoredTrackedOrderRef = {
      orderId: res.order.orderId,
      trackingToken: res.order.trackingToken,
      orderNumber: res.order.orderNumber,
      pageId: page.id,
      createdAt: res.order.createdAt,
    };
    const nextRefs = [newRef, ...trackedRefs.filter((r) => r.orderId !== newRef.orderId)].slice(0, 20);
    writeStoredTrackedOrders(nextRefs);
    setTrackedRefs(nextRefs);
    previousStatusMapRef.current[res.order.orderId] = res.order.status;
    setTrackedOrders((prev) => [res.order!, ...prev.filter((o) => o.orderId !== res.order!.orderId)]);

    roomRequestIdRef.current = '';
    setBookingRoom(null);
    setStatusBanner(`Room booking #${res.order.orderNumber} reserved with ${resolvedBusinessName}!`);
    setSubTab('tracking');
  };

  // Service Booking Helpers
  const openServiceBooking = (srv: PublicCustomerService) => {
    setBookingService(srv);
    setServiceUnits(1);
    setServiceExtraQtyById({});
    setServiceNotes('');
    setServiceSubmitError('');
    serviceRequestIdRef.current = '';
  };

  const computedServiceExtrasTotal = useMemo(() => {
    if (!bookingService || !Array.isArray(bookingService.additionalFees)) return 0;
    return bookingService.additionalFees.reduce((sum, fee) => {
      const qty = Math.max(0, Number(serviceExtraQtyById[fee.id] || 0));
      return sum + Number(fee.price || 0) * qty;
    }, 0);
  }, [bookingService, serviceExtraQtyById]);

  const handleSubmitServiceBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingService || isSubmittingService) return;
    setServiceSubmitError('');

    if (!serviceRequestIdRef.current) {
      serviceRequestIdRef.current = `qr_srv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }

    const additionalFeeSelections = (bookingService.additionalFees || [])
      .map((fee) => ({
        id: fee.id,
        quantity: Math.max(0, Math.round(Number(serviceExtraQtyById[fee.id] || 0))),
      }))
      .filter((sel) => sel.quantity > 0);

    setIsSubmittingService(true);
    const res = await CloudflareService.submitPublicCustomerOrder({
      pageId: page.id,
      ownerEmailHint: ownerEmailHint || undefined,
      clientRequestId: serviceRequestIdRef.current,
      orderKind: 'menu',
      orderType: 'dine_in',
      customerName: serviceGuestName.trim() || undefined,
      customerPhone: serviceGuestPhone.trim() || undefined,
      tableNumber: serviceLocationNote.trim() || initialTable || initialRoom || undefined,
      notes: serviceNotes.trim() || undefined,
      items: [
        {
          menuItemId: bookingService.id,
          serviceId: bookingService.id,
          itemName: bookingService.name,
          quantity: Math.max(1, serviceUnits),
          specialInstructions: serviceNotes.trim() || undefined,
          ...(additionalFeeSelections.length > 0 ? { additionalFeeSelections } : {}),
        },
      ],
    });
    setIsSubmittingService(false);

    if (!res.success || !res.order) {
      setServiceSubmitError(res.message || 'Could not submit service request. Please try again.');
      return;
    }

    const newRef: StoredTrackedOrderRef = {
      orderId: res.order.orderId,
      trackingToken: res.order.trackingToken,
      orderNumber: res.order.orderNumber,
      pageId: page.id,
      createdAt: res.order.createdAt,
    };
    const nextRefs = [newRef, ...trackedRefs.filter((r) => r.orderId !== newRef.orderId)].slice(0, 20);
    writeStoredTrackedOrders(nextRefs);
    setTrackedRefs(nextRefs);
    previousStatusMapRef.current[res.order.orderId] = res.order.status;
    setTrackedOrders((prev) => [res.order!, ...prev.filter((o) => o.orderId !== res.order!.orderId)]);

    serviceRequestIdRef.current = '';
    setBookingService(null);
    setStatusBanner(`Service request #${res.order.orderNumber} sent to ${resolvedBusinessName}!`);
    setSubTab('tracking');
  };

  const activeOrderCount = trackedOrders.filter((o) => !isTerminalStatus(o.status)).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans pb-28">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-40 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Back to QR page"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {resolvedBusinessName}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Customer Orders
                {(initialTable || initialRoom) ? ` · ${initialTable || initialRoom}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSubTab('tracking')}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer shrink-0 ${
              subTab === 'tracking'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>My Orders</span>
            {trackedRefs.length > 0 && (
              <span className="tabular-nums font-mono">({activeOrderCount > 0 ? activeOrderCount : trackedRefs.length})</span>
            )}
          </button>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="max-w-4xl mx-auto px-4 pb-2.5 flex items-center gap-2 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setSubTab('menu')}
            className={`min-h-[44px] flex-1 sm:flex-initial px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'menu'
                ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Utensils className="w-4 h-4" />
            <span>Menu</span>
            <span className="text-xs opacity-75 tabular-nums">({menuItems.length})</span>
          </button>

          {(rooms.length > 0 || subTab === 'rooms') && (
            <button
              type="button"
              onClick={() => setSubTab('rooms')}
              className={`min-h-[44px] flex-1 sm:flex-initial px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'rooms'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <BedDouble className="w-4 h-4" />
              <span>Rooms</span>
              <span className="text-xs opacity-75 tabular-nums">({rooms.length})</span>
            </button>
          )}

          {(services.length > 0 || subTab === 'services') && (
            <button
              type="button"
              onClick={() => setSubTab('services')}
              className={`min-h-[44px] flex-1 sm:flex-initial px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'services'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Services</span>
              <span className="text-xs opacity-75 tabular-nums">({services.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSubTab('tracking')}
            className={`min-h-[44px] flex-1 sm:flex-initial px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'tracking'
                ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Live Status</span>
          </button>
        </div>
      </header>

      {/* Status Update Banner */}
      {statusBanner && (
        <div className="max-w-4xl w-full mx-auto px-4 pt-4">
          <div className="rounded-2xl bg-emerald-600 text-white px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner('')}
              className="p-1.5 rounded-lg hover:bg-white/15 shrink-0 cursor-pointer"
              aria-label="Dismiss status notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-4xl w-full mx-auto px-4 pt-4 flex-1">
        {!orderingAllowed ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3 mt-4">
            <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Customer Self-Ordering is Currently Disabled
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              This business is not accepting direct online QR self-orders at the moment. Please contact staff for assistance.
            </p>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-sm font-bold cursor-pointer"
              >
                Back
              </button>
            )}
          </div>
        ) : catalogLoading ? (
          <div className="py-16 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Loading live menu and rooms...
            </p>
          </div>
        ) : catalogError ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3 mt-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Unable to Load Menu</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">{catalogError}</p>
            <button
              type="button"
              onClick={loadCatalog}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : subTab === 'menu' ? (
          <div className="space-y-4">
            {/* Search & Categories */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes, drinks, categories..."
                  className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {menuCategoryDrilldownRows.length > 0 && (
                <div className="space-y-1.5">
                  {menuCategoryDrilldownRows.map((row) => {
                    const parentNode = row.parentPath.length > 0 ? menuCategoryTree.byKey.get(pathKey(row.parentPath)) : null;
                    const isExactParentActive =
                      row.parentPath.length === selectedCategoryPath.length &&
                      pathKey(row.parentPath) === pathKey(selectedCategoryPath);
                    return (
                      <div key={`cust-mcat-${row.depth}-${row.parentPath.join('>') || 'root'}`} className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                        {row.depth === 0 ? (
                          <button
                            type="button"
                            onClick={() => setSelectedCategoryPath([])}
                            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer inline-flex items-center gap-1.5 ${
                              selectedCategoryPath.length === 0
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>All</span>
                            <span className={`px-1.5 rounded-full text-[10px] ${selectedCategoryPath.length === 0 ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                              {availableMenuItems.length}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedCategoryPath(row.parentPath)}
                            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                              isExactParentActive
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            All {row.parentName} ({parentNode?.itemCount || 0})
                          </button>
                        )}
                        {row.nodes.map((node) => {
                          const active = row.activeKey === node.key;
                          return (
                            <button
                              key={node.key}
                              type="button"
                              onClick={() => setSelectedCategoryPath(node.path)}
                              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer inline-flex items-center gap-1.5 ${
                                active
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span>{node.name}</span>
                              <span className={`px-1.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'}`}>
                                {node.itemCount}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Menu Grid */}
            {filteredMenuItems.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
                <Utensils className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No available menu items</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {searchQuery
                    ? 'Try clearing your search or choosing another category.'
                    : 'Items added by the business owner in Briivu Menu will appear here.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredMenuItems.map((item) => {
                  const mainPrice = getBaseDisplayPrice(item);
                  const orderOptions = getMenuOrderOptions({
                    mainPrice,
                    mainLabel: item.priceLabel,
                    variants: item.variants,
                  });
                  const activeOptionKey =
                    orderOptions.length > 1
                      ? selectedVariantByItem[item.id] || orderOptions[0].key
                      : orderOptions[0]?.key || '__main__';
                  const activeOption =
                    orderOptions.find((o) => o.key === activeOptionKey) || orderOptions[0];
                  const activeVariant = activeOption?.isMain ? undefined : activeOption?.variant?.name;
                  const effectivePrice = activeOption ? activeOption.price : mainPrice;
                  const lineKey = getLineKey(item.id, activeVariant);
                  const inCart = cart[lineKey];
                  const showPromo =
                    (!activeOption || activeOption.isMain) &&
                    item.hasPromo &&
                    item.promoPrice &&
                    item.promoPrice < item.price;
                  const isOutOfStock = checkVariantOutOfStock(item, activeVariant);

                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex gap-3.5 shadow-2xs"
                    >
                      {item.photoUrl ? (
                        <img
                          src={item.photoUrl}
                          alt={item.name}
                          onClick={() =>
                            setLightboxState({
                              photos: [item.photoUrl!],
                              index: 0,
                              title: item.name,
                              description: item.description,
                              category: item.categoryName,
                            })
                          }
                          title="Tap to zoom"
                          className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl object-cover bg-slate-100 dark:bg-slate-800 shrink-0 cursor-zoom-in"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                          <Utensils className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                              {item.name}
                            </h3>
                          </div>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.categoryName}
                            {item.departmentName ? ` · ${item.departmentName}` : ''}
                            {showPromo && item.promoDescription ? ` · ${item.promoDescription}` : ''}
                          </p>
                          {item.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                              {item.description}
                            </p>
                          )}

                          {/* Main + Variant Option Selection */}
                          {orderOptions.length > 1 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {orderOptions.map((opt) => {
                                const selected = activeOption?.key === opt.key;
                                const optVariantName = opt.isMain ? undefined : opt.variant?.name;
                                const isOptOutOfStock = checkVariantOutOfStock(item, optVariantName);
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    disabled={isOptOutOfStock}
                                    onClick={() =>
                                      setSelectedVariantByItem((prev) => ({
                                        ...prev,
                                        [item.id]: opt.key,
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                      isOptOutOfStock
                                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 line-through cursor-not-allowed opacity-60'
                                        : selected
                                        ? 'bg-slate-900 dark:bg-emerald-600 text-white cursor-pointer'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer'
                                    }`}
                                  >
                                    {opt.label} · {resolvedCurrency} {formatNumber(opt.price)}
                                    {isOptOutOfStock ? ' · Sold Out' : ''}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {resolvedCurrency} {formatNumber(effectivePrice)}
                              </span>
                              {orderOptions.length === 1 && item.priceLabel && (
                                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                  ({item.priceLabel})
                                </span>
                              )}
                              {showPromo && (
                                <span className="text-xs text-slate-400 line-through tabular-nums">
                                  {resolvedCurrency} {formatNumber(item.price)}
                                </span>
                              )}
                            </div>
                            {orderOptions.length > 1 && (
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                {orderOptions
                                  .filter((opt) => opt.key !== activeOption?.key)
                                  .map((opt) => `${opt.label}: ${resolvedCurrency} ${formatNumber(opt.price)}`)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>

                          {inCart ? (
                            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl p-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDecrementLine(lineKey)}
                                className="w-9 h-9 rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-white flex items-center justify-center font-bold cursor-pointer"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="w-7 text-center text-sm font-bold tabular-nums">
                                {inCart.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => handleAddToCart(item, activeOption?.key || '__main__')}
                                className={`w-9 h-9 rounded-lg text-white flex items-center justify-center font-bold transition ${
                                  isOutOfStock
                                    ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed opacity-60'
                                    : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                                }`}
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isOutOfStock && orderOptions.length <= 1}
                              onClick={() => handleAddToCart(item)}
                              className={`min-h-[44px] px-4 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition shrink-0 ${
                                isOutOfStock && orderOptions.length <= 1
                                  ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed opacity-60'
                                  : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                              }`}
                            >
                              <Plus className="w-4 h-4" />
                              <span>{isOutOfStock && orderOptions.length <= 1 ? 'Sold Out' : 'Add'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : subTab === 'rooms' ? (
          <div className="space-y-4">
            {rooms.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
                <BedDouble className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Rooms Available Right Now</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Rooms published by the property administrator will appear here for booking.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rooms.map((room) => {
                  const roomPhotos = Array.isArray(room.photos) ? room.photos.filter(Boolean) : [];
                  const activeIdx = Math.min(roomPhotoIdxById[room.id] || 0, Math.max(0, roomPhotos.length - 1));
                  const activePhoto = roomPhotos[activeIdx];
                  return (
                    <div
                      key={room.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-2xs"
                    >
                      {activePhoto ? (
                        <div className="relative">
                          <div
                            onClick={() =>
                              setLightboxState({
                                photos: roomPhotos,
                                index: activeIdx,
                                title: room.name,
                                description: room.description,
                                category: room.roomType,
                              })
                            }
                            className="relative aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800 cursor-zoom-in group"
                          >
                            <img
                              src={activePhoto}
                              alt={room.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                              referrerPolicy="no-referrer"
                            />
                            <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-bold inline-flex items-center gap-1 backdrop-blur-xs">
                              <Maximize2 className="w-3 h-3" />
                              <span>{roomPhotos.length > 1 ? `View ${roomPhotos.length} Photos` : 'Tap to zoom'}</span>
                            </span>
                          </div>
                          {roomPhotos.length > 1 && (
                            <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-950/60 backdrop-blur-xs overflow-x-auto scrollbar-none">
                              {roomPhotos.map((pUrl, pIdx) => (
                                <button
                                  key={`${room.id}_p_${pIdx}`}
                                  type="button"
                                  onClick={() =>
                                    setRoomPhotoIdxById((prev) => ({ ...prev, [room.id]: pIdx }))
                                  }
                                  className={`w-10 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                                    pIdx === activeIdx
                                      ? 'border-emerald-400 scale-105'
                                      : 'border-white/30 opacity-75 hover:opacity-100'
                                  }`}
                                >
                                  <img
                                    src={pUrl}
                                    alt={`${room.name} photo ${pIdx + 1}`}
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="w-full aspect-video bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                          <BedDouble className="w-10 h-10" />
                        </div>
                      )}

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                                {room.name}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Room {room.roomNumber} · {room.roomType} · {room.occupancy}
                                {room.bedType ? ` · ${room.bedType}` : ''}
                              </p>
                            </div>
                            <span
                              className={`text-xs font-bold shrink-0 ${
                                room.isCurrentlyOccupied
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {room.liveAvailabilityLabel || (room.isCurrentlyOccupied ? 'Booked Now' : 'Available')}
                            </span>
                          </div>

                          {room.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                              {room.description}
                            </p>
                          )}

                          {room.amenities && room.amenities.length > 0 && (
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              Amenities: {room.amenities.join(' · ')}
                            </p>
                          )}

                          <div className="pt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                            {room.overnightPrice > 0 && (
                              <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {resolvedCurrency} {formatNumber(room.overnightPrice)} / night
                              </span>
                            )}
                            {room.shortStayPrice > 0 && (
                              <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                {resolvedCurrency} {formatNumber(room.shortStayPrice)} / {room.shortStayDurationHours || 4}h stay
                              </span>
                            )}
                            {(room.hourlyPrice || 0) > 0 && (
                              <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                {resolvedCurrency} {formatNumber(room.hourlyPrice || 0)} / hour
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openRoomBooking(room)}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                        >
                          <BedDouble className="w-4 h-4" />
                          <span>Order / Book Room</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : subTab === 'services' ? (
          <div className="space-y-4">
            {services.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
                <Sparkles className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Services Listed Yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Facilities &amp; services published by the property administrator will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {services.map((srv) => {
                  const rateUnit = String(srv.pricingMethod || 'per_person').replace(/_/g, ' ');
                  const srvPhotos = Array.isArray(srv.photos) && srv.photos.length > 0
                    ? srv.photos.filter(Boolean)
                    : srv.photoUrl
                    ? [srv.photoUrl]
                    : [];
                  const activeSrvIdx = Math.min(servicePhotoIdxById[srv.id] || 0, Math.max(0, srvPhotos.length - 1));
                  const activeSrvPhoto = srvPhotos[activeSrvIdx];
                  return (
                    <div
                      key={srv.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between shadow-2xs"
                    >
                      {activeSrvPhoto ? (
                        <div className="relative">
                          <div
                            onClick={() =>
                              setLightboxState({
                                photos: srvPhotos,
                                index: activeSrvIdx,
                                title: srv.name,
                                description: srv.description,
                                category: rateUnit,
                              })
                            }
                            className="relative aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800 cursor-zoom-in group"
                          >
                            <img
                              src={activeSrvPhoto}
                              alt={srv.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                              referrerPolicy="no-referrer"
                            />
                            <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-bold inline-flex items-center gap-1 backdrop-blur-xs">
                              <Maximize2 className="w-3 h-3" />
                              <span>{srvPhotos.length > 1 ? `View ${srvPhotos.length} Photos` : 'Tap to zoom'}</span>
                            </span>
                          </div>
                          {srvPhotos.length > 1 && (
                            <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-950/60 backdrop-blur-xs overflow-x-auto scrollbar-none">
                              {srvPhotos.map((pUrl, pIdx) => (
                                <button
                                  key={`${srv.id}_p_${pIdx}`}
                                  type="button"
                                  onClick={() =>
                                    setServicePhotoIdxById((prev) => ({ ...prev, [srv.id]: pIdx }))
                                  }
                                  className={`w-10 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                                    pIdx === activeSrvIdx
                                      ? 'border-emerald-400 scale-105'
                                      : 'border-white/30 opacity-75 hover:opacity-100'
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
                        </div>
                      ) : (
                        <div className="w-full h-24 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                          <Sparkles className="w-8 h-8" />
                        </div>
                      )}

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                              {srv.name}
                            </h3>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mt-0.5">
                              {rateUnit}
                            </p>
                          </div>
                          <span className="text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                            {resolvedCurrency} {formatNumber(srv.price)}
                          </span>
                        </div>
                        {srv.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {srv.description}
                          </p>
                        )}
                        {Array.isArray(srv.additionalFees) && srv.additionalFees.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {srv.additionalFees.map((fee) => (
                              <span
                                key={fee.id}
                                className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums"
                              >
                                +{fee.name}: {resolvedCurrency} {formatNumber(fee.price)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openServiceBooking(srv)}
                        className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Order / Request Service</span>
                      </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* TAB 3: LIVE ORDER STATUS TRACKING */
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Live Order Updates
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track preparation and service status in real time from this browser.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {typeof window !== 'undefined' && 'Notification' in window && !alertsEnabled && (
                  <button
                    type="button"
                    onClick={handleEnableBrowserAlerts}
                    className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Bell className="w-4 h-4" />
                    <span>Enable Alerts</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => refreshTrackedOrders()}
                  disabled={trackingLoading}
                  className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${trackingLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {trackedOrders.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
                <Clock className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  No orders placed from this browser yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Select items from Menu or choose a room under Rooms to place an order and see live updates here.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab('menu')}
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                >
                  Browse Menu
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {trackedOrders.map((ord) => {
                  const steps = ord.orderKind === 'room' ? ROOM_STATUS_STEPS : MENU_STATUS_STEPS;
                  const currentIdx = steps.findIndex((s) => s.status === ord.status);
                  const cancelled = ord.status === 'Cancelled' || ord.status === 'No Show';

                  return (
                    <div
                      key={ord.orderId}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                              Order #{ord.orderNumber}
                            </span>
                            <span className={`text-xs font-bold ${getStatusAccentClass(ord.status)}`}>
                              · {getStatusDisplayLabel(ord.status)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {new Date(ord.createdAt).toLocaleString()}
                            {ord.tableNumber ? ` · ${ord.tableNumber}` : ''}
                            {ord.roomNumber ? ` · Room ${ord.roomNumber}` : ''}
                          </p>
                        </div>

                        <div className="text-right">
                          <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {ord.currency || resolvedCurrency} {formatNumber(ord.totalAmount)}
                          </div>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 capitalize">
                            Payment: {ord.paymentStatus.replace(/_/g, ' ')}
                          </p>
                        </div>
                      </div>

                      {/* Step Progress */}
                      {cancelled ? (
                        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                          Status: {ord.status}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1">
                            {steps.map((step, idx) => {
                              const doneOrCurrent = currentIdx >= idx;
                              return (
                                <div
                                  key={step.status}
                                  className={`h-2 flex-1 rounded-full transition-colors ${
                                    doneOrCurrent
                                      ? 'bg-emerald-600 dark:bg-emerald-500'
                                      : 'bg-slate-200 dark:bg-slate-800'
                                  }`}
                                  title={step.label}
                                />
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Current Stage: <strong className="text-slate-800 dark:text-slate-200">{getStatusDisplayLabel(ord.status)}</strong></span>
                            <span className="tabular-nums">
                              Step {Math.max(1, currentIdx + 1)} of {steps.length}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Department Kitchen/Bar/Reception Progress */}
                      {ord.departmentStages && ord.departmentStages.length > 0 && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Stations:{' '}
                          {ord.departmentStages.map((ds) => `${ds.departmentName}: ${ds.status}`).join(' · ')}
                        </p>
                      )}

                      {/* Items Breakdown */}
                      <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <div className="flex items-center gap-2 min-w-0">
                              {it.photoUrl && (
                                <img
                                  src={it.photoUrl}
                                  alt={it.itemName}
                                  className="w-8 h-8 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                                  referrerPolicy="no-referrer"
                                />
                              )}
                              <span className="text-slate-700 dark:text-slate-200 truncate">
                                <span className="font-bold tabular-nums">{it.quantity}×</span> {it.itemName}
                                {it.variant ? ` (${it.variant})` : ''}
                              </span>
                            </div>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                              {ord.currency || resolvedCurrency} {formatNumber(it.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Fixed Bottom Cart Summary Bar (strictly compact height) */}
      {subTab === 'menu' && totalCartCount > 0 && !showCheckoutModal && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-lg">
          <div className="max-w-4xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {totalCartCount} item{totalCartCount === 1 ? '' : 's'} in order
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                {resolvedCurrency} {formatNumber(totalCartAmount)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMenuSubmitError('');
                setShowCheckoutModal(true);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Review &amp; Place Order</span>
            </button>
          </div>
        </div>
      )}

      {/* Menu Checkout Drawer / Modal */}
      {showCheckoutModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[90dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Confirm Your Order
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {totalCartCount} item{totalCartCount === 1 ? '' : 's'} · {resolvedCurrency} {formatNumber(totalCartAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckoutModal(false)}
                className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitMenuOrder} className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Cart Items List */}
              <div className="space-y-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-3 border border-slate-200 dark:border-slate-800">
                {cartLines.map((line) => (
                  <div key={line.key} className="space-y-1.5 border-b last:border-b-0 border-slate-200 dark:border-slate-700 pb-2.5 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {line.item.name}
                          {line.variant
                            ? ` (${line.variant})`
                            : line.item.priceLabel
                            ? ` (${line.item.priceLabel})`
                            : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {resolvedCurrency} {formatNumber(line.unitPrice)} each
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDecrementLine(line.key)}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-bold w-5 text-center tabular-nums">{line.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleAddToCart(line.item, line.variant || '__main__')}
                          className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={line.specialInstructions || ''}
                      onChange={(e) => handleLineNotesChange(line.key, e.target.value)}
                      placeholder="Optional item note (e.g. no onions, cold)..."
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </div>
                ))}
              </div>

              {/* Order Type */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Order Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'dine_in', label: 'Dine-in' },
                      { id: 'bar_counter', label: 'Bar Counter' },
                      { id: 'takeaway', label: 'Takeaway' },
                      { id: 'delivery', label: 'Delivery' },
                    ] as Array<{ id: 'dine_in' | 'bar_counter' | 'takeaway' | 'delivery'; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOrderType(opt.id)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                        orderType === opt.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(orderType === 'dine_in' || orderType === 'bar_counter') && (
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Table / Spot / Room Number {initialTable || initialRoom ? '(From QR Scan)' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder="e.g. Table 4, Counter 2, Garden Seat"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {orderType === 'delivery' && (
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Delivery Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Street, building, or room/house details"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Your Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <PhoneInputField
                    label="Phone Number (Optional)"
                    value={customerPhone}
                    onChange={setCustomerPhone}
                    compact
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Special Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Any preparation instructions or requests..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white resize-none"
                />
              </div>

              {menuSubmitError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {menuSubmitError}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Order Total</span>
                  <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {resolvedCurrency} {formatNumber(totalCartAmount)}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingMenu}
                  className="min-h-[48px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {isSubmittingMenu ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Place Order</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Room Booking Drawer / Modal */}
      {bookingRoom && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[90dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  Book {bookingRoom.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Room {bookingRoom.roomNumber} · {bookingRoom.occupancy}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingRoom(null)}
                className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRoomBooking} className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Stay Rate Option */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Stay Package
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {bookingRoom.overnightPrice > 0 && (
                    <button
                      type="button"
                      onClick={() => setStayType('overnight')}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-left transition cursor-pointer ${
                        stayType === 'overnight'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>Overnight</div>
                      <div className="tabular-nums opacity-90">
                        {resolvedCurrency} {formatNumber(bookingRoom.overnightPrice)} / night
                      </div>
                    </button>
                  )}
                  {bookingRoom.shortStayPrice > 0 && (
                    <button
                      type="button"
                      onClick={() => setStayType('short_stay')}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-left transition cursor-pointer ${
                        stayType === 'short_stay'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>Short Stay</div>
                      <div className="tabular-nums opacity-90">
                        {resolvedCurrency} {formatNumber(bookingRoom.shortStayPrice)} / {bookingRoom.shortStayDurationHours || 4}h
                      </div>
                    </button>
                  )}
                  {(bookingRoom.hourlyPrice || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setStayType('hourly')}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-left transition cursor-pointer ${
                        stayType === 'hourly'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>Hourly</div>
                      <div className="tabular-nums opacity-90">
                        {resolvedCurrency} {formatNumber(bookingRoom.hourlyPrice || 0)} / hour
                      </div>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Check-in Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={checkInDateTime}
                    onChange={(e) => setCheckInDateTime(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    {stayType === 'short_stay' ? 'Sessions' : stayType === 'hourly' ? 'Hours' : 'Nights'}
                  </label>
                  <div className="min-h-[44px] flex items-center justify-between px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setStayUnitsCount((n) => Math.max(1, n - 1))}
                      className="w-9 h-9 rounded-lg bg-white dark:bg-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-bold tabular-nums">{stayUnitsCount}</span>
                    <button
                      type="button"
                      onClick={() => setStayUnitsCount((n) => Math.min(60, n + 1))}
                      className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Guest Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={roomGuestName}
                    onChange={(e) => setRoomGuestName(e.target.value)}
                    placeholder="Full name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Number of Guests
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={guestsCount}
                    onChange={(e) => setGuestsCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <PhoneInputField
                  label="Phone Number (Optional)"
                  value={roomGuestPhone}
                  onChange={setRoomGuestPhone}
                  compact
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Special Requests (Optional)
                </label>
                <textarea
                  rows={2}
                  value={roomNotes}
                  onChange={(e) => setRoomNotes(e.target.value)}
                  placeholder="Arrival notes or room preferences..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white resize-none"
                />
              </div>

              {roomSubmitError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {roomSubmitError}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Total Stay Amount</span>
                  <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {resolvedCurrency} {formatNumber(computedRoomEstimate)}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingRoom}
                  className="min-h-[48px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {isSubmittingRoom ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Booking...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Confirm Room Order</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Facility / Service Request Modal */}
      {bookingService && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[90dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  Request {bookingService.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {resolvedCurrency} {formatNumber(bookingService.price)} ·{' '}
                  {String(bookingService.pricingMethod || 'per_person').replace(/_/g, ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingService(null)}
                className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitServiceBooking} className="p-5 space-y-4 overflow-y-auto flex-1">
              {(() => {
                const modalSrvPhotos =
                  Array.isArray(bookingService.photos) && bookingService.photos.length > 0
                    ? bookingService.photos.filter(Boolean)
                    : bookingService.photoUrl
                    ? [bookingService.photoUrl]
                    : [];
                if (modalSrvPhotos.length === 0) return null;
                const activeIdx = Math.min(
                  servicePhotoIdxById[bookingService.id] || 0,
                  Math.max(0, modalSrvPhotos.length - 1)
                );
                return (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                    <img
                      src={modalSrvPhotos[activeIdx]}
                      alt={bookingService.name}
                      onClick={() =>
                        setLightboxState({
                          photos: modalSrvPhotos,
                          index: activeIdx,
                          title: bookingService.name,
                          description: bookingService.description,
                        })
                      }
                      title="Tap to zoom"
                      className="w-full aspect-[4/3] object-cover bg-slate-100 dark:bg-slate-800 cursor-zoom-in"
                      referrerPolicy="no-referrer"
                    />
                    {modalSrvPhotos.length > 1 && (
                      <div className="flex items-center gap-1.5 p-2 bg-slate-100 dark:bg-slate-800/80 overflow-x-auto">
                        {modalSrvPhotos.map((pUrl, pIdx) => (
                          <button
                            key={`${bookingService.id}_modal_p_${pIdx}`}
                            type="button"
                            onClick={() =>
                              setServicePhotoIdxById((prev) => ({ ...prev, [bookingService.id]: pIdx }))
                            }
                            className={`w-10 h-10 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                              pIdx === activeIdx
                                ? 'border-emerald-500'
                                : 'border-transparent opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={pUrl}
                              alt={`${bookingService.name} ${pIdx + 1}`}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-3 border border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Quantity ({String(bookingService.pricingMethod || 'per_person').replace(/^per_/, '').replace(/_/g, ' ')})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setServiceUnits((n) => Math.max(1, n - 1))}
                    className="w-9 h-9 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center text-sm font-bold tabular-nums">{serviceUnits}</span>
                  <button
                    type="button"
                    onClick={() => setServiceUnits((n) => Math.min(99, n + 1))}
                    className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {Array.isArray(bookingService.additionalFees) && bookingService.additionalFees.length > 0 && (
                <div className="space-y-2 rounded-2xl p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Optional Additional Extras
                  </div>
                  <div className="space-y-2">
                    {bookingService.additionalFees.map((fee) => {
                      const feeQty = Math.max(0, Number(serviceExtraQtyById[fee.id] || 0));
                      return (
                        <div key={fee.id} className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">{fee.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {resolvedCurrency} {formatNumber(fee.price)} each
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setServiceExtraQtyById((prev) => ({
                                  ...prev,
                                  [fee.id]: Math.max(0, (prev[fee.id] || 0) - 1),
                                }))
                              }
                              className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center font-bold tabular-nums">{feeQty}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setServiceExtraQtyById((prev) => ({
                                  ...prev,
                                  [fee.id]: Math.min(99, (prev[fee.id] || 0) + 1),
                                }))
                              }
                              className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Room / Table / Spot (Optional)
                </label>
                <input
                  type="text"
                  value={serviceLocationNote}
                  onChange={(e) => setServiceLocationNote(e.target.value)}
                  placeholder="e.g. Room 104, Poolside, Table 3"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Guest Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={serviceGuestName}
                    onChange={(e) => setServiceGuestName(e.target.value)}
                    placeholder="Your name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <PhoneInputField
                    label="Phone Number (Optional)"
                    value={serviceGuestPhone}
                    onChange={setServiceGuestPhone}
                    compact
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Preferred Time or Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={serviceNotes}
                  onChange={(e) => setServiceNotes(e.target.value)}
                  placeholder="e.g. 4:00 PM session, 2 towels needed..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white resize-none"
                />
              </div>

              {serviceSubmitError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {serviceSubmitError}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Estimated Total</span>
                  <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {resolvedCurrency} {formatNumber(bookingService.price * Math.max(1, serviceUnits) + computedServiceExtrasTotal)}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingService}
                  className="min-h-[48px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {isSubmittingService ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Confirm Service Order</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Portion / Variant Option Picker Modal when clicking Add */}
      {variantPickerItem && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs"
          onClick={() => setVariantPickerItem(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {variantPickerItem.photoUrl ? (
                  <img
                    src={variantPickerItem.photoUrl}
                    alt={variantPickerItem.name}
                    className="w-11 h-11 rounded-xl object-contain shrink-0 border border-slate-200 dark:border-slate-700"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Utensils className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {variantPickerItem.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose the size or portion you want to order
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerItem(null)}
                className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                aria-label="Close options"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              {getMenuOrderOptions({
                mainPrice: getBaseDisplayPrice(variantPickerItem),
                mainLabel: variantPickerItem.priceLabel,
                variants: variantPickerItem.variants,
              }).map((opt) => {
                const optVariantName = opt.isMain ? undefined : opt.variant?.name;
                const isOptOutOfStock = checkVariantOutOfStock(variantPickerItem, optVariantName);
                const optLineKey = getLineKey(variantPickerItem.id, optVariantName);
                const existingInCart = cart[optLineKey];

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isOptOutOfStock}
                    onClick={() => {
                      setSelectedVariantByItem((prev) => ({
                        ...prev,
                        [variantPickerItem.id]: opt.key,
                      }));
                      handleAddToCart(variantPickerItem, opt.key);
                      setVariantPickerItem(null);
                    }}
                    className={`w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition ${
                      isOptOutOfStock
                        ? 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed'
                        : 'bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border-slate-200 dark:border-slate-700 hover:border-emerald-400 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {opt.label}
                        </span>
                        {existingInCart && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-extrabold tabular-nums">
                            {existingInCart.quantity} in cart
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                        {resolvedCurrency} {formatNumber(opt.price)}
                      </p>
                    </div>
                    <span
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 shrink-0 ${
                        isOptOutOfStock
                          ? 'bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isOptOutOfStock ? 'Sold Out' : `Order ${opt.label}`}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {lightboxState && lightboxState.photos.length > 0 && (
        <TouchZoomLightbox
          image={{
            url: lightboxState.photos[lightboxState.index] || lightboxState.photos[0],
            title: lightboxState.title,
            description: lightboxState.description,
            category: lightboxState.category,
            photoIndex: lightboxState.index,
            totalPhotos: lightboxState.photos.length,
          }}
          onClose={() => setLightboxState(null)}
          onPrev={
            lightboxState.photos.length > 1
              ? () =>
                  setLightboxState((prev) =>
                    prev
                      ? { ...prev, index: (prev.index - 1 + prev.photos.length) % prev.photos.length }
                      : null
                  )
              : undefined
          }
          onNext={
            lightboxState.photos.length > 1
              ? () =>
                  setLightboxState((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null
                  )
              : undefined
          }
        />
      )}
    </div>
  );
};
